import type { IsoInstant } from '@gog/domain';
import { describe, expect, it } from 'vitest';
import { userIdForPhone } from '../auth/fixture-auth';
import type { Clock } from '../clock';
import { instantFromEpochMs } from '../columns';
import { fixtureId } from '../fixtures/bengaluru';
import { FixtureSessionStore } from '../fixtures/session-store';
import { createFixtureWorld } from '../fixtures/world';
import { describeBookingRepository } from '../testing/booking-contract';
import { FixtureBookingRepository } from './fixture-booking';

const MINUTE_MS = 60_000;

/** A clock the tests move by hand; `now` is a property so it can be passed around unbound. */
class FakeClock {
  private epochMs: number;

  constructor(start: IsoInstant) {
    this.epochMs = Date.parse(start);
  }

  readonly now: Clock = () => instantFromEpochMs(this.epochMs);

  readonly advance = (minutes: number): void => {
    this.epochMs += minutes * MINUTE_MS;
  };
}

/** Tuesday 10 November 2026, 10:00 IST. */
const START: IsoInstant = '2026-11-10T04:30:00Z';
const PHONE = '919999900001';

function signedIn(): FixtureSessionStore {
  const store = new FixtureSessionStore();
  store.set({ userId: userIdForPhone(PHONE), phone: PHONE, expiresAt: null });
  return store;
}

describeBookingRepository('FixtureBookingRepository', () => {
  const clock = new FakeClock(START);
  const world = createFixtureWorld({ now: clock.now, session: signedIn() });
  return {
    repository: new FixtureBookingRepository({ world }),
    now: clock.now,
    advanceMinutes: clock.advance,
    signedOut: new FixtureBookingRepository({ world, session: new FixtureSessionStore() }),
  };
});

describe('FixtureBookingRepository specifics', () => {
  /** Pixel Den, Standard PC, Tuesday 17 November 2026 14:00 IST. */
  const request = {
    cafeId: fixtureId(301),
    tierId: fixtureId(311),
    startsAt: '2026-11-17T08:30:00Z',
    durationMinutes: 60,
    seatCount: 2,
    playerCount: null,
  };

  it('allocates the lowest labels first with deterministic ids', async () => {
    const world = createFixtureWorld({ now: new FakeClock(START).now, session: signedIn() });
    const repository = new FixtureBookingRepository({ world });
    const first = await repository.createHold(request);
    const second = await repository.createHold({ ...request, seatCount: 1 });
    expect(first.id).toBe(fixtureId(900001));
    expect(second.id).toBe(fixtureId(900002));
    expect(first.seats.map((seat) => seat.stationLabel)).toEqual(['STD-01', 'STD-02']);
    expect(first.seats.map((seat) => seat.stationId)).toEqual([fixtureId(31101), fixtureId(31102)]);
    expect(second.seats.map((seat) => seat.stationLabel)).toEqual(['STD-03']);
    expect(first.holdExpiresAt).toBe('2026-11-10T04:40:00Z');
    expect(first.createdAt).toBe(START);
  });

  it('lets a lapsed hold free its seats for the next squad', async () => {
    const clock = new FakeClock(START);
    const world = createFixtureWorld({ now: clock.now, session: signedIn() });
    const repository = new FixtureBookingRepository({ world });
    await repository.createHold({ ...request, seatCount: 10 });
    await repository.createHold({ ...request, seatCount: 2 });
    await expect(repository.createHold({ ...request, seatCount: 1 })).rejects.toMatchObject({
      code: 'not_enough_seats',
    });
    clock.advance(11);
    const squad = await repository.createHold({ ...request, seatCount: 10 });
    expect(squad.seats.map((seat) => seat.stationLabel)).toEqual(
      Array.from({ length: 10 }, (_, index) => `STD-${(index + 1).toString().padStart(2, '0')}`),
    );
  });

  it('keeps bookings of different users apart in one world', async () => {
    const world = createFixtureWorld({ now: new FakeClock(START).now, session: signedIn() });
    const bob = new FixtureSessionStore();
    bob.set({ userId: userIdForPhone('919999900002'), phone: '919999900002', expiresAt: null });
    const asAlice = new FixtureBookingRepository({ world });
    const held = await asAlice.createHold(request);

    const asBob = new FixtureBookingRepository({ world, session: bob });
    expect(await asBob.listMine()).toEqual([]);
    await expect(asBob.confirm(held.id)).rejects.toMatchObject({ code: 'not_found' });
    const next = await asBob.createHold({ ...request, seatCount: 1 });
    expect(next.seats.map((seat) => seat.stationLabel)).toEqual(['STD-03']);
    expect(await asAlice.listMine()).toHaveLength(1);
  });

  describe("the cafe's own rules (ADR 0016)", () => {
    const pixelDen = () => {
      const clock = new FakeClock(START);
      const world = createFixtureWorld({ now: clock.now, session: signedIn() });
      const cafe = world.cafe(request.cafeId);
      const repository = new FixtureBookingRepository({ world });
      const freeSeats = async (startsAt: IsoInstant): Promise<number | undefined> => {
        const slots = await repository.getAvailability({
          tierId: request.tierId,
          day: '2026-11-17',
          durationMinutes: 60,
        });
        return slots.find((slot) => slot.startsAt === startsAt)?.freeSeats;
      };
      return { clock, world, cafe, repository, freeSeats };
    };

    it('shows no slots and takes no hold with app bookings off', async () => {
      const { cafe, repository, freeSeats } = pixelDen();
      cafe.appBookingsEnabled = false;
      expect(await freeSeats(request.startsAt)).toBeUndefined();
      await expect(repository.createHold(request)).rejects.toMatchObject({
        code: 'cafe_not_bookable',
        message: 'cafe is not taking app bookings',
      });
    });

    it('needs the notice the cafe asks for, to the minute', async () => {
      const { clock, cafe, repository, freeSeats } = pixelDen();
      cafe.appNoticeMinutes = 180;
      // 17 November, 11:00 IST: 14:00 is exactly three hours away.
      clock.advance(7 * 24 * 60 + 60);
      expect(await freeSeats(request.startsAt)).toBe(12);
      expect(await freeSeats('2026-11-17T08:00:00Z')).toBe(0);
      clock.advance(1);
      expect(await freeSeats(request.startsAt)).toBe(0);
      await expect(repository.createHold(request)).rejects.toMatchObject({
        code: 'invalid_request',
        message: 'start must be at least 180 minutes from now',
      });
    });

    it('keeps clear of a closure, and only of the cafe it closes', async () => {
      const { world, repository, freeSeats } = pixelDen();
      const closure = { startsAt: request.startsAt, endsAt: '2026-11-17T10:30:00Z', note: null };
      world.closures.push({ ...closure, id: fixtureId(1), cafeId: request.cafeId });
      expect(await freeSeats('2026-11-17T07:30:00Z')).toBe(12);
      expect(await freeSeats('2026-11-17T08:00:00Z')).toBe(0);
      expect(await freeSeats('2026-11-17T10:30:00Z')).toBe(12);
      await expect(repository.createHold(request)).rejects.toMatchObject({
        code: 'outside_hours',
        message: 'the cafe is closed then',
      });
      await expect(
        repository.createHold({ ...request, cafeId: fixtureId(302), tierId: fixtureId(321) }),
      ).resolves.toMatchObject({ status: 'held' });
    });

    it('sells only stations that are in service and pledged to the app', async () => {
      const { cafe, repository, freeSeats } = pixelDen();
      cafe.tiers[0]?.stations.forEach((station, index) => {
        station.isAppBookable = index >= 9;
        station.isActive = index !== 9;
      });
      expect(await freeSeats(request.startsAt)).toBe(2);
      await expect(repository.createHold({ ...request, seatCount: 3 })).rejects.toMatchObject({
        code: 'not_enough_seats',
      });
      const held = await repository.createHold(request);
      expect(held.seats.map((seat) => seat.stationLabel)).toEqual(['STD-11', 'STD-12']);
    });
  });
});
