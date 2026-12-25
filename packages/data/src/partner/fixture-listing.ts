import {
  CAFE_BOOKING_RULES,
  isOpenDuring,
  LISTING_RULES,
  PartnerError,
  publishChecklist,
  Slug,
  validateCafeDetails,
  validateHours,
  validateNewCafe,
  validateStation,
  validateStationLabels,
  validateTier,
  type Booking,
  type CafeDetailsInput,
  type CafeStatus,
  type NewCafeInput,
  type OpeningHours,
  type PartnerArea,
  type PartnerRole,
  type StationInput,
  type TierInput,
  type Uuid,
} from '@gog/domain';
import { bengaluru } from '../fixtures/bengaluru';
import { settle } from '../fixtures/settle';
import {
  findPartnerArea,
  type FixtureCafe,
  type LocatedStation,
  type LocatedTier,
} from '../fixtures/world';
import { accepted, FixturePartnerSource } from './fixture-source';
import type { ListingRepository } from './repositories';

const EDITORS: readonly PartnerRole[] = ['owner', 'operator'];

/** `partner_terms_acceptances.terms_version`: a date, then words. */
const TERMS_VERSION = /^\d{4}-\d{2}-\d{2}(-[a-z0-9]+)*$/;

/** What `set_cafe_status` allows; publishing a draft is the operator's alone. */
const STATUS_CHANGES: Readonly<Record<CafeStatus, readonly CafeStatus[]>> = {
  draft: ['live'],
  live: ['paused'],
  paused: ['live'],
};

/**
 * The listing and publishing functions of spec 03 over a fixture world: the same checks in the same
 * order, so a call that fails for two reasons fails for the same one as in SQL. It keeps no audit log.
 */
export class FixtureListingRepository extends FixturePartnerSource implements ListingRepository {
  createCafe(input: NewCafeInput): Promise<Uuid> {
    return settle(() => {
      if (!this.world.isPlatformOperator(this.requireCaller())) {
        throw new PartnerError('forbidden', 'operators only');
      }
      const { areaId, ...cafe } = accepted(validateNewCafe(input));
      const area = this.requireArea(areaId);
      this.refuseTakenSlug(cafe.slug);
      const id = this.world.nextId('cafe');
      this.world.cafes.push({
        ...cafe,
        id,
        area,
        status: 'draft',
        firstPublishedAt: null,
        description: '',
        amenities: [],
        whatsapp: null,
        mapsUrl: null,
        appBookingsEnabled: false,
        appBookingsApprovedAt: null,
        suspendedAt: null,
        appNoticeMinutes: CAFE_BOOKING_RULES.noticeDefaultMinutes,
        noShowGraceMinutes: CAFE_BOOKING_RULES.graceDefaultMinutes,
        images: [],
        hours: [],
        tiers: [],
        gameIds: [],
      });
      return id;
    });
  }

  setSlug(cafeId: Uuid, slug: Slug): Promise<void> {
    return settle(() => {
      const cafe = this.requireCafe(cafeId, ['operator']);
      if (!Slug.safeParse(slug).success) {
        throw new PartnerError('invalid_input', 'slug: must be a slug');
      }
      if (cafe.firstPublishedAt !== null) {
        throw new PartnerError('invalid_state', 'the slug is frozen once the cafe was published');
      }
      this.refuseTakenSlug(slug, cafeId);
      cafe.slug = slug;
    });
  }

  updateDetails(cafeId: Uuid, input: CafeDetailsInput): Promise<void> {
    return settle(() => {
      const cafe = this.requireCafe(cafeId);
      const { areaId, ...details } = accepted(validateCafeDetails(input));
      Object.assign(cafe, { ...details, area: this.requireArea(areaId) });
    });
  }

  saveTier(cafeId: Uuid, input: TierInput): Promise<Uuid> {
    return settle(() => {
      const cafe = this.requireCafe(cafeId);
      const { id, ...tier } = accepted(validateTier(input));
      const existing = cafe.tiers.find((candidate) => candidate.id === id);
      if (id !== null && existing === undefined) {
        throw new PartnerError('not_found', 'tier not found');
      }
      if (cafe.tiers.some((other) => other.name === tier.name && other.id !== id)) {
        throw new PartnerError('conflict', 'name: another tier of the cafe has it');
      }
      if (existing !== undefined) {
        Object.assign(existing, tier);
        return existing.id;
      }
      const tierId = this.world.nextId('tier');
      cafe.tiers.push({ ...tier, id: tierId, stations: [] });
      return tierId;
    });
  }

  deleteTier(tierId: Uuid): Promise<void> {
    return settle(() => {
      const { cafe } = this.requireTier(tierId);
      if (this.bookings().some((booking) => booking.tier.id === tierId)) {
        throw new PartnerError('conflict', 'the tier has bookings');
      }
      cafe.tiers = cafe.tiers.filter((tier) => tier.id !== tierId);
    });
  }

  addStations(tierId: Uuid, labels: string[]): Promise<Uuid[]> {
    return settle(() => {
      const { tier } = this.requireTier(tierId);
      const added = accepted(validateStationLabels(labels));
      if (tier.stations.some((station) => added.includes(station.label))) {
        throw new PartnerError('conflict', 'labels: the tier already has one of them');
      }
      return added.map((label) => {
        const id = this.world.nextId('station');
        tier.stations.push({ id, tierId, label, isActive: true, isAppBookable: false });
        return id;
      });
    });
  }

  /** A new label also reaches the station's seats that are still to come. */
  updateStation(stationId: Uuid, input: StationInput): Promise<void> {
    return settle(() => {
      const { tier, station } = this.requireStation(stationId);
      const changed = accepted(validateStation(input));
      if (tier.stations.some((other) => other !== station && other.label === changed.label)) {
        throw new PartnerError('conflict', 'label: another station of the tier has it');
      }
      Object.assign(station, changed);
      const nowMs = Date.parse(this.now());
      for (const stored of this.world.bookings.values()) {
        if (Date.parse(stored.booking.endsAt) > nowMs) {
          const seats = stored.booking.seats.map((seat) =>
            seat.stationId === stationId && seat.releasedAt === null
              ? { ...seat, stationLabel: changed.label }
              : seat,
          );
          stored.booking = { ...stored.booking, seats };
        }
      }
    });
  }

  deleteStation(stationId: Uuid): Promise<void> {
    return settle(() => {
      const { tier } = this.requireStation(stationId);
      const isBooked = this.bookings().some((booking) =>
        booking.seats.some((seat) => seat.stationId === stationId),
      );
      if (isBooked) {
        throw new PartnerError('conflict', 'the station has bookings');
      }
      tier.stations = tier.stations.filter((station) => station.id !== stationId);
    });
  }

  setHours(cafeId: Uuid, hours: OpeningHours[]): Promise<void> {
    return settle(() => {
      const cafe = this.requireCafe(cafeId);
      const week = accepted(validateHours(hours));
      const now = this.now();
      this.world.expireHolds(now);
      const outside = this.bookings().filter(
        (booking) =>
          booking.cafe.id === cafeId &&
          (booking.status === 'confirmed' || booking.status === 'held') &&
          Date.parse(booking.endsAt) > Date.parse(now) &&
          !isOpenDuring(week, booking.startsAt, booking.endsAt),
      );
      if (outside.length > 0) {
        throw new PartnerError(
          'conflict',
          `hours: ${outside.length} app booking(s) would fall outside them`,
        );
      }
      cafe.hours = week;
    });
  }

  setGames(cafeId: Uuid, gameIds: Uuid[]): Promise<void> {
    return settle(() => {
      const cafe = this.requireCafe(cafeId);
      const chosen = [...new Set(gameIds)];
      if (chosen.length > LISTING_RULES.gamesMax) {
        throw new PartnerError('invalid_input', `game_ids: at most ${LISTING_RULES.gamesMax}`);
      }
      if (chosen.some((id) => !bengaluru.games.some((game) => game.id === id))) {
        throw new PartnerError('invalid_input', 'game_ids: no such game');
      }
      cafe.gameIds = chosen;
    });
  }

  acceptTerms(cafeId: Uuid, version: string): Promise<void> {
    return settle(() => {
      this.requireCafe(cafeId, ['owner']);
      if (!TERMS_VERSION.test(version)) {
        throw new PartnerError('invalid_input', 'terms_version: must start with its date');
      }
      const { userId } = this.requireCaller();
      this.world.termsAcceptances.push({ cafeId, userId, version, acceptedAt: this.now() });
    });
  }

  setStatus(cafeId: Uuid, status: CafeStatus): Promise<void> {
    return settle(() => {
      const cafe = this.requireCafe(cafeId);
      if (!STATUS_CHANGES[cafe.status].includes(status)) {
        throw new PartnerError('invalid_state', `a ${cafe.status} cafe cannot become ${status}`);
      }
      const caller = this.requireCaller();
      if (cafe.status === 'draft' && !this.world.isPlatformOperator(caller)) {
        throw new PartnerError('forbidden', 'only an operator publishes a cafe');
      }
      if (status === 'live') {
        const missing = publishChecklist(this.world.partnerCafe(caller, cafeId, this.now()));
        if (missing.length > 0) {
          throw new PartnerError('not_ready', `not ready to be listed: ${missing.join(', ')}`);
        }
        cafe.firstPublishedAt ??= this.now();
      }
      cafe.status = status;
    });
  }

  private requireCafe(cafeId: Uuid, roles = EDITORS): FixtureCafe {
    this.world.requireCafeRole(this.requireCaller(), cafeId, roles);
    return this.world.cafe(cafeId);
  }

  /** The row first, then the caller's role at its cafe, so a stranger cannot tell the two apart. */
  private requireTier(tierId: Uuid): LocatedTier {
    const caller = this.requireCaller();
    const located = this.world.locateTier(tierId);
    if (located === null) {
      throw new PartnerError('not_found', 'tier not found');
    }
    this.world.requireCafeRole(caller, located.cafe.id, EDITORS);
    return located;
  }

  private requireStation(stationId: Uuid): LocatedStation {
    const caller = this.requireCaller();
    const located = this.world.locateStation(stationId);
    if (located === null) {
      throw new PartnerError('not_found', 'station not found');
    }
    this.world.requireCafeRole(caller, located.cafe.id, EDITORS);
    return located;
  }

  private requireArea(areaId: Uuid): PartnerArea {
    const area = findPartnerArea((candidate) => candidate.id === areaId);
    if (area === null) {
      throw new PartnerError('invalid_input', 'area: no such area');
    }
    return area;
  }

  private refuseTakenSlug(slug: Slug, exceptCafeId?: Uuid): void {
    if (this.world.cafes.some((cafe) => cafe.slug === slug && cafe.id !== exceptCafeId)) {
      throw new PartnerError('conflict', 'slug: another cafe has it');
    }
  }

  private bookings(): Booking[] {
    return [...this.world.bookings.values()].map((stored) => stored.booking);
  }
}
