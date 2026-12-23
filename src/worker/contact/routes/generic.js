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

export const MIN_SECONDS = 3;
const MAX_FIELDS = 30;
const MAX_LENGTH = 5000;
const META_FIELDS = new Set([
  'website',
  'form',
  'site',
  'redirect',
  '_redirect',
  '_page',
  '_t',
  '_thankYouPage',
  '_success',
  '_error',
  '_checkboxes',
  'cf-turnstile-response',
]);

function isMetaField(key) {
  return key.startsWith('_') || META_FIELDS.has(key);
}

function stringifyField(value) {
  return Array.isArray(value) ? value.map((item) => String(item ?? '')).join('\n') : String(value ?? '');
}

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

function isSitePath(path, request) {
  // eslint-disable-next-line no-control-regex -- the characters browsers skip or headers refuse
  if (typeof path !== 'string' || !/^\/(?![\\/])[^\s\\\u0000-\u001f\u007f-\u009f]*$/.test(path))
    return false;
  try {
    return new URL(path, request.url).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function validateRedirectUrl(candidate, request) {
  return isSitePath(candidate, request) ? candidate : null;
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

function sentTooFast(fields, now) {
  const t = Number(fields._t);
  return t > 0 && now - t < MIN_SECONDS * 1000;
}

async function turnstileOk(request, env, fields) {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({
      secret: env.TURNSTILE_SECRET_KEY,
      response: stringifyField(fields['cf-turnstile-response'] || ''),
      remoteip:
        request.headers.get('cf-connecting-ip') || request.headers.get('CF-Connecting-IP') || '',
    }),
  })
    .then((r) => r.json())
    .catch(() => ({ success: false }));
  return Boolean(check.success);
}

function silentSuccess(redirectUrl, cors) {
  if (redirectUrl) return redirectResponse(redirectUrl, 302, cors);
  return jsonResponse({ success: true, message: 'Message sent.' }, 200, cors);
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
    : validateRedirectUrl(fields.redirect || fields._redirect || fields._thankYouPage, request);

  if (isHoneypotTriggered(fields) || sentTooFast(fields, Date.now())) {
    return silentSuccess(redirectUrl, cors);
  }

  const rawFields = Object.entries(fields).filter(([key]) => !isMetaField(key));
  if (rawFields.length > MAX_FIELDS) {
    return jsonResponse({ success: false, message: 'Too many fields.' }, 400, cors);
  }
  for (const [, value] of rawFields) {
    if (stringifyField(value).length > MAX_LENGTH) {
      return jsonResponse({ success: false, message: 'A field is too long.' }, 400, cors);
    }
  }

  const recipient = resolveRecipient(fields, env);
  if (!recipient) {
    return jsonResponse({ success: false, message: 'Unknown form recipient.' }, 400, cors);
  }

  const replyEmail = typeof fields.email === 'string' ? fields.email.trim() : '';
  if (replyEmail && !isValidEmail(replyEmail)) {
    return jsonResponse({ success: false, message: 'Invalid email address.' }, 400, cors);
  }

  const contentEntries = rawFields
    .map(([key, value]) => [key, normalizeFieldValue(value)])
    .filter(([, value]) => value !== null);
  const checkboxes = String(fields._checkboxes || '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);

  if (
    !contentEntries.some(([key]) => key !== 'email' && !checkboxes.includes(key)) &&
    files.length === 0
  ) {
    return jsonResponse({ success: false, message: 'Form submission is empty.' }, 400, cors);
  }

  if (!(await turnstileOk(request, env, fields))) {
    return jsonResponse({ success: false, message: 'Challenge failed.' }, 400, cors);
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
