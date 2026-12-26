import {
  addMinutes,
  CAFE_BOOKING_RULES,
  COUNTER_RULES,
  istToInstant,
  isUnacknowledged,
  PartnerCafe,
  PartnerError,
  type Area,
  type BookingSeat,
  type Cafe,
  type CafeClosure,
  type CafeMemberRole,
  type IsoInstant,
  type PartnerArea,
  type PartnerBooking,
  type PartnerBookingSeat,
  type PartnerCafeSummary,
  type PartnerRole,
  type PartnerTier,
  type Slug,
  type Station,
  type TermsAcceptance,
  type Uuid,
  type Weekday,
} from '@gog/domain';
import type { AuthSession } from '../auth/gateway';
import { byName } from '../by-name';
import { systemClock, type Clock } from '../clock';
import { bengaluru, fixtureId } from './bengaluru';
import { sampleBookings } from './sample-bookings';
import { FixtureSessionStore, sharedFixtureSession, type SessionReader } from './session-store';
import { toPartnerBooking, type BookingRow, type StoredBooking } from './stored-booking';

/**
 * A cafe as the database stores it. The caller's role and what `partner_cafe` derives (the counter
 * test, closures, terms) are added when it is read.
 */
export type FixtureCafe = Omit<PartnerCafe, 'role' | 'counterTestedAt' | 'closures' | 'terms'>;

export interface CafeMembership {
  cafeId: Uuid;
  role: CafeMemberRole;
}

export interface StoredMembership extends CafeMembership {
  userId: Uuid;
  /** Digits without `+`, like every stored phone. A database reads it from `auth.users`. */
  phone: string;
  joinedAt: IsoInstant;
}

export interface StoredInvite extends CafeMembership {
  id: Uuid;
  phone: string;
  invitedAt: IsoInstant;
  expiresAt: IsoInstant;
  acceptedAt: IsoInstant | null;
  revokedAt: IsoInstant | null;
}

export interface StoredTermsAcceptance extends TermsAcceptance {
  cafeId: Uuid;
  userId: Uuid;
}

export interface StoredClosure extends CafeClosure {
  cafeId: Uuid;
}

/** A tier or a station with the cafe it belongs to. */
export interface LocatedTier {
  cafe: FixtureCafe;
  tier: PartnerTier;
}

export interface LocatedStation extends LocatedTier {
  station: Station;
}

/** The prefixes that keep ids made here apart from the dataset's, and one kind of row from another. */
const ID_PREFIXES = {
  booking: '9',
  cafe: 'a',
  tier: 'b',
  station: 'c',
  invite: 'd',
  closure: 'e',
  image: 'f',
} as const;

export interface FixtureWorldOptions {
  now: Clock;
  /** Who is signed in; the auth gateway made for this world writes it. */
  session?: FixtureSessionStore | undefined;
  /** Puts the board content of spec 08 at Pixel Den, around the clock's time; off unless asked for. */
  sampleBookings?: boolean | undefined;
}

/** What every fixture repository takes. A test gives each persona its own `session` over one world. */
export interface FixtureRepositoryOptions {
  /** The state behind the repository; the shared world unless given. */
  world?: FixtureWorld | undefined;
  /** Who is calling; the world's session unless given. */
  session?: SessionReader | undefined;
  /** The clock this repository reads; the world's unless given. */
  now?: Clock | undefined;
}

/** The operator among the test numbers. Here it is built in; a database gets it by hand (ADR 0014). */
const OPERATOR_PHONES: readonly string[] = ['919999900009'];

const PIXEL_DEN_ID = fixtureId(301);
const LEVEL_UP_ID = fixtureId(307);
const OWNER_PHONE = '919999900002';
const STAFF_PHONE = '919999900003';

/** 4 November 2026, 10:00 IST: when the six live cafes were listed and approved (spec 08). */
const LISTED_AT: IsoInstant = istToInstant('2026-11-04', 10 * 60);
const INVITES_EXPIRE_AT: IsoInstant = istToInstant('2099-12-31', 23 * 60 + 59);

/**
 * The mutable state the fixture repositories share, so what one of them writes the others read, as
 * with one database: the seven cafes with every station, memberships, invites, terms, closures, and the
 * bookings with their seats (spec 04 §Fixture world). It answers who may do what and what a cafe looks
 * like; the repositories follow the SQL functions step by step on top of it and throw the same codes, so
 * the contract suites hold both implementations to one behaviour. A fixture session is always a code
 * sign-in, so nothing here mirrors `is_otp_session`; pgTAP and the Supabase contract run cover that rule.
 */
export class FixtureWorld {
  readonly now: Clock;
  readonly session: FixtureSessionStore;
  readonly cafes: FixtureCafe[] = [...bengaluru.cafes.map(listedCafe), levelUpLounge()];
  readonly bookings = new Map<Uuid, StoredBooking>();
  readonly memberships: StoredMembership[] = [];
  readonly invites: StoredInvite[] = seededInvites();
  readonly termsAcceptances: StoredTermsAcceptance[] = [];
  readonly closures: StoredClosure[] = [];
  private readonly sequences = new Map<string, number>();

  constructor(options: FixtureWorldOptions) {
    this.now = options.now;
    this.session = options.session ?? new FixtureSessionStore();
    if (options.sampleBookings === true) {
      for (const stored of sampleBookings(this.cafe(PIXEL_DEN_ID), this.now())) {
        this.bookings.set(stored.booking.id, stored);
      }
    }
  }

  /** Deterministic ids: the first booking is `…-000000900001`, the first new cafe `…-000000a00001`. */
  nextId(kind: keyof typeof ID_PREFIXES): Uuid {
    const next = (this.sequences.get(kind) ?? 0) + 1;
    this.sequences.set(kind, next);
    return fixtureId(`${ID_PREFIXES[kind]}${next.toString().padStart(5, '0')}`);
  }

  /**
   * What pg_cron does in a database. `expire_holds`: lapsed holds become `expired` and their seats are
   * released. `settle_finished_bookings`: a squad that was checked in is completed at its end, and a block
   * once it can no longer be extended. The notes of old blocks stay; a world does not live that long.
   */
  sweep(now: IsoInstant): void {
    const nowMs = Date.parse(now);
    const lastExtendable = Date.parse(addMinutes(now, -COUNTER_RULES.extendAfterEndMinutes));
    for (const stored of this.bookings.values()) {
      const { booking, counter } = stored;
      const endMs = Date.parse(booking.endsAt);
      if (
        booking.status === 'confirmed' &&
        (booking.source === 'counter'
          ? endMs < lastExtendable
          : counter.checkedInAt !== null && endMs <= nowMs)
      ) {
        stored.booking = { ...booking, status: 'completed' };
        stored.counter = { ...counter, closedAt: booking.endsAt };
      }
      if (
        booking.status === 'held' &&
        booking.holdExpiresAt !== null &&
        Date.parse(booking.holdExpiresAt) <= nowMs
      ) {
        stored.booking = { ...booking, status: 'expired', seats: releaseSeats(booking.seats, now) };
      }
    }
  }

  /** `is_platform_operator` */
  isPlatformOperator(caller: AuthSession): boolean {
    return caller.phone !== null && OPERATOR_PHONES.includes(caller.phone);
  }

  /** `cafe_role`: an operator is one at every cafe that exists; null for a stranger. */
  cafeRole(caller: AuthSession, cafeId: Uuid): PartnerRole | null {
    if (!this.cafes.some((cafe) => cafe.id === cafeId)) {
      return null;
    }
    if (this.isPlatformOperator(caller)) {
      return 'operator';
    }
    return this.membership(cafeId, caller.userId)?.role ?? null;
  }

  /**
   * `require_cafe_role`: the caller's role when it is one of `roles`. Without any role the cafe is
   * `not_found`, as one that does not exist, so a stranger learns nothing; another role is `forbidden`.
   */
  requireCafeRole(caller: AuthSession, cafeId: Uuid, roles: readonly PartnerRole[]): PartnerRole {
    const role = this.cafeRole(caller, cafeId);
    if (role === null) {
      throw new PartnerError('not_found', 'cafe not found');
    }
    if (!roles.includes(role)) {
      throw new PartnerError('forbidden', `not allowed for ${role}`);
    }
    return role;
  }

  /** A cafe the caller's role was already checked at. */
  cafe(cafeId: Uuid): FixtureCafe {
    const cafe = this.cafes.find((candidate) => candidate.id === cafeId);
    if (cafe === undefined) {
      throw new PartnerError('not_found', 'cafe not found');
    }
    return cafe;
  }

  locateTier(tierId: Uuid): LocatedTier | null {
    for (const cafe of this.cafes) {
      const tier = cafe.tiers.find((candidate) => candidate.id === tierId);
      if (tier !== undefined) {
        return { cafe, tier };
      }
    }
    return null;
  }

  locateStation(stationId: Uuid): LocatedStation | null {
    for (const cafe of this.cafes) {
      for (const tier of cafe.tiers) {
        const station = tier.stations.find((candidate) => candidate.id === stationId);
        if (station !== undefined) {
          return { cafe, tier, station };
        }
      }
    }
    return null;
  }

  membership(cafeId: Uuid, userId: Uuid): StoredMembership | undefined {
    return this.memberships.find(
      (membership) => membership.cafeId === cafeId && membership.userId === userId,
    );
  }

  /** Whether one of the cafe's closures overlaps `[startsAt, endsAt)`. */
  isClosedDuring(cafeId: Uuid, startsAt: IsoInstant, endsAt: IsoInstant): boolean {
    return this.closures.some(
      (closure) =>
        closure.cafeId === cafeId &&
        Date.parse(closure.startsAt) < Date.parse(endsAt) &&
        Date.parse(startsAt) < Date.parse(closure.endsAt),
    );
  }

  /** The unreleased seats on the station that overlap `[startsAt, endsAt)`, by start. */
  seatsOnStation(stationId: Uuid, startsAt: IsoInstant, endsAt: IsoInstant): PartnerBookingSeat[] {
    return [...this.bookings.values()]
      .flatMap((stored) => stored.booking.seats)
      .filter(
        (seat) =>
          seat.stationId === stationId &&
          seat.releasedAt === null &&
          Date.parse(seat.startsAt) < Date.parse(endsAt) &&
          Date.parse(startsAt) < Date.parse(seat.endsAt),
      )
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  }

  freeStations(stations: Station[], startsAt: IsoInstant, endsAt: IsoInstant): Station[] {
    return stations.filter(
      (station) => this.seatsOnStation(station.id, startsAt, endsAt).length === 0,
    );
  }

  /** The cafe's app bookings and live holds that have not ended, once lapsed holds are swept. */
  upcomingAppBookings(cafeId: Uuid, now: IsoInstant): BookingRow[] {
    this.sweep(now);
    return [...this.bookings.values()]
      .map((stored) => stored.booking)
      .filter(
        (booking) =>
          booking.cafe.id === cafeId &&
          booking.source === 'app' &&
          (booking.status === 'confirmed' || booking.status === 'held') &&
          Date.parse(booking.endsAt) > Date.parse(now),
      );
  }

  /** `partner_cafes`: every cafe for an operator, otherwise the caller's own, by name. */
  partnerCafes(caller: AuthSession, now: IsoInstant): PartnerCafeSummary[] {
    return [...this.cafes].sort(byName).flatMap((cafe) => {
      const role = this.cafeRole(caller, cafe.id);
      if (role === null) {
        return [];
      }
      return [
        {
          id: cafe.id,
          slug: cafe.slug,
          name: cafe.name,
          status: cafe.status,
          areaName: cafe.area.name,
          role,
          appBookingsEnabled: cafe.appBookingsEnabled,
          unacknowledgedCount: this.unacknowledgedCount(cafe.id, now),
        },
      ];
    });
  }

  /** `partner_cafe`: `not_found` without a role there, as for a cafe that does not exist. */
  partnerCafe(caller: AuthSession, cafeId: Uuid, now: IsoInstant): PartnerCafe {
    const role = this.requireCafeRole(caller, cafeId, ['owner', 'staff', 'operator']);
    const cafe = this.cafe(cafeId);
    const closures = this.closures
      .filter(
        (closure) => closure.cafeId === cafeId && Date.parse(closure.endsAt) > Date.parse(now),
      )
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
    // `parse` copies, so a caller cannot alter the world; it also drops what only the world keeps.
    return PartnerCafe.parse({
      ...cafe,
      role,
      hours: [...cafe.hours].sort((a, b) => a.weekday - b.weekday),
      tiers: [...cafe.tiers]
        .sort((a, b) => a.sortOrder - b.sortOrder || byName(a, b))
        .map((tier) => ({ ...tier, stations: [...tier.stations].sort(byLabel) })),
      gameIds: [...cafe.gameIds].sort(),
      counterTestedAt: this.counterTestedAt(cafeId),
      closures,
      terms: this.latestTerms(cafeId),
    });
  }

  /** When the cafe last completed an app booking that it had checked in. */
  private counterTestedAt(cafeId: Uuid): IsoInstant | null {
    const closed = [...this.bookings.values()].flatMap(({ booking, counter }) =>
      booking.cafe.id === cafeId &&
      booking.source === 'app' &&
      booking.status === 'completed' &&
      counter.checkedInAt !== null &&
      counter.closedAt !== null
        ? [counter.closedAt]
        : [],
    );
    return closed.sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1) ?? null;
  }

  /** The latest acceptance by someone who is an owner now. */
  private latestTerms(cafeId: Uuid): TermsAcceptance | null {
    const accepted = this.termsAcceptances.filter(
      (terms) => terms.cafeId === cafeId && this.membership(cafeId, terms.userId)?.role === 'owner',
    );
    return accepted.at(-1) ?? null;
  }

  /** Every booking as its cafe sees it, by start and then by when it was made. */
  partnerBookings(): PartnerBooking[] {
    return [...this.bookings.values()]
      .map(toPartnerBooking)
      .sort(
        (a, b) =>
          Date.parse(a.startsAt) - Date.parse(b.startsAt) ||
          Date.parse(a.createdAt) - Date.parse(b.createdAt),
      );
  }

  private unacknowledgedCount(cafeId: Uuid, now: IsoInstant): number {
    return this.partnerBookings().filter(
      (booking) => booking.cafe.id === cafeId && isUnacknowledged(booking, now),
    ).length;
  }
}

export function createFixtureWorld(options: FixtureWorldOptions): FixtureWorld {
  return new FixtureWorld(options);
}

let shared: FixtureWorld | null = null;

/**
 * The world the fixture repositories and the auth gateway use when none is given, made on first use:
 * one per process, so one per browser tab in the partner app (ADR 0013).
 */
export function sharedFixtureWorld(): FixtureWorld {
  shared ??= createFixtureWorld({
    now: systemClock,
    session: sharedFixtureSession,
    sampleBookings: true,
  });
  return shared;
}

export function releaseSeats<Seat extends BookingSeat>(
  seats: Seat[],
  releasedAt: IsoInstant,
): Seat[] {
  return seats.map((seat) => (seat.releasedAt === null ? { ...seat, releasedAt } : seat));
}

/** Lowest label first: how a cafe's stations are listed and allocated. */
export function byLabel(a: Station, b: Station): number {
  return a.label.localeCompare(b.label, 'en');
}

/** An area of the dataset as a cafe's record embeds it, or null when there is none. */
export function findPartnerArea(matches: (area: Area) => boolean): PartnerArea | null {
  const area = bengaluru.areas.find(matches);
  const city = bengaluru.cities.find((candidate) => candidate.slug === area?.citySlug);
  if (area === undefined || city === undefined) {
    return null;
  }
  return {
    id: area.id,
    slug: area.slug,
    name: area.name,
    citySlug: city.slug,
    cityName: city.name,
    cityIsLive: city.isLive,
  };
}

function partnerArea(slug: Slug): PartnerArea {
  const area = findPartnerArea((candidate) => candidate.slug === slug);
  if (area === null) {
    throw new RangeError(`Unknown area in fixtures: ${slug}`);
  }
  return area;
}

/** One of the six public cafes with what only its own people see (spec 08 §A cafe's settings). */
function listedCafe(cafe: Cafe): FixtureCafe {
  return {
    id: cafe.id,
    slug: cafe.slug,
    name: cafe.name,
    status: cafe.status,
    firstPublishedAt: LISTED_AT,
    area: partnerArea(cafe.area.slug),
    addressLine: cafe.addressLine,
    lat: cafe.lat,
    lng: cafe.lng,
    description: cafe.description,
    amenities: cafe.amenities,
    whatsapp: cafe.whatsapp,
    mapsUrl: cafe.mapsUrl,
    appBookingsEnabled: cafe.appBookingsEnabled,
    appBookingsApprovedAt: LISTED_AT,
    suspendedAt: null,
    appNoticeMinutes: cafe.appNoticeMinutes,
    noShowGraceMinutes: cafe.noShowGraceMinutes,
    images: cafe.images,
    hours: cafe.hours,
    tiers: cafe.tiers.map((tier) => ({
      id: tier.id,
      kind: tier.kind,
      name: tier.name,
      description: tier.description,
      hourlyRatePaise: tier.hourlyRatePaise,
      groupRatesPaise: tier.groupRatesPaise,
      specs: tier.specs,
      sortOrder: tier.sortOrder,
      stations: bengaluru.stations
        .filter((station) => station.tierId === tier.id)
        .map((station) => ({ ...station })),
    })),
    gameIds: cafe.games.map((game) => game.id).sort(),
  };
}

/** The draft of spec 08: public nowhere, so it lives here and not in the public dataset. */
function levelUpLounge(): FixtureCafe {
  const area = partnerArea('btm-layout');
  const weekdays: Weekday[] = [0, 1, 2, 3, 4, 5, 6];
  const games: Slug[] = ['valorant', 'counter-strike-2', 'ea-sports-fc-26', 'gta-v'];
  return {
    id: LEVEL_UP_ID,
    slug: 'level-up-btm',
    name: 'Level Up Lounge',
    status: 'draft',
    firstPublishedAt: null,
    area,
    addressLine: '16th Main, BTM Layout 2nd Stage',
    lat: 12.9166,
    lng: 77.6101,
    description:
      'A small neighbourhood cafe on 16th Main in BTM Layout with six Standard PCs and two PS5 setups. The PCs line one wall and the consoles share a sofa corner. Snacks come from the counter.',
    amenities: ['ac', 'food'],
    whatsapp: null,
    mapsUrl: 'https://maps.google.com/?q=12.9166,77.6101',
    appBookingsEnabled: false,
    appBookingsApprovedAt: null,
    suspendedAt: null,
    appNoticeMinutes: CAFE_BOOKING_RULES.noticeDefaultMinutes,
    noShowGraceMinutes: CAFE_BOOKING_RULES.graceDefaultMinutes,
    images: [],
    hours: weekdays.map((weekday) => ({
      weekday,
      opensAt: '11:00',
      closesAt: '23:00',
      isOvernight: false,
    })),
    tiers: [
      levelUpTier(1, {
        kind: 'pc',
        name: 'Standard PC',
        description: 'Everyday competitive PCs on 144 Hz monitors.',
        hourlyRatePaise: 7000,
        groupRatesPaise: [],
        specs: { gpu: 'RTX 4060', refresh_rate: '144 Hz' },
        labelPrefix: 'STD',
        // Two of the six are pledged to the app, and the last is out of service.
        stations: ['pledged', 'pledged', 'unpledged', 'unpledged', 'unpledged', 'inactive'],
      }),
      levelUpTier(2, {
        kind: 'ps5',
        name: 'PS5',
        description: 'PS5 consoles on 4K TVs.',
        hourlyRatePaise: 13000,
        groupRatesPaise: [],
        specs: { display: '4K TV' },
        labelPrefix: 'PS5',
        stations: ['unpledged', 'unpledged'],
      }),
    ],
    gameIds: bengaluru.games
      .filter((game) => games.includes(game.slug))
      .map((game) => game.id)
      .sort(),
  };
}

function levelUpTier(
  tierNo: number,
  seed: Omit<PartnerTier, 'id' | 'sortOrder' | 'stations'> & {
    labelPrefix: string;
    stations: ('pledged' | 'unpledged' | 'inactive')[];
  },
): PartnerTier {
  const { labelPrefix, stations, ...tier } = seed;
  const id = fixtureId(`37${tierNo}`);
  return {
    ...tier,
    id,
    sortOrder: tierNo - 1,
    stations: stations.map((state, index) => ({
      id: fixtureId(`37${tierNo}0${index + 1}`),
      tierId: id,
      label: `${labelPrefix}-0${index + 1}`,
      isActive: state !== 'inactive',
      isAppBookable: state === 'pledged',
    })),
  };
}

/** The invites that make the owner and staff test numbers members at their first sign-in (spec 08). */
function seededInvites(): StoredInvite[] {
  const pending = {
    invitedAt: LISTED_AT,
    expiresAt: INVITES_EXPIRE_AT,
    acceptedAt: null,
    revokedAt: null,
  };
  return [
    { id: fixtureId(601), cafeId: PIXEL_DEN_ID, phone: OWNER_PHONE, role: 'owner', ...pending },
    { id: fixtureId(602), cafeId: LEVEL_UP_ID, phone: OWNER_PHONE, role: 'owner', ...pending },
    { id: fixtureId(603), cafeId: PIXEL_DEN_ID, phone: STAFF_PHONE, role: 'staff', ...pending },
  ];
}
