import type { CafeStatus, PartnerCafe, PartnerRole } from '@gog/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { bengaluru, fixtureId } from '../fixtures/bengaluru';
import type { PartnerRepositories } from '../partner/repositories';

/** One of the test numbers of spec 08, signed in with its own repositories over the shared backend. */
export interface PartnerPersona {
  partner: PartnerRepositories;
}

export interface PartnerContractHarness {
  operator: PartnerPersona;
  owner: PartnerPersona;
  staff: PartnerPersona;
  /** Signed in with no role anywhere. */
  stranger: PartnerPersona;
}

export type PartnerHarnessFactory = () => PartnerContractHarness | Promise<PartnerContractHarness>;

/** Four sign-ins, one of which may have to wait out the stack's limit on codes per number. */
const HARNESS_TIMEOUT_MS = 30_000;

const PIXEL_DEN_ID = fixtureId(301);
const LEVEL_UP_ID = fixtureId(307);
const UNKNOWN_ID = fixtureId(999);

/** The seven sample cafes by name; Level Up Lounge is the draft only its own people see. */
const EVERY_CAFE: [name: string, status: CafeStatus][] = [
  ['Clutch Arena', 'live'],
  ['Frame Rate', 'live'],
  ['Level Up Lounge', 'draft'],
  ['Overclock Lounge', 'live'],
  ['Pixel Den', 'live'],
  ['Respawn Room', 'live'],
  ['Side Quest', 'live'],
];

/** Level Up Lounge as its owner reads it (spec 08 §A draft cafe), its terms not accepted yet. */
const LEVEL_UP: PartnerCafe = {
  id: LEVEL_UP_ID,
  slug: 'level-up-btm',
  name: 'Level Up Lounge',
  status: 'draft',
  firstPublishedAt: null,
  role: 'owner',
  area: {
    id: fixtureId(110),
    slug: 'btm-layout',
    name: 'BTM Layout',
    citySlug: 'bengaluru',
    cityName: 'Bengaluru',
    cityIsLive: true,
  },
  addressLine: '16th Main, BTM Layout 2nd Stage',
  lat: 12.9166,
  lng: 77.6101,
  description:
    'A small neighbourhood cafe on 16th Main in BTM Layout with six Standard PCs and two PS5 setups. The PCs line one wall and the consoles share a sofa corner. Snacks come from the counter.',
  amenities: ['ac', 'food'],
  whatsapp: null,
  mapsUrl: 'https://maps.google.com/?q=12.9166,77.6101',
  appBookingsEnabled: false,
  appBookingsApprovedAt: null,
  suspendedAt: null,
  counterTestedAt: null,
  appNoticeMinutes: 180,
  noShowGraceMinutes: 15,
  images: [],
  hours: ([0, 1, 2, 3, 4, 5, 6] as const).map((weekday) => ({
    weekday,
    opensAt: '11:00',
    closesAt: '23:00',
    isOvernight: false,
  })),
  tiers: [
    {
      id: fixtureId(371),
      kind: 'pc',
      name: 'Standard PC',
      description: 'Everyday competitive PCs on 144 Hz monitors.',
      hourlyRatePaise: 7000,
      specs: { gpu: 'RTX 4060', refresh_rate: '144 Hz' },
      sortOrder: 0,
      stations: [
        station(371, 1, 'STD-01', { isAppBookable: true }),
        station(371, 2, 'STD-02', { isAppBookable: true }),
        station(371, 3, 'STD-03'),
        station(371, 4, 'STD-04'),
        station(371, 5, 'STD-05'),
        station(371, 6, 'STD-06', { isActive: false }),
      ],
    },
    {
      id: fixtureId(372),
      kind: 'ps5',
      name: 'PS5',
      description: 'PS5 consoles on 4K TVs.',
      hourlyRatePaise: 13000,
      specs: { display: '4K TV' },
      sortOrder: 1,
      stations: [station(372, 1, 'PS5-01'), station(372, 2, 'PS5-02')],
    },
  ],
  // Valorant, Counter-Strike 2, Grand Theft Auto V and EA Sports FC 26.
  gameIds: [201, 202, 204, 205].map(fixtureId),
  closures: [],
  terms: null,
};

function station(
  tierNo: number,
  stationNo: number,
  label: string,
  flags: { isActive?: boolean; isAppBookable?: boolean } = {},
) {
  return {
    id: fixtureId(`${tierNo}0${stationNo}`),
    tierId: fixtureId(tierNo),
    label,
    isActive: flags.isActive ?? true,
    isAppBookable: flags.isAppBookable ?? false,
  };
}

/**
 * The behaviour both `PartnerRepositories` implementations share (ADR 0012), stated against the sample
 * data and test numbers of spec 08. On a Supabase stack it also proves that GoTrue's tokens carry the
 * sign-in method in the shape `is_otp_session` reads: if they did not, no persona would see a cafe. The
 * stack must be seeded and its operator number inserted (README).
 */
export function describePartnerRepositories(name: string, factory: PartnerHarnessFactory): void {
  describe(name, () => {
    let personas: PartnerContractHarness;

    beforeAll(async () => {
      personas = await factory();
      const { operator, owner, staff, stranger } = personas;
      for (const { partner } of [operator, owner, staff, stranger]) {
        await partner.partner.acceptInvites();
      }
    }, HARNESS_TIMEOUT_MS);

    async function myCafes(
      persona: keyof PartnerContractHarness,
    ): Promise<[name: string, status: CafeStatus, role: PartnerRole][]> {
      const cafes = await personas[persona].partner.partner.listMyCafes();
      return cafes.map((cafe) => [cafe.name, cafe.status, cafe.role]);
    }

    describe('listMyCafes', () => {
      it('gives the owner both cafes, the draft included', async () => {
        expect(await myCafes('owner')).toEqual([
          ['Level Up Lounge', 'draft', 'owner'],
          ['Pixel Den', 'live', 'owner'],
        ]);
      });

      it('gives staff the cafe they work at', async () => {
        expect(await myCafes('staff')).toEqual([['Pixel Den', 'live', 'staff']]);
      });

      it('gives a stranger none', async () => {
        expect(await myCafes('stranger')).toEqual([]);
      });

      it('gives an operator every cafe, by name', async () => {
        expect(await myCafes('operator')).toEqual(
          EVERY_CAFE.map(([cafeName, status]) => [cafeName, status, 'operator']),
        );
      });

      it('describes each cafe as the list shows it', async () => {
        const cafes = await personas.owner.partner.partner.listMyCafes();
        expect(cafes.find((cafe) => cafe.id === LEVEL_UP_ID)).toEqual({
          id: LEVEL_UP_ID,
          slug: 'level-up-btm',
          name: 'Level Up Lounge',
          status: 'draft',
          areaName: 'BTM Layout',
          role: 'owner',
          appBookingsEnabled: false,
          unacknowledgedCount: 0,
        });
        expect(cafes.find((cafe) => cafe.id === PIXEL_DEN_ID)).toMatchObject({
          slug: 'pixel-den-koramangala',
          areaName: 'Koramangala',
          appBookingsEnabled: true,
        });
      });
    });

    describe('getCafe', () => {
      it('returns the whole draft to its owner, unpledged and inactive stations included', async () => {
        expect(await personas.owner.partner.partner.getCafe(LEVEL_UP_ID)).toEqual(LEVEL_UP);
      });

      it('returns a live cafe to staff with its settings and every station', async () => {
        const cafe = await personas.staff.partner.partner.getCafe(PIXEL_DEN_ID);
        const listed = bengaluru.cafes.find((candidate) => candidate.id === PIXEL_DEN_ID);
        expect(cafe).toMatchObject({
          name: 'Pixel Den',
          status: 'live',
          role: 'staff',
          firstPublishedAt: '2026-11-04T04:30:00Z',
          appBookingsApprovedAt: '2026-11-04T04:30:00Z',
          appBookingsEnabled: true,
          suspendedAt: null,
          appNoticeMinutes: 30,
          noShowGraceMinutes: 15,
          images: listed?.images,
          hours: listed?.hours,
        });
        expect(
          cafe.tiers.map((tier) => [
            tier.name,
            tier.stations.map((own) => own.label).join(' '),
            tier.stations.every((own) => own.isActive && own.isAppBookable),
          ]),
        ).toEqual(
          listed?.tiers.map((tier) => [
            tier.name,
            bengaluru.stations
              .filter((own) => own.tierId === tier.id)
              .map((own) => own.label)
              .join(' '),
            true,
          ]),
        );
      });

      it('gives owner, staff and operator the same cafe, each with their own role', async () => {
        const [asOwner, asStaff, asOperator] = await Promise.all(
          (['owner', 'staff', 'operator'] as const).map((persona) =>
            personas[persona].partner.partner.getCafe(PIXEL_DEN_ID),
          ),
        );
        expect(asOwner?.role).toBe('owner');
        expect(asStaff).toEqual({ ...asOwner, role: 'staff' });
        expect(asOperator).toEqual({ ...asOwner, role: 'operator' });
      });

      it('keeps the longer notice of Clutch Arena', async () => {
        const cafe = await personas.operator.partner.partner.getCafe(fixtureId(306));
        expect(cafe).toMatchObject({ name: 'Clutch Arena', appNoticeMinutes: 180 });
      });

      it.each([
        ['a stranger asks for a live cafe', 'stranger', PIXEL_DEN_ID],
        ['staff ask for a cafe they do not work at', 'staff', LEVEL_UP_ID],
        ['the owner asks for an unknown id', 'owner', UNKNOWN_ID],
        ['an operator asks for an unknown id', 'operator', UNKNOWN_ID],
      ] as const)('is not_found when %s', async (_when, persona, cafeId) => {
        await expect(personas[persona].partner.partner.getCafe(cafeId)).rejects.toMatchObject({
          name: 'PartnerError',
          code: 'not_found',
        });
      });
    });

    describe('acceptInvites', () => {
      it.each(['operator', 'owner', 'staff', 'stranger'] as const)(
        'returns nothing the second time (%s)',
        async (persona) => {
          expect(await personas[persona].partner.partner.acceptInvites()).toEqual([]);
        },
      );
    });

    describe('isOperator', () => {
      it.each([
        ['operator', true],
        ['owner', false],
        ['staff', false],
        ['stranger', false],
      ] as const)('answers for the %s: %s', async (persona, expected) => {
        expect(await personas[persona].partner.partner.isOperator()).toBe(expected);
      });
    });
  });
}
