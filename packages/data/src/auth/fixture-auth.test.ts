import type { BookingRequest, IsoInstant } from '@gog/domain';
import { describe, expect, it, vi } from 'vitest';
import { FixtureBookingRepository } from '../booking/fixture-booking';
import { DataError } from '../errors';
import { fixtureId } from '../fixtures/bengaluru';
import { FixtureSessionStore } from '../fixtures/session-store';
import { createFixtureWorld } from '../fixtures/world';
import { FixtureMembershipRepository } from '../partner/fixture-membership';
import { FixturePartnerRepository } from '../partner/fixture-partner';
import { FIXTURE_OTP, FixtureAuthGateway, userIdForPhone } from './fixture-auth';
import { AuthSession } from './gateway';

const PHONE = '+919999900001';
const EXPECTED_SESSION = {
  userId: '00000000-0000-4000-8000-919999900001',
  phone: '919999900001',
  expiresAt: null,
};

describe('FixtureAuthGateway', () => {
  it('signs in with the test OTP and publishes the session to the shared store', async () => {
    const store = new FixtureSessionStore();
    const gateway = new FixtureAuthGateway({ session: store });
    const listener = vi.fn();
    const unsubscribe = gateway.onAuthStateChange(listener);

    expect(await gateway.getSession()).toBeNull();
    await gateway.signInWithPhone(PHONE);
    const session = await gateway.verifyOtp(PHONE, FIXTURE_OTP);

    expect(session).toEqual(EXPECTED_SESSION);
    expect(() => AuthSession.parse(session)).not.toThrow();
    expect(store.get()).toEqual(EXPECTED_SESSION);
    expect(await gateway.getSession()).toEqual(EXPECTED_SESSION);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenLastCalledWith(EXPECTED_SESSION);

    await gateway.signOut();
    expect(await gateway.getSession()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenLastCalledWith(null);

    unsubscribe();
    await gateway.signInWithPhone(PHONE);
    await gateway.verifyOtp(PHONE, FIXTURE_OTP);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('derives a stable user id from the phone number', () => {
    expect(userIdForPhone('919999900001')).toBe('00000000-0000-4000-8000-919999900001');
    expect(userIdForPhone('919999900001')).toBe(userIdForPhone('919999900001'));
    expect(userIdForPhone('919999900002')).not.toBe(userIdForPhone('919999900001'));
  });

  it('refuses a number that is not E.164', async () => {
    const gateway = new FixtureAuthGateway({ session: new FixtureSessionStore() });
    await expect(gateway.signInWithPhone('9999900001')).rejects.toBeInstanceOf(DataError);
    await expect(gateway.signInWithPhone('+91 99999 00001')).rejects.toMatchObject({
      code: 'auth',
    });
  });

  it('refuses a wrong code and a code for a number that never asked', async () => {
    const store = new FixtureSessionStore();
    const gateway = new FixtureAuthGateway({ session: store });
    await expect(gateway.verifyOtp(PHONE, FIXTURE_OTP)).rejects.toMatchObject({ code: 'auth' });
    await gateway.signInWithPhone(PHONE);
    await expect(gateway.verifyOtp(PHONE, '000000')).rejects.toMatchObject({ code: 'auth' });
    await expect(gateway.verifyOtp('+919999900002', FIXTURE_OTP)).rejects.toMatchObject({
      code: 'auth',
    });
    expect(store.get()).toBeNull();
  });
});

/** `delete_my_account` on a world, as pgTAP 013 has it on the database. */
describe('FixtureAuthGateway.deleteAccount', () => {
  const OWNER = '+919999900002';
  const STAFF = '+919999900003';
  const PIXEL_DEN = fixtureId(301);
  const LEVEL_UP = fixtureId(307);
  /** Pixel Den, Standard PC, Tuesday 17 November 2026, 21:00 to 22:00 IST. */
  const request: BookingRequest = {
    cafeId: PIXEL_DEN,
    tierId: fixtureId(311),
    startsAt: '2026-11-17T15:30:00Z',
    durationMinutes: 60,
    seatCount: 1,
    playerCount: null,
  };

  function setUp() {
    let now: IsoInstant = '2026-11-10T04:30:00Z';
    const world = createFixtureWorld({ now: () => now });
    const signIn = async (phone: string) => {
      const options = { world, session: new FixtureSessionStore() };
      const auth = new FixtureAuthGateway(options);
      await auth.signInWithPhone(phone);
      await auth.verifyOtp(phone, FIXTURE_OTP);
      const partner = new FixturePartnerRepository(options);
      await partner.acceptInvites();
      return {
        auth,
        partner,
        booking: new FixtureBookingRepository(options),
        team: new FixtureMembershipRepository(options),
      };
    };
    return { world, signIn, moveTo: (to: IsoInstant) => (now = to) };
  }

  it('cancels what is still to come, leaves the rest without a player, and signs out', async () => {
    const { world, signIn, moveTo } = setUp();
    const { auth, booking } = await signIn(PHONE);
    const played = await booking.createHold(request);
    await booking.confirm(played.id);
    const lapsed = await booking.createHold(request);
    moveTo('2026-11-17T15:45:00Z');
    const later = { ...request, startsAt: '2026-11-18T15:30:00Z' };
    const confirmed = await booking.createHold(later);
    await booking.confirm(confirmed.id);
    const atTheDesk = await booking.createHold(later);
    await booking.confirm(atTheDesk.id);
    const arrived = world.bookings.get(atTheDesk.id);
    if (arrived === undefined) {
      throw new Error('the booking is missing from the world');
    }
    arrived.counter = { ...arrived.counter, checkedInAt: '2026-11-17T15:45:00Z' };
    const held = await booking.createHold(later);

    await auth.deleteAccount();

    expect(await auth.getSession()).toBeNull();
    const rows = [played, lapsed, confirmed, atTheDesk, held].map(({ id }) => {
      const stored = world.bookings.get(id);
      return [
        stored?.userId,
        stored?.phone,
        stored?.booking.status,
        stored?.booking.seats.every((seat) => seat.releasedAt !== null),
      ];
    });
    expect(rows).toEqual([
      [null, null, 'confirmed', false],
      [null, null, 'expired', true],
      [null, null, 'cancelled', true],
      [null, null, 'confirmed', false],
      [null, null, 'cancelled', true],
    ]);
    expect(await (await signIn(PHONE)).booking.listMine()).toEqual([]);
  });

  it('ends a membership and forgets the invitations to the number', async () => {
    const { world, signIn } = setUp();
    const staff = await signIn(STAFF);
    expect(await staff.partner.listMyCafes()).toHaveLength(1);
    await staff.auth.deleteAccount();
    expect(await (await signIn(STAFF)).partner.listMyCafes()).toEqual([]);
    expect(world.invites.some((invite) => `+${invite.phone}` === STAFF)).toBe(false);
  });

  it('refuses the only owner of a cafe and changes nothing', async () => {
    const { signIn } = setUp();
    const owner = await signIn(OWNER);
    await expect(owner.auth.deleteAccount()).rejects.toMatchObject({
      name: 'PartnerError',
      code: 'last_owner',
    });
    expect(await owner.auth.getSession()).not.toBeNull();
    expect(await owner.partner.listMyCafes()).toHaveLength(2);
  });

  it('lets an owner go once every cafe has another', async () => {
    const { signIn } = setUp();
    const owner = await signIn(OWNER);
    for (const cafeId of [PIXEL_DEN, LEVEL_UP]) {
      await owner.team.invite({ cafeId, phone: PHONE, role: 'owner' });
    }
    const second = await signIn(PHONE);
    await owner.auth.deleteAccount();
    expect(await second.team.listMembers(PIXEL_DEN)).toHaveLength(1);
    await expect(second.auth.deleteAccount()).rejects.toMatchObject({ code: 'last_owner' });
  });

  it('answers auth_required while signed out', async () => {
    const { world } = setUp();
    await expect(new FixtureAuthGateway({ world }).deleteAccount()).rejects.toMatchObject({
      name: 'PartnerError',
      code: 'auth_required',
    });
  });
});
