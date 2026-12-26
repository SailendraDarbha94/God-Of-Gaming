import { PartnerError, type IsoInstant, type Uuid } from '@gog/domain';
import type { Clock } from '../clock';
import { DataError } from '../errors';
import { fixtureId } from '../fixtures/bengaluru';
import type { FixtureSessionStore } from '../fixtures/session-store';
import { settle } from '../fixtures/settle';
import type { StoredBooking } from '../fixtures/stored-booking';
import { releaseSeats, sharedFixtureWorld, type FixtureWorld } from '../fixtures/world';
import { AuthSession, type AuthGateway, type AuthStateListener } from './gateway';

/** The one code the fixture accepts, the same as `[auth.sms.test_otp]` in supabase/config.toml. */
export const FIXTURE_OTP = '123456';

const E164 = /^\+[1-9]\d{6,14}$/;

/** A stable user id per phone number, so "my bookings" survive a sign-out and sign-in. */
export function userIdForPhone(digits: string): Uuid {
  return fixtureId(digits.slice(-12));
}

export interface FixtureAuthOptions {
  /** The state an account's deletion changes; the shared world unless given. */
  world?: FixtureWorld | undefined;
  /** Where the session is written; the world's unless given. */
  session?: FixtureSessionStore | undefined;
  /** The world's clock unless given. */
  now?: Clock | undefined;
}

/**
 * Phone OTP sign-in without a backend (ADR 0012): any E.164 number may request a code, the code is
 * always `123456`, and the session is written to the store the fixture repositories of the same world
 * read, so the player app's sign-in sheet and booking flow work end to end on fixtures.
 */
export class FixtureAuthGateway implements AuthGateway {
  private readonly world: FixtureWorld;
  private readonly store: FixtureSessionStore;
  private readonly now: Clock;
  private pendingPhone: string | null = null;

  constructor(options: FixtureAuthOptions = {}) {
    this.world = options.world ?? sharedFixtureWorld();
    this.store = options.session ?? this.world.session;
    this.now = options.now ?? this.world.now;
  }

  signInWithPhone(phone: string): Promise<void> {
    return settle(() => {
      if (!E164.test(phone)) {
        throw new DataError('auth', `Not an E.164 phone number: ${phone}`);
      }
      this.pendingPhone = phone.slice(1);
    });
  }

  verifyOtp(phone: string, token: string): Promise<AuthSession> {
    return settle(() => {
      const digits = phone.replace(/^\+/, '');
      if (this.pendingPhone !== digits) {
        throw new DataError('auth', 'Request a code for this number first');
      }
      if (token !== FIXTURE_OTP) {
        throw new DataError('auth', 'Token has expired or is invalid');
      }
      const session = AuthSession.parse({
        userId: userIdForPhone(digits),
        phone: digits,
        expiresAt: null,
      });
      this.pendingPhone = null;
      this.store.set(session);
      return session;
    });
  }

  signOut(): Promise<void> {
    return settle(() => {
      this.store.set(null);
    });
  }

  /** `delete_my_account` over the world, step by step, and then the sign-out. */
  deleteAccount(): Promise<void> {
    return settle(() => {
      const session = this.store.get();
      if (session === null) {
        throw new PartnerError('auth_required');
      }
      const { userId, phone } = session;
      const { bookings, invites, memberships, termsAcceptances } = this.world;
      if (this.isLastOwner(userId)) {
        throw new PartnerError('last_owner', 'the only owner of a cafe must hand it over first');
      }

      const now = this.now();
      this.world.expireHolds(now);
      for (const stored of bookings.values()) {
        if (stored.userId !== userId) {
          continue;
        }
        if (isStillToCome(stored, now)) {
          stored.booking = {
            ...stored.booking,
            status: 'cancelled',
            seats: releaseSeats(stored.booking.seats, now),
          };
          stored.counter = { ...stored.counter, closedAt: now };
        }
        stored.userId = null;
        stored.phone = null;
      }
      remove(invites, (invite) => invite.phone === phone);
      remove(memberships, (membership) => membership.userId === userId);
      // A database keeps the record without the person. Nothing here could read it any more.
      remove(termsAcceptances, (terms) => terms.userId === userId);
      this.store.set(null);
    });
  }

  private isLastOwner(userId: Uuid): boolean {
    const owners = this.world.memberships.filter(({ role }) => role === 'owner');
    return owners.some(
      (mine) =>
        mine.userId === userId &&
        !owners.some((other) => other.cafeId === mine.cafeId && other.userId !== userId),
    );
  }

  getSession(): Promise<AuthSession | null> {
    return settle(() => this.store.get());
  }

  onAuthStateChange(listener: AuthStateListener): () => void {
    return this.store.subscribe(listener);
  }
}

/** What deleting the account cancels: a live hold, or a confirmed booking nobody has turned up for yet. */
function isStillToCome({ booking, counter }: StoredBooking, now: IsoInstant): boolean {
  return (
    booking.status === 'held' ||
    (booking.status === 'confirmed' &&
      Date.parse(booking.startsAt) > Date.parse(now) &&
      counter.checkedInAt === null)
  );
}

/** Drops the matching items in place: the world hands out its arrays, not copies. */
function remove<T>(items: T[], matches: (item: T) => boolean): void {
  items.splice(0, items.length, ...items.filter((item) => !matches(item)));
}
