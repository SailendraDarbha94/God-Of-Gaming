import { z } from 'zod';

export const StationKind = z.enum(['pc', 'ps5', 'xbox', 'switch', 'vr', 'sim_racing', 'other']);
export type StationKind = z.infer<typeof StationKind>;

export const CafeStatus = z.enum(['draft', 'live', 'paused']);
export type CafeStatus = z.infer<typeof CafeStatus>;

export const BookingStatus = z.enum([
  'held',
  'confirmed',
  'cancelled',
  'expired',
  'completed',
  'no_show',
]);
export type BookingStatus = z.infer<typeof BookingStatus>;

export const BookingSource = z.enum(['app', 'counter']);
export type BookingSource = z.infer<typeof BookingSource>;

/** Why a counter block exists; mirrors `booking_block_kind` in SQL. */
export const BlockKind = z.enum(['walk_in', 'phone', 'other_app', 'maintenance', 'event', 'other']);
export type BlockKind = z.infer<typeof BlockKind>;

/** What a member of a cafe is there; mirrors `cafe_member_role` in SQL. */
export const CafeMemberRole = z.enum(['owner', 'staff']);
export type CafeMemberRole = z.infer<typeof CafeMemberRole>;

/** What a caller is at a cafe, as SQL `cafe_role()` answers: a member's role, or a platform operator. */
export const PartnerRole = z.enum(['owner', 'staff', 'operator']);
export type PartnerRole = z.infer<typeof PartnerRole>;

/** Display names for station kinds; the apps render these, the database never sees them. */
export const STATION_KIND_LABELS: Readonly<Record<StationKind, string>> = {
  pc: 'PC',
  ps5: 'PlayStation 5',
  xbox: 'Xbox',
  switch: 'Nintendo Switch',
  vr: 'VR',
  sim_racing: 'Sim racing',
  other: 'Other',
};

/** Display names for the kinds of counter block, as staff read them on the board. */
export const BLOCK_KIND_LABELS: Readonly<Record<BlockKind, string>> = {
  walk_in: 'Walk-in',
  phone: 'Phone or WhatsApp',
  other_app: 'Another app',
  maintenance: 'Maintenance',
  event: 'Private event',
  other: 'Other',
};

/**
 * Copy for the amenity slugs of spec 08. Amenities stay free text in the catalog (`text[]`, edited
 * in the dashboard), so this is a lookup, not an enum: both apps label the known slugs the same way
 * and read anything new through `amenityLabel`'s fallback until it is added here.
 */
export const AMENITY_LABELS: Readonly<Record<string, string>> = {
  ac: 'Air conditioning',
  parking: 'Parking',
  food: 'Food',
  cafe: 'Cafe',
  'private-room': 'Private room',
  'streaming-setup': 'Streaming setup',
  'tournament-ready': 'Tournament ready',
  'wheelchair-access': 'Wheelchair access',
  'late-night': 'Open late',
};

/** Known amenity slugs get their label; an unknown slug reads as words (`rooftop-seating` → "Rooftop seating"). */
export function amenityLabel(slug: string): string {
  const known = Object.hasOwn(AMENITY_LABELS, slug) ? AMENITY_LABELS[slug] : undefined;
  if (known !== undefined) {
    return known;
  }
  const words = slug.replace(/-/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
