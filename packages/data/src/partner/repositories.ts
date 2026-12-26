import type {
  AppBookingRulesInput,
  CafeDetailsInput,
  CafeInvite,
  CafeMember,
  CafeMemberRole,
  CafeStatus,
  ClosureInput,
  CounterBlockInput,
  InviteInput,
  IsoInstant,
  Minutes,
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
  /**
   * In or out of service; staff too. `conflict` when app bookings that have not ended are on a station
   * that would go out.
   */
  setStationActive(stationId: Uuid, isActive: boolean): Promise<void>;
  /**
   * The app-bookings switch. Staff may switch it off and not on. `not_ready` when `appBookingsChecklist`
   * is not clear.
   */
  setAppBookings(cafeId: Uuid, isEnabled: boolean): Promise<void>;
  /**
   * Operators: lets the owner switch app bookings on, once `approvalChecklist` is clear (`not_ready`).
   * Withdrawing it also switches them off.
   */
  approveAppBookings(cafeId: Uuid, isApproved: boolean): Promise<void>;
  /**
   * Operators: hides the cafe and switches its app bookings off, and nobody can undo either until it is
   * lifted. `invalid_state` when nothing would change.
   */
  suspendCafe(cafeId: Uuid, isSuspended: boolean): Promise<void>;
  /** The notice and the grace period, for bookings made from now on. */
  setAppBookingRules(cafeId: Uuid, rules: AppBookingRulesInput): Promise<void>;
  /** `conflict` when app bookings overlap it. */
  addClosure(input: ClosureInput): Promise<Uuid>;
  removeClosure(closureId: Uuid): Promise<void>;
  /**
   * Operators: uploads a photo and puts it at the end of the listing; the first one is the cover. `alt`
   * says what it shows and may be empty. `invalid_input` beyond the limits of `LISTING_RULES`.
   */
  addImage(cafeId: Uuid, file: Blob, alt: string): Promise<Uuid>;
  /**
   * Operators: takes a photo off the listing and deletes its file. `DataError('rejected')` when the
   * listing no longer shows it but the file could not be deleted.
   */
  removeImage(imageId: Uuid): Promise<void>;
  /** Operators: each of the cafe's photos once, the cover first; `invalid_input` for any other list. */
  reorderImages(cafeId: Uuid, imageIds: Uuid[]): Promise<void>;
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
 * player is (ADR 0017). Owners, staff and operators, unless a method says otherwise.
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
  /**
   * Takes stations off sale for a walk-in, a repair or anything else of the cafe's own, whatever the
   * hours or the app-bookings switch say. `not_enough_seats` when a chosen station is taken then, or too
   * few are free to pick from.
   */
  createBlock(input: CounterBlockInput): Promise<PartnerBooking>;
  /**
   * `not_enough_seats` when one of its stations is taken in the time added; `invalid_state` for an app
   * booking, and from half an hour after the block ended.
   */
  extendBlock(bookingId: Uuid, minutes: Minutes): Promise<PartnerBooking>;
  /**
   * The squad of an app booking is at the desk; that also marks the booking as seen. From half an hour
   * before the start until a day after the end, `invalid_state` outside that and for a block.
   */
  checkIn(bookingId: Uuid): Promise<PartnerBooking>;
  /**
   * The squad never came, which frees its stations. Only once the booking's grace period is over, and
   * until a day after its end; `invalid_state` before, after, once checked in, and for a block.
   */
  markNoShow(bookingId: Uuid): Promise<PartnerBooking>;
  /**
   * Moves one station of a booking or block to another of its tier for the time that is left, at the
   * same price. `not_enough_seats` when that one is taken then; `invalid_input` when it is out of
   * service, of another tier, or one this booking was on before.
   */
  moveSeat(bookingId: Uuid, fromStationId: Uuid, toStationId: Uuid): Promise<PartnerBooking>;
  /** Ends it, and before its time that frees the stations. An app booking must be checked in. */
  complete(bookingId: Uuid): Promise<PartnerBooking>;
  /** Cancels a booking or block for the cafe. The player reads the reason, so only a block needs none. */
  cancelAsCafe(bookingId: Uuid, reason: string | null): Promise<PartnerBooking>;
  /** Operators: the unacknowledged bookings of every cafe made at least that long ago, soonest first. */
  listUnacknowledged(olderThanMinutes: number): Promise<PartnerBooking[]>;
  /**
   * Operators: the app bookings that a cafe cancelled in the last hours and that were not to start more
   * than an hour ago, soonest first.
   */
  listCafeCancellations(sinceHours: number): Promise<PartnerBooking[]>;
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
