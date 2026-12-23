import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../src/worker/contact/index.js';
import { MAX_TOTAL_ATTACHMENT_BYTES } from '../../src/worker/contact/images.js';

function createEmailMock({ shouldFail = false, returnError = false } = {}) {
  const sent = [];
  return {
    sent,
    binding: {
      async send(payload) {
        sent.push(payload);
        if (shouldFail) throw new Error('SMTP transport unavailable');
        if (returnError) return { success: false, error: 'Rejected' };
        return { messageId: 'msg-test-1' };
      },
    },
  };
}

function createRateLimiterMock(allow = true) {
  const calls = [];
  return {
    calls,
    binding: {
      async limit(input) {
        calls.push(input);
        return { success: allow };
      },
    },
  };
}

function createImagesMock({ infoBySize, outputSizeForAttempt }) {
  const infoCalls = [];
  const transformCalls = [];

  return {
    infoCalls,
    transformCalls,
    binding: {
      async info(stream) {
        const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
        infoCalls.push(bytes.byteLength);
        return infoBySize(bytes.byteLength);
      },
      input(stream) {
        let transformOpts = null;
        return {
          transform(opts) {
            transformOpts = opts;
            return this;
          },
          async output(outputOpts) {
            const inputBytes = new Uint8Array(await new Response(stream).arrayBuffer());
            transformCalls.push({
              inputSize: inputBytes.byteLength,
              transform: transformOpts,
              output: outputOpts,
            });
            const outSize = outputSizeForAttempt({
              inputSize: inputBytes.byteLength,
              transform: transformOpts,
              output: outputOpts,
            });
            const outBytes = new Uint8Array(outSize).fill(0xab);
            return {
              response() {
                return new Response(outBytes, {
                  headers: { 'Content-Type': outputOpts.format },
                });
              },
            };
          },
        };
      },
    },
  };
}

function makeFile(name, size, type) {
  return new File([new Uint8Array(size).fill(0x42)], name, { type });
}

function genericEnv(email, extra = {}) {
  return {
    EMAIL: email.binding,
    CONTACT_TO: 'info@example.com',
    FROM_EMAIL: 'noreply@example.com',
    ...extra,
  };
}

test('CORS preflight returns 204 and respects configured origins on the generic route', async () => {
  const genericReq = new Request('https://forms.example.com/api/contact', {
    method: 'OPTIONS',
    headers: { Origin: 'https://site.example.com' },
  });
  const genericRes = await worker.fetch(genericReq, {
    ALLOWED_ORIGINS: 'https://site.example.com, https://other.example.com',
  });
  assert.equal(genericRes.status, 204);
  assert.equal(genericRes.headers.get('Access-Control-Allow-Origin'), 'https://site.example.com');
  assert.equal(genericRes.headers.get('Vary'), 'Origin');
});

test('generic worker rejects wildcard and disallowed origins by default', async () => {
  const evil = new Request('https://forms.example.com/api/contact', {
    method: 'OPTIONS',
    headers: { Origin: 'https://evil.example' },
  });
  const missing = await worker.fetch(evil, {});
  assert.equal(missing.status, 204);
  assert.equal(missing.headers.get('Access-Control-Allow-Origin'), null);

  const wildcard = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example' },
    }),
    { ALLOWED_ORIGINS: '*' },
  );
  assert.equal(wildcard.status, 204);
  assert.equal(wildcard.headers.get('Access-Control-Allow-Origin'), null);

  const disallowed = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: {
        Origin: 'https://evil.example',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: 'a@example.com', message: 'Hi' }),
    }),
    {
      ALLOWED_ORIGINS: 'https://site.example.com',
      EMAIL: createEmailMock().binding,
      CONTACT_TO: 'owner@example.com',
    },
  );
  assert.equal(disallowed.headers.get('Access-Control-Allow-Origin'), null);
});

test('legacy /mantle/contact.php and /tapijtkunst/contact.php return 404', async () => {
  for (const path of ['/mantle/contact.php', '/tapijtkunst/contact.php']) {
    const res = await worker.fetch(
      new Request(`https://forms.example.com${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'a@example.com', message: 'Hi' }),
      }),
      {},
    );
    assert.equal(res.status, 404, path);
    assert.equal((await res.json()).success, false);
  }
});

test('rate limiter returns 429 JSON when limit is exceeded without sending email', async () => {
  const email = createEmailMock();
  const limiter = createRateLimiterMock(false);

  const genericReq = new Request('https://forms.example.com/api/contact', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.9',
    },
    body: JSON.stringify({ email: 'a@example.com', message: 'Hi' }),
  });
  const genericRes = await worker.fetch(genericReq, {
    EMAIL: email.binding,
    RATE_LIMITER: limiter.binding,
    FORM_RECIPIENTS: JSON.stringify({ default: 'owner@example.com' }),
  });
  assert.equal(genericRes.status, 429);
  const genericBody = await genericRes.json();
  assert.equal(genericBody.success, false);
  assert.equal(email.sent.length, 0);
  assert.equal(limiter.calls[0].key, 'generic:203.0.113.9');
});

test('honeypot website field silently drops submissions without calling EMAIL.send', async () => {
  const email = createEmailMock();
  const genericRes = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bot@example.com', message: 'spam', website: 'https://spam.example' }),
    }),
    genericEnv(email, { FORM_RECIPIENTS: JSON.stringify({ default: 'owner@example.com' }) }),
  );
  assert.equal(genericRes.status, 200);
  assert.equal((await genericRes.json()).success, true);
  assert.equal(email.sent.length, 0);
});

test('/api/contact handles JSON, multipart with attachments, unknown recipient rejection, redirect, and send failure', async () => {
  const email = createEmailMock();
  const images = createImagesMock({
    infoBySize: () => ({ width: 1200, height: 800, format: 'image/jpeg' }),
    outputSizeForAttempt: () => 50_000,
  });
  const env = {
    EMAIL: email.binding,
    IMAGES: images.binding,
    FROM_EMAIL: 'noreply@ewcms.org',
    FORM_RECIPIENTS: JSON.stringify({
      default: 'default@example.com',
      sales: 'sales@example.com',
    }),
  };

  const jsonRes = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        form: 'sales',
        name: 'Alice',
        email: 'alice@example.com',
        message: 'Hello there',
        to: 'attacker@evil.example',
      }),
    }),
    env,
  );
  assert.equal(jsonRes.status, 200);
  assert.deepEqual(await jsonRes.json(), { success: true, message: 'Message sent.' });
  assert.equal(email.sent.length, 1);
  assert.equal(email.sent[0].to, 'sales@example.com');
  assert.equal(email.sent[0].replyTo, 'alice@example.com');

  const form = new FormData();
  form.set('name', 'Bob');
  form.set('email', 'bob@example.com');
  form.set('message', 'With file');
  form.set('redirect', '/thanks');
  form.append('attachments', makeFile('notes.pdf', 128, 'application/pdf'));
  const multipartRes = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      body: form,
    }),
    env,
  );
  assert.equal(multipartRes.status, 302);
  assert.equal(multipartRes.headers.get('Location'), '/thanks');
  assert.equal(email.sent.length, 2);
  assert.equal(email.sent[1].attachments.length, 1);
  assert.equal(email.sent[1].attachments[0].filename, 'notes.pdf');
  assert.equal(email.sent[1].attachments[0].type, 'application/pdf');

  const unknownRes = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        form: 'nonexistent',
        email: 'alice@example.com',
        message: 'Hello',
      }),
    }),
    env,
  );
  assert.equal(unknownRes.status, 400);
  assert.equal((await unknownRes.json()).success, false);

  const failingEmail = createEmailMock({ shouldFail: true });
  const failRes = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alice@example.com', message: 'Hello' }),
    }),
    { ...env, EMAIL: failingEmail.binding },
  );
  assert.equal(failRes.status, 500);
  assert.equal((await failRes.json()).success, false);
});

test('generic worker rejects more than 30 fields, values over 5,000 characters, and submissions faster than 3s', async () => {
  const email = createEmailMock();
  const env = genericEnv(email);

  const tooMany = { email: 'ann@example.com', message: 'Hello' };
  for (let i = 0; i < 30; i++) tooMany[`extra${i}`] = `v${i}`;
  const manyRes = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(tooMany),
    }),
    env,
  );
  assert.equal(manyRes.status, 400);
  assert.equal(email.sent.length, 0);

  const longRes = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ann@example.com', message: 'x'.repeat(5001) }),
    }),
    env,
  );
  assert.equal(longRes.status, 400);
  assert.equal(email.sent.length, 0);

  const fastRes = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'ann@example.com',
        message: 'Hello',
        _t: String(Date.now() - 1000),
      }),
    }),
    env,
  );
  assert.equal(fastRes.status, 200);
  assert.equal((await fastRes.json()).success, true);
  assert.equal(email.sent.length, 0);

  const slowRes = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'ann@example.com',
        message: 'Hello',
        _t: String(Date.now() - 10_000),
      }),
    }),
    env,
  );
  assert.equal(slowRes.status, 200);
  assert.equal(email.sent.length, 1);
});

test('generic worker rejects invalid Turnstile tokens when the secret is configured', async () => {
  const email = createEmailMock();
  const saved = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('turnstile'))
      return Response.json({ success: init.body.get('response') === 'good' });
    return saved(url, init);
  };
  try {
    const env = genericEnv(email, { TURNSTILE_SECRET_KEY: 'secret' });
    const bad = await worker.fetch(
      new Request('https://forms.example.com/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'ann@example.com',
          message: 'Hello',
          'cf-turnstile-response': 'bad',
        }),
      }),
      env,
    );
    assert.equal(bad.status, 400);
    assert.equal(email.sent.length, 0);

    const good = await worker.fetch(
      new Request('https://forms.example.com/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'ann@example.com',
          message: 'Hello',
          'cf-turnstile-response': 'good',
        }),
      }),
      env,
    );
    assert.equal(good.status, 200);
    assert.equal(email.sent.length, 1);
  } finally {
    globalThis.fetch = saved;
  }
});

test('generic worker rejects open redirects and allows only safe same-origin paths', async () => {
  const email = createEmailMock();
  const env = genericEnv(email);
  const post = (redirect) => {
    const form = new FormData();
    form.set('email', 'ann@example.com');
    form.set('message', 'Hello');
    form.set('redirect', redirect);
    return worker.fetch(
      new Request('https://forms.example.com/api/contact', {
        method: 'POST',
        body: form,
      }),
      env,
    );
  };

  for (const bad of [
    'https://evil.example/',
    '//evil.example/',
    '/\\evil.example',
    '/\t/evil.example',
    '/x\n/y',
    '/x\u0000',
  ]) {
    const res = await post(bad);
    assert.equal(res.status, 200, JSON.stringify(bad));
    assert.equal(res.headers.get('Location'), null, JSON.stringify(bad));
  }

  const ok = await post('/thanks');
  assert.equal(ok.status, 302);
  assert.equal(ok.headers.get('Location'), '/thanks');
});

test('generic /api/contact image pipeline skips small images, retries oversized outputs, keeps non-smaller unresized originals, and enforces 12 MB budget', async () => {
  const email = createEmailMock();
  const smallSize = 500_000;
  const largeSize = 3_000_000;
  const pdfSize = 100_000;

  const images = createImagesMock({
    infoBySize(size) {
      if (size === smallSize) return { width: 2000, height: 1500, format: 'image/png' };
      return { width: 4000, height: 3000, format: 'image/png' };
    },
    outputSizeForAttempt({ transform, output }) {
      if (transform.width === 2560 && output.quality === 88) return 2_900_000;
      if (transform.width === 2560 && output.quality === 84) return 2_700_000;
      if (transform.width === 2560 && output.quality === 80) return 2_600_000;
      if (transform.width === 2176 && output.quality === 84) return 2_200_000;
      return 1_800_000;
    },
  });

  const form = new FormData();
  form.set('email', 'piet@example.com');
  form.set('message', 'Fotos bijgevoegd');
  form.append('attachments', makeFile('small photo.png', smallSize, 'image/png'));
  form.append('attachments', makeFile('huge carpet.png', largeSize, 'image/png'));
  form.append('attachments', makeFile('brochure.pdf', pdfSize, 'application/pdf'));

  const res = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: form,
    }),
    genericEnv(email, { IMAGES: images.binding }),
  );
  assert.equal(res.status, 200);
  assert.equal(email.sent.length, 1);
  assert.equal(email.sent[0].attachments.length, 3);

  assert.equal(email.sent[0].attachments[0].filename, 'small_photo.png');
  assert.equal(email.sent[0].attachments[0].type, 'image/png');

  assert.equal(email.sent[0].attachments[1].filename, 'huge_carpet.jpg');
  assert.equal(email.sent[0].attachments[1].type, 'image/jpeg');
  assert.deepEqual(
    images.transformCalls.map((c) => [c.transform.width, c.output.quality]),
    [
      [2560, 88],
      [2560, 84],
      [2560, 80],
      [2176, 84],
    ],
  );

  assert.equal(email.sent[0].attachments[2].filename, 'brochure.pdf');
  assert.equal(email.sent[0].attachments[2].type, 'application/pdf');

  const budgetEmail = createEmailMock();
  const budgetImages = createImagesMock({
    infoBySize: () => ({ width: 1000, height: 1000, format: 'image/jpeg' }),
    outputSizeForAttempt: () => 500_000,
  });
  const budgetForm = new FormData();
  budgetForm.set('email', 'budget@example.com');
  budgetForm.set('message', 'Large batch');
  const sevenMb = 7 * 1024 * 1024;
  const sixMb = 6 * 1024 * 1024;
  const oneMb = 1 * 1024 * 1024;
  assert.ok(sevenMb + sixMb > MAX_TOTAL_ATTACHMENT_BYTES);
  assert.ok(sevenMb + oneMb <= MAX_TOTAL_ATTACHMENT_BYTES);
  budgetForm.append('attachments', makeFile('first.pdf', sevenMb, 'application/pdf'));
  budgetForm.append('attachments', makeFile('skipped.pdf', sixMb, 'application/pdf'));
  budgetForm.append('attachments', makeFile('fits.pdf', oneMb, 'application/pdf'));

  const budgetRes = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: budgetForm,
    }),
    genericEnv(budgetEmail, { IMAGES: budgetImages.binding }),
  );
  assert.equal(budgetRes.status, 200);
  assert.deepEqual(
    budgetEmail.sent[0].attachments.map((a) => a.filename),
    ['first.pdf', 'fits.pdf'],
  );
});

test('image pipeline keeps unresized original when output is not smaller and falls back to 1792px when 2176px stays over 2.5 MB', async () => {
  const email = createEmailMock();
  const unresizedSize = 1_800_000;
  const hugeSize = 3_200_000;

  const images = createImagesMock({
    infoBySize(size) {
      if (size === unresizedSize) return { width: 2000, height: 1500, format: 'image/png' };
      return { width: 5000, height: 4000, format: 'image/png' };
    },
    outputSizeForAttempt({ inputSize, transform }) {
      if (inputSize === unresizedSize) return 1_900_000;
      if (transform.width === 1792) return 2_100_000;
      return 2_700_000;
    },
  });

  const form = new FormData();
  form.set('email', 'kees@example.com');
  form.set('message', 'Test');
  form.append('attachments', makeFile('already-tight.png', unresizedSize, 'image/png'));
  form.append('attachments', makeFile('ultra-huge.png', hugeSize, 'image/png'));

  const res = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: form,
    }),
    genericEnv(email, { IMAGES: images.binding }),
  );
  assert.equal(res.status, 200);
  assert.equal(email.sent.length, 1);
  assert.equal(email.sent[0].attachments[0].filename, 'already-tight.png');
  assert.equal(email.sent[0].attachments[0].type, 'image/png');
  assert.equal(email.sent[0].attachments[1].filename, 'ultra-huge.jpg');
  assert.equal(email.sent[0].attachments[1].type, 'image/jpeg');

  const hugeAttempts = images.transformCalls
    .filter((c) => c.inputSize === hugeSize)
    .map((c) => [c.transform.width, c.output.quality]);
  assert.deepEqual(hugeAttempts, [
    [2560, 88],
    [2560, 84],
    [2560, 80],
    [2176, 84],
    [1792, 84],
  ]);
});

test('generic /api/contact keeps every checked value of a checkbox-group, each on its own line', async () => {
  const email = createEmailMock();
  const form = new FormData();
  form.append('email', 'ann@example.com');
  form.append('paradontologie', 'Parodontale behandeling');
  form.append('paradontologie', 'Recessiebedekking');

  const res = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: form,
    }),
    genericEnv(email),
  );
  assert.equal(res.status, 200);
  assert.equal(email.sent.length, 1);
  assert.match(
    email.sent[0].text,
    /paradontologie:\nParodontale behandeling\nRecessiebedekking/,
  );
  assert.match(
    email.sent[0].html,
    /<strong>paradontologie:<\/strong><br>Parodontale behandeling<br>Recessiebedekking/,
  );

  const params = new URLSearchParams();
  params.append('email', 'ann@example.com');
  params.append('paradontologie', 'Parodontale behandeling');
  params.append('paradontologie', 'Recessiebedekking');

  const urlencodedRes = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: params.toString(),
    }),
    genericEnv(email),
  );
  assert.equal(urlencodedRes.status, 200);
  assert.equal(email.sent.length, 2);
  assert.match(
    email.sent[1].text,
    /paradontologie:\nParodontale behandeling\nRecessiebedekking/,
  );
});

test('generic /api/contact attaches xray.pdf from a multipart submission', async () => {
  const email = createEmailMock();
  const form = new FormData();
  form.set('email', 'ann@example.com');
  form.set('message', 'Please review');
  form.append('attachments', makeFile('xray.pdf', 1024, 'application/pdf'));

  const res = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: form,
    }),
    genericEnv(email),
  );
  assert.equal(res.status, 200);
  assert.equal(email.sent.length, 1);
  assert.equal(email.sent[0].attachments.length, 1);
  assert.equal(email.sent[0].attachments[0].filename, 'xray.pdf');
  assert.equal(email.sent[0].attachments[0].type, 'application/pdf');
});

test('generic /api/contact resizes a 15 MB image to 2 MB before checking the 12 MB total budget', async () => {
  const email = createEmailMock();
  const fifteenMb = 15 * 1024 * 1024;
  const twoMb = 2 * 1024 * 1024;
  const images = createImagesMock({
    infoBySize: () => ({ width: 5000, height: 4000, format: 'image/png' }),
    outputSizeForAttempt: () => twoMb,
  });

  const form = new FormData();
  form.set('email', 'ann@example.com');
  form.set('message', 'Large image');
  form.append('attachments', makeFile('photo.png', fifteenMb, 'image/png'));

  const res = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: form,
    }),
    genericEnv(email, { IMAGES: images.binding }),
  );
  assert.equal(res.status, 200);
  assert.equal(email.sent.length, 1);
  assert.equal(email.sent[0].attachments.length, 1);
  assert.equal(email.sent[0].attachments[0].filename, 'photo.jpg');
  assert.equal(email.sent[0].attachments[0].type, 'image/jpeg');
  assert.equal(Buffer.from(email.sent[0].attachments[0].content, 'base64').byteLength, twoMb);
});
