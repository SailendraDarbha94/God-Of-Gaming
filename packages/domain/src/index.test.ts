import { describe, expect, it } from 'vitest';
import * as domain from './index';

/**
 * The runtime surface of the package, pinned so that a renamed or forgotten re-export is caught.
 * Types are not listed: they have no runtime presence.
 */
const PUBLIC_VALUES = [
  // scalars
  'Uuid',
  'Slug',
  'IsoInstant',
  'LocalDate',
  'HHMM',
  'Paise',
  'Minutes',
  'Weekday',
  // enums
  'StationKind',
  'CafeStatus',
  'BookingStatus',
  'BookingSource',
  'BlockKind',
  'BLOCK_KIND_LABELS',
  'CafeMemberRole',
  'PartnerRole',
  'STATION_KIND_LABELS',
  'AMENITY_LABELS',
  'amenityLabel',
  // entities
  'City',
  'Area',
  'OpeningHours',
  'StationTier',
  'Game',
  'CafeImage',
  'CafeRef',
  'PlaceRef',
  'CafeCard',
  'Cafe',
  'Promotion',
  'Profile',
  'isBookable',
  'mapsUrlFor',
  // booking
  'AvailabilitySlot',
  'AvailabilityRequest',
  'BookingRequest',
  'BookingSeat',
  'Booking',
  'effectiveLeadMinutes',
  'validateBookingRequest',
  'quote',
  'holdExpiresAt',
  'hasLapsed',
  'effectiveStatus',
  'bookingCode',
  'canTransition',
  // errors
  'BookingErrorCode',
  'BookingError',
  // partner
  'Station',
  'PartnerTier',
  'CafeClosure',
  'TermsAcceptance',
  'PartnerArea',
  'PartnerCafe',
  'PartnerCafeSummary',
  'CafeMember',
  'CafeInvite',
  'PartnerBookingSeat',
  'PartnerBooking',
  // partner errors
  'PartnerErrorCode',
  'PartnerError',
  // partner inputs
  'NewCafeInput',
  'CafeDetailsInput',
  'TierInput',
  'StationInput',
  'InviteInput',
  'validateNewCafe',
  'validateCafeDetails',
  'validateTier',
  'validateStation',
  'validateStationLabels',
  'validateInvite',
  'validateHours',
  // counter
  'openingDayOf',
  'boardRange',
  'isUnacknowledged',
  // listing rules
  'publishChecklist',
  'previewCafe',
  // phone
  'INDIA_DIAL_CODE',
  'normaliseIndianMobileInput',
  'toIndianMobileE164',
  'phoneDigits',
  'formatPhoneDigits',
  'whatsappUrl',
  'containsPhoneNumber',
  // result
  'ok',
  'err',
  // constants
  'DEFAULT_CITY_SLUG',
  'IST_OFFSET_MINUTES',
  'BOOKING_RULES',
  'LISTING_RULES',
  'CAFE_BOOKING_RULES',
  'COUNTER_RULES',
  'OPERATOR_RULES',
  'INVITE_RULES',
  'PARTNER_TERMS_VERSION',
  // time
  'istToInstant',
  'instantToIst',
  'parseHHMM',
  'formatHHMM',
  'addMinutes',
  'minutesBetween',
  'weekdayOf',
  'addDays',
  'formatWeekday',
  'formatWallClockTime',
  'formatIstTime',
  'formatIstDate',
  // hours
  'openingWindowFor',
  'isOpenDuring',
  'slotStarts',
  'groupHoursForDisplay',
  // money
  'formatPaise',
  'formatHourlyRate',
  // counts
  'formatCount',
  // slug
  'slugify',
];

describe('@gog/domain public surface', () => {
  it('re-exports exactly the documented values', () => {
    expect(Object.keys(domain).sort()).toEqual([...PUBLIC_VALUES].sort());
  });

  it('exports every spec 02 function as a function', () => {
    const functions = [
      'amenityLabel',
      'isBookable',
      'mapsUrlFor',
      'effectiveLeadMinutes',
      'validateBookingRequest',
      'validateNewCafe',
      'validateCafeDetails',
      'validateTier',
      'validateStation',
      'validateStationLabels',
      'validateInvite',
      'validateHours',
      'publishChecklist',
      'previewCafe',
      'quote',
      'holdExpiresAt',
      'hasLapsed',
      'effectiveStatus',
      'bookingCode',
      'canTransition',
      'openingDayOf',
      'boardRange',
      'isUnacknowledged',
      'ok',
      'err',
      'istToInstant',
      'instantToIst',
      'parseHHMM',
      'formatHHMM',
      'addMinutes',
      'minutesBetween',
      'weekdayOf',
      'addDays',
      'formatIstTime',
      'formatIstDate',
      'openingWindowFor',
      'isOpenDuring',
      'slotStarts',
      'groupHoursForDisplay',
      'formatPaise',
      'formatHourlyRate',
      'formatCount',
      'slugify',
      'normaliseIndianMobileInput',
      'toIndianMobileE164',
      'phoneDigits',
      'formatPhoneDigits',
      'whatsappUrl',
      'containsPhoneNumber',
    ] as const;
    for (const name of functions) {
      expect(typeof domain[name]).toBe('function');
    }
  });
});
