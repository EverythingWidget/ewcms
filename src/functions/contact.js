import { processAttachments } from '../../worker/contact/images.js';

export const MIN_SECONDS = 3;
const MAX_FIELDS = 30;
const MAX_LENGTH = 5000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isMetaField = (k) => k.startsWith('_') || k === 'website' || k === 'cf-turnstile-response';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const oneLine = (s) =>
  String(s)
    .replace(/[\r\n]+/g, ' ')
    .trim();

const stringifyField = (v) =>
  Array.isArray(v) ? v.map((item) => String(item ?? '')).join('\n') : String(v ?? '');

async function readBody(request) {
  const type = request.headers.get('content-type') || '';
  if (type.includes('application/json')) {
    const data = await request.json();
    return {
      data: Object.fromEntries(
        Object.entries(data || {}).map(([k, v]) => [k, stringifyField(v)]),
      ),
      files: [],
    };
  }
  const form = await request.formData();
  const data = {};
  const files = [];
  for (const [k, v] of form) {
    if (typeof v === 'string') {
      data[k] = Object.hasOwn(data, k) ? `${data[k]}\n${v}` : v;
    } else if (v && typeof v.arrayBuffer === 'function' && Number(v.size || 0) > 0) {
      files.push(v);
    }
  }
  return { data, files };
}

function isSitePath(p, request) {
  // eslint-disable-next-line no-control-regex -- the characters browsers skip or headers refuse
  if (typeof p !== 'string' || !/^\/(?![\\/])[^\s\\\u0000-\u001f\u007f-\u009f]*$/.test(p))
    return false;
  try {
    return new URL(p, request.url).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function answer(request, body, status, { message, page, thankYouPage }) {
  if ((request.headers.get('accept') || '').includes('application/json'))
    return Response.json(body, { status });
  if (body.ok && isSitePath(thankYouPage, request))
    return new Response(null, { status: 303, headers: { location: thankYouPage } });
  const back = isSitePath(page, request) ? page : '/';
  const text =
    message || (body.ok ? 'Thank you, your message was sent.' : 'Your message could not be sent.');
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><title>${body.ok ? 'Sent' : 'Not sent'}</title><body style="font:16px/1.6 system-ui,sans-serif;background:#030303;color:#f2efe9;max-width:36rem;margin:20vh auto;padding:0 24px"><p>${esc(text)}</p><p><a style="color:inherit" href="${esc(back)}">← Back</a></p></body></html>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8' } },
  );
}

export async function handleContact(
  request,
  env = {},
  { fetch: send = fetch, now = Date.now(), log = console } = {},
) {
  let data;
  let files;
  try {
    ({ data, files } = await readBody(request));
  } catch {
    return answer(request, { ok: false, error: 'unreadable' }, 400, {});
  }
  const reply = (body, status, message) =>
    answer(request, body, status, { message, page: data._page, thankYouPage: data._thankYouPage });
  const sent = () => reply({ ok: true }, 200, data._success);
  const failed = (body, status) => reply({ ok: false, ...body }, status, data._error);

  const t = Number(data._t);
  const honeypotFilled = Boolean((data.website || '').trim());
  const sentTooFast = t > 0 && now - t < MIN_SECONDS * 1000;
  if (honeypotFilled || sentTooFast) {
    log.warn('[contact] spam dropped (trap field or too fast)');
    return sent();
  }

  const fields = Object.entries(data).filter(([k]) => !isMetaField(k));
  const checkboxes = String(data._checkboxes || '').split(',');
  const problems = {};
  const email = (data.email || '').trim();
  if (!EMAIL.test(email) || email.length > 254) problems.email = 'invalid';
  if (fields.length > MAX_FIELDS) problems._form = 'too many fields';
  for (const [k, v] of fields) if (v.length > MAX_LENGTH) problems[k] = 'too long';
  if (!fields.some(([k, v]) => k !== 'email' && !checkboxes.includes(k) && v.trim()) && !files.length)
    problems._form = 'empty';
  if (Object.keys(problems).length) return failed({ error: 'invalid', fields: problems }, 400);

  if (env.TURNSTILE_SECRET_KEY) {
    const check = await send('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({
        secret: env.TURNSTILE_SECRET_KEY,
        response: data['cf-turnstile-response'] || '',
        remoteip: request.headers.get('cf-connecting-ip') || '',
      }),
    })
      .then((r) => r.json())
      .catch(() => ({ success: false }));
    if (!check.success) return failed({ error: 'challenge' }, 400);
  }

  const missing = ['RESEND_API_KEY', 'CONTACT_TO', 'CONTACT_FROM'].filter((k) => !env[k]);
  if (missing.length) {
    log.error(
      `[contact] not sent: ${missing.join(', ')} not set. Add them in the Cloudflare Pages project (Settings > Variables and Secrets), see docs/agents.md.`,
    );
    return failed({ error: 'not configured' }, 500);
  }

  const attachments = (await processAttachments(files, env.IMAGES)).map(
    ({ filename, content, type }) => ({
      filename,
      content,
      content_type: type,
    }),
  );

  const about = oneLine(data.subject || data.name || email).slice(0, 120);
  const text = [
    ...fields.map(([k, v]) => `${k}:\n${v.trim()}\n`),
    `Sent from ${oneLine(data._page || '/')}`,
  ].join('\n');
  try {
    const res = await send('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.RESEND_API_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: env.CONTACT_FROM,
        to: env.CONTACT_TO.split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        reply_to: email,
        subject: `Contact form: ${about}`,
        text,
        ...(attachments.length ? { attachments } : {}),
      }),
    });
    if (!res.ok) {
      log.error(`[contact] Resend answered ${res.status}: ${await res.text()}`);
      return failed({ error: 'send failed' }, 502);
    }
  } catch (err) {
    log.error(`[contact] Resend could not be reached: ${err.message}`);
    return failed({ error: 'send failed' }, 502);
  }
  return sent();
}

export const contactHandler =
  (options = {}) =>
  ({ request, env }) =>
    handleContact(request, env, options);

export const onRequestPost = contactHandler();
