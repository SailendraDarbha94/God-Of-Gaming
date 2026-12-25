import type { IsoInstant } from '@gog/domain';
import { describe, expect, it } from 'vitest';
import { userIdForPhone } from '../auth/fixture-auth';
import { FixtureBookingRepository } from '../booking/fixture-booking';
import { fixtureId } from '../fixtures/bengaluru';
import { FixtureSessionStore } from '../fixtures/session-store';
import { createFixtureWorld, type FixtureWorld } from '../fixtures/world';
import { describePartnerRepositories, type PartnerPersona } from '../testing/partner-contract';
import { FixturePartnerRepository } from './fixture-partner';

const PLAYER = '919999900001';
const OWNER = '919999900002';
const STAFF = '919999900003';
const STRANGER = '919999900004';
const OPERATOR = '919999900009';

/** Tuesday 10 November 2026, 10:00 IST. */
const START: IsoInstant = '2026-11-10T04:30:00Z';

function signedIn(phone: string): FixtureSessionStore {
  const store = new FixtureSessionStore();
  store.set({ userId: userIdForPhone(phone), phone, expiresAt: null });
  return store;
}

function partnerOf(world: FixtureWorld, phone: string): FixturePartnerRepository {
  return new FixturePartnerRepository({ world, session: signedIn(phone) });
}

describePartnerRepositories('Fixture partner repositories', () => {
  const world = createFixtureWorld({ now: () => START });
  const persona = (phone: string): PartnerPersona => ({
    partner: { partner: partnerOf(world, phone) },
  });
  return {
    operator: persona(OPERATOR),
    owner: persona(OWNER),
    staff: persona(STAFF),
    stranger: persona(STRANGER),
  };
});

describe('FixturePartnerRepository specifics', () => {
  it('answers auth_required to every call while signed out', async () => {
    const world = createFixtureWorld({ now: () => START });
    const partner = new FixturePartnerRepository({ world });
    for (const call of [
      () => partner.isOperator(),
      () => partner.acceptInvites(),
      () => partner.listMyCafes(),
      () => partner.getCafe(fixtureId(301)),
    ]) {
      await expect(call()).rejects.toMatchObject({ name: 'PartnerError', code: 'auth_required' });
    }
  });

  it('shows an invited person no cafe until they accept, then returns what they joined', async () => {
    const owner = partnerOf(createFixtureWorld({ now: () => START }), OWNER);
    expect(await owner.listMyCafes()).toEqual([]);
    expect(await owner.acceptInvites()).toEqual([
      { cafeId: fixtureId(301), role: 'owner' },
      { cafeId: fixtureId(307), role: 'owner' },
    ]);
    expect(await owner.listMyCafes()).toHaveLength(2);
  });

  it('ignores an invite that has expired', async () => {
    const owner = partnerOf(createFixtureWorld({ now: () => '2100-01-01T00:00:00Z' }), OWNER);
    expect(await owner.acceptInvites()).toEqual([]);
    expect(await owner.listMyCafes()).toEqual([]);
  });

  it('counts the app bookings a cafe still has to see, as players make and drop them', async () => {
    let now = START;
    const world = createFixtureWorld({ now: () => now });
    const operator = partnerOf(world, OPERATOR);
    const player = new FixtureBookingRepository({ world, session: signedIn(PLAYER) });
    const counts = async () =>
      (await operator.listMyCafes())
        .filter((cafe) => cafe.unacknowledgedCount > 0)
        .map((cafe) => [cafe.name, cafe.unacknowledgedCount]);
    const request = {
      cafeId: fixtureId(301),
      tierId: fixtureId(311),
      startsAt: '2026-11-17T08:30:00Z',
      durationMinutes: 60,
      seatCount: 1,
    };

    const first = await player.createHold(request);
    expect(await counts()).toEqual([]);
    await player.confirm(first.id);
    const second = await player.createHold(request);
    await player.confirm(second.id);
    expect(await counts()).toEqual([['Pixel Den', 2]]);
    await player.cancel(second.id);
    expect(await counts()).toEqual([['Pixel Den', 1]]);
    now = first.endsAt;
    expect(await counts()).toEqual([]);
  });
});
