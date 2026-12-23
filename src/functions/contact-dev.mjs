import worker from '../worker/contact/index.js';

async function toRequest(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const url = new URL(req.originalUrl || req.url || '/api/contact', 'http://localhost');
  if (url.pathname === '/' || url.pathname === '') url.pathname = '/api/contact';
  return new Request(url, {
    method: req.method,
    headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string'),
    body: Buffer.concat(chunks),
  });
}

export function contactMiddleware(logger) {
  return async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const request = await toRequest(req);
    const fail =
      new URL(request.url).searchParams.has('fail') ||
      /[?&]contact-fail\b/.test(req.headers.referer || '');
    const env = {
      CONTACT_TO: 'you@localhost',
      FROM_EMAIL: 'site@localhost',
      ALLOWED_ORIGINS: 'http://localhost',
      EMAIL: {
        async send(mail) {
          logger.info(
            `\x1b[36m[contact]\x1b[0m ${fail ? 'simulated failure for' : 'would send'}: ${mail.subject} (reply to ${mail.replyTo || ''})\n${mail.text}`,
          );
          return fail ? { success: false, error: 'simulated failure' } : { messageId: 'dev' };
        },
      },
    };
    const response = await worker.fetch(request, env);
    res.statusCode = response.status;
    response.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(Buffer.from(await response.arrayBuffer()));
  };
}
