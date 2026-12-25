import { accepted, receive, refused } from './hook.ts';

/**
 * Supabase Auth calls this for every sign-in code (ADR 0003). No SMS vendor is connected yet, so it sends
 * nothing: only the private test numbers set in a project's dashboard can sign in, and Auth answers those
 * by itself. Step L2 of docs/spec/iteration-2/07-launch.md adds the vendor where the comment says.
 */
Deno.serve(async (request) => {
  const secret = Deno.env.get('SEND_SMS_HOOK_SECRET');
  if (secret === undefined || secret === '') {
    console.error('SEND_SMS_HOOK_SECRET is not set');
    return refused(500, 'The hook is not configured');
  }
  const received = await receive(request, { secret, nowMs: Date.now() });
  if (!received.ok) {
    console.warn(`Refused a request: ${received.reason}`);
    return refused(received.status, received.reason);
  }
  // L2: send `received.sms` through the vendor here, and refuse when that fails. Log neither field.
  console.warn('No SMS vendor is configured, so a sign-in code was not sent');
  return accepted();
});
