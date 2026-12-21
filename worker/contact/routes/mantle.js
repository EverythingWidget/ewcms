import {
  escapeHtml,
  isHoneypotTriggered,
  isValidEmail,
  jsonResponse,
  oneLine,
  parseRequestBody,
  sendEmail,
} from '../index.js';

const PHONE_PATTERN = /^[\d\s\-+()]{7,20}$/;
const DEFAULT_MANTLE_RECIPIENT = 'info@mantleofpraise.nl';

function mantleResponse(statusCode, success, message, cors) {
  return jsonResponse(
    {
      statusCode,
      body: {
        success,
        message,
      },
    },
    statusCode,
    cors,
  );
}

function buildMantleEmail({
  firstName,
  lastName,
  email,
  phone,
  city,
  church,
  pastor,
  gifts,
  agreeTerms,
  agreePrivacy,
}) {
  const giftsText = Array.isArray(gifts) ? gifts.map((item) => String(item).trim()).filter(Boolean).join(', ') : String(gifts ?? '').trim();
  const termsLabel = agreeTerms ? 'Ja' : 'Nee';
  const privacyLabel = agreePrivacy ? 'Ja' : 'Nee';

  const html = [
    '<h1>Join Us Form Submission</h1>',
    `<p><strong>Naam:</strong> ${escapeHtml(firstName)} ${escapeHtml(lastName)}</p>`,
    `<p><strong>E-Mail:</strong> ${escapeHtml(email)}</p>`,
    `<p><strong>Telefoonnummer:</strong> ${escapeHtml(phone)}</p>`,
    `<p><strong>Stad:</strong> ${escapeHtml(city)}</p>`,
    `<p><strong>Kerk:</strong> ${escapeHtml(church)}</p>`,
    `<p><strong>Pastor:</strong> ${escapeHtml(pastor)}</p>`,
    `<p><strong>Gaven:</strong> ${escapeHtml(giftsText)}</p>`,
    `<p><strong>Algemene Voorwaarden:</strong> ${termsLabel}</p>`,
    `<p><strong>Privacybeleid:</strong> ${privacyLabel}</p>`,
  ].join('\n');

  const text = [
    'Join Us Form Submission',
    '',
    `Naam: ${firstName} ${lastName}`,
    `E-Mail: ${email}`,
    `Telefoonnummer: ${phone}`,
    `Stad: ${city}`,
    `Kerk: ${church}`,
    `Pastor: ${pastor}`,
    `Gaven: ${giftsText}`,
    `Algemene Voorwaarden: ${termsLabel}`,
    `Privacybeleid: ${privacyLabel}`,
  ].join('\n');

  return { html, text };
}

export async function handleMantleContact(request, env, cors) {
  const parsed = await parseRequestBody(request);
  if (!parsed.ok || parsed.kind !== 'json') {
    return mantleResponse(400, false, 'Invalid JSON body.', cors);
  }

  const fields = parsed.fields;

  if (isHoneypotTriggered(fields)) {
    return mantleResponse(200, true, 'Form submitted successfully.', cors);
  }

  const firstName = typeof fields.firstName === 'string' ? fields.firstName.trim() : '';
  const lastName = typeof fields.lastName === 'string' ? fields.lastName.trim() : '';
  const email = typeof fields.email === 'string' ? fields.email.trim() : '';
  const phone = typeof fields.phone === 'string' ? fields.phone.trim() : '';
  const city = typeof fields.city === 'string' ? fields.city.trim() : '';
  const church = typeof fields.church === 'string' ? fields.church.trim() : '';
  const pastor = typeof fields.pastor === 'string' ? fields.pastor.trim() : '';
  const agreeTerms = fields.agreeTerms;
  const agreePrivacy = fields.agreePrivacy;

  if (!firstName || !lastName || !city) {
    return mantleResponse(400, false, 'Required fields are missing.', cors);
  }
  if (!isValidEmail(email)) {
    return mantleResponse(400, false, 'Invalid email address.', cors);
  }
  if (!PHONE_PATTERN.test(phone)) {
    return mantleResponse(400, false, 'Invalid phone number.', cors);
  }
  if (typeof agreeTerms !== 'boolean' || !agreeTerms) {
    return mantleResponse(400, false, 'You must agree to the terms.', cors);
  }
  if (typeof agreePrivacy !== 'boolean' || !agreePrivacy) {
    return mantleResponse(400, false, 'You must agree to the privacy policy.', cors);
  }

  const { html, text } = buildMantleEmail({
    firstName,
    lastName,
    email,
    phone,
    city,
    church,
    pastor,
    gifts: fields.gifts,
    agreeTerms,
    agreePrivacy,
  });

  const sendResult = await sendEmail(env, {
    from: env.FROM_EMAIL || 'noreply@ewcms.org',
    replyTo: email,
    to: env.MANTLE_RECIPIENT || DEFAULT_MANTLE_RECIPIENT,
    subject: `Join Us - ${oneLine(firstName)} ${oneLine(lastName)}`,
    html,
    text,
  });

  if (!sendResult.ok) {
    return mantleResponse(500, false, 'Failed to send email.', cors);
  }

  return mantleResponse(200, true, 'Form submitted successfully.', cors);
}
