import {
  addDays,
  addMinutes,
  instantToIst,
  istToInstant,
  PARTNER_TERMS_VERSION,
  type Booking,
  type CafeDetailsInput,
  type CafeStatus,
  type IsoInstant,
  type OpeningHours,
  type PartnerBooking,
  type PartnerCafe,
  type PartnerErrorCode,
  type PartnerRole,
  type Uuid,
} from '@gog/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BookingRepository } from '../booking/repository';
import { bengaluru, fixtureId } from '../fixtures/bengaluru';
import type { PartnerRepositories } from '../partner/repositories';

/** One of the test numbers of spec 08, signed in with its own repositories over the shared backend. */
export interface PartnerPersona {
  partner: PartnerRepositories;
  booking: BookingRepository;
  /** E.164, as an owner types it into an invite. */
  phone: string;
}

export interface PartnerContractHarness {
  operator: PartnerPersona;
  owner: PartnerPersona;
  staff: PartnerPersona;
  /** Signed in with no role anywhere, except while one case makes them staff of Level Up Lounge. */
  stranger: PartnerPersona;
  /** The clock the repositories read. */
  now(): IsoInstant;
  /** False on a real stack: a published cafe never returns to draft, so later runs would differ. */
  canPublish: boolean;
}

type PersonaName = 'operator' | 'owner' | 'staff' | 'stranger';

export type PartnerHarnessFactory = () => PartnerContractHarness | Promise<PartnerContractHarness>;

/** Four sign-ins, one of which may have to wait out the stack's limit on codes per number. */
const HARNESS_TIMEOUT_MS = 30_000;

const PIXEL_DEN_ID = fixtureId(301);
const LEVEL_UP_ID = fixtureId(307);
const UNKNOWN_ID = fixtureId(999);
const STANDARD_PC_ID = fixtureId(371);
const PS5_LOUNGE_ID = fixtureId(313);

/** A test number nobody signs in with (spec 08). */
const INVITED_PHONE = '+919999800021';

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

/**
 * Level Up Lounge as its owner reads it (spec 08 §A draft cafe). A stack that has run this suite before
 * also has the owner's acceptance of the terms, the one thing no case can take back.
 */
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
      groupRatesPaise: [],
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
      groupRatesPaise: [],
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

/** What the details form sends to leave Level Up Lounge as it is. */
const LEVEL_UP_DETAILS: CafeDetailsInput = {
  name: LEVEL_UP.name,
  areaId: LEVEL_UP.area.id,
  addressLine: LEVEL_UP.addressLine,
  lat: LEVEL_UP.lat,
  lng: LEVEL_UP.lng,
  description: LEVEL_UP.description,
  amenities: LEVEL_UP.amenities,
  whatsapp: LEVEL_UP.whatsapp,
  mapsUrl: LEVEL_UP.mapsUrl,
};

function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) {
    throw new Error('Missing a value the case depends on');
  }
  return value;
}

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
 * stack must be seeded and its operator number inserted (README). Every case that writes works on Level
 * Up Lounge, which the public never sees, and puts back what it changed.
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

    afterAll(async () => {
      // Leave a shared stack as it was found, also after a case that failed half way.
      const { membership } = personas.operator.partner;
      for (const invite of await membership.listInvites(LEVEL_UP_ID)) {
        await membership.revokeInvite(invite.id);
      }
      for (const member of await membership.listMembers(LEVEL_UP_ID)) {
        if (member.phoneLast4 === personas.stranger.phone.slice(-4)) {
          await membership.removeMember(LEVEL_UP_ID, member.userId);
        }
      }
    });

    async function myCafes(
      persona: PersonaName,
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
        const cafe = await personas.owner.partner.partner.getCafe(LEVEL_UP_ID);
        expect({ ...cafe, terms: null }).toEqual(LEVEL_UP);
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

    describe('listing', () => {
      const levelUp = async (persona: PersonaName = 'owner'): Promise<PartnerCafe> => {
        const cafe = await personas[persona].partner.partner.getCafe(LEVEL_UP_ID);
        return { ...cafe, terms: null };
      };
      const refused = (action: Promise<unknown>, code: PartnerErrorCode): Promise<void> =>
        expect(action).rejects.toMatchObject({ name: 'PartnerError', code });

      it('saves the details of a cafe, and clears the optional ones', async () => {
        const { listing } = personas.owner.partner;
        const changed: CafeDetailsInput = {
          ...LEVEL_UP_DETAILS,
          name: 'Level Up Arena',
          areaId: fixtureId(101),
          lat: 12.9352,
          description: '',
          amenities: ['parking', 'ac'],
          whatsapp: INVITED_PHONE,
          mapsUrl: null,
        };
        await listing.updateDetails(LEVEL_UP_ID, changed);
        expect(await levelUp()).toEqual({
          ...LEVEL_UP,
          name: 'Level Up Arena',
          area: { ...LEVEL_UP.area, id: fixtureId(101), slug: 'koramangala', name: 'Koramangala' },
          lat: 12.9352,
          description: '',
          amenities: ['parking', 'ac'],
          whatsapp: INVITED_PHONE,
          mapsUrl: null,
        });
        await listing.updateDetails(LEVEL_UP_ID, LEVEL_UP_DETAILS);
        expect(await levelUp()).toEqual(LEVEL_UP);
      });

      it('stores text without the spaces around it', async () => {
        const { listing } = personas.owner.partner;
        await listing.updateDetails(LEVEL_UP_ID, {
          ...LEVEL_UP_DETAILS,
          name: ` ${LEVEL_UP_DETAILS.name} `,
          description: ` ${LEVEL_UP_DETAILS.description} `,
        });
        expect(await levelUp()).toEqual(LEVEL_UP);
      });

      it('creates, changes and deletes a tier with its stations', async () => {
        const { listing } = personas.owner.partner;
        const tierId = await listing.saveTier(LEVEL_UP_ID, {
          id: null,
          kind: 'vr',
          name: 'VR Bay',
          description: 'Roomscale.',
          hourlyRatePaise: 25000,
          groupRatesPaise: [],
          specs: { headset: 'Quest 3' },
          sortOrder: 2,
        });
        const [first, second] = await listing.addStations(tierId, ['VR-02', 'VR-01']);
        const tierOf = async () => (await levelUp()).tiers.find((tier) => tier.id === tierId);
        const added = { tierId, isActive: true, isAppBookable: false };
        expect(await tierOf()).toEqual({
          id: tierId,
          kind: 'vr',
          name: 'VR Bay',
          description: 'Roomscale.',
          hourlyRatePaise: 25000,
          groupRatesPaise: [],
          specs: { headset: 'Quest 3' },
          sortOrder: 2,
          stations: [
            { ...added, id: second, label: 'VR-01' },
            { ...added, id: first, label: 'VR-02' },
          ],
        });

        const renamed = {
          id: tierId,
          kind: 'vr' as const,
          name: 'VR Room',
          description: null,
          hourlyRatePaise: 26000,
          groupRatesPaise: [],
          specs: {},
          sortOrder: 3,
        };
        expect(await listing.saveTier(LEVEL_UP_ID, renamed)).toBe(tierId);
        await listing.saveTier(LEVEL_UP_ID, { ...renamed, hourlyRatePaise: 27000 });
        await listing.updateStation(must(first), { label: 'VR-A', isAppBookable: true });
        await listing.deleteStation(must(second));
        expect(await tierOf()).toEqual({
          ...renamed,
          hourlyRatePaise: 27000,
          stations: [{ ...added, id: first, label: 'VR-A', isAppBookable: true }],
        });

        await listing.deleteTier(tierId);
        expect(await levelUp()).toEqual(LEVEL_UP);
      });

      it('prices a console by the number of players, and takes the prices off again', async () => {
        const { listing } = personas.owner.partner;
        const ps5 = must(LEVEL_UP.tiers.find((tier) => tier.kind === 'ps5'));
        const { stations: _stations, ...flat } = ps5;
        const ratesOf = async () =>
          (await levelUp()).tiers.find((tier) => tier.id === ps5.id)?.groupRatesPaise;

        await listing.saveTier(LEVEL_UP_ID, { ...flat, groupRatesPaise: [20000, 26000, 26000] });
        expect(await ratesOf()).toEqual([20000, 26000, 26000]);
        for (const groupRatesPaise of [
          [12999],
          [20000, 19999],
          [500001],
          [13000, 13000, 13000, 13000],
        ]) {
          await refused(
            listing.saveTier(LEVEL_UP_ID, { ...flat, groupRatesPaise }),
            'invalid_input',
          );
        }
        await refused(
          listing.saveTier(LEVEL_UP_ID, { ...flat, kind: 'vr', groupRatesPaise: [20000] }),
          'invalid_input',
        );
        expect(await ratesOf()).toEqual([20000, 26000, 26000]);

        await listing.saveTier(LEVEL_UP_ID, flat);
        expect(await levelUp()).toEqual(LEVEL_UP);
      });

      it('refuses a second tier or station with the same name', async () => {
        const { listing } = personas.owner.partner;
        await refused(
          listing.saveTier(LEVEL_UP_ID, {
            id: null,
            kind: 'pc',
            name: 'Standard PC',
            description: null,
            hourlyRatePaise: 7000,
            groupRatesPaise: [],
            specs: {},
            sortOrder: 5,
          }),
          'conflict',
        );
        await refused(listing.addStations(STANDARD_PC_ID, ['STD-07', 'STD-01']), 'conflict');
        await refused(
          listing.updateStation(fixtureId(37102), { label: 'STD-01', isAppBookable: true }),
          'conflict',
        );
        expect(await levelUp()).toEqual(LEVEL_UP);
      });

      it('replaces the week and the games', async () => {
        const { listing } = personas.owner.partner;
        const friday: OpeningHours = {
          weekday: 5,
          opensAt: '10:30',
          closesAt: '02:00',
          isOvernight: true,
        };
        await listing.setHours(LEVEL_UP_ID, [friday]);
        await listing.setGames(LEVEL_UP_ID, [fixtureId(216), fixtureId(201), fixtureId(216)]);
        expect(await levelUp()).toEqual({
          ...LEVEL_UP,
          hours: [friday],
          gameIds: [fixtureId(201), fixtureId(216)],
        });
        await listing.setHours(LEVEL_UP_ID, LEVEL_UP.hours);
        await listing.setGames(LEVEL_UP_ID, LEVEL_UP.gameIds);
        expect(await levelUp()).toEqual(LEVEL_UP);
      });

      it('refuses input that breaks a rule, and changes nothing', async () => {
        const { listing } = personas.owner.partner;
        const [sunday] = LEVEL_UP.hours;
        for (const action of [
          () => listing.updateDetails(LEVEL_UP_ID, { ...LEVEL_UP_DETAILS, name: 'L' }),
          () => listing.updateDetails(LEVEL_UP_ID, { ...LEVEL_UP_DETAILS, areaId: UNKNOWN_ID }),
          () => listing.addStations(STANDARD_PC_ID, ['STD#7']),
          () => listing.setHours(LEVEL_UP_ID, [{ ...must(sunday), opensAt: '10:15' }]),
          () => listing.setGames(LEVEL_UP_ID, [UNKNOWN_ID]),
          () => listing.acceptTerms(LEVEL_UP_ID, 'latest'),
        ]) {
          await refused(action(), 'invalid_input');
        }
        expect(await levelUp()).toEqual(LEVEL_UP);
      });

      it('refuses staff, and gives a stranger not_found', async () => {
        const calls = (persona: PersonaName, cafeId: Uuid) => {
          const { listing } = personas[persona].partner;
          return [
            () => listing.updateDetails(cafeId, LEVEL_UP_DETAILS),
            () => listing.setHours(cafeId, LEVEL_UP.hours),
            () => listing.setGames(cafeId, LEVEL_UP.gameIds),
            () => listing.acceptTerms(cafeId, PARTNER_TERMS_VERSION),
            () => listing.setStatus(cafeId, 'paused'),
          ];
        };
        for (const call of calls('staff', PIXEL_DEN_ID)) {
          await refused(call(), 'forbidden');
        }
        for (const call of calls('stranger', PIXEL_DEN_ID)) {
          await refused(call(), 'not_found');
        }
        await refused(
          personas.staff.partner.listing.saveTier(PIXEL_DEN_ID, {
            id: fixtureId(311),
            kind: 'pc',
            name: 'Standard PC',
            description: null,
            hourlyRatePaise: 1000,
            groupRatesPaise: [],
            specs: {},
            sortOrder: 0,
          }),
          'forbidden',
        );
        await refused(
          personas.stranger.partner.listing.deleteStation(fixtureId(31101)),
          'not_found',
        );
      });

      it('leaves creating a cafe and its slug to an operator', async () => {
        const { owner, operator } = personas;
        const draft = {
          slug: LEVEL_UP.slug,
          name: 'Second Level',
          areaId: fixtureId(110),
          addressLine: '16th Main, BTM Layout',
          lat: 12.9166,
          lng: 77.6101,
        };
        await refused(owner.partner.listing.createCafe(draft), 'forbidden');
        await refused(operator.partner.listing.createCafe(draft), 'conflict');
        await refused(owner.partner.listing.setSlug(LEVEL_UP_ID, 'level-up'), 'forbidden');
        await refused(operator.partner.listing.setSlug(PIXEL_DEN_ID, 'pixel-den'), 'invalid_state');
        await operator.partner.listing.setSlug(LEVEL_UP_ID, 'level-up');
        expect(await levelUp()).toEqual({ ...LEVEL_UP, slug: 'level-up' });
        await operator.partner.listing.setSlug(LEVEL_UP_ID, LEVEL_UP.slug);
        expect(await levelUp()).toEqual(LEVEL_UP);
      });
    });

    describe('membership', () => {
      it('lists the people of a cafe to its owner, the owner themselves marked', async () => {
        const { owner } = personas;
        const members = await owner.partner.membership.listMembers(PIXEL_DEN_ID);
        expect(members.map(({ role, phoneLast4, isSelf }) => [role, phoneLast4, isSelf])).toEqual([
          ['owner', owner.phone.slice(-4), true],
          ['staff', personas.staff.phone.slice(-4), false],
        ]);
      });

      it.each([
        ['staff', 'forbidden'],
        ['stranger', 'not_found'],
      ] as const)('does not list them to %s', async (persona, code) => {
        const { membership } = personas[persona].partner;
        await expect(membership.listMembers(PIXEL_DEN_ID)).rejects.toMatchObject({ code });
        await expect(membership.listInvites(PIXEL_DEN_ID)).rejects.toMatchObject({ code });
      });

      it('invites a number once, shows it, and revokes it', async () => {
        const { membership } = personas.owner.partner;
        const invite = { cafeId: LEVEL_UP_ID, phone: INVITED_PHONE, role: 'staff' } as const;
        const inviteId = await membership.invite(invite);
        const [pending] = await membership.listInvites(LEVEL_UP_ID);
        expect(pending).toMatchObject({ id: inviteId, phone: '919999800021', role: 'staff' });
        const life = Date.parse(must(pending).expiresAt) - Date.parse(must(pending).invitedAt);
        expect(life / (24 * 60 * 60 * 1000)).toBe(14);

        await expect(membership.invite(invite)).rejects.toMatchObject({ code: 'conflict' });
        await expect(
          membership.invite({ ...invite, phone: personas.owner.phone }),
        ).rejects.toMatchObject({ code: 'conflict' });
        await expect(membership.invite({ ...invite, phone: '9999800021' })).rejects.toMatchObject({
          code: 'invalid_input',
        });

        await membership.revokeInvite(inviteId);
        expect(await membership.listInvites(LEVEL_UP_ID)).toEqual([]);
        await expect(membership.revokeInvite(inviteId)).rejects.toMatchObject({
          code: 'invalid_state',
        });
      });

      it('lets someone already signed in join, change role and be removed', async () => {
        const { owner, operator, stranger } = personas;
        const team = owner.partner.membership;
        await team.invite({ cafeId: LEVEL_UP_ID, phone: stranger.phone, role: 'staff' });
        expect(await myCafes('stranger')).toEqual([]);
        expect(await stranger.partner.partner.acceptInvites()).toEqual([
          { cafeId: LEVEL_UP_ID, role: 'staff' },
        ]);
        expect(await myCafes('stranger')).toEqual([['Level Up Lounge', 'draft', 'staff']]);

        const joined = must(
          (await team.listMembers(LEVEL_UP_ID)).find(
            (member) => member.phoneLast4 === stranger.phone.slice(-4),
          ),
        );
        expect(joined).toMatchObject({ role: 'staff', isSelf: false });

        await team.setMemberRole(LEVEL_UP_ID, joined.userId, 'owner');
        expect(await myCafes('stranger')).toEqual([['Level Up Lounge', 'draft', 'owner']]);
        await expect(team.setMemberRole(LEVEL_UP_ID, joined.userId, 'staff')).rejects.toMatchObject(
          { code: 'forbidden' },
        );
        await expect(team.removeMember(LEVEL_UP_ID, joined.userId)).rejects.toMatchObject({
          code: 'forbidden',
        });
        await operator.partner.membership.setMemberRole(LEVEL_UP_ID, joined.userId, 'staff');

        await team.removeMember(LEVEL_UP_ID, joined.userId);
        expect(await myCafes('stranger')).toEqual([]);
        await expect(team.removeMember(LEVEL_UP_ID, joined.userId)).rejects.toMatchObject({
          code: 'not_found',
        });
      });

      it('keeps the last owner, whoever asks', async () => {
        const { owner, operator } = personas;
        const members = await owner.partner.membership.listMembers(LEVEL_UP_ID);
        const { userId } = must(members.find((member) => member.isSelf));
        for (const { membership } of [owner.partner, operator.partner]) {
          await expect(membership.removeMember(LEVEL_UP_ID, userId)).rejects.toMatchObject({
            code: 'last_owner',
          });
          await expect(
            membership.setMemberRole(LEVEL_UP_ID, userId, 'staff'),
          ).rejects.toMatchObject({ code: 'last_owner' });
        }
      });
    });

    describe('counter', () => {
      /** Pixel Den's PS5 Lounge eight days ahead at 13:00 IST, where no other suite books. */
      const book = async (): Promise<Booking> => {
        const day = addDays(instantToIst(personas.now()).day, 8);
        const { booking } = personas.stranger;
        const held = await booking.createHold({
          cafeId: PIXEL_DEN_ID,
          tierId: PS5_LOUNGE_ID,
          startsAt: istToInstant(day, 13 * 60),
          durationMinutes: 60,
          seatCount: 2,
          playerCount: 5,
        });
        return booking.confirm(held.id);
      };
      const around = ({ startsAt, endsAt }: Booking) => ({ from: startsAt, to: endsAt });
      const find = (bookings: PartnerBooking[], id: Uuid) =>
        bookings.find((booking) => booking.id === id);

      it('shows a booking to the cafe by its code, without the player, until it is seen', async () => {
        const { operator, owner, staff, stranger } = personas;
        const booked = await book();
        try {
          const counter = staff.partner.counter;
          const seen = must(
            find(await counter.listBookings(PIXEL_DEN_ID, around(booked)), booked.id),
          );
          expect(seen).toEqual({
            id: booked.id,
            code: booked.id.slice(-6).toUpperCase(),
            cafe: { id: PIXEL_DEN_ID, name: 'Pixel Den' },
            tier: { id: PS5_LOUNGE_ID, name: 'PS5 Lounge', kind: 'ps5' },
            source: 'app',
            blockKind: null,
            note: null,
            status: 'confirmed',
            startsAt: booked.startsAt,
            endsAt: booked.endsAt,
            seatCount: 2,
            playerCount: 5,
            hourlyRatePaise: 15000,
            totalPaise: 64500,
            holdExpiresAt: null,
            createdAt: booked.createdAt,
            acknowledgedAt: null,
            checkedInAt: null,
            closedAt: null,
            cancelReason: null,
            noShowGraceMinutes: 15,
            seats: booked.seats.map((seat) => ({
              ...seat,
              startsAt: booked.startsAt,
              endsAt: booked.endsAt,
            })),
          });

          // Two hours of today do not reach it, and it is listed all the same.
          const now = personas.now();
          const today = { from: now, to: addMinutes(now, 120) };
          expect(find(await counter.listBookings(PIXEL_DEN_ID, today), booked.id)).toEqual(seen);
          expect(find(await operator.partner.counter.listUnacknowledged(0), booked.id)).toEqual(
            seen,
          );

          expect(await counter.acknowledge(PIXEL_DEN_ID, [booked.id, UNKNOWN_ID])).toBe(1);
          expect(await counter.acknowledge(PIXEL_DEN_ID, [booked.id])).toBe(0);
          expect(find(await counter.listBookings(PIXEL_DEN_ID, today), booked.id)).toBeUndefined();
          expect(
            find(await operator.partner.counter.listUnacknowledged(0), booked.id),
          ).toBeUndefined();
          const after = must(
            find(await owner.partner.counter.listBookings(PIXEL_DEN_ID, around(booked)), booked.id),
          );
          expect(after).toEqual({ ...seen, acknowledgedAt: after.acknowledgedAt });
          expect(after.acknowledgedAt).not.toBeNull();

          // The cafe's own people have it on the board, and nowhere among their own bookings.
          expect((await owner.booking.listMine()).map((booking) => booking.id)).not.toContain(
            booked.id,
          );
        } finally {
          await stranger.booking.cancel(booked.id);
        }
      });

      it('shows that the player cancelled, and when', async () => {
        const booked = await book();
        await personas.stranger.booking.cancel(booked.id);
        const { counter } = personas.staff.partner;
        const cancelled = must(
          find(await counter.listBookings(PIXEL_DEN_ID, around(booked)), booked.id),
        );
        expect(cancelled).toMatchObject({ status: 'cancelled', cancelReason: null });
        expect(cancelled.closedAt).not.toBeNull();
        expect(cancelled.seats.every((seat) => seat.releasedAt !== null)).toBe(true);
        expect(
          find(await personas.operator.partner.counter.listUnacknowledged(0), booked.id),
        ).toBeUndefined();
      });

      it("gives the booker's number to an operator only", async () => {
        const { operator, owner, staff, stranger } = personas;
        const booked = await book();
        try {
          expect(await operator.partner.counter.bookerPhone(booked.id)).toBe(
            stranger.phone.slice(1),
          );
          for (const { partner } of [owner, staff, stranger]) {
            await expect(partner.counter.bookerPhone(booked.id)).rejects.toMatchObject({
              code: 'forbidden',
            });
          }
          await expect(operator.partner.counter.bookerPhone(UNKNOWN_ID)).rejects.toMatchObject({
            code: 'not_found',
          });
        } finally {
          await stranger.booking.cancel(booked.id);
        }
      });

      it('keeps the board to the people of the cafe and the founder', async () => {
        const { operator, owner, staff, stranger } = personas;
        const from = personas.now();
        const range = { from, to: addMinutes(from, 60) };
        for (const { partner } of [operator, owner, staff]) {
          await expect(partner.counter.listBookings(PIXEL_DEN_ID, range)).resolves.toBeInstanceOf(
            Array,
          );
        }
        await expect(
          stranger.partner.counter.listBookings(PIXEL_DEN_ID, range),
        ).rejects.toMatchObject({ name: 'PartnerError', code: 'not_found' });
        await expect(staff.partner.counter.listBookings(LEVEL_UP_ID, range)).rejects.toMatchObject({
          code: 'not_found',
        });
        await expect(stranger.partner.counter.acknowledge(PIXEL_DEN_ID, [])).rejects.toMatchObject({
          code: 'not_found',
        });
        // The founder looks on; only the cafe's own people can say they have seen a booking.
        await expect(operator.partner.counter.acknowledge(PIXEL_DEN_ID, [])).rejects.toMatchObject({
          code: 'forbidden',
        });
        await expect(owner.partner.counter.listUnacknowledged(10)).rejects.toMatchObject({
          code: 'forbidden',
        });
      });

      it('refuses more than one read or one call may ask for', async () => {
        const { operator, staff } = personas;
        const from = personas.now();
        const days = (count: number) => ({ from, to: addMinutes(from, count * 24 * 60) });
        const { counter } = staff.partner;
        await expect(counter.listBookings(PIXEL_DEN_ID, days(8))).resolves.toBeInstanceOf(Array);
        for (const range of [days(9), days(0), days(-1)]) {
          await expect(counter.listBookings(PIXEL_DEN_ID, range)).rejects.toMatchObject({
            code: 'invalid_input',
          });
        }
        await expect(
          counter.acknowledge(
            PIXEL_DEN_ID,
            Array.from({ length: 101 }, () => UNKNOWN_ID),
          ),
        ).rejects.toMatchObject({ code: 'invalid_input' });
        for (const minutes of [-1, 1441]) {
          await expect(operator.partner.counter.listUnacknowledged(minutes)).rejects.toMatchObject({
            code: 'invalid_input',
          });
        }
      });
    });

    describe('publishing', () => {
      /** Eight days ahead at 13:00 IST, when Level Up Lounge is open every day. */
      const holdAtLevelUp = () => {
        const day = addDays(instantToIst(personas.now()).day, 8);
        return personas.stranger.booking.createHold({
          cafeId: LEVEL_UP_ID,
          tierId: STANDARD_PC_ID,
          startsAt: istToInstant(day, 13 * 60),
          durationMinutes: 60,
          seatCount: 1,
          playerCount: null,
        });
      };

      it('takes no booking at a cafe nobody has listed', async () => {
        await expect(holdAtLevelUp()).rejects.toMatchObject({
          name: 'BookingError',
          code: 'cafe_not_bookable',
        });
      });

      it('leaves publishing a draft to an operator', async () => {
        const { listing } = personas.owner.partner;
        await expect(listing.setStatus(LEVEL_UP_ID, 'live')).rejects.toMatchObject({
          code: 'forbidden',
        });
        await expect(listing.setStatus(LEVEL_UP_ID, 'paused')).rejects.toMatchObject({
          code: 'invalid_state',
        });
      });

      it("needs the owner's acceptance of the terms, then lists the cafe without bookings", async () => {
        const { owner, operator } = personas;
        if (personas.canPublish) {
          await expect(
            operator.partner.listing.setStatus(LEVEL_UP_ID, 'live'),
          ).rejects.toMatchObject({
            code: 'not_ready',
            message: 'not ready to be listed: owner_terms',
          });
        }
        await expect(
          operator.partner.listing.acceptTerms(LEVEL_UP_ID, PARTNER_TERMS_VERSION),
        ).rejects.toMatchObject({ code: 'forbidden' });
        await owner.partner.listing.acceptTerms(LEVEL_UP_ID, PARTNER_TERMS_VERSION);
        const { terms } = await owner.partner.partner.getCafe(LEVEL_UP_ID);
        expect(terms?.version).toBe(PARTNER_TERMS_VERSION);

        if (!personas.canPublish) {
          return;
        }
        await operator.partner.listing.setStatus(LEVEL_UP_ID, 'live');
        const listed = await owner.partner.partner.getCafe(LEVEL_UP_ID);
        expect(listed).toMatchObject({ status: 'live', appBookingsEnabled: false });
        expect(listed.firstPublishedAt).not.toBeNull();
        await expect(holdAtLevelUp()).rejects.toMatchObject({
          code: 'cafe_not_bookable',
          message: 'cafe is not taking app bookings',
        });

        await owner.partner.listing.setStatus(LEVEL_UP_ID, 'paused');
        await owner.partner.listing.setStatus(LEVEL_UP_ID, 'live');
        expect(await owner.partner.partner.getCafe(LEVEL_UP_ID)).toEqual(listed);
      });
    });
  });
}
