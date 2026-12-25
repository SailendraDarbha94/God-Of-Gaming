import { describe } from 'vitest';
import { systemClock } from '../clock';
import { createBookingRepository } from '../factory';
import { describePartnerRepositories, type PartnerPersona } from '../testing/partner-contract';
import {
  signInToStack,
  SUPABASE_TEST_SKIP_REASON,
  supabaseTestTarget,
} from '../testing/supabase-env';
import { createPartnerRepositories } from './create';

/**
 * The contract suite against a real, seeded stack whose operator number has been inserted (README,
 * "Testing against a real Supabase stack"), each persona signed in with its own client.
 */
const target = supabaseTestTarget();

describe.skipIf(target === null)(
  target === null
    ? `Supabase partner repositories (skipped: ${SUPABASE_TEST_SKIP_REASON})`
    : 'Supabase partner repositories',
  () => {
    describePartnerRepositories('against the configured stack', async () => {
      if (target === null) {
        throw new Error(SUPABASE_TEST_SKIP_REASON);
      }
      const persona = async (phone: string): Promise<PartnerPersona> => {
        const options = { source: 'supabase', client: await signInToStack(target, phone) } as const;
        return {
          partner: createPartnerRepositories(options),
          booking: createBookingRepository(options),
          phone,
        };
      };
      const [operator, owner, staff, stranger] = await Promise.all([
        persona(target.operatorPhone),
        persona(target.ownerPhone),
        persona(target.staffPhone),
        persona(target.strangerPhone),
      ]);
      return { operator, owner, staff, stranger, now: systemClock, canPublish: false };
    });
  },
);
