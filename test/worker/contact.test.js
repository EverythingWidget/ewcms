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

test('CORS preflight returns 204 for all routes and respects configured origins on generic route', async () => {
  const legacyReq = new Request('https://forms.example.com/mantle/contact.php', {
    method: 'OPTIONS',
    headers: { Origin: 'https://www.mantleofpraise.nl' },
  });
  const legacyRes = await worker.fetch(legacyReq, {});
  assert.equal(legacyRes.status, 204);
  assert.equal(legacyRes.headers.get('Access-Control-Allow-Origin'), '*');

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

  const mantleReq = new Request('https://forms.example.com/mantle/contact.php', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.9',
    },
    body: JSON.stringify({}),
  });
  const mantleRes = await worker.fetch(mantleReq, {
    EMAIL: email.binding,
    RATE_LIMITER: limiter.binding,
  });
  assert.equal(mantleRes.status, 429);
  const mantleBody = await mantleRes.json();
  assert.equal(mantleBody.statusCode, 429);
  assert.equal(mantleBody.body.success, false);
});

test('honeypot website field silently drops submissions across all routes without calling EMAIL.send', async () => {
  const email = createEmailMock();
  const env = {
    EMAIL: email.binding,
    FORM_RECIPIENTS: JSON.stringify({ default: 'owner@example.com' }),
  };

  const genericRes = await worker.fetch(
    new Request('https://forms.example.com/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bot@example.com', message: 'spam', website: 'https://spam.example' }),
    }),
    env,
  );
  assert.equal(genericRes.status, 200);
  assert.equal((await genericRes.json()).success, true);

  const tapijtForm = new FormData();
  tapijtForm.set('name', 'Bot');
  tapijtForm.set('email', 'bot@example.com');
  tapijtForm.set('message', 'spam');
  tapijtForm.set('website', 'filled');
  const tapijtRes = await worker.fetch(
    new Request('https://forms.example.com/tapijtkunst/contact.php', {
      method: 'POST',
      body: tapijtForm,
    }),
    env,
  );
  assert.equal(tapijtRes.status, 302);
  assert.equal(tapijtRes.headers.get('Location'), 'https://www.tapijtkunst.nl/bedankt');

  const mantleRes = await worker.fetch(
    new Request('https://forms.example.com/mantle/contact.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ website: 'http://spam.invalid' }),
    }),
    env,
  );
  assert.equal(mantleRes.status, 200);
  const mantleBody = await mantleRes.json();
  assert.equal(mantleBody.statusCode, 200);
  assert.equal(mantleBody.body.success, true);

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

test('/tapijtkunst/contact.php validates fields, checks allowlist, supports debug override, and renders exact HTML', async () => {
  const email = createEmailMock();
  const env = {
    EMAIL: email.binding,
    FROM_EMAIL: 'noreply@ewcms.org',
  };

  const invalidForm = new FormData();
  invalidForm.set('name', 'Jan');
  invalidForm.set('email', 'not-an-email');
  invalidForm.set('message', 'Hallo');
  const invalidRes = await worker.fetch(
    new Request('https://forms.example.com/tapijtkunst/contact.php', {
      method: 'POST',
      headers: { Referer: 'https://www.tapijtkunst.nl/offerte' },
      body: invalidForm,
    }),
    env,
  );
  assert.equal(invalidRes.status, 302);
  const invalidLocation = new URL(invalidRes.headers.get('Location'));
  assert.equal(invalidLocation.origin + invalidLocation.pathname, 'https://www.tapijtkunst.nl/offerte');
  assert.ok(invalidLocation.searchParams.get('form_error'));

  const badDestForm = new FormData();
  badDestForm.set('name', 'Jan');
  badDestForm.set('email', 'jan@example.com');
  badDestForm.set('message', 'Hallo');
  badDestForm.set('FORM_DESTINATION', 'evil@attacker.example');
  const badDestRes = await worker.fetch(
    new Request('https://forms.example.com/tapijtkunst/contact.php', {
      method: 'POST',
      body: badDestForm,
    }),
    env,
  );
  assert.equal(badDestRes.status, 302);
  const badDestLocation = new URL(badDestRes.headers.get('Location'));
  assert.equal(badDestLocation.origin, 'https://www.tapijtkunst.nl');
  assert.ok(badDestLocation.searchParams.get('form_error'));
  assert.equal(email.sent.length, 0);

  const validForm = new FormData();
  validForm.set('name', 'Jan de Vries');
  validForm.set('email', 'jan@example.com');
  validForm.set('phone', '06-12345678');
  validForm.set('message', 'Graag een offerte\nvoor twee tapijten.');
  validForm.set('carpets[0][width]', '200');
  validForm.set('carpets[0][length]', '300');
  validForm.set('carpets[1][width]', '150');
  validForm.set('carpets[1][length]', '250');
  validForm.set('FORM_DESTINATION', 'eeliya.rasta@gmail.com');

  const validRes = await worker.fetch(
    new Request('https://forms.example.com/tapijtkunst/contact.php', {
      method: 'POST',
      body: validForm,
    }),
    env,
  );
  assert.equal(validRes.status, 302);
  assert.equal(validRes.headers.get('Location'), 'https://www.tapijtkunst.nl/bedankt');
  assert.equal(email.sent.length, 1);
  assert.equal(email.sent[0].to, 'eeliya.rasta@gmail.com');
  assert.equal(email.sent[0].from, 'noreply@ewcms.org');
  assert.equal(email.sent[0].replyTo, 'jan@example.com');
  assert.equal(email.sent[0].subject, 'Offerte Aanvraag - Jan de Vries');
  assert.ok(email.sent[0].html.includes('<h1>Offerte Aanvraag</h1>'));
  assert.ok(email.sent[0].html.includes('<strong>Naam:</strong> Jan de Vries'));
  assert.ok(email.sent[0].html.includes('<strong>E-mail:</strong> jan@example.com'));
  assert.ok(email.sent[0].html.includes('<strong>Telefoonnummer:</strong> 06-12345678'));
  assert.ok(email.sent[0].html.includes('<h2>Tapijten</h2>'));
  assert.ok(email.sent[0].html.includes('Breedte: 200 × Lengte: 300'));
  assert.ok(email.sent[0].html.includes('Breedte: 150 × Lengte: 250'));

  const debugForm = new FormData();
  debugForm.set('name', 'Test User');
  debugForm.set('email', 'test@example.com');
  debugForm.set('message', 'Debug run');
  debugForm.set('debug', '1');
  debugForm.set('FORM_DESTINATION', 'info@tapijtkunst.nl');
  const debugRes = await worker.fetch(
    new Request('https://forms.example.com/tapijtkunst/contact.php', {
      method: 'POST',
      body: debugForm,
    }),
    env,
  );
  assert.equal(debugRes.status, 302);
  assert.equal(
    debugRes.headers.get('Location'),
    'https://www.ewcms.org/tapijtkunst/test-offerte.html?form_ok=1',
  );
  assert.equal(email.sent.length, 2);
  assert.equal(email.sent[1].to, 'info@positron-sci-tech.com');
  assert.equal(email.sent[1].subject, '[DEBUG] Offerte Aanvraag - Test User');
});

test('/tapijtkunst/contact.php image pipeline skips small images, retries oversized outputs, keeps non-smaller unresized originals, and enforces 12 MB budget', async () => {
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
  form.set('name', 'Piet');
  form.set('email', 'piet@example.com');
  form.set('message', 'Fotos bijgevoegd');
  form.append('attachments[]', makeFile('small photo.png', smallSize, 'image/png'));
  form.append('attachments[]', makeFile('huge carpet.png', largeSize, 'image/png'));
  form.append('attachments[]', makeFile('brochure.pdf', pdfSize, 'application/pdf'));

  const res = await worker.fetch(
    new Request('https://forms.example.com/tapijtkunst/contact.php', {
      method: 'POST',
      body: form,
    }),
    { EMAIL: email.binding, IMAGES: images.binding },
  );
  assert.equal(res.status, 302);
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
  budgetForm.set('name', 'Budget');
  budgetForm.set('email', 'budget@example.com');
  budgetForm.set('message', 'Large batch');
  const sevenMb = 7 * 1024 * 1024;
  const sixMb = 6 * 1024 * 1024;
  const oneMb = 1 * 1024 * 1024;
  assert.ok(sevenMb + sixMb > MAX_TOTAL_ATTACHMENT_BYTES);
  assert.ok(sevenMb + oneMb <= MAX_TOTAL_ATTACHMENT_BYTES);
  budgetForm.append('attachments[]', makeFile('first.pdf', sevenMb, 'application/pdf'));
  budgetForm.append('attachments[]', makeFile('skipped.pdf', sixMb, 'application/pdf'));
  budgetForm.append('attachments[]', makeFile('fits.pdf', oneMb, 'application/pdf'));

  const budgetRes = await worker.fetch(
    new Request('https://forms.example.com/tapijtkunst/contact.php', {
      method: 'POST',
      body: budgetForm,
    }),
    { EMAIL: budgetEmail.binding, IMAGES: budgetImages.binding },
  );
  assert.equal(budgetRes.status, 302);
  assert.deepEqual(
    budgetEmail.sent[0].attachments.map((a) => a.filename),
    ['first.pdf', 'fits.pdf'],
  );
});

test('/mantle/contact.php validates JSON fields, renders exact HTML, and returns { statusCode, body } envelope', async () => {
  const email = createEmailMock();
  const env = { EMAIL: email.binding, FROM_EMAIL: 'noreply@ewcms.org' };

  const validPayload = {
    firstName: 'Sarah',
    lastName: 'Jansen',
    email: 'sarah@example.com',
    phone: '+31 6 1234-5678',
    city: 'Amsterdam',
    church: 'Grace Church',
    pastor: 'Pastor Mark',
    gifts: 'Worship, Hospitality',
    agreeTerms: true,
    agreePrivacy: true,
  };

  const okRes = await worker.fetch(
    new Request('https://forms.example.com/mantle/contact.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    }),
    env,
  );
  assert.equal(okRes.status, 200);
  const okBody = await okRes.json();
  assert.equal(okBody.statusCode, 200);
  assert.equal(okBody.body.success, true);
  assert.equal(email.sent.length, 1);
  assert.equal(email.sent[0].to, 'info@mantleofpraise.nl');
  assert.equal(email.sent[0].from, 'noreply@ewcms.org');
  assert.equal(email.sent[0].replyTo, 'sarah@example.com');
  assert.equal(email.sent[0].subject, 'Join Us - Sarah Jansen');
  assert.ok(email.sent[0].html.includes('<h1>Join Us Form Submission</h1>'));
  assert.ok(email.sent[0].html.includes('<strong>Naam:</strong> Sarah Jansen'));
  assert.ok(email.sent[0].html.includes('<strong>E-Mail:</strong> sarah@example.com'));
  assert.ok(email.sent[0].html.includes('<strong>Telefoonnummer:</strong> +31 6 1234-5678'));
  assert.ok(email.sent[0].html.includes('<strong>Stad:</strong> Amsterdam'));
  assert.ok(email.sent[0].html.includes('<strong>Kerk:</strong> Grace Church'));
  assert.ok(email.sent[0].html.includes('<strong>Pastor:</strong> Pastor Mark'));
  assert.ok(email.sent[0].html.includes('<strong>Gaven:</strong> Worship, Hospitality'));
  assert.ok(email.sent[0].html.includes('<strong>Algemene Voorwaarden:</strong> Ja'));
  assert.ok(email.sent[0].html.includes('<strong>Privacybeleid:</strong> Ja'));

  const badPhoneRes = await worker.fetch(
    new Request('https://forms.example.com/mantle/contact.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...validPayload, phone: 'abc' }),
    }),
    env,
  );
  assert.equal(badPhoneRes.status, 400);
  const badPhoneBody = await badPhoneRes.json();
  assert.equal(badPhoneBody.statusCode, 400);
  assert.equal(badPhoneBody.body.success, false);

  const badBoolRes = await worker.fetch(
    new Request('https://forms.example.com/mantle/contact.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...validPayload, agreeTerms: 'true' }),
    }),
    env,
  );
  assert.equal(badBoolRes.status, 400);
  const badBoolBody = await badBoolRes.json();
  assert.equal(badBoolBody.statusCode, 400);
  assert.equal(badBoolBody.body.success, false);

  const failEmail = createEmailMock({ returnError: true });
  const failRes = await worker.fetch(
    new Request('https://forms.example.com/mantle/contact.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    }),
    { ...env, EMAIL: failEmail.binding },
  );
  assert.equal(failRes.status, 500);
  const failBody = await failRes.json();
  assert.equal(failBody.statusCode, 500);
  assert.equal(failBody.body.success, false);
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
  form.set('name', 'Kees');
  form.set('email', 'kees@example.com');
  form.set('message', 'Test');
  form.append('attachments[]', makeFile('already-tight.png', unresizedSize, 'image/png'));
  form.append('attachments[]', makeFile('ultra-huge.png', hugeSize, 'image/png'));

  const res = await worker.fetch(
    new Request('https://forms.example.com/tapijtkunst/contact.php', {
      method: 'POST',
      body: form,
    }),
    { EMAIL: email.binding, IMAGES: images.binding },
  );
  assert.equal(res.status, 302);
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
    {
      EMAIL: email.binding,
      CONTACT_TO: 'info@example.com',
      FROM_EMAIL: 'noreply@example.com',
    },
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
    {
      EMAIL: email.binding,
      CONTACT_TO: 'info@example.com',
      FROM_EMAIL: 'noreply@example.com',
    },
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
    {
      EMAIL: email.binding,
      CONTACT_TO: 'info@example.com',
      FROM_EMAIL: 'noreply@example.com',
    },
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
    {
      EMAIL: email.binding,
      IMAGES: images.binding,
      CONTACT_TO: 'info@example.com',
      FROM_EMAIL: 'noreply@example.com',
    },
  );
  assert.equal(res.status, 200);
  assert.equal(email.sent.length, 1);
  assert.equal(email.sent[0].attachments.length, 1);
  assert.equal(email.sent[0].attachments[0].filename, 'photo.jpg');
  assert.equal(email.sent[0].attachments[0].type, 'image/jpeg');
  assert.equal(Buffer.from(email.sent[0].attachments[0].content, 'base64').byteLength, twoMb);
});
