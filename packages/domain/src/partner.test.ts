import { describe, expect, it } from 'vitest';
import { CafeInvite, CafeMember, PartnerBooking, PartnerCafe, PartnerCafeSummary } from './partner';

const id = (suffix: number): string =>
  `00000000-0000-4000-8000-${suffix.toString().padStart(12, '0')}`;

const DRAFT: PartnerCafe = {
  id: id(307),
  slug: 'level-up-btm',
  name: 'Level Up Lounge',
  status: 'draft',
  firstPublishedAt: null,
  role: 'owner',
  area: {
    id: id(110),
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
  amenities: ['ac'],
  whatsapp: null,
  mapsUrl: null,
  appBookingsEnabled: false,
  appBookingsApprovedAt: null,
  suspendedAt: null,
  counterTestedAt: null,
  appNoticeMinutes: 180,
  noShowGraceMinutes: 15,
  images: [],
  hours: [{ weekday: 1, opensAt: '11:00', closesAt: '23:00', isOvernight: false }],
  tiers: [
    {
      id: id(371),
      kind: 'pc',
      name: 'Standard PC',
      description: null,
      hourlyRatePaise: 7000,
      groupRatesPaise: [],
      specs: { gpu: 'RTX 4060' },
      sortOrder: 0,
      stations: [
        { id: id(37106), tierId: id(371), label: 'STD-06', isActive: false, isAppBookable: false },
      ],
    },
  ],
  gameIds: [id(201)],
  closures: [
    { id: id(1), startsAt: '2026-12-25T18:30:00Z', endsAt: '2026-12-26T18:30:00Z', note: null },
  ],
  terms: { version: '2026-11-17-draft', acceptedAt: '2026-12-25T10:00:00Z' },
};

describe('PartnerCafe', () => {
  it('holds a draft with an inactive station, which the public Cafe never shows', () => {
    expect(PartnerCafe.parse(DRAFT)).toEqual(DRAFT);
  });

  it('refuses a role that is not a partner role', () => {
    expect(PartnerCafe.safeParse({ ...DRAFT, role: 'player' }).success).toBe(false);
  });
});

describe('PartnerCafeSummary', () => {
  const summary: PartnerCafeSummary = {
    id: id(301),
    slug: 'pixel-den-koramangala',
    name: 'Pixel Den',
    status: 'live',
    areaName: 'Koramangala',
    role: 'operator',
    appBookingsEnabled: true,
    unacknowledgedCount: 0,
  };

  it('counts whole bookings', () => {
    expect(PartnerCafeSummary.parse(summary)).toEqual(summary);
    expect(PartnerCafeSummary.safeParse({ ...summary, unacknowledgedCount: -1 }).success).toBe(
      false,
    );
  });
});

describe('CafeMember and CafeInvite', () => {
  it('give a member only the last four digits of their number', () => {
    const member: CafeMember = {
      userId: id(2),
      role: 'staff',
      displayName: null,
      phoneLast4: '0003',
      joinedAt: '2026-12-25T10:00:00Z',
      isSelf: false,
    };
    expect(CafeMember.parse(member)).toEqual(member);
    expect(CafeMember.safeParse({ ...member, phoneLast4: '919999900003' }).success).toBe(false);
  });

  it('never make an operator through an invite', () => {
    const invite = {
      id: id(601),
      phone: '919999900002',
      role: 'owner',
      invitedAt: '2026-12-25T10:00:00Z',
      expiresAt: '2027-01-08T10:00:00Z',
    };
    expect(CafeInvite.parse(invite)).toEqual(invite);
    expect(CafeInvite.safeParse({ ...invite, role: 'operator' }).success).toBe(false);
  });
});

describe('PartnerBooking', () => {
  const booking: PartnerBooking = {
    id: id(910001),
    code: '910001',
    cafe: { id: id(301), name: 'Pixel Den' },
    tier: { id: id(313), name: 'PS5 Lounge', kind: 'ps5' },
    source: 'app',
    blockKind: null,
    note: null,
    status: 'confirmed',
    startsAt: '2026-11-20T12:30:00Z',
    endsAt: '2026-11-20T14:30:00Z',
    seatCount: 1,
    playerCount: 1,
    hourlyRatePaise: 15000,
    totalPaise: 30000,
    holdExpiresAt: null,
    createdAt: '2026-11-20T06:30:00Z',
    acknowledgedAt: null,
    checkedInAt: null,
    closedAt: null,
    cancelReason: null,
    noShowGraceMinutes: 15,
    seats: [
      {
        stationId: id(31301),
        stationLabel: 'PS5-01',
        startsAt: '2026-11-20T12:30:00Z',
        endsAt: '2026-11-20T14:30:00Z',
        releasedAt: null,
      },
    ],
  };

  it('drops anything that would say who the player is', () => {
    expect(
      PartnerBooking.parse({ ...booking, userId: id(1), phone: '919999800001', displayName: 'A' }),
    ).toEqual(booking);
  });

  it('refuses a kind of block it does not know', () => {
    expect(PartnerBooking.safeParse({ ...booking, blockKind: 'walk-in' }).success).toBe(false);
  });
});
