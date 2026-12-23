import { handleGenericContact } from './routes/generic.js';
import { handleTapijtkunstContact } from './routes/tapijtkunst.js';
import { handleMantleContact } from './routes/mantle.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

export function oneLine(value) {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
}

export function isValidEmail(value) {
  return typeof value === 'string' && EMAIL_PATTERN.test(value.trim());
}

export function isHoneypotTriggered(fields) {
  return String(fields?.website ?? '').trim() !== '';
}

export function buildCorsHeaders(request, allowOriginSetting) {
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
  };

  if (!allowOriginSetting || allowOriginSetting === '*') {
    headers['Access-Control-Allow-Origin'] = '*';
    return headers;
  }

  const allowed = String(allowOriginSetting)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const requestOrigin = request.headers.get('Origin') || '';

  if (allowed.includes('*')) {
    headers['Access-Control-Allow-Origin'] = '*';
  } else if (requestOrigin && allowed.includes(requestOrigin)) {
    headers['Access-Control-Allow-Origin'] = requestOrigin;
    headers.Vary = 'Origin';
  }

  return headers;
}

export function jsonResponse(payload, status, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  });
}

export function redirectResponse(location, status = 302, extraHeaders = {}) {
  return new Response(null, {
    status,
    headers: {
      Location: location,
      ...extraHeaders,
    },
  });
}

function appendField(fields, key, value) {
  if (!Object.hasOwn(fields, key)) {
    fields[key] = value;
  } else if (Array.isArray(fields[key])) {
    fields[key].push(value);
  } else {
    fields[key] = [fields[key], value];
  }
}

export async function parseRequestBody(request) {
  const contentType = (request.headers.get('Content-Type') || '').toLowerCase();

  if (contentType.includes('application/json')) {
    let data;
    try {
      data = await request.json();
    } catch {
      return { ok: false, kind: 'json', error: 'Invalid JSON body.' };
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, kind: 'json', error: 'JSON body must be an object.' };
    }
    return { ok: true, kind: 'json', fields: data, files: [] };
  }

  if (contentType.includes('multipart/form-data')) {
    let formData;
    try {
      formData = await request.formData();
    } catch {
      return { ok: false, kind: 'multipart', error: 'Invalid multipart form data.' };
    }
    const fields = {};
    const files = [];
    for (const [key, value] of formData.entries()) {
      if (typeof value === 'string') {
        appendField(fields, key, value);
      } else if (value && typeof value.arrayBuffer === 'function') {
        files.push({ field: key, file: value });
      }
    }
    return { ok: true, kind: 'multipart', fields, files };
  }

  if (contentType.includes('application/x-www-form-urlencoded')) {
    const text = await request.text();
    const params = new URLSearchParams(text);
    const fields = {};
    for (const [key, value] of params.entries()) {
      appendField(fields, key, value);
    }
    return { ok: true, kind: 'urlencoded', fields, files: [] };
  }

  const text = await request.text();
  if (!text.trim()) {
    return { ok: true, kind: 'empty', fields: {}, files: [] };
  }
  try {
    const data = JSON.parse(text);
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      return { ok: true, kind: 'json', fields: data, files: [] };
    }
  } catch {
    const params = new URLSearchParams(text);
    const fields = {};
    for (const [key, value] of params.entries()) {
      appendField(fields, key, value);
    }
    return { ok: true, kind: 'urlencoded', fields, files: [] };
  }
  return { ok: false, kind: 'unknown', error: 'Unsupported request body.' };
}

export async function sendEmail(env, message) {
  if (!env?.EMAIL || typeof env.EMAIL.send !== 'function') {
    return { ok: false, error: 'Email binding is not configured.' };
  }

  const payload = {
    from: message.from,
    to: message.to,
    subject: message.subject,
    html: message.html,
  };
  if (message.replyTo) payload.replyTo = message.replyTo;
  if (message.text) payload.text = message.text;
  if (Array.isArray(message.attachments) && message.attachments.length > 0) {
    payload.attachments = message.attachments;
  }

  try {
    const result = await env.EMAIL.send(payload);
    if (result === false || result?.success === false || result?.error) {
      return { ok: false, error: String(result?.error || 'Email send rejected.') };
    }
    return { ok: true, result };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Email send failed.' };
  }
}

function getClientIp(request) {
  const cfIp = request.headers.get('CF-Connecting-IP');
  if (cfIp) return cfIp.trim();
  const forwarded = request.headers.get('X-Forwarded-For');
  if (forwarded) return forwarded.split(',')[0].trim();
  return 'unknown';
}

function matchRoute(pathname, env) {
  const genericPath = env?.GENERIC_PATH || '/api/contact';
  const tapijtkunstPath = env?.TAPIJTKUNST_PATH || '/tapijtkunst/contact.php';
  const mantlePath = env?.MANTLE_PATH || '/mantle/contact.php';

  if (pathname === genericPath) {
    return {
      name: 'generic',
      legacy: false,
      handler: handleGenericContact,
    };
  }
  if (pathname === tapijtkunstPath) {
    return {
      name: 'tapijtkunst',
      legacy: true,
      handler: handleTapijtkunstContact,
    };
  }
  if (pathname === mantlePath) {
    return {
      name: 'mantle',
      legacy: true,
      handler: handleMantleContact,
    };
  }
  return null;
}

export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    const route = matchRoute(url.pathname, env);

    if (!route) {
      return jsonResponse({ success: false, message: 'Not found.' }, 404);
    }

    const cors = buildCorsHeaders(request, route.legacy ? '*' : env.ALLOWED_ORIGINS || '*');

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    if (request.method !== 'POST') {
      return jsonResponse({ success: false, message: 'Method not allowed.' }, 405, cors);
    }

    if (env.RATE_LIMITER && typeof env.RATE_LIMITER.limit === 'function') {
      const ip = getClientIp(request);
      const outcome = await env.RATE_LIMITER.limit({ key: `${route.name}:${ip}` });
      if (!outcome?.success) {
        const message = 'Too many requests. Please try again later.';
        if (route.name === 'mantle') {
          return jsonResponse({ statusCode: 429, body: { success: false, message } }, 429, cors);
        }
        return jsonResponse({ success: false, message }, 429, cors);
      }
    }

    return route.handler(request, env, cors);
  },
};
