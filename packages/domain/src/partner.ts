import { z } from 'zod';
import { CafeImage, OpeningHours } from './entities';
import {
  BlockKind,
  BookingSource,
  BookingStatus,
  CafeMemberRole,
  CafeStatus,
  PartnerRole,
  StationKind,
} from './enums';
import { IsoInstant, Paise, Slug, Uuid } from './scalars';

/**
 * What a cafe's own people see (spec 02 §Partner entities). These come from the partner functions of
 * spec 03, never from the public catalog, and none of them carries anything about a player (ADR 0017).
 */

/** `isAppBookable` is the cafe's pledge: the app may sell this station (ADR 0016). */
export const Station = z.object({
  id: Uuid,
  tierId: Uuid,
  label: z.string(),
  isActive: z.boolean(),
  isAppBookable: z.boolean(),
});
export type Station = z.infer<typeof Station>;

/** Every station of the tier, inactive and unpledged ones included, unlike the public `StationTier`. */
export const PartnerTier = z.object({
  id: Uuid,
  kind: StationKind,
  name: z.string(),
  description: z.string().nullable(),
  hourlyRatePaise: Paise,
  groupRatesPaise: z.array(Paise),
  specs: z.record(z.string(), z.string()),
  sortOrder: z.number().int(),
  stations: z.array(Station),
});
export type PartnerTier = z.infer<typeof PartnerTier>;

export const CafeClosure = z.object({
  id: Uuid,
  startsAt: IsoInstant,
  endsAt: IsoInstant,
  note: z.string().nullable(),
});
export type CafeClosure = z.infer<typeof CafeClosure>;

export const TermsAcceptance = z.object({
  version: z.string(),
  acceptedAt: IsoInstant,
});
export type TermsAcceptance = z.infer<typeof TermsAcceptance>;

export const PartnerArea = z.object({
  id: Uuid,
  slug: Slug,
  name: z.string(),
  citySlug: Slug,
  cityName: z.string(),
  cityIsLive: z.boolean(),
});
export type PartnerArea = z.infer<typeof PartnerArea>;

/** One cafe whatever its status, with the caller's own `role` there. */
export const PartnerCafe = z.object({
  id: Uuid,
  slug: Slug,
  name: z.string(),
  status: CafeStatus,
  firstPublishedAt: IsoInstant.nullable(),
  role: PartnerRole,
  area: PartnerArea,
  addressLine: z.string(),
  lat: z.number(),
  lng: z.number(),
  description: z.string(),
  amenities: z.array(z.string()),
  whatsapp: z.string().nullable(),
  mapsUrl: z.string().nullable(),
  appBookingsEnabled: z.boolean(),
  appBookingsApprovedAt: IsoInstant.nullable(),
  suspendedAt: IsoInstant.nullable(),
  /** When the cafe last completed an app booking it had checked in: the visit's test booking. */
  counterTestedAt: IsoInstant.nullable(),
  appNoticeMinutes: z.number().int(),
  noShowGraceMinutes: z.number().int(),
  images: z.array(CafeImage),
  hours: z.array(OpeningHours),
  tiers: z.array(PartnerTier),
  gameIds: z.array(Uuid),
  /** Those that have not ended, soonest first. */
  closures: z.array(CafeClosure),
  /** The latest acceptance by someone who is an owner now. */
  terms: TermsAcceptance.nullable(),
});
export type PartnerCafe = z.infer<typeof PartnerCafe>;

/** One row of "My cafes". `unacknowledgedCount` counts app bookings nobody at the cafe has seen. */
export const PartnerCafeSummary = z.object({
  id: Uuid,
  slug: Slug,
  name: z.string(),
  status: CafeStatus,
  areaName: z.string(),
  role: PartnerRole,
  appBookingsEnabled: z.boolean(),
  unacknowledgedCount: z.number().int().nonnegative(),
});
export type PartnerCafeSummary = z.infer<typeof PartnerCafeSummary>;

export const CafeMember = z.object({
  userId: Uuid,
  role: CafeMemberRole,
  displayName: z.string().nullable(),
  phoneLast4: z.string().regex(/^\d{4}$/),
  joinedAt: IsoInstant,
  isSelf: z.boolean(),
});
export type CafeMember = z.infer<typeof CafeMember>;

/** `phone` is digits without `+`, like every stored phone; `formatPhoneDigits` renders it. */
export const CafeInvite = z.object({
  id: Uuid,
  phone: z.string(),
  role: CafeMemberRole,
  invitedAt: IsoInstant,
  expiresAt: IsoInstant,
});
export type CafeInvite = z.infer<typeof CafeInvite>;

export const PartnerBookingSeat = z.object({
  stationId: Uuid,
  stationLabel: z.string(),
  startsAt: IsoInstant,
  endsAt: IsoInstant,
  /** Set once the seat no longer keeps its station. */
  releasedAt: IsoInstant.nullable(),
});
export type PartnerBookingSeat = z.infer<typeof PartnerBookingSeat>;

/**
 * An app booking or a counter block (`source`) as the cafe sees it. Nothing here says who the player is;
 * `code` is how the desk and the player know they mean the same booking (ADR 0017).
 */
export const PartnerBooking = z.object({
  id: Uuid,
  /** `bookingCode(id)`. */
  code: z.string(),
  cafe: z.object({ id: Uuid, name: z.string() }),
  tier: z.object({ id: Uuid, name: z.string(), kind: StationKind }),
  source: BookingSource,
  /** Null on an app booking. */
  blockKind: BlockKind.nullable(),
  /** A counter block's; never a phone number. */
  note: z.string().nullable(),
  status: BookingStatus,
  startsAt: IsoInstant,
  endsAt: IsoInstant,
  seatCount: z.number().int(),
  /** How many play, where the price depended on it. */
  playerCount: z.number().int().nullable(),
  /** Both amounts are 0 on a counter block, which the app sells nothing of. */
  hourlyRatePaise: Paise,
  totalPaise: Paise,
  holdExpiresAt: IsoInstant.nullable(),
  createdAt: IsoInstant,
  acknowledgedAt: IsoInstant.nullable(),
  checkedInAt: IsoInstant.nullable(),
  /** When it became cancelled, a no-show or completed. */
  closedAt: IsoInstant.nullable(),
  /** The cafe's reason for cancelling; null when the player cancelled. */
  cancelReason: z.string().nullable(),
  /** The cafe's grace period when the booking was made; null on a counter block. */
  noShowGraceMinutes: z.number().int().nullable(),
  seats: z.array(PartnerBookingSeat),
});
export type PartnerBooking = z.infer<typeof PartnerBooking>;
