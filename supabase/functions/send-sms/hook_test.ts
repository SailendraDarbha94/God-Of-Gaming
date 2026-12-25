import assert from 'node:assert/strict';

import { accepted, receive, refused } from './hook.ts';

const NOW_MS = Date.UTC(2026, 11, 25, 12, 0, 0);
const NOW_S = NOW_MS / 1000;
const ID = '00000000-0000-4000-8000-000000000001';
/** Built when the tests run, so the tree holds nothing shaped like a secret. */
const SECRET = newSecret();

/** What Supabase Auth 2.196.0 sent on 25 December 2026 for a change of number, cut to what matters. */
const PAYLOAD = {
  metadata: { name: 'send-sms' },
  user: { phone: '919999900004', new_phone: '919999900030' },
  sms: { otp: '163481', phone: '919999900030' },
};

function newSecret(): string {
  return `v1,whsec_${toBase64(crypto.getRandomValues(new Uint8Array(32)))}`;
}

function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

async function sign(
  body: string,
  { secret = SECRET, id = ID, timestamp = NOW_S } = {},
): Promise<string> {
  const raw = Uint8Array.from(atob(secret.slice('v1,whsec_'.length)), (c) => c.charCodeAt(0));
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('raw', raw, algorithm, false, ['sign']);
  const signed = new TextEncoder().encode(`${id}.${timestamp}.${body}`);
  return `v1,${toBase64(new Uint8Array(await crypto.subtle.sign('HMAC', key, signed)))}`;
}

function request(body: string, headers: Record<string, string>): Request {
  return new Request('https://example.com/send-sms', { method: 'POST', body, headers });
}

async function signedRequest(payload: unknown, timestamp = NOW_S): Promise<Request> {
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return request(body, {
    'webhook-id': ID,
    'webhook-timestamp': String(timestamp),
    'webhook-signature': await sign(body, { timestamp }),
  });
}

function receiveNow(incoming: Request) {
  return receive(incoming, { secret: SECRET, nowMs: NOW_MS });
}

async function assertRefused(incoming: Request, status: number) {
  const received = await receiveNow(incoming);
  assert.equal(received.ok, false);
  assert.equal(received.ok ? null : received.status, status);
}

Deno.test(
  'reads the code and the number it is for, which is not always the account number',
  async () => {
    assert.deepEqual(await receiveNow(await signedRequest(PAYLOAD)), {
      ok: true,
      sms: { phone: '919999900030', code: '163481' },
    });
  },
);

Deno.test('accepts one right signature among several, as while a secret is replaced', async () => {
  const body = JSON.stringify(PAYLOAD);
  const other = await sign(body, { secret: newSecret() });
  const incoming = request(body, {
    'webhook-id': ID,
    'webhook-timestamp': String(NOW_S),
    'webhook-signature': `${other} v1a,ignored ${await sign(body)}`,
  });
  assert.equal((await receiveNow(incoming)).ok, true);
});

Deno.test('refuses a request that Supabase Auth did not sign', async (t) => {
  const body = JSON.stringify(PAYLOAD);
  const right = {
    'webhook-id': ID,
    'webhook-timestamp': String(NOW_S),
    'webhook-signature': await sign(body),
  };
  assert.equal((await receiveNow(request(body, right))).ok, true);

  const cases: Record<string, Request> = {
    'another body': request(body.replace('163481', '000000'), right),
    'another id': request(body, { ...right, 'webhook-id': 'other' }),
    'another time': request(body, { ...right, 'webhook-timestamp': String(NOW_S - 1) }),
    'another secret': request(body, {
      ...right,
      'webhook-signature': await sign(body, { secret: newSecret() }),
    }),
    'no signature version': request(body, {
      ...right,
      'webhook-signature': right['webhook-signature'].slice('v1,'.length),
    }),
    'a signature that is not base64': request(body, { ...right, 'webhook-signature': 'v1,%%%' }),
    'an empty signature': request(body, { ...right, 'webhook-signature': 'v1,' }),
    'a time that is not a number': request(body, { ...right, 'webhook-timestamp': 'now' }),
    'no headers': request(body, {}),
  };
  for (const [name, incoming] of Object.entries(cases)) {
    await t.step(name, () => assertRefused(incoming, 401));
  }
});

Deno.test('refuses a signed request more than five minutes old or early', async () => {
  for (const timestamp of [NOW_S - 300, NOW_S + 300]) {
    assert.equal((await receiveNow(await signedRequest(PAYLOAD, timestamp))).ok, true);
  }
  await assertRefused(await signedRequest(PAYLOAD, NOW_S - 301), 401);
  await assertRefused(await signedRequest(PAYLOAD, NOW_S + 301), 401);
});

Deno.test('refuses a signed payload without a usable number and code', async (t) => {
  const { user, sms } = PAYLOAD;
  const cases: Record<string, unknown> = {
    'not JSON': 'otp=163481',
    null: null,
    'no sms': { user },
    // Never the account's own number instead: it can be the old one.
    'no sms.phone': { user, sms: { otp: sms.otp } },
    'a number with a plus': { user, sms: { ...sms, phone: '+919999900030' } },
    'no code': { user, sms: { phone: sms.phone } },
    'a code that is not digits': { user, sms: { ...sms, otp: '16348a' } },
    'a code as a number': { user, sms: { ...sms, otp: 163481 } },
  };
  for (const [name, payload] of Object.entries(cases)) {
    await t.step(name, async () => assertRefused(await signedRequest(payload), 400));
  }
});

Deno.test('refuses another method, and a payload over 20 KB', async () => {
  await assertRefused(new Request('https://example.com/send-sms'), 405);
  await assertRefused(await signedRequest({ ...PAYLOAD, padding: 'x'.repeat(20 * 1024) }), 413);
  // Refused on the announced size, before the body is read.
  await assertRefused(request('{}', { 'content-length': String(20 * 1024 + 1) }), 413);
});

Deno.test('says why without repeating anything from the payload', async () => {
  const received = await receiveNow(
    await signedRequest({ sms: { phone: '919999900030', otp: 'secret-163481' } }),
  );
  assert.equal(received.ok, false);
  assert.doesNotMatch(JSON.stringify(received), /9999900030|163481/);
});

Deno.test('throws on a hook secret that is not one, instead of blaming the signature', async () => {
  for (const secret of ['whsec_abc', 'v1,whsec_', 'v1,whsec_%%%']) {
    const incoming = await signedRequest(PAYLOAD);
    await assert.rejects(receive(incoming, { secret, nowMs: NOW_MS }), /hook secret/);
  }
});

Deno.test('answers with a JSON object either way, which Supabase Auth requires', async () => {
  const yes = accepted();
  assert.equal(yes.status, 200);
  assert.equal(yes.headers.get('content-type'), 'application/json');
  assert.deepEqual(await yes.json(), {});

  const no = refused(401, 'No');
  assert.equal(no.status, 401);
  assert.equal(no.headers.get('content-type'), 'application/json');
  assert.deepEqual(await no.json(), { error: { http_code: 401, message: 'No' } });
});
