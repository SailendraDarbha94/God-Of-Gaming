import { describe } from 'vitest';
import { createPublicClient } from '../client';
import { instantFromEpochMs } from '../columns';
import { describeBookingRepository } from '../testing/booking-contract';
import {
  signInToStack,
  SUPABASE_TEST_SKIP_REASON,
  supabaseTestTarget,
} from '../testing/supabase-env';
import { SupabaseBookingRepository } from './supabase-booking';

/**
 * The contract suite against a real, seeded stack with the test OTP of `supabase/config.toml`
 * (`supabase start` locally). The signed-out client is the website's public one.
 */
const target = supabaseTestTarget();

describe.skipIf(target === null)(
  target === null
    ? `SupabaseBookingRepository (skipped: ${SUPABASE_TEST_SKIP_REASON})`
    : 'SupabaseBookingRepository',
  () => {
    describeBookingRepository('against the configured stack', async () => {
      if (target === null) {
        throw new Error(SUPABASE_TEST_SKIP_REASON);
      }
      const client = await signInToStack(target, target.phone);
      return {
        repository: new SupabaseBookingRepository(client),
        now: () => instantFromEpochMs(Date.now()),
        signedOut: new SupabaseBookingRepository(
          createPublicClient({ url: target.url, key: target.anonKey }),
        ),
      };
    });
  },
);
