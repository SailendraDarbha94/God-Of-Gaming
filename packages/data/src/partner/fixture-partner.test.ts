import type { IsoInstant } from '@gog/domain';
import { describe, expect, it } from 'vitest';
import { userIdForPhone } from '../auth/fixture-auth';
import { FixtureBookingRepository } from '../booking/fixture-booking';
import { fixtureId } from '../fixtures/bengaluru';
import { FixtureSessionStore } from '../fixtures/session-store';
import { createFixtureWorld, type FixtureWorld } from '../fixtures/world';
import { describePartnerRepositories, type PartnerPersona } from '../testing/partner-contract';
import { FixtureListingRepository } from './fixture-listing';
import { FixtureMembershipRepository } from './fixture-membership';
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
  const persona = (phone: string): PartnerPersona => {
    const options = { world, session: signedIn(phone) };
    return {
      partner: {
        partner: new FixturePartnerRepository(options),
        listing: new FixtureListingRepository(options),
        membership: new FixtureMembershipRepository(options),
      },
      booking: new FixtureBookingRepository(options),
      phone: `+${phone}`,
    };
  };
  return {
    operator: persona(OPERATOR),
    owner: persona(OWNER),
    staff: persona(STAFF),
    stranger: persona(STRANGER),
    now: world.now,
    canPublish: true,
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

/** What the shared suite leaves out, because it needs bookings or a clock that moves. */
describe('FixtureListingRepository specifics', () => {
  /** Pixel Den, Standard PC, Tuesday 17 November 2026, 21:00 to 22:00 IST. */
  const request = {
    cafeId: fixtureId(301),
    tierId: fixtureId(311),
    startsAt: '2026-11-17T15:30:00Z',
    durationMinutes: 60,
    seatCount: 1,
  };

  async function booked() {
    let now = START;
    const world = createFixtureWorld({ now: () => now });
    const player = new FixtureBookingRepository({ world, session: signedIn(PLAYER) });
    const listing = new FixtureListingRepository({ world, session: signedIn(OPERATOR) });
    const held = await player.createHold(request);
    const week = world.cafe(request.cafeId).hours;
    return { listing, player, held, week, moveTo: (instant: IsoInstant) => (now = instant) };
  }

  it('keeps the old hours when a booking would fall outside the new ones', async () => {
    const { listing, player, held, week } = await booked();
    const early = week.map((row) => ({ ...row, closesAt: '21:30', isOvernight: false }));
    await expect(listing.setHours(request.cafeId, early)).rejects.toMatchObject({
      code: 'conflict',
      message: 'hours: 1 app booking(s) would fall outside them',
    });
    await player.cancel(held.id);
    await expect(listing.setHours(request.cafeId, early)).resolves.toBeUndefined();
  });

  it('does not keep hours for a hold that has lapsed', async () => {
    const { listing, moveTo } = await booked();
    moveTo('2026-11-10T04:41:00Z');
    await expect(listing.setHours(request.cafeId, [])).resolves.toBeUndefined();
  });

  it('never deletes a station or a tier that was booked', async () => {
    const { listing, player, held } = await booked();
    await player.cancel(held.id);
    await expect(listing.deleteStation(fixtureId(31101))).rejects.toMatchObject({
      code: 'conflict',
    });
    await expect(listing.deleteTier(request.tierId)).rejects.toMatchObject({ code: 'conflict' });
    await expect(listing.deleteStation(fixtureId(31102))).resolves.toBeUndefined();
  });

  it('writes a new label on the seats to come and leaves past ones', async () => {
    const { listing, player, moveTo } = await booked();
    const labels = async () =>
      (await player.listMine()).flatMap((booking) =>
        booking.seats.map((seat) => seat.stationLabel),
      );
    await listing.updateStation(fixtureId(31101), { label: 'PC-A', isAppBookable: true });
    expect(await labels()).toEqual(['PC-A']);
    moveTo('2026-11-17T16:30:00Z');
    await listing.updateStation(fixtureId(31101), { label: 'PC-B', isAppBookable: true });
    expect(await labels()).toEqual(['PC-A']);
  });

  it('creates a draft its operator can fill in, with the default booking rules', async () => {
    const world = createFixtureWorld({ now: () => START });
    const options = { world, session: signedIn(OPERATOR) };
    const listing = new FixtureListingRepository(options);
    const cafeId = await listing.createCafe({
      slug: 'second-level',
      name: ' Second Level ',
      areaId: fixtureId(110),
      addressLine: '16th Main, BTM Layout',
      lat: 12.9166,
      lng: 77.6101,
    });
    expect(await new FixturePartnerRepository(options).getCafe(cafeId)).toMatchObject({
      name: 'Second Level',
      status: 'draft',
      role: 'operator',
      area: { slug: 'btm-layout', cityIsLive: true },
      appBookingsEnabled: false,
      appNoticeMinutes: 180,
      noShowGraceMinutes: 15,
      hours: [],
      tiers: [],
    });
    await expect(listing.setStatus(cafeId, 'live')).rejects.toMatchObject({
      code: 'not_ready',
      message: 'not ready to be listed: owner_terms, hours, stations',
    });
  });
});

describe('FixtureMembershipRepository specifics', () => {
  it('replaces an invite that has expired', async () => {
    let now = START;
    const world = createFixtureWorld({ now: () => now });
    const team = new FixtureMembershipRepository({ world, session: signedIn(OPERATOR) });
    const invite = { cafeId: fixtureId(307), phone: '+919999800021', role: 'staff' } as const;
    await team.invite(invite);
    now = '2026-11-24T04:30:00Z';
    expect((await team.listInvites(invite.cafeId)).map((pending) => pending.phone)).toEqual([
      OWNER,
    ]);
    const second = await team.invite({ ...invite, role: 'owner' });
    expect((await team.listInvites(invite.cafeId)).at(-1)).toMatchObject({
      id: second,
      role: 'owner',
      expiresAt: '2026-12-08T04:30:00Z',
    });
    await expect(team.invite(invite)).rejects.toMatchObject({ code: 'conflict' });
  });

  it('lets staff leave, and remove nobody else', async () => {
    const world = createFixtureWorld({ now: () => START });
    const operator = new FixtureMembershipRepository({ world, session: signedIn(OPERATOR) });
    await operator.invite({ cafeId: fixtureId(301), phone: `+${STRANGER}`, role: 'staff' });
    for (const phone of [OWNER, STAFF, STRANGER]) {
      await partnerOf(world, phone).acceptInvites();
    }
    const team = new FixtureMembershipRepository({ world, session: signedIn(STAFF) });
    for (const phone of [OWNER, STRANGER]) {
      await expect(team.removeMember(fixtureId(301), userIdForPhone(phone))).rejects.toMatchObject({
        code: 'forbidden',
      });
    }
    await team.removeMember(fixtureId(301), userIdForPhone(STAFF));
    expect(await partnerOf(world, STAFF).listMyCafes()).toEqual([]);
  });
});
