import { isAuthError, type SupportedStorage } from '@supabase/supabase-js';
import { z } from 'zod';
import { SupabaseAuthGateway } from '../auth/supabase-auth';
import { createNativeClient, type DataClient } from '../client';
import { DataError } from '../errors';
import { isPublishableKey } from '../publishable-key';

/**
 * The Supabase stack the contract suites may run against (spec 04: the Supabase implementation runs
 * the contract suites only when these variables are set). The phone and code default to the test
 * OTP entry in `supabase/config.toml`, so a local `supabase start` needs only the URL and anon key.
 * The key must be the anon key: a service-role key would run the suites with RLS bypassed and let
 * them pass for the wrong reason (ADR 0011).
 */
export interface SupabaseTestTarget {
  url: string;
  anonKey: string;
  /**
   * The booking suite's player. Every number here is E.164 with `+` and must be a
   * `[auth.sms.test_otp]` number of the target stack.
   */
  phone: string;
  ownerPhone: string;
  staffPhone: string;
  strangerPhone: string;
  /** Must also be a row of `platform_operators` there; no seed inserts one (ADR 0014). */
  operatorPhone: string;
  otp: string;
}

export const SUPABASE_TEST_SKIP_REASON =
  'set GOG_TEST_SUPABASE_URL and GOG_TEST_SUPABASE_ANON_KEY to run against a Supabase stack';

const E164 = z.string().regex(/^\+[1-9]\d{6,14}$/);

const TestEnv = z.object({
  GOG_TEST_SUPABASE_URL: z.url(),
  GOG_TEST_SUPABASE_ANON_KEY: z.string().min(1).refine(isPublishableKey, {
    message: 'must be the anon/publishable key, not the service-role key (ADR 0011)',
  }),
  GOG_TEST_SUPABASE_PHONE: E164.default('+919999900001'),
  GOG_TEST_SUPABASE_OWNER_PHONE: E164.default('+919999900002'),
  GOG_TEST_SUPABASE_STAFF_PHONE: E164.default('+919999900003'),
  GOG_TEST_SUPABASE_STRANGER_PHONE: E164.default('+919999900004'),
  GOG_TEST_SUPABASE_OPERATOR_PHONE: E164.default('+919999900009'),
  GOG_TEST_SUPABASE_OTP: z.string().min(1).default('123456'),
});

/**
 * `z.looseObject`, not `z.record`: Zod 4's record rejects Node's exotic `process.env` as not a plain
 * object, which made this read come back empty and every contract suite skip.
 */
const ProcessLike = z.object({ env: z.looseObject({}) });

/** `process.env` when there is a `process` (Node, Vitest); this package has no Node types. */
function processEnv(): Record<string, unknown> {
  const candidate: unknown = Reflect.get(globalThis, 'process');
  const parsed = ProcessLike.safeParse(candidate);
  return parsed.success ? parsed.data.env : {};
}

/** The configured target, or `null` when the two required variables are absent. */
export function supabaseTestTarget(): SupabaseTestTarget | null {
  const env = processEnv();
  if (env.GOG_TEST_SUPABASE_URL === undefined || env.GOG_TEST_SUPABASE_ANON_KEY === undefined) {
    return null;
  }
  // Present but malformed values fail loudly rather than silently skipping the suite.
  const parsed = TestEnv.parse(env);
  return {
    url: parsed.GOG_TEST_SUPABASE_URL,
    anonKey: parsed.GOG_TEST_SUPABASE_ANON_KEY,
    phone: parsed.GOG_TEST_SUPABASE_PHONE,
    ownerPhone: parsed.GOG_TEST_SUPABASE_OWNER_PHONE,
    staffPhone: parsed.GOG_TEST_SUPABASE_STAFF_PHONE,
    strangerPhone: parsed.GOG_TEST_SUPABASE_STRANGER_PHONE,
    operatorPhone: parsed.GOG_TEST_SUPABASE_OPERATOR_PHONE,
    otp: parsed.GOG_TEST_SUPABASE_OTP,
  };
}

/** `[auth.sms] max_frequency` in `supabase/config.toml` is 5 seconds, for test numbers too. */
const SMS_WAIT_MS = 6_000;

/**
 * A client signed in as `phone`, with its session in memory, as the player app keeps one in
 * AsyncStorage. Two suites sign the owner in, so a code refused for coming too soon after the last one
 * is asked for once more.
 */
export async function signInToStack(
  target: SupabaseTestTarget,
  phone: string,
): Promise<DataClient> {
  const client = createNativeClient({
    url: target.url,
    key: target.anonKey,
    storage: memoryStorage(),
  });
  const auth = new SupabaseAuthGateway(client);
  try {
    await auth.signInWithPhone(phone);
  } catch (error) {
    if (!isSmsRateLimit(error)) {
      throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, SMS_WAIT_MS));
    await auth.signInWithPhone(phone);
  }
  await auth.verifyOtp(phone, target.otp);
  return client;
}

function isSmsRateLimit(error: unknown): boolean {
  return (
    error instanceof DataError &&
    isAuthError(error.cause) &&
    error.cause.code === 'over_sms_send_rate_limit'
  );
}

function memoryStorage(): SupportedStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => Promise.resolve(items.get(key) ?? null),
    setItem: (key, value) => {
      items.set(key, value);
      return Promise.resolve();
    },
    removeItem: (key) => {
      items.delete(key);
      return Promise.resolve();
    },
  };
}
