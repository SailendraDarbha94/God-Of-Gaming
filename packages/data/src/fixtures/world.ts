import {
  istToInstant,
  PartnerCafe,
  PartnerError,
  type Booking,
  type BookingSeat,
  type Cafe,
  type CafeMemberRole,
  type IsoInstant,
  type PartnerArea,
  type PartnerCafeSummary,
  type PartnerRole,
  type PartnerTier,
  type Slug,
  type Uuid,
  type Weekday,
} from '@gog/domain';
import type { AuthSession } from '../auth/gateway';
import { byName } from '../by-name';
import { systemClock, type Clock } from '../clock';
import { bengaluru, fixtureId } from './bengaluru';
import { FixtureSessionStore, sharedFixtureSession, type SessionReader } from './session-store';

/**
 * A cafe as the database stores it. The caller's role and what `partner_cafe` derives (the counter
 * test, closures, terms) are added when it is read.
 */
export type FixtureCafe = Omit<PartnerCafe, 'role' | 'counterTestedAt' | 'closures' | 'terms'>;

export interface StoredBooking {
  userId: Uuid;
  booking: Booking;
}

export interface CafeMembership {
  cafeId: Uuid;
  role: CafeMemberRole;
}

interface StoredMembership extends CafeMembership {
  userId: Uuid;
}

interface StoredInvite extends CafeMembership {
  id: Uuid;
  /** Digits without `+`, like every stored phone. */
  phone: string;
  expiresAt: IsoInstant;
  acceptedAt: IsoInstant | null;
}

export interface FixtureWorldOptions {
  now: Clock;
  /** Who is signed in; the auth gateway made for this world writes it. */
  session?: FixtureSessionStore | undefined;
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

/** Thirty minutes' notice everywhere except Clutch Arena, so the apps show a longer one somewhere. */
const LONG_NOTICE: Readonly<Record<Slug, number>> = { 'clutch-arena-marathahalli': 180 };

/**
 * The mutable state the fixture repositories share, so what one of them writes the others read, as
 * with one database: the seven cafes with every station, memberships, invites, and the bookings with
 * their seats (spec 04 §Fixture world). Its operations follow the SQL functions step by step and
 * throw the same codes, so the contract suites hold both implementations to one behaviour. A fixture
 * session is always a code sign-in, so nothing here mirrors `is_otp_session`; pgTAP and the Supabase
 * contract run cover that rule.
 */
export class FixtureWorld {
  readonly now: Clock;
  readonly session: FixtureSessionStore;
  readonly cafes: readonly FixtureCafe[] = [
    ...bengaluru.cafes.map(listedCafe),
    levelUpLounge(),
  ].sort(byName);
  readonly bookings = new Map<Uuid, StoredBooking>();
  private readonly memberships: StoredMembership[] = [];
  private readonly invites: StoredInvite[] = seededInvites();
  private bookingSequence = 0;

  constructor(options: FixtureWorldOptions) {
    this.now = options.now;
    this.session = options.session ?? new FixtureSessionStore();
  }

  /** Deterministic ids: `…-000000900001`, `…-000000900002`, … */
  nextBookingId(): Uuid {
    this.bookingSequence += 1;
    return fixtureId(`9${this.bookingSequence.toString().padStart(5, '0')}`);
  }

  /** `expire_holds`: lapsed holds become `expired` and their seats are released. */
  expireHolds(now: IsoInstant): void {
    const nowMs = Date.parse(now);
    for (const stored of this.bookings.values()) {
      const { booking } = stored;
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

  /**
   * `accept_cafe_invites`: every pending invite to the caller's number becomes a membership. Returns
   * the memberships it created, so someone who is already a member gets nothing for that cafe.
   */
  acceptInvites(caller: AuthSession, now: IsoInstant): CafeMembership[] {
    const created: CafeMembership[] = [];
    for (const invite of this.invites) {
      if (
        invite.phone !== caller.phone ||
        invite.acceptedAt !== null ||
        Date.parse(invite.expiresAt) <= Date.parse(now)
      ) {
        continue;
      }
      invite.acceptedAt = now;
      if (this.membershipOf(caller, invite.cafeId) === undefined) {
        const { cafeId, role } = invite;
        this.memberships.push({ userId: caller.userId, cafeId, role });
        created.push({ cafeId, role });
      }
    }
    return created;
  }

  /** `partner_cafes`: every cafe for an operator, otherwise the caller's own, by name. */
  partnerCafes(caller: AuthSession, now: IsoInstant): PartnerCafeSummary[] {
    return this.cafes.flatMap((cafe) => {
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
  partnerCafe(caller: AuthSession, cafeId: Uuid): PartnerCafe {
    const cafe = this.cafes.find((candidate) => candidate.id === cafeId);
    const role = this.cafeRole(caller, cafeId);
    if (cafe === undefined || role === null) {
      throw new PartnerError('not_found', 'cafe not found');
    }
    // No operation of this world completes a booking, closes a cafe or accepts the terms yet.
    return PartnerCafe.parse({ ...cafe, role, counterTestedAt: null, closures: [], terms: null });
  }

  /** `cafe_role`: an operator is one at every cafe that exists; null for a stranger. */
  private cafeRole(caller: AuthSession, cafeId: Uuid): PartnerRole | null {
    if (this.isPlatformOperator(caller)) {
      return 'operator';
    }
    return this.membershipOf(caller, cafeId)?.role ?? null;
  }

  private membershipOf(caller: AuthSession, cafeId: Uuid): StoredMembership | undefined {
    return this.memberships.find(
      (membership) => membership.cafeId === cafeId && membership.userId === caller.userId,
    );
  }

  /** Confirmed app bookings that have not ended; no operation of this world acknowledges one yet. */
  private unacknowledgedCount(cafeId: Uuid, now: IsoInstant): number {
    return [...this.bookings.values()].filter(
      ({ booking }) =>
        booking.cafe.id === cafeId &&
        booking.source === 'app' &&
        booking.status === 'confirmed' &&
        Date.parse(booking.endsAt) > Date.parse(now),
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
  shared ??= createFixtureWorld({ now: systemClock, session: sharedFixtureSession });
  return shared;
}

export function releaseSeats(seats: BookingSeat[], releasedAt: IsoInstant): BookingSeat[] {
  return seats.map((seat) => (seat.releasedAt === null ? { ...seat, releasedAt } : seat));
}

function partnerArea(slug: Slug): PartnerArea {
  const area = bengaluru.areas.find((candidate) => candidate.slug === slug);
  const city = bengaluru.cities.find((candidate) => candidate.slug === area?.citySlug);
  if (area === undefined || city === undefined) {
    throw new RangeError(`Unknown area in fixtures: ${slug}`);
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
    appBookingsEnabled: true,
    appBookingsApprovedAt: LISTED_AT,
    suspendedAt: null,
    appNoticeMinutes: LONG_NOTICE[cafe.slug] ?? 30,
    noShowGraceMinutes: 15,
    images: cafe.images,
    hours: cafe.hours,
    tiers: cafe.tiers.map((tier) => ({
      id: tier.id,
      kind: tier.kind,
      name: tier.name,
      description: tier.description,
      hourlyRatePaise: tier.hourlyRatePaise,
      specs: tier.specs,
      sortOrder: tier.sortOrder,
      stations: bengaluru.stations.filter((station) => station.tierId === tier.id),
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
    appNoticeMinutes: 180,
    noShowGraceMinutes: 15,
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
  seed: Pick<PartnerTier, 'kind' | 'name' | 'description' | 'hourlyRatePaise' | 'specs'> & {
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
  const pending = { expiresAt: INVITES_EXPIRE_AT, acceptedAt: null };
  return [
    { id: fixtureId(601), cafeId: PIXEL_DEN_ID, phone: OWNER_PHONE, role: 'owner', ...pending },
    { id: fixtureId(602), cafeId: LEVEL_UP_ID, phone: OWNER_PHONE, role: 'owner', ...pending },
    { id: fixtureId(603), cafeId: PIXEL_DEN_ID, phone: STAFF_PHONE, role: 'staff', ...pending },
  ];
}
