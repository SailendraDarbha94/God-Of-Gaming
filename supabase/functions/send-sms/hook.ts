/**
 * Supabase's Send SMS hook without its side effects: is this request really from Supabase Auth, which
 * code goes to which number, and what to answer (docs/spec/iteration-2/07-launch.md, "The Send SMS hook").
 * `index.ts` wires it to the runtime. Web standard APIs only, so there is nothing to install or update.
 */

/** A sign-in code and where it goes. Neither may ever be logged. */
export interface SmsCode {
  /** Digits with the country code and no `+`, as Supabase Auth stores numbers. */
  phone: string;
  code: string;
}

export type Received =
  | { ok: true; sms: SmsCode }
  /** `reason` is safe to log and to answer with: it holds nothing from the payload. */
  | { ok: false; status: number; reason: string };

export interface ReceiveOptions {
  /** As Supabase shows it: `v1,whsec_<base64>`. */
  secret: string;
  nowMs: number;
}

/** What Supabase Auth itself caps a hook payload at. */
const MAX_BODY_BYTES = 20 * 1024;
/** How old or early a signed request may be, against replays; the Standard Webhooks libraries' value. */
const TOLERANCE_SECONDS = 5 * 60;

const SECRET_PREFIX = 'v1,whsec_';
const PHONE = /^[1-9]\d{6,14}$/;
const CODE = /^\d{6,10}$/;

export async function receive(
  request: Request,
  { secret, nowMs }: ReceiveOptions,
): Promise<Received> {
  if (request.method !== 'POST') {
    return refusal(405, 'Only POST is accepted');
  }
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) {
    return refusal(413, 'The payload is too large');
  }
  const body = await request.text();
  if (new TextEncoder().encode(body).length > MAX_BODY_BYTES) {
    return refusal(413, 'The payload is too large');
  }
  if (!(await isSignedBy(secret, request.headers, body, nowMs))) {
    return refusal(401, 'The signature is missing, wrong or too old');
  }
  const sms = readSmsCode(body);
  return sms === null ? refusal(400, 'The payload has no number or no code') : { ok: true, sms };
}

/**
 * Tells Supabase Auth the code is on its way. The body has to be a JSON object with a JSON content type:
 * its documentation says an empty 200 is enough, but Auth 2.196.0 fails the sign-in on one.
 */
export function accepted(): Response {
  return json(200, {});
}

/** Anything but a 200 fails the sign-in step, which the apps report as a code that could not be sent. */
export function refused(status: number, reason: string): Response {
  return json(status, { error: { http_code: status, message: reason } });
}

function refusal(status: number, reason: string): Received {
  return { ok: false, status, reason };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/**
 * The Standard Webhooks check (https://www.standardwebhooks.com): HMAC-SHA256 over the id, the timestamp
 * and the raw body. The header lists several signatures while a secret is being replaced; one is enough.
 */
async function isSignedBy(
  secret: string,
  headers: Headers,
  body: string,
  nowMs: number,
): Promise<boolean> {
  const id = headers.get('webhook-id');
  const timestamp = headers.get('webhook-timestamp');
  const signatures = headers.get('webhook-signature');
  if (id === null || timestamp === null || signatures === null || !/^\d+$/.test(timestamp)) {
    return false;
  }
  if (Math.abs(nowMs / 1000 - Number(timestamp)) > TOLERANCE_SECONDS) {
    return false;
  }
  const key = await importSecret(secret);
  const signed = new TextEncoder().encode(`${id}.${timestamp}.${body}`);
  for (const entry of signatures.split(' ')) {
    const signature = entry.startsWith('v1,') ? decodeBase64(entry.slice('v1,'.length)) : null;
    // `verify` compares in constant time.
    if (signature !== null && (await crypto.subtle.verify('HMAC', key, signature, signed))) {
      return true;
    }
  }
  return false;
}

/** Throws on a secret that is not one: a wrong setting must not read as a wrong signature. */
function importSecret(secret: string): Promise<CryptoKey> {
  const bytes = secret.startsWith(SECRET_PREFIX)
    ? decodeBase64(secret.slice(SECRET_PREFIX.length))
    : null;
  if (bytes === null || bytes.length === 0) {
    throw new Error('The hook secret must read v1,whsec_<base64>');
  }
  return crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'verify',
  ]);
}

function decodeBase64(text: string) {
  try {
    return Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

/**
 * The number is `sms.phone` and nothing else. When someone changes their number, `user.phone` is still
 * the old one, and a code for the new number sent there would prove a number its holder never saw.
 */
function readSmsCode(body: string): SmsCode | null {
  const sms = field(parseJson(body), 'sms');
  const phone = field(sms, 'phone');
  const code = field(sms, 'otp');
  return typeof phone === 'string' &&
    PHONE.test(phone) &&
    typeof code === 'string' &&
    CODE.test(code)
    ? { phone, code }
    : null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function field(value: unknown, name: string): unknown {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)[name]
    : undefined;
}
