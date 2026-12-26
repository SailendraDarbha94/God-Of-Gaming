import type {
  CafeDetailsInput,
  CafeInvite,
  CafeMember,
  CafeMemberRole,
  CafeStatus,
  InviteInput,
  IsoInstant,
  NewCafeInput,
  OpeningHours,
  PartnerBooking,
  PartnerCafe,
  PartnerCafeSummary,
  Slug,
  StationInput,
  TierInput,
  Uuid,
} from '@gog/domain';

/** A membership that accepting an invite created. */
export interface AcceptedInvite {
  cafeId: Uuid;
  role: CafeMemberRole;
}

/**
 * Who the caller is and which cafes are theirs (spec 04 §Partner). Failures are `PartnerError` for
 * everything the database answered (`auth_required` when signed out) and `DataError` for transport.
 */
export interface PartnerRepository {
  isOperator(): Promise<boolean>;
  /** Joins every cafe that invited the caller's number; safe to call again. */
  acceptInvites(): Promise<AcceptedInvite[]>;
  /** The caller's cafes by name, whatever their status; every cafe for an operator. */
  listMyCafes(): Promise<PartnerCafeSummary[]>;
  /** `PartnerError('not_found')` for someone with no role there, as for an unknown id. */
  getCafe(cafeId: Uuid): Promise<PartnerCafe>;
}

/**
 * What a cafe looks like and whether it is listed: owners and operators, unless a method says
 * otherwise. Without a role at the cafe every call is `not_found`, with another role `forbidden`; input
 * that breaks a rule is `invalid_input`, which the validators of `@gog/domain` catch first. Writes return
 * ids and never the cafe: read it again with `getCafe`.
 */
export interface ListingRepository {
  /** Operators only: a draft with no hours, stations or members. `conflict` when the slug is taken. */
  createCafe(input: NewCafeInput): Promise<Uuid>;
  /** Operators only, and only before the first publish (`invalid_state` after it). */
  setSlug(cafeId: Uuid, slug: Slug): Promise<void>;
  updateDetails(cafeId: Uuid, input: CafeDetailsInput): Promise<void>;
  /** Creates the tier when `input.id` is null. `conflict` when another tier of the cafe has the name. */
  saveTier(cafeId: Uuid, input: TierInput): Promise<Uuid>;
  /** `conflict` once the tier has ever been booked. */
  deleteTier(tierId: Uuid): Promise<void>;
  /** New stations are in service and not pledged to the app. */
  addStations(tierId: Uuid, labels: string[]): Promise<Uuid[]>;
  /** The label and the pledge. */
  updateStation(stationId: Uuid, input: StationInput): Promise<void>;
  /** `conflict` once the station has ever been booked. */
  deleteStation(stationId: Uuid): Promise<void>;
  /** Replaces the week. `conflict`, and nothing changes, when a booking would fall outside it. */
  setHours(cafeId: Uuid, hours: OpeningHours[]): Promise<void>;
  setGames(cafeId: Uuid, gameIds: Uuid[]): Promise<void>;
  /** Owners only: an operator cannot accept for a cafe. */
  acceptTerms(cafeId: Uuid, version: string): Promise<void>;
  /**
   * Draft to live (operators only), live to paused and back. `not_ready` when `publishChecklist` is not
   * clear, `invalid_state` for any other change.
   */
  setStatus(cafeId: Uuid, status: CafeStatus): Promise<void>;
}

/** Who works at a cafe: owners and operators, except that anyone may remove themselves. */
export interface MembershipRepository {
  /** Owners first, then by joining date. */
  listMembers(cafeId: Uuid): Promise<CafeMember[]>;
  /** Those still pending: not accepted, revoked or expired. */
  listInvites(cafeId: Uuid): Promise<CafeInvite[]>;
  /** `conflict` when the number belongs to a member or already has a pending invite. */
  invite(input: InviteInput): Promise<Uuid>;
  /** `invalid_state` once it was accepted or revoked. */
  revokeInvite(inviteId: Uuid): Promise<void>;
  /** Only an operator removes another owner; nobody removes the last one (`last_owner`). */
  removeMember(cafeId: Uuid, userId: Uuid): Promise<void>;
  /** Only an operator demotes another owner; nobody demotes the last one (`last_owner`). */
  setMemberRole(cafeId: Uuid, userId: Uuid, role: CafeMemberRole): Promise<void>;
}

/**
 * The counter's bookings, and what the founder sees across every cafe. No booking here says who the
 * player is (ADR 0017).
 */
export interface CounterRepository {
  /**
   * The cafe's bookings and blocks that overlap `[from, to)`, eight days at most, whatever their status;
   * and every unacknowledged confirmed app booking that has not ended, however far ahead. By start.
   */
  listBookings(
    cafeId: Uuid,
    range: { from: IsoInstant; to: IsoInstant },
  ): Promise<PartnerBooking[]>;
  /** Owners and staff: marks app bookings as seen and answers how many were not before. */
  acknowledge(cafeId: Uuid, bookingIds: Uuid[]): Promise<number>;
  /** Operators: the unacknowledged bookings of every cafe made at least that long ago, soonest first. */
  listUnacknowledged(olderThanMinutes: number): Promise<PartnerBooking[]>;
  /**
   * Operators: the booker's number as digits, and a record that it was looked up. `invalid_state` for a
   * counter block and from a day after the booking ended.
   */
  bookerPhone(bookingId: Uuid): Promise<string>;
}

export interface PartnerRepositories {
  partner: PartnerRepository;
  listing: ListingRepository;
  membership: MembershipRepository;
  counter: CounterRepository;
}
