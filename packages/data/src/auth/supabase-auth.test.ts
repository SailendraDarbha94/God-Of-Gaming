import { addDays, instantToIst, istToInstant } from '@gog/domain';
import { describe, expect, it } from 'vitest';
import { SupabaseBookingRepository } from '../booking/supabase-booking';
import { fixtureId } from '../fixtures/bengaluru';
import { createPartnerRepositories } from '../partner/create';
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

    it('deletes an account, after which the number signs up afresh', async () => {
      if (target === null) {
        throw new Error(SUPABASE_TEST_SKIP_REASON);
      }
      const client = await signInToStack(target, target.strangerPhone);
      const gateway = new SupabaseAuthGateway(client);
      const before = await gateway.getSession();
      const elsewhere = await signInToStack(target, target.strangerPhone);
      // Pixel Den, Standard PC, at noon two days from now, when the seeded cafe is open.
      const { day } = instantToIst(new Date().toISOString());
      const held = await new SupabaseBookingRepository(client).createHold({
        cafeId: fixtureId(301),
        tierId: fixtureId(311),
        startsAt: istToInstant(addDays(day, 2), 12 * 60),
        durationMinutes: 60,
        seatCount: 1,
        playerCount: null,
      });

      await gateway.deleteAccount();

      expect(await gateway.getSession()).toBeNull();
      // The other device's token is good for up to an hour, and opens nothing.
      const orphan = new SupabaseBookingRepository(elsewhere);
      expect(await orphan.listMine()).toEqual([]);
      await expect(orphan.cancel(held.id)).rejects.toMatchObject({ code: 'not_found' });
      expect((await elsewhere.auth.refreshSession()).error).not.toBeNull();

      const fresh = await signInToStack(target, target.strangerPhone);
      const after = await new SupabaseAuthGateway(fresh).getSession();
      expect(after?.phone).toBe(before?.phone);
      expect(after?.userId).not.toBe(before?.userId);
      expect(await new SupabaseBookingRepository(fresh).listMine()).toEqual([]);
    }, 60_000);

    it('refuses to delete the only owner of a cafe, who stays signed in', async () => {
      if (target === null) {
        throw new Error(SUPABASE_TEST_SKIP_REASON);
      }
      const client = await signInToStack(target, target.ownerPhone);
      await createPartnerRepositories({ source: 'supabase', client }).partner.acceptInvites();
      const gateway = new SupabaseAuthGateway(client);

      await expect(gateway.deleteAccount()).rejects.toMatchObject({
        name: 'PartnerError',
        code: 'last_owner',
      });
      expect(await gateway.getSession()).not.toBeNull();
    }, 30_000);
  },
);
