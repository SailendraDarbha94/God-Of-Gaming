import { describe, expect, it } from 'vitest';
import { DataError } from '../errors';
import {
  toAcceptedInvite,
  toCafeInvite,
  toCafeMember,
  toPartnerBooking,
  toPartnerCafe,
  toPartnerCafeSummary,
} from './mappers';

const UUID = '00000000-0000-4000-8000-';

/** A row of `partner_cafes()` as PostgREST answered it on the seeded stack. */
const SUMMARY_ROW = {
  cafe_id: `${UUID}000000000307`,
  slug: 'level-up-btm',
  name: 'Level Up Lounge',
  status: 'draft',
  area_name: 'BTM Layout',
  role: 'owner',
  app_bookings_enabled: false,
  unacknowledged_count: 0,
};

/**
 * `partner_cafe()` for the seeded draft, recorded the same way and shortened to one day of hours, one
 * tier and two stations. The image and the instants are Pixel Den's; the closure and the acceptance
 * are written by hand in the same form, because the seed has neither.
 */
const DOCUMENT = {
  id: `${UUID}000000000307`,
  slug: 'level-up-btm',
  name: 'Level Up Lounge',
  status: 'draft',
  first_published_at: null,
  role: 'owner',
  area: {
    id: `${UUID}000000000110`,
    slug: 'btm-layout',
    name: 'BTM Layout',
    city_slug: 'bengaluru',
    city_name: 'Bengaluru',
    city_is_live: true,
  },
  address_line: '16th Main, BTM Layout 2nd Stage',
  lat: 12.9166,
  lng: 77.6101,
  description: 'A small neighbourhood cafe.',
  amenities: ['ac', 'food'],
  whatsapp: null,
  maps_url: 'https://maps.google.com/?q=12.9166,77.6101',
  app_bookings_enabled: false,
  app_bookings_approved_at: '2026-11-04T04:30:00+00:00',
  suspended_at: null,
  counter_tested_at: null,
  app_notice_minutes: 180,
  no_show_grace_minutes: 15,
  images: [
    {
      id: `${UUID}000000000511`,
      url: 'https://picsum.photos/seed/pixel-den-koramangala-1/1200/800',
      alt: 'Pixel Den, photo 1',
      sort_order: 0,
    },
  ],
  hours: [{ weekday: 5, opens_at: '10:00:00', closes_at: '02:00:00', is_overnight: true }],
  tiers: [
    {
      id: `${UUID}000000000371`,
      kind: 'pc',
      name: 'Standard PC',
      description: 'Everyday competitive PCs on 144 Hz monitors.',
      hourly_rate_paise: 7000,
      group_rates_paise: [],
      specs: { gpu: 'RTX 4060', refresh_rate: '144 Hz' },
      sort_order: 0,
      stations: [
        { id: `${UUID}000000037101`, label: 'STD-01', is_active: true, is_app_bookable: true },
        { id: `${UUID}000000037106`, label: 'STD-06', is_active: false, is_app_bookable: false },
      ],
    },
  ],
  game_ids: [`${UUID}000000000201`, `${UUID}000000000202`],
  closures: [
    {
      id: `${UUID}000000000701`,
      starts_at: '2026-12-25T18:30:00+00:00',
      ends_at: '2026-12-26T18:30:00+00:00',
      note: 'Stocktaking',
    },
  ],
  terms: { version: '2026-11-17-draft', accepted_at: '2026-12-25T10:00:00.123456+00:00' },
};

describe('toAcceptedInvite', () => {
  it('maps an accept_cafe_invites row', () => {
    const row = { cafe_id: `${UUID}000000000301`, role: 'staff' };
    expect(toAcceptedInvite(row)).toEqual({ cafeId: `${UUID}000000000301`, role: 'staff' });
    expect(() => toAcceptedInvite({ ...row, role: 'operator' })).toThrow(DataError);
  });
});

describe('toPartnerCafeSummary', () => {
  it('maps a partner_cafes row', () => {
    expect(toPartnerCafeSummary(SUMMARY_ROW)).toEqual({
      id: `${UUID}000000000307`,
      slug: 'level-up-btm',
      name: 'Level Up Lounge',
      status: 'draft',
      areaName: 'BTM Layout',
      role: 'owner',
      appBookingsEnabled: false,
      unacknowledgedCount: 0,
    });
  });

  it('refuses a role it does not know', () => {
    expect(() => toPartnerCafeSummary({ ...SUMMARY_ROW, role: 'manager' })).toThrow(DataError);
  });
});

describe('toPartnerBooking', () => {
  /** A row of `partner_bookings()` as PostgREST answered it for a booking made through the app. */
  const ROW = {
    id: '56eb072a-25fd-46bd-89e2-05f52d586352',
    cafe_id: `${UUID}000000000301`,
    cafe_name: 'Pixel Den',
    tier_id: `${UUID}000000000313`,
    tier_name: 'PS5 Lounge',
    tier_kind: 'ps5',
    source: 'app',
    block_kind: null,
    note: null,
    status: 'confirmed',
    starts_at: '2027-01-03T09:30:00+00:00',
    ends_at: '2027-01-03T10:30:00+00:00',
    seat_count: 1,
    hourly_rate_paise: 15000,
    total_paise: 15000,
    hold_expires_at: null,
    created_at: '2026-12-26T10:23:44.088895+00:00',
    acknowledged_at: null,
    checked_in_at: null,
    closed_at: null,
    cancel_reason: null,
    no_show_grace_minutes: 15,
    seats: [
      {
        ends_at: '2027-01-03T10:30:00+00:00',
        starts_at: '2027-01-03T09:30:00+00:00',
        station_id: `${UUID}000000031301`,
        released_at: null,
        station_label: 'PS5-01',
      },
    ],
    player_count: 1,
  };

  it('maps an app booking, with the code the player shows', () => {
    expect(toPartnerBooking(ROW)).toEqual({
      id: ROW.id,
      code: '586352',
      cafe: { id: ROW.cafe_id, name: 'Pixel Den' },
      tier: { id: ROW.tier_id, name: 'PS5 Lounge', kind: 'ps5' },
      source: 'app',
      blockKind: null,
      note: null,
      status: 'confirmed',
      startsAt: '2027-01-03T09:30:00Z',
      endsAt: '2027-01-03T10:30:00Z',
      seatCount: 1,
      playerCount: 1,
      hourlyRatePaise: 15000,
      totalPaise: 15000,
      holdExpiresAt: null,
      createdAt: '2026-12-26T10:23:44.088Z',
      acknowledgedAt: null,
      checkedInAt: null,
      closedAt: null,
      cancelReason: null,
      noShowGraceMinutes: 15,
      seats: [
        {
          stationId: `${UUID}000000031301`,
          stationLabel: 'PS5-01',
          startsAt: '2027-01-03T09:30:00Z',
          endsAt: '2027-01-03T10:30:00Z',
          releasedAt: null,
        },
      ],
    });
  });

  it('maps a counter block and what the desk has written on a row', () => {
    const at = '2027-01-03T09:45:00+00:00';
    expect(
      toPartnerBooking({
        ...ROW,
        source: 'counter',
        block_kind: 'walk_in',
        note: 'Window seats',
        status: 'cancelled',
        acknowledged_at: at,
        checked_in_at: at,
        closed_at: at,
        cancel_reason: 'Power cut',
        no_show_grace_minutes: null,
      }),
    ).toMatchObject({
      source: 'counter',
      blockKind: 'walk_in',
      note: 'Window seats',
      status: 'cancelled',
      acknowledgedAt: '2027-01-03T09:45:00Z',
      checkedInAt: '2027-01-03T09:45:00Z',
      closedAt: '2027-01-03T09:45:00Z',
      cancelReason: 'Power cut',
      noShowGraceMinutes: null,
    });
  });

  it('refuses a kind of block it does not know', () => {
    expect(() => toPartnerBooking({ ...ROW, block_kind: 'party' })).toThrow(DataError);
  });
});

describe('toPartnerCafe', () => {
  it('maps the whole partner_cafe document', () => {
    expect(toPartnerCafe(DOCUMENT)).toEqual({
      id: `${UUID}000000000307`,
      slug: 'level-up-btm',
      name: 'Level Up Lounge',
      status: 'draft',
      firstPublishedAt: null,
      role: 'owner',
      area: {
        id: `${UUID}000000000110`,
        slug: 'btm-layout',
        name: 'BTM Layout',
        citySlug: 'bengaluru',
        cityName: 'Bengaluru',
        cityIsLive: true,
      },
      addressLine: '16th Main, BTM Layout 2nd Stage',
      lat: 12.9166,
      lng: 77.6101,
      description: 'A small neighbourhood cafe.',
      amenities: ['ac', 'food'],
      whatsapp: null,
      mapsUrl: 'https://maps.google.com/?q=12.9166,77.6101',
      appBookingsEnabled: false,
      appBookingsApprovedAt: '2026-11-04T04:30:00Z',
      suspendedAt: null,
      counterTestedAt: null,
      appNoticeMinutes: 180,
      noShowGraceMinutes: 15,
      images: [
        {
          id: `${UUID}000000000511`,
          url: 'https://picsum.photos/seed/pixel-den-koramangala-1/1200/800',
          alt: 'Pixel Den, photo 1',
          sortOrder: 0,
        },
      ],
      hours: [{ weekday: 5, opensAt: '10:00', closesAt: '02:00', isOvernight: true }],
      tiers: [
        {
          id: `${UUID}000000000371`,
          kind: 'pc',
          name: 'Standard PC',
          description: 'Everyday competitive PCs on 144 Hz monitors.',
          hourlyRatePaise: 7000,
          groupRatesPaise: [],
          specs: { gpu: 'RTX 4060', refresh_rate: '144 Hz' },
          sortOrder: 0,
          stations: [
            {
              id: `${UUID}000000037101`,
              tierId: `${UUID}000000000371`,
              label: 'STD-01',
              isActive: true,
              isAppBookable: true,
            },
            {
              id: `${UUID}000000037106`,
              tierId: `${UUID}000000000371`,
              label: 'STD-06',
              isActive: false,
              isAppBookable: false,
            },
          ],
        },
      ],
      gameIds: [`${UUID}000000000201`, `${UUID}000000000202`],
      closures: [
        {
          id: `${UUID}000000000701`,
          startsAt: '2026-12-25T18:30:00Z',
          endsAt: '2026-12-26T18:30:00Z',
          note: 'Stocktaking',
        },
      ],
      terms: { version: '2026-11-17-draft', acceptedAt: '2026-12-25T10:00:00.123Z' },
    });
  });

  it('keeps an unaccepted draft without terms or closures', () => {
    expect(toPartnerCafe({ ...DOCUMENT, terms: null, closures: [] })).toMatchObject({
      terms: null,
      closures: [],
    });
  });

  it.each([
    ['a missing key', { ...DOCUMENT, app_notice_minutes: undefined }],
    [
      'a spec that is not text',
      { ...DOCUMENT, tiers: [{ ...DOCUMENT.tiers[0], specs: { a: 1 } }] },
    ],
    ['no document at all', null],
  ])('reports %s as an invalid response', (_name, document) => {
    expect(() => toPartnerCafe(document)).toThrow(
      expect.objectContaining({ name: 'DataError', code: 'invalid_response' }),
    );
  });
});

describe('toCafeMember and toCafeInvite', () => {
  const member = {
    user_id: `${UUID}000000000801`,
    role: 'staff',
    display_name: null,
    phone_last4: '0003',
    joined_at: '2026-12-25T10:00:00.123456+00:00',
    is_self: false,
  };
  const invite = {
    invite_id: `${UUID}000000000901`,
    phone: '919999800021',
    role: 'owner',
    invited_at: '2026-12-25T10:00:00+00:00',
    expires_at: '2027-01-08T10:00:00+00:00',
  };

  it('maps a row of each function', () => {
    expect(toCafeMember(member)).toEqual({
      userId: `${UUID}000000000801`,
      role: 'staff',
      displayName: null,
      phoneLast4: '0003',
      joinedAt: '2026-12-25T10:00:00.123Z',
      isSelf: false,
    });
    expect(toCafeInvite(invite)).toEqual({
      id: `${UUID}000000000901`,
      phone: '919999800021',
      role: 'owner',
      invitedAt: '2026-12-25T10:00:00Z',
      expiresAt: '2027-01-08T10:00:00Z',
    });
  });

  it.each([
    ['a whole number instead of its last four digits', { phone_last4: '919999900003' }],
    ['a role only an operator has', { role: 'operator' }],
  ])('reports a member with %s as an invalid response', (_name, change) => {
    expect(() => toCafeMember({ ...member, ...change })).toThrow(
      expect.objectContaining({ name: 'DataError', code: 'invalid_response' }),
    );
  });
});
