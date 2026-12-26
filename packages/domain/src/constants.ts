import type { Slug } from './scalars';

export const DEFAULT_CITY_SLUG: Slug = 'bengaluru';

/** IST is UTC+05:30 with no daylight saving, so the domain treats it as a fixed offset (ADR 0009). */
export const IST_OFFSET_MINUTES = 330;

/**
 * The booking rules `create_booking` enforces in SQL (spec 03). A pgTAP test and `constants.test.ts`
 * both pin these numbers, so changing one side without the other fails CI.
 */
export const BOOKING_RULES = {
  minMinutes: 30,
  maxMinutes: 360,
  stepMinutes: 30,
  minSeats: 1,
  maxSeats: 10,
  minLeadMinutes: 5,
  maxLeadDays: 30,
  holdMinutes: 10,
  /** Live holds one account may have at once; a fourth `create_booking` is `GG009`. */
  maxLiveHolds: 3,
  /** Upcoming bookings (confirmed or live held) one account may have; the next is `GG009`. */
  maxUpcomingBookings: 10,
} as const;

/**
 * What a listing may hold. The listing functions of spec 03 refuse the same limits with `GG011`, and
 * pgTAP 008 tries their edges.
 */
export const LISTING_RULES = {
  cafeNameMin: 2,
  cafeNameMax: 80,
  addressMin: 3,
  addressMax: 200,
  descriptionMax: 1200,
  amenitiesMax: 12,
  mapsUrlMax: 500,
  /** Google Maps links only, so a listing cannot send players to any other site. */
  mapsUrlPrefixes: [
    'https://maps.app.goo.gl/',
    'https://goo.gl/maps/',
    'https://maps.google.com/',
    'https://www.google.com/maps',
    'https://google.com/maps',
  ],
  latMin: 6,
  latMax: 37.5,
  lngMin: 68,
  lngMax: 97.5,
  tierNameMin: 2,
  tierNameMax: 40,
  tierDescriptionMax: 300,
  tierSortOrderMax: 99,
  hourlyRateMinPaise: 1000,
  hourlyRateMaxPaise: 500000,
  /** Rates for 2, 3 and 4 players on one station, beside the hourly rate for one (ADR 0019). */
  groupRatesMax: 3,
  /** What players share a screen on; PS4 is `other`. */
  groupRateKinds: ['ps5', 'xbox', 'switch', 'other'],
  specsMaxKeys: 12,
  specValueMax: 60,
  stationLabelMax: 16,
  stationsPerCall: 50,
  gamesMax: 60,
} as const;

/** The bounds and defaults of a cafe's own booking rules, as the checks on `cafes` hold them (ADR 0016). */
export const CAFE_BOOKING_RULES = {
  noticeMinMinutes: 30,
  noticeMaxMinutes: 1440,
  noticeStepMinutes: 30,
  noticeDefaultMinutes: 180,
  graceMinMinutes: 5,
  graceMaxMinutes: 60,
  graceDefaultMinutes: 15,
} as const;

/** What the counter functions of spec 03 accept in one call; pgTAP 009 tries the edges. */
export const COUNTER_RULES = {
  /** The longest range `partner_bookings` reads. */
  boardMaxDays: 8,
  acknowledgeMaxIds: 100,
} as const;

/** What the operator functions of spec 03 allow; pgTAP 009 again. */
export const OPERATOR_RULES = {
  /** How long after a booking ended its booker's number can still be looked up. */
  bookerPhoneWindowHours: 24,
  /** How old an unacknowledged booking is before the founder hears of it (ADR 0016). */
  unacknowledgedDefaultMinutes: 10,
} as const;

/** `cafe_invites.expires_at` defaults to this long after the invite. */
export const INVITE_RULES = { expiryDays: 14 } as const;

/**
 * The partner terms an owner accepts before the cafe is listed. A draft until counsel's text replaces
 * it; the new text gets a new version, so earlier acceptances keep saying what was accepted.
 */
export const PARTNER_TERMS_VERSION = '2026-11-17-draft';
