import { describe, expect, it } from 'vitest';
import {
  BOOKING_RULES,
  CAFE_BOOKING_RULES,
  COUNTER_RULES,
  DEFAULT_CITY_SLUG,
  INVITE_RULES,
  IST_OFFSET_MINUTES,
  LISTING_RULES,
  OPERATOR_RULES,
  PARTNER_TERMS_VERSION,
} from './constants';
import { Slug } from './scalars';

describe('constants', () => {
  it('launches in Bengaluru', () => {
    expect(DEFAULT_CITY_SLUG).toBe('bengaluru');
    expect(Slug.safeParse(DEFAULT_CITY_SLUG).success).toBe(true);
  });

  it('treats IST as a fixed +05:30 offset', () => {
    expect(IST_OFFSET_MINUTES).toBe(330);
  });

  // Pinned on purpose: `create_booking` in SQL enforces the same numbers and pgTAP pins them too, so
  // changing one side without the other fails CI (spec 02 §Constants).
  it('pins the booking rules shared with create_booking', () => {
    expect(BOOKING_RULES).toEqual({
      minMinutes: 30,
      maxMinutes: 360,
      stepMinutes: 30,
      minSeats: 1,
      maxSeats: 10,
      minLeadMinutes: 5,
      maxLeadDays: 30,
      holdMinutes: 10,
      maxLiveHolds: 3,
      maxUpcomingBookings: 10,
    });
  });

  // `check_cafe_basics`, `update_cafe_details`, `save_station_tier`, `add_stations`, `set_cafe_games`
  // and `add_cafe_image`, and the photo bucket; pgTAP 008 and 012 try the same edges.
  it('pins the listing rules shared with the listing functions', () => {
    expect(LISTING_RULES).toEqual({
      cafeNameMin: 2,
      cafeNameMax: 80,
      addressMin: 3,
      addressMax: 200,
      descriptionMax: 1200,
      amenitiesMax: 12,
      mapsUrlMax: 500,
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
      groupRatesMax: 3,
      groupRateKinds: ['ps5', 'xbox', 'switch', 'other'],
      specsMaxKeys: 12,
      specValueMax: 60,
      stationLabelMax: 16,
      stationsPerCall: 50,
      gamesMax: 60,
      imagesMax: 12,
      imageAltMax: 140,
      imageMaxBytes: 5 * 1024 * 1024,
      imageTypes: ['image/jpeg', 'image/png', 'image/webp'],
    });
  });

  // The checks and defaults of `cafes.app_notice_minutes` and `no_show_grace_minutes`; pgTAP 001.
  it("pins the bounds of a cafe's booking rules", () => {
    expect(CAFE_BOOKING_RULES).toEqual({
      noticeMinMinutes: 30,
      noticeMaxMinutes: 1440,
      noticeStepMinutes: 30,
      noticeDefaultMinutes: 180,
      graceMinMinutes: 5,
      graceMaxMinutes: 60,
      graceDefaultMinutes: 15,
    });
  });

  it('pins the life of an invite, the default of cafe_invites.expires_at', () => {
    expect(INVITE_RULES).toEqual({ expiryDays: 14 });
  });

  // The functions of migrations 20261117121800, 121900 and 122000; pgTAP 009 and 010 try the same edges.
  it('pins the rules shared with the counter and operator functions', () => {
    expect(COUNTER_RULES).toEqual({
      blockMinMinutes: 15,
      blockMaxMinutes: 720,
      blockStepMinutes: 15,
      blockMaxSeats: 50,
      blockMaxLeadDays: 30,
      blockBackdateMinutes: 5,
      extendMinMinutes: 15,
      extendMaxMinutes: 240,
      extendAfterEndMinutes: 30,
      checkInEarlyMinutes: 30,
      resolveWithinHours: 24,
      noteMax: 200,
      reasonMin: 3,
      reasonMax: 200,
      closureNoteMax: 120,
      closureMaxDays: 14,
      boardMaxDays: 8,
      acknowledgeMaxIds: 100,
    });
    expect(OPERATOR_RULES).toEqual({
      bookerPhoneWindowHours: 24,
      unacknowledgedDefaultMinutes: 10,
      cafeCancellationsDefaultHours: 24,
    });
  });

  it('names the partner terms by date, as the check on terms_version asks', () => {
    expect(PARTNER_TERMS_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}(-[a-z0-9]+)*$/);
  });
});
