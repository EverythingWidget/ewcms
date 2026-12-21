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

export const TAPIJTKUNST_ALLOWLIST = [
  'info@tapijtkunst.nl',
  'info@positron-sci-tech.com',
  'eeliya.rasta@gmail.com',
];

const DEFAULT_RECIPIENT = 'info@tapijtkunst.nl';
const DEFAULT_DEBUG_RECIPIENT = 'info@positron-sci-tech.com';
const DEFAULT_THANK_YOU_URL = 'https://www.tapijtkunst.nl/bedankt';
const DEFAULT_DEBUG_THANK_YOU_URL = 'https://www.ewcms.org/tapijtkunst/test-offerte.html?form_ok=1';
const DEFAULT_FALLBACK_URL = 'https://www.tapijtkunst.nl';

function buildErrorRedirect(request, env, errorMessage) {
  const fallback = env.TAPIJTKUNST_FALLBACK_URL || DEFAULT_FALLBACK_URL;
  const referer = request.headers.get('Referer') || '';
  let target;
  try {
    target = new URL(referer);
    if (target.protocol !== 'https:' && target.protocol !== 'http:') {
      target = new URL(fallback);
    }
  } catch {
    target = new URL(fallback);
  }
  target.searchParams.set('form_error', errorMessage);
  return target.toString();
}

function parseCarpets(fields) {
  if (Array.isArray(fields.carpets)) {
    return fields.carpets
      .map((item) => ({
        width: String(item?.width ?? '').trim(),
        length: String(item?.length ?? '').trim(),
      }))
      .filter((item) => item.width || item.length);
  }

  const indexed = new Map();
  for (const [key, value] of Object.entries(fields)) {
    const match = /^carpets\[(\d+)\]\[(width|length)\]$/.exec(key);
    if (!match) continue;
    const index = Number(match[1]);
    const prop = match[2];
    const current = indexed.get(index) || { width: '', length: '' };
    current[prop] = String(value ?? '').trim();
    indexed.set(index, current);
  }

  return [...indexed.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, item]) => item)
    .filter((item) => item.width || item.length);
}

function buildTapijtkunstEmail({ name, email, phone, message, carpets }) {
  const lines = [
    '<h1>Offerte Aanvraag</h1>',
    `<p><strong>Naam:</strong> ${escapeHtml(name)}</p>`,
    `<p><strong>E-mail:</strong> ${escapeHtml(email)}</p>`,
    `<p><strong>Telefoonnummer:</strong> ${escapeHtml(phone)}</p>`,
    `<p><strong>Bericht:</strong><br>${escapeHtml(message).replace(/\r?\n/g, '<br>')}</p>`,
  ];

  const textLines = [
    'Offerte Aanvraag',
    '',
    `Naam: ${name}`,
    `E-mail: ${email}`,
    `Telefoonnummer: ${phone}`,
    `Bericht: ${message}`,
  ];

  if (carpets.length > 0) {
    lines.push('<h2>Tapijten</h2>');
    lines.push('<ul>');
    textLines.push('', 'Tapijten:');
    for (const carpet of carpets) {
      lines.push(
        `<li>Breedte: ${escapeHtml(carpet.width)} × Lengte: ${escapeHtml(carpet.length)}</li>`,
      );
      textLines.push(`- Breedte: ${carpet.width} x Lengte: ${carpet.length}`);
    }
    lines.push('</ul>');
  }

  return {
    html: lines.join('\n'),
    text: textLines.join('\n'),
  };
}

function resolveTapijtkunstRecipient(fields, debug, env) {
  if (debug) {
    return env.TAPIJTKUNST_DEBUG_RECIPIENT || DEFAULT_DEBUG_RECIPIENT;
  }

  const requested = String(fields.FORM_DESTINATION ?? '').trim();
  if (!requested) return DEFAULT_RECIPIENT;

  const matched = TAPIJTKUNST_ALLOWLIST.find(
    (allowed) => allowed.toLowerCase() === requested.toLowerCase(),
  );
  return matched || null;
}

export async function handleTapijtkunstContact(request, env, cors) {
  const parsed = await parseRequestBody(request);
  if (!parsed.ok) {
    return redirectResponse(buildErrorRedirect(request, env, parsed.error), 302, cors);
  }

  const { fields, files } = parsed;
  const queryDebug = new URL(request.url).searchParams.get('debug') === '1';
  const debug =
    queryDebug || fields.debug === '1' || fields.debug === 1 || fields.debug === true;

  const successUrl = debug
    ? env.TAPIJTKUNST_DEBUG_THANK_YOU_URL || DEFAULT_DEBUG_THANK_YOU_URL
    : env.TAPIJTKUNST_THANK_YOU_URL || DEFAULT_THANK_YOU_URL;

  if (isHoneypotTriggered(fields)) {
    return redirectResponse(successUrl, 302, cors);
  }

  const name = String(fields.name ?? '').trim();
  const email = String(fields.email ?? '').trim();
  const phone = String(fields.phone ?? '').trim();
  const message = String(fields.message ?? '').trim();

  if (!name || !isValidEmail(email) || !message) {
    return redirectResponse(
      buildErrorRedirect(request, env, 'Vul alle verplichte velden correct in.'),
      302,
      cors,
    );
  }

  const recipient = resolveTapijtkunstRecipient(fields, debug, env);
  if (!recipient) {
    return redirectResponse(
      buildErrorRedirect(request, env, 'Ongeldige ontvanger.'),
      302,
      cors,
    );
  }

  const carpets = parseCarpets(fields);
  const attachmentFiles = files
    .filter((entry) => entry.field === 'attachments[]' || entry.field === 'attachments')
    .map((entry) => entry.file);
  const attachments = await processAttachments(attachmentFiles, env.IMAGES);

  const { html, text } = buildTapijtkunstEmail({ name, email, phone, message, carpets });
  const subjectPrefix = debug ? '[DEBUG] ' : '';

  const sendResult = await sendEmail(env, {
    from: env.FROM_EMAIL || 'noreply@ewcms.org',
    replyTo: email,
    to: recipient,
    subject: `${subjectPrefix}Offerte Aanvraag - ${oneLine(name)}`,
    html,
    text,
    attachments,
  });

  if (!sendResult.ok) {
    return jsonResponse({ success: false, message: 'Failed to send email.' }, 500, cors);
  }

  return redirectResponse(successUrl, 302, cors);
}
