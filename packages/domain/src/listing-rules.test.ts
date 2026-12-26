import { describe, expect, it } from 'vitest';
import { Cafe, type Game } from './entities';
import {
  appBookingsChecklist,
  approvalChecklist,
  previewCafe,
  publishChecklist,
} from './listing-rules';
import type { PartnerCafe, Station } from './partner';

const id = (suffix: number): string =>
  `00000000-0000-4000-8000-${suffix.toString().padStart(12, '0')}`;

const station = (no: number, flags: Pick<Station, 'isActive' | 'isAppBookable'>): Station => ({
  id: id(37100 + no),
  tierId: id(371),
  label: `STD-0${no}`,
  ...flags,
});

const GAMES: Game[] = [
  { id: id(202), slug: 'counter-strike-2', name: 'Counter-Strike 2', kinds: ['pc'] },
  { id: id(203), slug: 'dota-2', name: 'Dota 2', kinds: ['pc'] },
  { id: id(201), slug: 'valorant', name: 'Valorant', kinds: ['pc'] },
];

const READY: PartnerCafe = {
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
  whatsapp: '+919999800001',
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
        station(1, { isActive: true, isAppBookable: true }),
        station(2, { isActive: true, isAppBookable: false }),
        station(3, { isActive: false, isAppBookable: true }),
      ],
    },
  ],
  gameIds: [id(201), id(202), id(299)],
  closures: [],
  terms: { version: '2026-11-17-draft', acceptedAt: '2026-12-25T10:00:00Z' },
};

describe('publishChecklist', () => {
  it('is empty for a cafe that is ready', () => {
    expect(publishChecklist(READY)).toEqual([]);
  });

  it.each([
    ['owner_terms', { terms: null }],
    ['hours', { hours: [] }],
    ['stations', { tiers: [] }],
    ['live_city', { area: { ...READY.area, cityIsLive: false } }],
    ['not_suspended', { suspendedAt: '2026-12-25T10:00:00Z' }],
  ])('names %s', (requirement, change) => {
    expect(publishChecklist({ ...READY, ...change })).toEqual([requirement]);
  });

  it('does not count a station that is out of service', () => {
    const tiers = READY.tiers.map((tier) => ({ ...tier, stations: tier.stations.slice(2) }));
    expect(publishChecklist({ ...READY, tiers })).toEqual(['stations']);
  });

  it('lists everything missing in the order the database does', () => {
    expect(
      publishChecklist({ ...READY, terms: null, hours: [], tiers: [], suspendedAt: 'x' }),
    ).toEqual(['owner_terms', 'hours', 'stations', 'not_suspended']);
  });
});

describe('previewCafe', () => {
  const preview = previewCafe(READY, GAMES);

  it('builds the public shape, whatever the status', () => {
    expect(Cafe.parse(preview)).toEqual(preview);
    expect(preview).toMatchObject({
      status: 'draft',
      city: { slug: 'bengaluru', name: 'Bengaluru' },
      area: { slug: 'btm-layout', name: 'BTM Layout' },
      appBookingsEnabled: false,
    });
  });

  it('counts the stations in service, and those of them pledged to the app', () => {
    expect(preview.tiers).toEqual([
      expect.objectContaining({ cafeId: READY.id, stationCount: 2, bookableStationCount: 1 }),
    ]);
  });

  it('resolves the games it knows and drops the rest', () => {
    expect(preview.games.map((game) => game.name)).toEqual(['Counter-Strike 2', 'Valorant']);
  });

  it('keeps what only the cafe may see out of it', () => {
    for (const key of ['role', 'terms', 'closures', 'suspendedAt', 'gameIds']) {
      expect(preview).not.toHaveProperty(key);
    }
    expect(preview.tiers[0]).not.toHaveProperty('stations');
  });
});

describe('appBookingsChecklist', () => {
  const listed: PartnerCafe = {
    ...READY,
    status: 'live',
    appBookingsApprovedAt: '2026-11-20T10:00:00Z',
  };

  it('is empty for a listed, approved cafe with a pledged station in service', () => {
    expect(appBookingsChecklist(listed)).toEqual([]);
  });

  it('lists what is missing in the order the database does', () => {
    const cafe: PartnerCafe = {
      ...READY,
      status: 'paused',
      suspendedAt: '2026-11-20T10:00:00Z',
      tiers: READY.tiers.map((tier) => ({
        ...tier,
        stations: [
          station(1, { isActive: true, isAppBookable: false }),
          station(2, { isActive: false, isAppBookable: true }),
        ],
      })),
    };
    expect(appBookingsChecklist(cafe)).toEqual([
      'listed',
      'pledged_station',
      'not_suspended',
      'approved',
    ]);
  });

  it('asks an operator for no approval', () => {
    const cafe = { ...listed, appBookingsApprovedAt: null };
    expect(appBookingsChecklist(cafe)).toEqual(['approved']);
    expect(appBookingsChecklist({ ...cafe, role: 'operator' })).toEqual([]);
  });
});

describe('approvalChecklist', () => {
  it('waits for the test booking at the counter', () => {
    expect(approvalChecklist(READY)).toEqual(['counter_test']);
    expect(approvalChecklist({ counterTestedAt: '2026-11-20T10:00:00Z' })).toEqual([]);
  });
});
