import {
  addDays,
  addMinutes,
  instantToIst,
  istToInstant,
  minutesBetween,
  PARTNER_TERMS_VERSION,
  type AvailabilitySlot,
  type Booking,
  type CafeDetailsInput,
  type CafeStatus,
  type CounterBlockInput,
  type IsoInstant,
  type OpeningHours,
  type PartnerBooking,
  type PartnerCafe,
  type PartnerErrorCode,
  type PartnerRole,
  type Uuid,
} from '@gog/domain';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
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
  /** Moves that clock forward. A real stack's cannot be moved, so the cases that need it skip there. */
  advanceMinutes?: (minutes: number) => void;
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
const PS5_01_ID = fixtureId(31301);
const PS5_02_ID = fixtureId(31302);
const PS5_03_ID = fixtureId(31303);
const PIXEL_DEN_STD_01_ID = fixtureId(31101);

const MINUTES_PER_DAY = 24 * 60;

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
 * stack must be seeded and its operator number inserted (README). A case that writes works on Level Up
 * Lounge, which the public never sees, or where it needs a cafe the app sells, on Pixel Den eight days
 * ahead; and it puts back what it changed.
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

    /** A time in IST eight days ahead, where no other suite books and Pixel Den is open all afternoon. */
    const dayEightAt = (hours: number): IsoInstant =>
      istToInstant(addDays(instantToIst(personas.now()).day, 8), hours * 60);
    /** Hours of Pixel Den's PS5 Lounge on that day, as the player app sees them. */
    const ps5Slots = (day = instantToIst(dayEightAt(0)).day): Promise<AvailabilitySlot[]> =>
      personas.stranger.booking.getAvailability({
        tierId: PS5_LOUNGE_ID,
        day,
        durationMinutes: 60,
      });
    const freeAt = async (startsAt: IsoInstant): Promise<number | undefined> =>
      (await ps5Slots()).find((slot) => slot.startsAt === startsAt)?.freeSeats;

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

    describe('photos', () => {
      const photo = (type = 'image/jpeg', bytes = 4) => new Blob([new Uint8Array(bytes)], { type });
      const photos = async (persona: PersonaName = 'operator') =>
        (await personas[persona].partner.partner.getCafe(LEVEL_UP_ID)).images;
      /** Whether anyone who has a photo's address can open it. */
      const opens = (url: string): Promise<boolean> =>
        fetch(url, { cache: 'no-store' }).then(
          (response) => response.ok,
          () => false,
        );
      const refused = (action: Promise<unknown>, code: PartnerErrorCode): Promise<void> =>
        expect(action).rejects.toMatchObject({ name: 'PartnerError', code });

      afterEach(async () => {
        for (const { id } of await photos()) {
          await personas.operator.partner.listing.removeImage(id);
        }
      });

      it('uploads, reorders and removes the photos of a draft', async () => {
        const { listing } = personas.operator.partner;
        const first = await listing.addImage(LEVEL_UP_ID, photo(), ' The PS5 corner ');
        const second = await listing.addImage(LEVEL_UP_ID, photo('image/png'), '');
        const added = await photos();
        expect(added).toMatchObject([
          { id: first, alt: 'The PS5 corner', sortOrder: 0 },
          { id: second, alt: '', sortOrder: 1 },
        ]);
        expect(await photos('owner')).toEqual(added);
        const urls = added.map(({ url }) => url);
        expect(await Promise.all(urls.map(opens))).toEqual([true, true]);

        await listing.reorderImages(LEVEL_UP_ID, [second, first]);
        expect((await photos()).map(({ id, sortOrder }) => [id, sortOrder])).toEqual([
          [second, 0],
          [first, 1],
        ]);

        await listing.removeImage(first);
        expect((await photos()).map(({ id }) => id)).toEqual([second]);
        // The file goes with the photo, and only that one.
        expect(await Promise.all(urls.map(opens))).toEqual([false, true]);
        await refused(listing.removeImage(first), 'not_found');
      });

      it('takes twelve photos, also when they come at once, and refuses the next', async () => {
        const { listing } = personas.operator.partner;
        await Promise.all(
          Array.from({ length: 12 }, (_, index) =>
            listing.addImage(LEVEL_UP_ID, photo(), `Photo ${index}`),
          ),
        );
        const added = await photos();
        expect(added.map(({ sortOrder }) => sortOrder)).toEqual(added.map((_, index) => index));
        expect(added).toHaveLength(12);
        await refused(listing.addImage(LEVEL_UP_ID, photo(), ''), 'invalid_input');
      });

      it('refuses what is no photo, too large, or described at too great a length', async () => {
        const { listing } = personas.operator.partner;
        for (const [file, alt] of [
          [photo('image/gif'), ''],
          [photo('image/jpeg', 5 * 1024 * 1024 + 1), ''],
          [photo(), 'x'.repeat(141)],
        ] as const) {
          await refused(listing.addImage(LEVEL_UP_ID, file, alt), 'invalid_input');
        }
        const id = await listing.addImage(LEVEL_UP_ID, photo(), '');
        for (const order of [[], [id, id], [UNKNOWN_ID]]) {
          await refused(listing.reorderImages(LEVEL_UP_ID, order), 'invalid_input');
        }
        await refused(listing.addImage(UNKNOWN_ID, photo(), ''), 'not_found');
        expect((await photos()).map((image) => image.id)).toEqual([id]);
      });

      it('leaves photos to an operator', async () => {
        const id = await personas.operator.partner.listing.addImage(LEVEL_UP_ID, photo(), '');
        const { owner, staff, stranger } = personas;
        for (const [persona, cafeId, code] of [
          [owner, LEVEL_UP_ID, 'forbidden'],
          [staff, PIXEL_DEN_ID, 'forbidden'],
          [stranger, LEVEL_UP_ID, 'not_found'],
        ] as const) {
          const { listing } = persona.partner;
          await refused(listing.addImage(cafeId, photo(), ''), code);
          await refused(listing.reorderImages(cafeId, [id]), code);
        }
        await refused(owner.partner.listing.removeImage(id), 'forbidden');
        await refused(stranger.partner.listing.removeImage(id), 'not_found');
        expect(await photos()).toHaveLength(1);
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
      const book = async (): Promise<Booking> => {
        const { booking } = personas.stranger;
        const held = await booking.createHold({
          cafeId: PIXEL_DEN_ID,
          tierId: PS5_LOUNGE_ID,
          startsAt: dayEightAt(13),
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
        const { booking } = personas.stranger;
        expect(await booking.cancel(booked.id)).toMatchObject({ cafeCancelReason: null });
        const mine = await booking.listMine();
        expect(mine.find(({ id }) => id === booked.id)).toMatchObject({
          status: 'cancelled',
          cafeCancelReason: null,
        });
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

    describe('counter blocks', () => {
      /** A walk-in on PS5-02 from 15:00 for an hour, eight days ahead. */
      const walkIn = (): CounterBlockInput => ({
        cafeId: PIXEL_DEN_ID,
        tierId: PS5_LOUNGE_ID,
        stationIds: [PS5_02_ID],
        seatCount: null,
        startsAt: dayEightAt(15),
        durationMinutes: 60,
        kind: 'walk_in',
        note: null,
      });
      const refused = (action: Promise<unknown>, code: PartnerErrorCode): Promise<void> =>
        expect(action).rejects.toMatchObject({ name: 'PartnerError', code });

      it('takes a station off sale, for longer, and puts it back when it ends', async () => {
        const { counter } = personas.staff.partner;
        const [at15, at16] = [dayEightAt(15), dayEightAt(16)];
        expect([await freeAt(at15), await freeAt(at16)]).toEqual([4, 4]);
        const block = await counter.createBlock({ ...walkIn(), note: ' Two pads ' });
        try {
          expect(block).toEqual({
            id: block.id,
            code: block.id.slice(-6).toUpperCase(),
            cafe: { id: PIXEL_DEN_ID, name: 'Pixel Den' },
            tier: { id: PS5_LOUNGE_ID, name: 'PS5 Lounge', kind: 'ps5' },
            source: 'counter',
            blockKind: 'walk_in',
            note: 'Two pads',
            status: 'confirmed',
            startsAt: at15,
            endsAt: at16,
            seatCount: 1,
            playerCount: null,
            hourlyRatePaise: 0,
            totalPaise: 0,
            holdExpiresAt: null,
            createdAt: block.createdAt,
            acknowledgedAt: block.createdAt,
            checkedInAt: null,
            closedAt: null,
            cancelReason: null,
            noShowGraceMinutes: null,
            seats: [
              {
                stationId: PS5_02_ID,
                stationLabel: 'PS5-02',
                startsAt: at15,
                endsAt: at16,
                releasedAt: null,
              },
            ],
          });
          expect([await freeAt(at15), await freeAt(at16)]).toEqual([3, 4]);
          await refused(counter.createBlock(walkIn()), 'not_enough_seats');

          const longer = await counter.extendBlock(block.id, 60);
          expect(longer).toMatchObject({ id: block.id, endsAt: dayEightAt(17) });
          expect([await freeAt(at15), await freeAt(at16)]).toEqual([3, 3]);
        } finally {
          const ended = await counter.complete(block.id);
          expect(ended.status).toBe('completed');
          expect(ended.closedAt).not.toBeNull();
        }
        expect([await freeAt(at15), await freeAt(at16)]).toEqual([4, 4]);
        await refused(counter.complete(block.id), 'invalid_state');
        await refused(counter.extendBlock(block.id, 60), 'invalid_state');
      });

      it('is not extended into the booking of a player', async () => {
        const { staff, stranger } = personas;
        const block = await staff.partner.counter.createBlock({
          ...walkIn(),
          stationIds: null,
          seatCount: 1,
        });
        const held = await stranger.booking.createHold({
          cafeId: PIXEL_DEN_ID,
          tierId: PS5_LOUNGE_ID,
          startsAt: dayEightAt(16),
          durationMinutes: 60,
          seatCount: 4,
          playerCount: 4,
        });
        try {
          await refused(staff.partner.counter.extendBlock(block.id, 15), 'not_enough_seats');
          await refused(staff.partner.counter.extendBlock(held.id, 15), 'invalid_state');
          await refused(staff.partner.counter.complete(held.id), 'invalid_state');
        } finally {
          await stranger.booking.cancel(held.id);
          const cancelled = await staff.partner.counter.cancelAsCafe(block.id, null);
          expect(cancelled).toMatchObject({ status: 'cancelled', cancelReason: null });
        }
        expect(await freeAt(dayEightAt(15))).toBe(4);
      });

      it('refuses input that breaks a rule', async () => {
        const { counter } = personas.staff.partner;
        for (const change of [
          { seatCount: 1 },
          { stationIds: null },
          { stationIds: [UNKNOWN_ID] },
          { tierId: STANDARD_PC_ID },
          { durationMinutes: 20 },
          { startsAt: addMinutes(personas.now(), -10) },
          { note: 'Rahul 98765 43210' },
        ]) {
          await refused(counter.createBlock({ ...walkIn(), ...change }), 'invalid_input');
        }
        expect(await freeAt(dayEightAt(15))).toBe(4);
      });

      it('is for the people of the cafe', async () => {
        const { owner, stranger } = personas;
        await refused(stranger.partner.counter.createBlock(walkIn()), 'not_found');
        const block = await owner.partner.counter.createBlock(walkIn());
        try {
          const { counter } = stranger.partner;
          await refused(counter.extendBlock(block.id, 15), 'not_found');
          await refused(counter.complete(block.id), 'not_found');
          await refused(counter.cancelAsCafe(block.id, null), 'not_found');
          await refused(counter.cancelAsCafe(UNKNOWN_ID, null), 'not_found');
        } finally {
          await owner.partner.counter.cancelAsCafe(block.id, null);
        }
      });

      it('cancels the booking of a player with a reason, which the founder then sees', async () => {
        const { operator, owner, staff, stranger } = personas;
        const held = await stranger.booking.createHold({
          cafeId: PIXEL_DEN_ID,
          tierId: PS5_LOUNGE_ID,
          startsAt: dayEightAt(15),
          durationMinutes: 60,
          seatCount: 1,
          playerCount: 1,
        });
        await stranger.booking.confirm(held.id);
        const { counter } = staff.partner;
        try {
          for (const reason of [null, ' ', 'no', 'Call 98765 43210']) {
            await refused(counter.cancelAsCafe(held.id, reason), 'invalid_input');
          }
        } finally {
          const cancelled = await counter.cancelAsCafe(held.id, ' The power is out ');
          expect(cancelled).toMatchObject({
            status: 'cancelled',
            cancelReason: 'The power is out',
          });
          expect(cancelled.seats.every((seat) => seat.releasedAt !== null)).toBe(true);
        }
        await refused(counter.cancelAsCafe(held.id, 'The power is out'), 'invalid_state');
        const mine = await stranger.booking.listMine();
        expect(mine.find((booking) => booking.id === held.id)).toMatchObject({
          status: 'cancelled',
          cafeCancelReason: 'The power is out',
        });

        const seen = await operator.partner.counter.listCafeCancellations(24);
        expect(seen.find((booking) => booking.id === held.id)).toMatchObject({
          cancelReason: 'The power is out',
        });
        await refused(owner.partner.counter.listCafeCancellations(24), 'forbidden');
        for (const hours of [0, 169]) {
          await refused(operator.partner.counter.listCafeCancellations(hours), 'invalid_input');
        }
      });
    });

    describe('the visit', () => {
      const refused = (action: Promise<unknown>, code: PartnerErrorCode): Promise<void> =>
        expect(action).rejects.toMatchObject({ name: 'PartnerError', code });
      /** Two players on one station, 17:00 to 18:00 eight days ahead: PS5-01, the lowest label. */
      const book = async (): Promise<Booking> => {
        const { booking } = personas.stranger;
        const held = await booking.createHold({
          cafeId: PIXEL_DEN_ID,
          tierId: PS5_LOUNGE_ID,
          startsAt: dayEightAt(17),
          durationMinutes: 60,
          seatCount: 1,
          playerCount: 2,
        });
        return booking.confirm(held.id);
      };

      it('moves a booking to come to another station, at the same price', async () => {
        const { staff, stranger } = personas;
        const { counter } = staff.partner;
        const booked = await book();
        const block = await counter.createBlock({
          cafeId: PIXEL_DEN_ID,
          tierId: PS5_LOUNGE_ID,
          stationIds: [PS5_02_ID],
          seatCount: null,
          startsAt: dayEightAt(17),
          durationMinutes: 60,
          kind: 'phone',
          note: null,
        });
        try {
          const move = (from: Uuid, to: Uuid) => counter.moveSeat(booked.id, from, to);
          await refused(move(PS5_01_ID, PS5_02_ID), 'not_enough_seats');
          await refused(move(PS5_01_ID, PS5_01_ID), 'invalid_input');
          await refused(move(PS5_01_ID, PIXEL_DEN_STD_01_ID), 'invalid_input');
          await refused(move(PS5_01_ID, UNKNOWN_ID), 'invalid_input');
          await refused(move(PS5_02_ID, PS5_03_ID), 'invalid_input');

          expect(await move(PS5_01_ID, PS5_03_ID)).toMatchObject({
            id: booked.id,
            status: 'confirmed',
            startsAt: booked.startsAt,
            endsAt: booked.endsAt,
            totalPaise: booked.totalPaise,
            seats: [
              {
                stationId: PS5_03_ID,
                stationLabel: 'PS5-03',
                startsAt: booked.startsAt,
                endsAt: booked.endsAt,
                releasedAt: null,
              },
            ],
          });
          // As many are on sale as before, and the player reads the new station.
          expect(await freeAt(dayEightAt(17))).toBe(2);
          const mine = await stranger.booking.listMine();
          expect(mine.find(({ id }) => id === booked.id)?.seats).toEqual([
            { stationId: PS5_03_ID, stationLabel: 'PS5-03', releasedAt: null },
          ]);
          // The phone booking can have the station that is free now.
          await expect(counter.moveSeat(block.id, PS5_02_ID, PS5_01_ID)).resolves.toMatchObject({
            seats: [{ stationLabel: 'PS5-01' }],
          });
        } finally {
          await counter.cancelAsCafe(block.id, null);
          await stranger.booking.cancel(booked.id);
        }
        await refused(counter.moveSeat(booked.id, PS5_03_ID, PS5_02_ID), 'invalid_state');
        expect(await freeAt(dayEightAt(17))).toBe(4);
      });

      it('is for the people of the cafe, and not before its time', async () => {
        const { operator, owner, staff, stranger } = personas;
        const booked = await book();
        try {
          const { counter } = stranger.partner;
          for (const id of [booked.id, UNKNOWN_ID]) {
            await refused(counter.checkIn(id), 'not_found');
            await refused(counter.markNoShow(id), 'not_found');
            await refused(counter.moveSeat(id, PS5_01_ID, PS5_02_ID), 'not_found');
          }
          for (const { partner } of [operator, owner, staff]) {
            await refused(partner.counter.checkIn(booked.id), 'invalid_state');
            await refused(partner.counter.markNoShow(booked.id), 'invalid_state');
          }
        } finally {
          await stranger.booking.cancel(booked.id);
        }
      });
    });

    describe('app-booking settings', () => {
      const refused = (action: Promise<unknown>, code: PartnerErrorCode): Promise<void> =>
        expect(action).rejects.toMatchObject({ name: 'PartnerError', code });
      const holdPs5 = (startsAt: IsoInstant): Promise<Booking> =>
        personas.stranger.booking.createHold({
          cafeId: PIXEL_DEN_ID,
          tierId: PS5_LOUNGE_ID,
          startsAt,
          durationMinutes: 60,
          seatCount: 1,
          playerCount: 1,
        });

      it('lets staff stop app bookings, and the owner take them again', async () => {
        const { owner, staff } = personas;
        await staff.partner.listing.setAppBookings(PIXEL_DEN_ID, false);
        try {
          expect((await staff.partner.partner.getCafe(PIXEL_DEN_ID)).appBookingsEnabled).toBe(
            false,
          );
          expect(await ps5Slots()).toEqual([]);
          await expect(holdPs5(dayEightAt(15))).rejects.toMatchObject({
            code: 'cafe_not_bookable',
          });
          await refused(staff.partner.listing.setAppBookings(PIXEL_DEN_ID, true), 'forbidden');
        } finally {
          await owner.partner.listing.setAppBookings(PIXEL_DEN_ID, true);
        }
        expect(await freeAt(dayEightAt(15))).toBe(4);
      });

      it("sells no start inside the cafe's notice", async () => {
        const { listing } = personas.owner.partner;
        const today = instantToIst(personas.now()).day;
        const withinADay = async () => {
          const until = Date.parse(addMinutes(personas.now(), MINUTES_PER_DAY));
          const slots = [...(await ps5Slots(today)), ...(await ps5Slots(addDays(today, 1)))];
          return slots.filter((slot) => Date.parse(slot.startsAt) < until);
        };
        expect((await withinADay()).some((slot) => slot.freeSeats > 0)).toBe(true);
        await listing.setAppBookingRules(PIXEL_DEN_ID, {
          noticeMinutes: MINUTES_PER_DAY,
          noShowGraceMinutes: 20,
        });
        try {
          expect((await withinADay()).every((slot) => slot.freeSeats === 0)).toBe(true);
          expect(await freeAt(dayEightAt(15))).toBe(4);
          expect(await personas.staff.partner.partner.getCafe(PIXEL_DEN_ID)).toMatchObject({
            appNoticeMinutes: MINUTES_PER_DAY,
            noShowGraceMinutes: 20,
          });
        } finally {
          await listing.setAppBookingRules(PIXEL_DEN_ID, {
            noticeMinutes: 30,
            noShowGraceMinutes: 15,
          });
        }
        for (const rules of [
          { noticeMinutes: 45, noShowGraceMinutes: 15 },
          { noticeMinutes: 30, noShowGraceMinutes: 61 },
        ]) {
          await refused(listing.setAppBookingRules(PIXEL_DEN_ID, rules), 'invalid_input');
        }
      });

      it('sells nothing during a closure, until it is removed', async () => {
        const { owner, staff } = personas;
        const closure = {
          cafeId: PIXEL_DEN_ID,
          startsAt: dayEightAt(15),
          endsAt: dayEightAt(17),
          note: ' Private party ',
        };
        const id = await owner.partner.listing.addClosure(closure);
        try {
          expect((await staff.partner.partner.getCafe(PIXEL_DEN_ID)).closures).toEqual([
            {
              id,
              startsAt: closure.startsAt,
              endsAt: closure.endsAt,
              note: 'Private party',
            },
          ]);
          const free = await Promise.all([14, 15, 16, 17].map((hour) => freeAt(dayEightAt(hour))));
          expect(free).toEqual([4, 0, 0, 4]);
          await expect(holdPs5(dayEightAt(15))).rejects.toMatchObject({ code: 'outside_hours' });
          await refused(staff.partner.listing.removeClosure(id), 'forbidden');
        } finally {
          await owner.partner.listing.removeClosure(id);
        }
        expect(await freeAt(dayEightAt(15))).toBe(4);
        await refused(owner.partner.listing.removeClosure(id), 'not_found');
        await refused(
          owner.partner.listing.addClosure({ ...closure, endsAt: closure.startsAt }),
          'invalid_input',
        );
      });

      it('keeps a station and a day that a player has booked', async () => {
        const { owner, staff } = personas;
        const held = await holdPs5(dayEightAt(15));
        const closure = {
          cafeId: PIXEL_DEN_ID,
          startsAt: dayEightAt(14),
          endsAt: dayEightAt(18),
          note: null,
        };
        try {
          expect(held.seats.map((seat) => seat.stationId)).toEqual([PS5_01_ID]);
          await refused(staff.partner.listing.setStationActive(PS5_01_ID, false), 'conflict');
          await refused(owner.partner.listing.addClosure(closure), 'conflict');
        } finally {
          await staff.partner.counter.cancelAsCafe(held.id, 'The console is broken');
        }
        await staff.partner.listing.setStationActive(PS5_01_ID, false);
        try {
          expect(await freeAt(dayEightAt(15))).toBe(3);
        } finally {
          await staff.partner.listing.setStationActive(PS5_01_ID, true);
        }
        expect(await freeAt(dayEightAt(15))).toBe(4);
        await owner.partner.listing.removeClosure(await owner.partner.listing.addClosure(closure));
      });

      it('leaves approval and suspension to the founder, and settings to the owner', async () => {
        const calls = (persona: PersonaName) => {
          const { listing } = personas[persona].partner;
          return {
            founder: [
              () => listing.approveAppBookings(PIXEL_DEN_ID, true),
              () => listing.suspendCafe(PIXEL_DEN_ID, true),
            ],
            owner: [
              () =>
                listing.setAppBookingRules(PIXEL_DEN_ID, {
                  noticeMinutes: 30,
                  noShowGraceMinutes: 15,
                }),
              () =>
                listing.addClosure({
                  cafeId: PIXEL_DEN_ID,
                  startsAt: dayEightAt(15),
                  endsAt: dayEightAt(17),
                  note: null,
                }),
            ],
          };
        };
        for (const call of [...calls('staff').founder, ...calls('staff').owner]) {
          await refused(call(), 'forbidden');
        }
        for (const call of calls('owner').founder) {
          await refused(call(), 'forbidden');
        }
        for (const call of [...calls('stranger').founder, ...calls('stranger').owner]) {
          await refused(call(), 'not_found');
        }
        const { listing } = personas.stranger.partner;
        await refused(listing.setAppBookings(PIXEL_DEN_ID, false), 'not_found');
        await refused(listing.setStationActive(PS5_01_ID, false), 'not_found');
        // Approving an approved cafe, and lifting a suspension it does not have.
        const founder = personas.operator.partner.listing;
        await founder.approveAppBookings(PIXEL_DEN_ID, true);
        await refused(founder.suspendCafe(PIXEL_DEN_ID, false), 'invalid_state');
      });
    });

    describe('publishing', () => {
      const holdAtLevelUp = () =>
        personas.stranger.booking.createHold({
          cafeId: LEVEL_UP_ID,
          tierId: STANDARD_PC_ID,
          startsAt: dayEightAt(13),
          durationMinutes: 60,
          seatCount: 1,
          playerCount: null,
        });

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

        // Listed, but not approved: only the founder can switch app bookings on, for the test booking.
        const notReady = (action: Promise<unknown>, message: string) =>
          expect(action).rejects.toMatchObject({ code: 'not_ready', message });
        await notReady(
          owner.partner.listing.setAppBookings(LEVEL_UP_ID, true),
          'not ready for app bookings: approved',
        );
        await notReady(
          operator.partner.listing.approveAppBookings(LEVEL_UP_ID, true),
          'not ready to be approved: counter_test',
        );
        await operator.partner.listing.setAppBookings(LEVEL_UP_ID, true);
        const held = await holdAtLevelUp();
        await personas.stranger.booking.cancel(held.id);

        await operator.partner.listing.suspendCafe(LEVEL_UP_ID, true);
        expect(await owner.partner.partner.getCafe(LEVEL_UP_ID)).toMatchObject({
          status: 'paused',
          appBookingsEnabled: false,
          suspendedAt: personas.now(),
        });
        await notReady(
          owner.partner.listing.setStatus(LEVEL_UP_ID, 'live'),
          'not ready to be listed: not_suspended',
        );
        await notReady(
          operator.partner.listing.setAppBookings(LEVEL_UP_ID, true),
          'not ready for app bookings: listed, not_suspended',
        );
        await operator.partner.listing.suspendCafe(LEVEL_UP_ID, false);
        await owner.partner.listing.setStatus(LEVEL_UP_ID, 'live');
        expect(await owner.partner.partner.getCafe(LEVEL_UP_ID)).toEqual(listed);
      });
    });

    // Last, because the clock does not go back.
    describe('the visit, as time passes', () => {
      const NEEDS_THE_CLOCK = 'needs a clock that can be moved';
      const refused = (action: Promise<unknown>): Promise<void> =>
        expect(action).rejects.toMatchObject({ name: 'PartnerError', code: 'invalid_state' });
      const waitUntil = (instant: IsoInstant): void => {
        personas.advanceMinutes?.(minutesBetween(personas.now(), instant));
      };
      /** An hour on PS5-01 from 13:00 eight days ahead, for one player. */
      const book = async (): Promise<Booking> => {
        const { booking } = personas.stranger;
        const held = await booking.createHold({
          cafeId: PIXEL_DEN_ID,
          tierId: PS5_LOUNGE_ID,
          startsAt: dayEightAt(13),
          durationMinutes: 60,
          seatCount: 1,
          playerCount: 1,
        });
        return booking.confirm(held.id);
      };
      /** The booking or block as the board shows it. */
      const onBoard = async ({ id, startsAt, endsAt }: Booking | PartnerBooking) =>
        (
          await personas.staff.partner.counter.listBookings(PIXEL_DEN_ID, {
            from: startsAt,
            to: endsAt,
          })
        ).find((booking) => booking.id === id);

      it('checks a squad in from half an hour before, moves it, and completes it at the end', async ({
        skip,
      }) => {
        skip(personas.advanceMinutes === undefined, NEEDS_THE_CLOCK);
        const { counter } = personas.staff.partner;
        const booked = await book();
        const { startsAt, endsAt } = booked;
        waitUntil(addMinutes(startsAt, -31));
        await refused(counter.checkIn(booked.id));
        waitUntil(addMinutes(startsAt, -30));
        const arrived = personas.now();
        expect(await counter.checkIn(booked.id)).toMatchObject({
          status: 'confirmed',
          checkedInAt: arrived,
          acknowledgedAt: arrived,
        });
        await refused(counter.checkIn(booked.id));
        await refused(counter.cancelAsCafe(booked.id, 'The power is out'));

        waitUntil(addMinutes(startsAt, 20));
        await refused(counter.markNoShow(booked.id));
        const movedAt = personas.now();
        const seats = [
          { stationId: PS5_01_ID, stationLabel: 'PS5-01', startsAt, endsAt, releasedAt: movedAt },
          {
            stationId: PS5_02_ID,
            stationLabel: 'PS5-02',
            startsAt: movedAt,
            endsAt,
            releasedAt: null,
          },
        ];
        expect((await counter.moveSeat(booked.id, PS5_01_ID, PS5_02_ID)).seats).toEqual(seats);
        await expect(
          counter.moveSeat(booked.id, PS5_02_ID, PS5_01_ID),
          'a squad does not go back to a station it left',
        ).rejects.toMatchObject({ code: 'invalid_input' });

        waitUntil(endsAt);
        expect(await onBoard(booked)).toMatchObject({
          status: 'completed',
          closedAt: endsAt,
          seats,
        });
        const { counterTestedAt } = await personas.owner.partner.partner.getCafe(PIXEL_DEN_ID);
        expect(counterTestedAt).toBe(endsAt);
      });

      it('marks a no-show after the grace period, which frees the station', async ({ skip }) => {
        skip(personas.advanceMinutes === undefined, NEEDS_THE_CLOCK);
        const { owner, staff } = personas;
        const { counter } = staff.partner;
        const booked = await book();
        // The booking keeps the 15 minutes it was made with.
        const { listing } = owner.partner;
        await listing.setAppBookingRules(PIXEL_DEN_ID, {
          noticeMinutes: 60,
          noShowGraceMinutes: 5,
        });
        waitUntil(addMinutes(booked.startsAt, 14));
        await refused(counter.markNoShow(booked.id));
        const walkIn: CounterBlockInput = {
          cafeId: PIXEL_DEN_ID,
          tierId: PS5_LOUNGE_ID,
          stationIds: [PS5_01_ID],
          seatCount: null,
          startsAt: null,
          durationMinutes: 30,
          kind: 'walk_in',
          note: null,
        };
        await expect(counter.createBlock(walkIn)).rejects.toMatchObject({
          code: 'not_enough_seats',
        });
        waitUntil(addMinutes(booked.startsAt, 15));
        const missed = await counter.markNoShow(booked.id);
        expect(missed).toMatchObject({ status: 'no_show', closedAt: personas.now() });
        expect(missed.seats.map((seat) => seat.releasedAt)).toEqual([personas.now()]);
        await refused(counter.checkIn(booked.id));
        const block = await counter.createBlock(walkIn);
        expect(block.seats).toMatchObject([{ stationLabel: 'PS5-01' }]);

        // The sweeper completes a block once the counter can no longer extend it.
        waitUntil(addMinutes(block.endsAt, 30));
        expect(await onBoard(block)).toMatchObject({ status: 'confirmed' });
        waitUntil(addMinutes(block.endsAt, 31));
        expect(await onBoard(block)).toMatchObject({
          status: 'completed',
          closedAt: block.endsAt,
        });
      });

      it('asks for a day whether a squad came', async ({ skip }) => {
        skip(personas.advanceMinutes === undefined, NEEDS_THE_CLOCK);
        const { counter } = personas.staff.partner;
        const [first, second] = [await book(), await book()];
        waitUntil(addMinutes(first.endsAt, MINUTES_PER_DAY - 1));
        expect(await onBoard(first)).toMatchObject({ status: 'confirmed', checkedInAt: null });
        await expect(counter.checkIn(first.id)).resolves.toMatchObject({ status: 'confirmed' });
        waitUntil(addMinutes(first.endsAt, MINUTES_PER_DAY));
        await refused(counter.checkIn(second.id));
        await refused(counter.markNoShow(second.id));
        expect(await onBoard(first)).toMatchObject({ status: 'completed' });
        expect(await onBoard(second)).toMatchObject({ status: 'confirmed' });
      });
    });
  });
}
