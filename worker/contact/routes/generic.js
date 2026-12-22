import {
  escapeHtml,
  isHoneypotTriggered,
  isValidEmail,
  jsonResponse,
  oneLine,
  parseRequestBody,
  redirectResponse,
  sendEmail,
} from '../index.js';
import { processAttachments } from '../images.js';

const META_FIELDS = new Set(['website', 'form', 'site', 'redirect', '_redirect', '_page', '_t']);

function parseRecipientMap(raw) {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(String(raw));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function resolveRecipient(fields, env) {
  const key = String(fields.form || fields.site || 'default').trim() || 'default';
  const map = parseRecipientMap(env.FORM_RECIPIENTS);
  const mapped = map[key];
  if (typeof mapped === 'string' && isValidEmail(mapped)) return mapped.trim();
  if (Array.isArray(mapped)) {
    const valid = mapped.map((entry) => String(entry).trim()).filter(isValidEmail);
    if (valid.length > 0) return valid;
  }
  if (key === 'default' && typeof env.CONTACT_TO === 'string' && isValidEmail(env.CONTACT_TO)) {
    return env.CONTACT_TO.trim();
  }
  return null;
}

function validateRedirectUrl(candidate, request, env) {
  if (typeof candidate !== 'string') return null;
  const trimmed = candidate.trim();
  if (!trimmed) return null;

  if (/^\/(?![\\/])/.test(trimmed)) {
    try {
      const resolved = new URL(trimmed, request.url);
      if (resolved.origin === new URL(request.url).origin) return trimmed;
    } catch {
      return null;
    }
    return null;
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;

  const allowedOrigins = new Set([new URL(request.url).origin]);
  const requestOrigin = request.headers.get('Origin');
  if (requestOrigin) allowedOrigins.add(requestOrigin);

  const configured = String(env.ALLOWED_REDIRECT_ORIGINS || env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin && origin !== '*');
  for (const origin of configured) allowedOrigins.add(origin);

  return allowedOrigins.has(parsed.origin) ? parsed.toString() : null;
}

function wantsJson(request, parsedKind) {
  if (parsedKind === 'json') return true;
  return (request.headers.get('Accept') || '').toLowerCase().includes('application/json');
}

function normalizeFieldValue(value) {
  if (Array.isArray(value)) {
    const items = value.map((item) => String(item ?? '').trim()).filter(Boolean);
    return items.length > 0 ? items : null;
  }
  const text = String(value ?? '').trim();
  return text ? text : null;
}

function buildGenericEmailBody(entries) {
  const htmlRows = entries
    .map(([key, value]) =>
      Array.isArray(value)
        ? `<p><strong>${escapeHtml(key)}:</strong><br>${value.map((item) => escapeHtml(item)).join('<br>')}</p>`
        : `<p><strong>${escapeHtml(key)}:</strong> ${escapeHtml(value).replace(/\r?\n/g, '<br>')}</p>`,
    )
    .join('\n');
  const textRows = entries
    .map(([key, value]) => (Array.isArray(value) ? `${key}:\n${value.join('\n')}` : `${key}: ${value}`))
    .join('\n');
  return {
    html: `<h1>Contact Form Submission</h1>\n${htmlRows}`,
    text: `Contact Form Submission\n\n${textRows}`,
  };
}

export async function handleGenericContact(request, env, cors) {
  const parsed = await parseRequestBody(request);
  if (!parsed.ok) {
    return jsonResponse({ success: false, message: parsed.error }, 400, cors);
  }

  const { fields, files, kind } = parsed;
  const preferJson = wantsJson(request, kind);
  const redirectUrl = preferJson
    ? null
    : validateRedirectUrl(fields.redirect || fields._redirect, request, env);

  if (isHoneypotTriggered(fields)) {
    if (redirectUrl) return redirectResponse(redirectUrl, 302, cors);
    return jsonResponse({ success: true, message: 'Message sent.' }, 200, cors);
  }

  const recipient = resolveRecipient(fields, env);
  if (!recipient) {
    return jsonResponse({ success: false, message: 'Unknown form recipient.' }, 400, cors);
  }

  const replyEmail = typeof fields.email === 'string' ? fields.email.trim() : '';
  if (replyEmail && !isValidEmail(replyEmail)) {
    return jsonResponse({ success: false, message: 'Invalid email address.' }, 400, cors);
  }

  const contentEntries = Object.entries(fields)
    .filter(([key]) => !META_FIELDS.has(key))
    .map(([key, value]) => [key, normalizeFieldValue(value)])
    .filter(([, value]) => value !== null);

  if (contentEntries.length === 0) {
    return jsonResponse({ success: false, message: 'Form submission is empty.' }, 400, cors);
  }

  const uploadedFiles = files.map((entry) => entry.file);
  const attachments = await processAttachments(uploadedFiles, env.IMAGES);

  const senderName = oneLine(fields.name || '');
  const subject = oneLine(
    fields.subject || (senderName ? `Contact form submission - ${senderName}` : 'Contact form submission'),
  );
  const { html, text } = buildGenericEmailBody(contentEntries);

  const sendResult = await sendEmail(env, {
    from: env.FROM_EMAIL || 'noreply@ewcms.org',
    to: recipient,
    replyTo: replyEmail || undefined,
    subject,
    html,
    text,
    attachments,
  });

  if (!sendResult.ok) {
    return jsonResponse({ success: false, message: 'Failed to send email.' }, 500, cors);
  }

  if (redirectUrl) {
    return redirectResponse(redirectUrl, 302, cors);
  }
  return jsonResponse({ success: true, message: 'Message sent.' }, 200, cors);
}
