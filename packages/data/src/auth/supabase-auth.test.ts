import { describe, expect, it } from 'vitest';
import {
  signInToStack,
  SUPABASE_TEST_SKIP_REASON,
  supabaseTestTarget,
} from '../testing/supabase-env';
import { SupabaseAuthGateway } from './supabase-auth';

/** What only a real GoTrue can show: how one session relates to another, and what a refusal is. */
const target = supabaseTestTarget();

describe.skipIf(target === null)(
  target === null
    ? `Supabase auth gateway (skipped: ${SUPABASE_TEST_SKIP_REASON})`
    : 'Supabase auth gateway',
  () => {
    it('signs out of this session and leaves the account signed in elsewhere', async () => {
      if (target === null) {
        throw new Error(SUPABASE_TEST_SKIP_REASON);
      }
      const phone = await signInToStack(target, target.strangerPhone);
      const counter = await signInToStack(target, target.strangerPhone);

      await new SupabaseAuthGateway(phone).signOut();

      expect(await new SupabaseAuthGateway(phone).getSession()).toBeNull();
      const { data, error } = await counter.auth.refreshSession();
      expect(error).toBeNull();
      expect(data.session?.user.phone).toBe(target.strangerPhone.replace(/^\+/, ''));
    }, 30_000);

    it('reports a code asked for too soon after the last one as rate_limited', async () => {
      if (target === null) {
        throw new Error(SUPABASE_TEST_SKIP_REASON);
      }
      const gateway = new SupabaseAuthGateway(await signInToStack(target, target.strangerPhone));

      await expect(gateway.signInWithPhone(target.strangerPhone)).rejects.toMatchObject({
        name: 'DataError',
        code: 'rate_limited',
      });
    }, 30_000);
  },
);
