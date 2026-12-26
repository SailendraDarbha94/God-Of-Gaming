import { addMinutes, type CounterBlockInput, type IsoInstant } from '@gog/domain';
import { describe, expect, it } from 'vitest';
import { userIdForPhone } from '../auth/fixture-auth';
import { FixtureBookingRepository } from '../booking/fixture-booking';
import { fixtureId } from '../fixtures/bengaluru';
import { FixtureSessionStore } from '../fixtures/session-store';
import { createFixtureWorld, type FixtureWorld } from '../fixtures/world';
import { describePartnerRepositories, type PartnerPersona } from '../testing/partner-contract';
import { FixtureCounterRepository } from './fixture-counter';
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
  let now = START;
  const world = createFixtureWorld({ now: () => now });
  const persona = (phone: string): PartnerPersona => {
    const options = { world, session: signedIn(phone) };
    return {
      partner: {
        partner: new FixturePartnerRepository(options),
        listing: new FixtureListingRepository(options),
        membership: new FixtureMembershipRepository(options),
        counter: new FixtureCounterRepository(options),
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
    advanceMinutes: (minutes) => {
      now = addMinutes(now, minutes);
    },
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
      playerCount: null,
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
    playerCount: null,
  };

  async function booked() {
    let now = START;
    const world = createFixtureWorld({ now: () => now });
    const player = new FixtureBookingRepository({ world, session: signedIn(PLAYER) });
    const listing = new FixtureListingRepository({ world, session: signedIn(OPERATOR) });
    const held = await player.createHold(request);
    const week = world.cafe(request.cafeId).hours;
    return { world, listing, player, held, week, moveTo: (instant: IsoInstant) => (now = instant) };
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

  it('approves app bookings after a test booking at the counter, and takes that back', async () => {
    const { world, listing, player, held, moveTo } = await booked();
    const cafe = () => partnerOf(world, OPERATOR).getCafe(request.cafeId);
    const approvedAt = (await cafe()).appBookingsApprovedAt;
    await listing.approveAppBookings(request.cafeId, true);
    expect((await cafe()).appBookingsApprovedAt).toBe(approvedAt);
    await listing.approveAppBookings(request.cafeId, false);
    expect(await cafe()).toMatchObject({ appBookingsApprovedAt: null, appBookingsEnabled: false });

    await player.confirm(held.id);
    await expect(listing.approveAppBookings(request.cafeId, true)).rejects.toMatchObject({
      code: 'not_ready',
    });
    const counter = new FixtureCounterRepository({ world, session: signedIn(OPERATOR) });
    moveTo(request.startsAt);
    await counter.checkIn(held.id);
    await counter.complete(held.id);
    await listing.approveAppBookings(request.cafeId, true);
    expect(await cafe()).toMatchObject({
      appBookingsApprovedAt: request.startsAt,
      appBookingsEnabled: false,
    });
  });

  it('says how many bookings keep a station in service, and from when', async () => {
    const { listing, moveTo } = await booked();
    await expect(listing.setStationActive(fixtureId(31101), false)).rejects.toMatchObject({
      code: 'conflict',
      message: 'station: 1 app booking(s) are on it, the first from 2026-11-17T15:30:00Z',
    });
    moveTo('2026-11-10T04:41:00Z');
    await expect(listing.setStationActive(fixtureId(31101), false)).resolves.toBeUndefined();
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

describe('FixtureCounterRepository specifics', () => {
  /** Tuesday 10 November 2026, 18:10 IST, when Pixel Den is open. */
  const EVENING: IsoInstant = '2026-11-10T12:40:00Z';
  const CAFE_ID = fixtureId(301);
  const RANGE = { from: '2026-11-10T04:30:00Z', to: '2026-11-18T04:30:00Z' };
  /** An hour on PS5-01 from now. */
  const PS5_BLOCK: CounterBlockInput = {
    cafeId: CAFE_ID,
    tierId: fixtureId(313),
    stationIds: [fixtureId(31301)],
    seatCount: null,
    startsAt: null,
    durationMinutes: 60,
    kind: 'walk_in',
    note: null,
  };

  function board(at = EVENING) {
    let now = at;
    const world = createFixtureWorld({ now: () => now, sampleBookings: true });
    const counter = (phone: string) =>
      new FixtureCounterRepository({ world, session: signedIn(phone) });
    return { world, counter, operator: counter(OPERATOR), moveTo: (to: IsoInstant) => (now = to) };
  }

  async function staffed(at?: IsoInstant) {
    const made = board(at);
    await partnerOf(made.world, STAFF).acceptInvites();
    return { ...made, staff: made.counter(STAFF) };
  }

  it('has the sample board of spec 08 at Pixel Den, around its clock', async () => {
    const { staff } = await staffed();
    const rows = (await staff.listBookings(CAFE_ID, RANGE)).map((booking) => [
      booking.code,
      booking.source,
      booking.status,
      booking.seats.map((seat) => seat.stationLabel).join(' '),
      booking.startsAt,
      booking.endsAt,
    ]);
    expect(rows).toEqual([
      ['910003', 'counter', 'confirmed', 'STD-04', '2026-11-10T12:25:00Z', '2026-11-10T13:25:00Z'],
      [
        '910002',
        'app',
        'confirmed',
        'STD-01 STD-02 STD-03',
        '2026-11-10T12:30:00Z',
        '2026-11-10T14:30:00Z',
      ],
      ['910001', 'app', 'confirmed', 'PS5-01', '2026-11-10T13:00:00Z', '2026-11-10T15:00:00Z'],
      [
        '910004',
        'counter',
        'confirmed',
        'PRM-01 PRM-02',
        '2026-11-10T14:30:00Z',
        '2026-11-10T16:30:00Z',
      ],
      ['910005', 'app', 'held', 'STD-05', '2026-11-10T15:00:00Z', '2026-11-10T16:00:00Z'],
    ]);
  });

  it('puts the phone booking on the next evening once this one has begun', async () => {
    const { staff } = await staffed('2026-11-10T14:30:00Z');
    const phoned = (await staff.listBookings(CAFE_ID, RANGE)).find(({ code }) => code === '910004');
    expect(phoned).toMatchObject({ startsAt: '2026-11-11T14:30:00Z', blockKind: 'phone' });
  });

  it('leaves one sample booking to be seen, by the cafe and in the list of the founder', async () => {
    const { world, staff, operator } = await staffed();
    expect(await partnerOf(world, STAFF).listMyCafes()).toMatchObject([{ unacknowledgedCount: 1 }]);
    const [unseen, ...rest] = await operator.listUnacknowledged(10);
    expect(unseen).toMatchObject({ code: '910001', acknowledgedAt: null });
    expect(rest).toEqual([]);
    expect(await staff.acknowledge(CAFE_ID, [fixtureId(910001), fixtureId(910003)])).toBe(1);
    expect(await partnerOf(world, STAFF).listMyCafes()).toMatchObject([{ unacknowledgedCount: 0 }]);
    expect(await operator.listUnacknowledged(0)).toEqual([]);
  });

  it('lets the hold on the sample board run out', async () => {
    const { staff, moveTo } = await staffed();
    moveTo('2026-11-10T12:50:00Z');
    const held = (await staff.listBookings(CAFE_ID, RANGE)).find(({ code }) => code === '910005');
    expect(held).toMatchObject({ status: 'expired', closedAt: null });
  });

  it('has no number for a counter block, an invented player, or a booking a day after it ended', async () => {
    const { world, operator, moveTo } = board();
    await expect(operator.bookerPhone(fixtureId(910003))).rejects.toMatchObject({
      code: 'invalid_state',
    });
    await expect(operator.bookerPhone(fixtureId(910001))).rejects.toMatchObject({
      code: 'not_found',
    });
    const player = new FixtureBookingRepository({ world, session: signedIn(PLAYER) });
    const booked = await player.createHold({
      cafeId: CAFE_ID,
      tierId: fixtureId(313),
      startsAt: '2026-11-12T12:30:00Z',
      durationMinutes: 60,
      seatCount: 1,
      playerCount: 2,
    });
    moveTo('2026-11-13T13:29:59Z');
    expect(await operator.bookerPhone(booked.id)).toBe(PLAYER);
    moveTo('2026-11-13T13:30:00Z');
    await expect(operator.bookerPhone(booked.id)).rejects.toMatchObject({ code: 'invalid_state' });
  });

  it('starts a walk-in at the current minute, on stations the app does not sell first', async () => {
    const { world, staff } = await staffed('2026-11-10T12:40:42Z');
    const operator = new FixtureListingRepository({ world, session: signedIn(OPERATOR) });
    await operator.updateStation(fixtureId(31304), { label: 'PS5-04', isAppBookable: false });
    const block = await staff.createBlock({ ...PS5_BLOCK, stationIds: null, seatCount: 2 });
    expect(block).toMatchObject({
      startsAt: '2026-11-10T12:40:00Z',
      endsAt: '2026-11-10T13:40:00Z',
      seats: [{ stationLabel: 'PS5-02' }, { stationLabel: 'PS5-04' }],
    });
    // PS5-01 is booked from 13:00, and the two above are taken.
    await expect(
      staff.createBlock({ ...PS5_BLOCK, stationIds: null, seatCount: 2 }),
    ).rejects.toMatchObject({ code: 'not_enough_seats', message: 'only 1 free then' });
    await expect(staff.createBlock(PS5_BLOCK)).rejects.toMatchObject({
      code: 'not_enough_seats',
      message: 'PS5-01 is taken then',
    });
  });

  it('extends a block that ran out up to half an hour ago, and not beyond what is free', async () => {
    const { staff, moveTo } = await staffed();
    await expect(staff.createBlock({ ...PS5_BLOCK, durationMinutes: 15 })).resolves.toMatchObject({
      endsAt: '2026-11-10T12:55:00Z',
    });
    const [block] = (await staff.listBookings(CAFE_ID, RANGE)).filter(
      ({ tier, source }) => tier.id === PS5_BLOCK.tierId && source === 'counter',
    );
    const id = block?.id ?? '';
    await expect(staff.extendBlock(id, 15)).rejects.toMatchObject({
      code: 'not_enough_seats',
      message: 'PS5-01 is taken from 2026-11-10T13:00:00Z',
    });
    for (const minutes of [0, 20, 255]) {
      await expect(staff.extendBlock(id, minutes)).rejects.toMatchObject({ code: 'invalid_input' });
    }
    // The sample walk-in ends at 13:25.
    moveTo('2026-11-10T13:55:00Z');
    await expect(staff.extendBlock(fixtureId(910003), 45)).resolves.toMatchObject({
      endsAt: '2026-11-10T14:10:00Z',
    });
    moveTo('2026-11-10T14:40:01Z');
    await expect(staff.extendBlock(fixtureId(910003), 15)).rejects.toMatchObject({
      code: 'invalid_state',
    });
  });

  it('moves a squad that plays, and extends only the stations a block has now', async () => {
    const { staff, moveTo } = await staffed();
    const block = await staff.createBlock({
      ...PS5_BLOCK,
      stationIds: [fixtureId(31302), fixtureId(31303)],
    });
    const seats = (rows: { stationLabel: string; startsAt: string; endsAt: string }[]) =>
      rows.map(({ stationLabel, startsAt, endsAt }) => [stationLabel, startsAt, endsAt]);
    const later = '2026-11-10T13:00:00Z';
    moveTo(later);
    await staff.moveSeat(block.id, fixtureId(31302), fixtureId(31304));
    // Someone else sits down where the squad was, which does not stand in the way of its half hour more.
    await staff.createBlock({ ...PS5_BLOCK, stationIds: [fixtureId(31302)], durationMinutes: 120 });
    const extended = await staff.extendBlock(block.id, 30);
    expect(seats(extended.seats)).toEqual([
      ['PS5-02', EVENING, '2026-11-10T13:40:00Z'],
      ['PS5-03', EVENING, '2026-11-10T14:10:00Z'],
      ['PS5-04', later, '2026-11-10T14:10:00Z'],
    ]);
    // The sample booking on PS5-01 cannot follow it to PS5-04.
    await expect(
      staff.moveSeat(fixtureId(910001), fixtureId(31301), fixtureId(31304)),
    ).rejects.toMatchObject({ code: 'not_enough_seats', message: 'PS5-04 is taken then' });
  });

  it('ends a checked-in booking, frees its stations, and counts it as the counter test', async () => {
    const { world, staff } = await staffed();
    const cafe = () => partnerOf(world, STAFF).getCafe(CAFE_ID);
    expect((await cafe()).counterTestedAt).toBeNull();
    const ended = await staff.complete(fixtureId(910002));
    expect(ended).toMatchObject({ status: 'completed', closedAt: EVENING });
    expect(ended.seats.map((seat) => seat.releasedAt)).toEqual([EVENING, EVENING, EVENING]);
    expect((await cafe()).counterTestedAt).toBe(EVENING);
    await expect(staff.cancelAsCafe(fixtureId(910002), 'Too late')).rejects.toMatchObject({
      code: 'invalid_state',
    });
  });

  it('cancels no booking that is at the stations, over, or a hold that lapsed', async () => {
    const { staff, moveTo } = await staffed();
    const refusals = (ids: number[]) =>
      Promise.all(
        ids.map((no) =>
          expect(staff.cancelAsCafe(fixtureId(no), 'The power is out')).rejects.toMatchObject({
            code: 'invalid_state',
          }),
        ),
      );
    await refusals([910002]);
    moveTo('2026-11-10T15:00:00Z');
    await refusals([910001, 910003, 910005]);
  });

  it('lists what a cafe cancelled until an hour after its start', async () => {
    const { staff, operator, moveTo } = await staffed();
    await staff.cancelAsCafe(fixtureId(910001), 'The power is out');
    await staff.cancelAsCafe(fixtureId(910003), 'Left early');
    const codes = async (hours: number) =>
      (await operator.listCafeCancellations(hours)).map(({ code }) => code);
    expect(await codes(24)).toEqual(['910001']);
    // It was to start at 13:00.
    moveTo('2026-11-10T13:59:59Z');
    expect(await codes(24)).toEqual(['910001']);
    expect(await codes(1)).toEqual([]);
    moveTo('2026-11-10T14:00:00Z');
    expect(await codes(24)).toEqual([]);
  });

  it('does not let a player cancel once the desk has checked them in', async () => {
    const { world, operator, moveTo } = board();
    const player = new FixtureBookingRepository({ world, session: signedIn(PLAYER) });
    const booked = await player.createHold({
      cafeId: CAFE_ID,
      tierId: fixtureId(313),
      startsAt: '2026-11-11T12:30:00Z',
      durationMinutes: 60,
      seatCount: 1,
      playerCount: 2,
    });
    await player.confirm(booked.id);
    moveTo('2026-11-11T12:10:00Z');
    await operator.checkIn(booked.id);
    await expect(player.cancel(booked.id)).rejects.toMatchObject({ code: 'invalid_state' });
  });
});
