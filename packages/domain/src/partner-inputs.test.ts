import { describe, expect, it } from 'vitest';
import { COUNTER_RULES, LISTING_RULES } from './constants';
import {
  validateAppBookingRules,
  validateCafeCancellation,
  validateCafeImage,
  validateCafeDetails,
  validateClosure,
  validateCounterBlock,
  validateHours,
  validateInvite,
  validateNewCafe,
  validateStation,
  validateStationLabels,
  validateTier,
  type CafeDetailsInput,
  type ClosureInput,
  type CounterBlockInput,
  type FieldIssue,
  type NewCafeInput,
  type TierInput,
} from './partner-inputs';
import type { Result } from './result';
import { addMinutes } from './time';

const AREA_ID = '00000000-0000-4000-8000-000000000110';
const CAFE_ID = '00000000-0000-4000-8000-000000000307';

const NEW_CAFE: NewCafeInput = {
  slug: 'level-up-btm',
  name: 'Level Up Lounge',
  areaId: AREA_ID,
  addressLine: '16th Main, BTM Layout 2nd Stage',
  lat: 12.9166,
  lng: 77.6101,
};

const DETAILS: CafeDetailsInput = {
  name: 'Level Up Lounge',
  areaId: AREA_ID,
  addressLine: '16th Main, BTM Layout 2nd Stage',
  lat: 12.9166,
  lng: 77.6101,
  description: 'Six PCs and two PS5 setups.',
  amenities: ['ac', 'food'],
  whatsapp: '+919999800001',
  mapsUrl: 'https://maps.app.goo.gl/abc',
};

const TIER: TierInput = {
  id: null,
  kind: 'pc',
  name: 'Standard PC',
  description: 'Everyday PCs.',
  hourlyRatePaise: 7000,
  groupRatesPaise: [],
  specs: { gpu: 'RTX 4060', refresh_rate: '144 Hz' },
  sortOrder: 0,
};

/** `path: code` of every issue; empty when the input is accepted. */
function issuesOf(result: Result<unknown, FieldIssue[]>): string[] {
  return result.ok ? [] : result.error.map((issue) => `${issue.path}: ${issue.code}`);
}

describe('validateNewCafe', () => {
  it('returns the cafe as it will be stored, without the spaces around its text', () => {
    expect(
      validateNewCafe({ ...NEW_CAFE, name: '  Level Up Lounge ', slug: ' level-up-btm ' }),
    ).toEqual({ ok: true, value: NEW_CAFE });
  });

  it('reports every empty field at once, a number left empty included', () => {
    const empty = { slug: '', name: ' ', areaId: '', addressLine: '', lat: NaN, lng: NaN };
    expect(issuesOf(validateNewCafe(empty))).toEqual([
      'name: missing',
      'areaId: missing',
      'addressLine: missing',
      'lat: missing',
      'lng: missing',
      'slug: missing',
    ]);
  });

  it.each([
    [{ name: 'A' }, ['name: too_short']],
    [{ name: 'A'.repeat(81) }, ['name: too_long']],
    [{ name: 'A'.repeat(80) }, []],
    [{ name: 'AB' }, []],
    [{ addressLine: '12' }, ['addressLine: too_short']],
    [{ addressLine: 'A'.repeat(201) }, ['addressLine: too_long']],
    [{ lat: 5.99 }, ['lat: out_of_range']],
    [{ lat: 37.51 }, ['lat: out_of_range']],
    [{ lat: 6, lng: 97.5 }, []],
    [{ lng: 67.9 }, ['lng: out_of_range']],
    [{ slug: 'Level Up' }, ['slug: invalid_format']],
    [{ slug: 'a' }, ['slug: invalid_format']],
    [{ slug: 'level--up' }, ['slug: invalid_format']],
  ])('checks %j', (change, expected) => {
    expect(issuesOf(validateNewCafe({ ...NEW_CAFE, ...change }))).toEqual(expected);
  });

  it('counts characters as the database does, not UTF-16 units', () => {
    expect(issuesOf(validateNewCafe({ ...NEW_CAFE, name: '🎮'.repeat(80) }))).toEqual([]);
    expect(issuesOf(validateNewCafe({ ...NEW_CAFE, name: '🎮' }))).toEqual(['name: too_short']);
  });

  it.each([null, 'cafe', { ...NEW_CAFE, lat: '12.9' }])('refuses the shape of %j', (input) => {
    const issues = issuesOf(validateNewCafe(input));
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.every((issue) => issue.endsWith(': invalid_shape'))).toBe(true);
  });
});

describe('validateCafeDetails', () => {
  it('accepts a complete form', () => {
    expect(validateCafeDetails(DETAILS)).toEqual({ ok: true, value: DETAILS });
  });

  it('stores an optional field left blank as null', () => {
    const result = validateCafeDetails({
      ...DETAILS,
      description: '',
      amenities: [],
      whatsapp: '',
      mapsUrl: ' ',
    });
    expect(result).toEqual({
      ok: true,
      value: { ...DETAILS, description: '', amenities: [], whatsapp: null, mapsUrl: null },
    });
  });

  it.each([
    [{ description: 'A'.repeat(1200) }, []],
    [{ description: 'A'.repeat(1201) }, ['description: too_long']],
    [{ amenities: ['Free Parking'] }, ['amenities.0: invalid_format']],
    [{ amenities: ['ac', 'food', 'ac'] }, ['amenities.2: duplicate']],
    [{ amenities: Array.from({ length: 12 }, (_, n) => `tag-${n}`) }, []],
    [{ amenities: Array.from({ length: 13 }, (_, n) => `tag-${n}`) }, ['amenities: too_long']],
    [{ whatsapp: '9999800001' }, ['whatsapp: invalid_format']],
    [{ whatsapp: '+91 99998 00001' }, ['whatsapp: invalid_format']],
    [{ mapsUrl: 'http://maps.google.com/?q=1' }, ['mapsUrl: invalid_format']],
    [{ mapsUrl: 'https://maps.google.com.example.com/' }, ['mapsUrl: invalid_format']],
    [{ mapsUrl: `https://maps.google.com/${'a'.repeat(476)}` }, []],
    [{ mapsUrl: `https://maps.google.com/${'a'.repeat(477)}` }, ['mapsUrl: too_long']],
    [{ name: '', lat: 0 }, ['name: missing', 'lat: out_of_range']],
  ])('checks %j', (change, expected) => {
    expect(issuesOf(validateCafeDetails({ ...DETAILS, ...change }))).toEqual(expected);
  });

  it.each(LISTING_RULES.mapsUrlPrefixes)('accepts a map link under %s', (prefix) => {
    expect(validateCafeDetails({ ...DETAILS, mapsUrl: `${prefix}x` }).ok).toBe(true);
  });
});

describe('validateTier', () => {
  it('trims its text and stores a blank description as null', () => {
    expect(
      validateTier({ ...TIER, name: ' Standard PC ', description: ' ', specs: { gpu: ' RTX ' } }),
    ).toEqual({ ok: true, value: { ...TIER, description: null, specs: { gpu: 'RTX' } } });
  });

  it.each([
    [{ name: 'P' }, ['name: too_short']],
    [{ name: 'P'.repeat(41) }, ['name: too_long']],
    [{ description: 'A'.repeat(301) }, ['description: too_long']],
    [{ hourlyRatePaise: NaN }, ['hourlyRatePaise: missing']],
    [{ hourlyRatePaise: 999 }, ['hourlyRatePaise: out_of_range']],
    [{ hourlyRatePaise: 1000 }, []],
    [{ hourlyRatePaise: 500000 }, []],
    [{ hourlyRatePaise: 500001 }, ['hourlyRatePaise: out_of_range']],
    [{ hourlyRatePaise: 7000.5 }, ['hourlyRatePaise: out_of_range']],
    [{ sortOrder: -1 }, ['sortOrder: out_of_range']],
    [{ sortOrder: 100 }, ['sortOrder: out_of_range']],
    [{ specs: { GPU: 'RTX' } }, ['specs.GPU: invalid_format']],
    [{ specs: { gpu: '' } }, ['specs.gpu: missing']],
    [{ specs: { gpu: 'A'.repeat(61) } }, ['specs.gpu: too_long']],
    [
      { specs: Object.fromEntries(Array.from({ length: 13 }, (_, n) => [`key_${n}`, 'x'])) },
      ['specs: too_long'],
    ],
  ])('checks %j', (change, expected) => {
    expect(issuesOf(validateTier({ ...TIER, ...change }))).toEqual(expected);
  });

  it.each([
    [[], []],
    [[7000, 7000, 7000], []],
    [[12600], []],
    [[12600, 500000, 500000], []],
    [[12600, 500001], ['groupRatesPaise.1: out_of_range']],
    [[NaN, 17500], ['groupRatesPaise.0: missing']],
    [[12600.5], ['groupRatesPaise.0: out_of_range']],
    [[6900], ['groupRatesPaise.0: out_of_range']],
    [[12600, 12500, 12700], ['groupRatesPaise.1: out_of_range']],
    [[8000, 9000, 10000, 11000], ['groupRatesPaise: too_long']],
  ])('checks a console priced %j for more players', (groupRatesPaise, expected) => {
    expect(issuesOf(validateTier({ ...TIER, kind: 'ps5', groupRatesPaise }))).toEqual(expected);
  });

  it.each([
    ['pc', false],
    ['ps5', true],
    ['xbox', true],
    ['switch', true],
    ['vr', false],
    ['sim_racing', false],
    ['other', true],
  ] as const)('a price per player on %s is accepted: %s', (kind, accepted) => {
    expect(issuesOf(validateTier({ ...TIER, kind, groupRatesPaise: [12600] }))).toEqual(
      accepted ? [] : ['groupRatesPaise: invalid_format'],
    );
  });

  it('says the rate in rupees', () => {
    const result = validateTier({ ...TIER, hourlyRatePaise: 1 });
    expect(result.ok ? [] : result.error.map((issue) => issue.message)).toEqual([
      'Use ₹10 to ₹5,000 an hour',
    ]);
  });
});

describe('validateStation and validateStationLabels', () => {
  it('trims the label', () => {
    expect(validateStation({ label: ' PC-01 ', isAppBookable: true })).toEqual({
      ok: true,
      value: { label: 'PC-01', isAppBookable: true },
    });
  });

  it.each([
    ['', 'missing'],
    ['-01', 'invalid_format'],
    ['PC#1', 'invalid_format'],
    ['PC-0123456789-XYZ', 'too_long'],
  ])('refuses %j', (label, code) => {
    expect(issuesOf(validateStation({ label, isAppBookable: false }))).toEqual([`label: ${code}`]);
  });

  it('accepts sixteen characters of every kind a label may hold', () => {
    expect(validateStation({ label: 'Row 1.a_b-01 XYZ', isAppBookable: false }).ok).toBe(true);
  });

  it('checks a list of new labels', () => {
    expect(validateStationLabels([' PC-01', 'PC-02 '])).toEqual({
      ok: true,
      value: ['PC-01', 'PC-02'],
    });
    expect(issuesOf(validateStationLabels(['PC-01', '?', 'PC-01 ']))).toEqual([
      '1: invalid_format',
      '2: duplicate',
    ]);
    expect(issuesOf(validateStationLabels([]))).toEqual([': missing']);
    const labels = Array.from({ length: 51 }, (_, n) => `PC-${n}`);
    expect(issuesOf(validateStationLabels(labels))).toEqual([': too_long']);
    expect(issuesOf(validateStationLabels(labels.slice(0, 50)))).toEqual([]);
  });
});

describe('validateInvite', () => {
  it('accepts an Indian mobile number in E.164', () => {
    const invite = { cafeId: CAFE_ID, phone: '+919999800001', role: 'staff' };
    expect(validateInvite(invite)).toEqual({ ok: true, value: invite });
  });

  it.each(['9999800001', '+915999800001', '+91999980000', '+14155550100', ''])(
    'refuses %j',
    (phone) => {
      expect(issuesOf(validateInvite({ cafeId: CAFE_ID, phone, role: 'owner' }))).toEqual([
        'phone: invalid_format',
      ]);
    },
  );

  it('refuses a role that is not a member role', () => {
    expect(
      issuesOf(validateInvite({ cafeId: CAFE_ID, phone: '+919999800001', role: 'operator' })),
    ).toEqual(['role: invalid_shape']);
  });
});

describe('validateHours', () => {
  const friday = { weekday: 5, opensAt: '10:00', closesAt: '02:00', isOvernight: true };
  const monday = { weekday: 1, opensAt: '10:00', closesAt: '23:30', isOvernight: false };

  it('accepts a week with closed days, and an empty one', () => {
    expect(validateHours([monday, friday])).toEqual({ ok: true, value: [monday, friday] });
    expect(validateHours([])).toEqual({ ok: true, value: [] });
  });

  it.each([
    ['round the clock', { ...friday, opensAt: '00:00', closesAt: '00:00' }, []],
    ['off the grid', { ...monday, opensAt: '10:15' }, ['0.opensAt: not_on_grid']],
    ['closing as it opens', { ...monday, closesAt: '10:00' }, ['0.closesAt: out_of_range']],
    ['overnight past opening', { ...friday, closesAt: '10:30' }, ['0.closesAt: out_of_range']],
    ['not a time', { ...monday, closesAt: '24:00' }, ['0.closesAt: invalid_shape']],
    ['not a weekday', { ...monday, weekday: 7 }, ['0.weekday: invalid_shape']],
  ])('checks a day %s', (_name, row, expected) => {
    expect(issuesOf(validateHours([row]))).toEqual(expected);
  });

  it('refuses a weekday that is there twice', () => {
    expect(issuesOf(validateHours([monday, friday, monday]))).toEqual(['2.weekday: duplicate']);
  });
});

const NOW = '2026-11-20T12:00:00.000Z';
const DAY = 24 * 60;

describe('validateAppBookingRules', () => {
  it.each([
    { noticeMinutes: 30, noShowGraceMinutes: 5 },
    { noticeMinutes: 1440, noShowGraceMinutes: 60 },
  ])('accepts $noticeMinutes and $noShowGraceMinutes minutes', (rules) => {
    expect(validateAppBookingRules(rules)).toEqual({ ok: true, value: rules });
  });

  it.each([
    [{ noticeMinutes: 0 }, 'noticeMinutes: out_of_range'],
    [{ noticeMinutes: 1470 }, 'noticeMinutes: out_of_range'],
    [{ noticeMinutes: 45 }, 'noticeMinutes: not_on_grid'],
    [{ noticeMinutes: NaN }, 'noticeMinutes: missing'],
    [{ noShowGraceMinutes: 4 }, 'noShowGraceMinutes: out_of_range'],
    [{ noShowGraceMinutes: 61 }, 'noShowGraceMinutes: out_of_range'],
    [{ noShowGraceMinutes: 7.5 }, 'noShowGraceMinutes: out_of_range'],
  ])('refuses %o', (change, issue) => {
    const rules = { noticeMinutes: 60, noShowGraceMinutes: 15, ...change };
    expect(issuesOf(validateAppBookingRules(rules))).toEqual([issue]);
  });
});

describe('validateClosure', () => {
  const closure: ClosureInput = {
    cafeId: CAFE_ID,
    startsAt: addMinutes(NOW, DAY),
    endsAt: addMinutes(NOW, 2 * DAY),
    note: null,
  };

  it('returns the closure as it will be stored', () => {
    expect(validateClosure({ ...closure, note: '  Diwali ' }, NOW)).toEqual({
      ok: true,
      value: { ...closure, note: 'Diwali' },
    });
    expect(validateClosure({ ...closure, note: ' ' }, NOW)).toEqual({ ok: true, value: closure });
  });

  it('accepts one that has begun, and one of fourteen days', () => {
    const begun = {
      ...closure,
      startsAt: addMinutes(NOW, -DAY),
      endsAt: addMinutes(NOW, 13 * DAY),
    };
    expect(issuesOf(validateClosure(begun, NOW))).toEqual([]);
  });

  it.each([
    [{ startsAt: '', endsAt: '' }, ['startsAt: missing', 'endsAt: missing']],
    [{ endsAt: closure.startsAt }, ['endsAt: out_of_range']],
    [{ startsAt: addMinutes(NOW, -60), endsAt: NOW }, ['endsAt: in_the_past']],
    [{ endsAt: '2026-12-05T12:00:01Z' }, ['endsAt: out_of_range']],
    [{ note: 'x'.repeat(COUNTER_RULES.closureNoteMax + 1) }, ['note: too_long']],
    [{ note: 'Ask Rahul, 98765 43210' }, ['note: contains_phone_number']],
    [{ startsAt: 'tomorrow' }, ['startsAt: invalid_shape']],
  ])('refuses %o', (change, issues) => {
    expect(issuesOf(validateClosure({ ...closure, ...change }, NOW))).toEqual(issues);
  });
});

describe('validateCounterBlock', () => {
  const STATION_ID = '00000000-0000-4000-8000-000000031301';
  const block: CounterBlockInput = {
    cafeId: CAFE_ID,
    tierId: '00000000-0000-4000-8000-000000000313',
    stationIds: [STATION_ID],
    seatCount: null,
    startsAt: null,
    durationMinutes: 60,
    kind: 'walk_in',
    note: null,
  };

  it('returns the block as it will be stored', () => {
    expect(validateCounterBlock({ ...block, note: ' Two pads ' }, NOW)).toEqual({
      ok: true,
      value: { ...block, note: 'Two pads' },
    });
  });

  it.each([
    { stationIds: null, seatCount: 50 },
    { startsAt: addMinutes(NOW, -5) },
    { startsAt: addMinutes(NOW, 30 * DAY) },
    { durationMinutes: 15 },
    { durationMinutes: 720 },
  ])('accepts %o', (change) => {
    expect(issuesOf(validateCounterBlock({ ...block, ...change }, NOW))).toEqual([]);
  });

  it.each([
    [{ stationIds: null }, 'stationIds: missing'],
    [{ seatCount: 1 }, 'stationIds: missing'],
    [{ stationIds: [] }, 'stationIds: missing'],
    [{ stationIds: [STATION_ID, STATION_ID] }, 'stationIds.1: duplicate'],
    [{ stationIds: Array<string>(51).fill(STATION_ID) }, 'stationIds: too_long'],
    [{ stationIds: null, seatCount: 0 }, 'seatCount: out_of_range'],
    [{ stationIds: null, seatCount: 51 }, 'seatCount: out_of_range'],
    [{ stationIds: null, seatCount: 1.5 }, 'seatCount: out_of_range'],
    [{ stationIds: null, seatCount: NaN }, 'seatCount: missing'],
    [{ startsAt: '' }, 'startsAt: missing'],
    [{ startsAt: '2026-11-20T11:54:59Z' }, 'startsAt: in_the_past'],
    [{ startsAt: '2026-12-20T12:00:01Z' }, 'startsAt: too_far_ahead'],
    [{ durationMinutes: 0 }, 'durationMinutes: out_of_range'],
    [{ durationMinutes: 735 }, 'durationMinutes: out_of_range'],
    [{ durationMinutes: 20 }, 'durationMinutes: not_on_grid'],
    [{ note: 'x'.repeat(COUNTER_RULES.noteMax + 1) }, 'note: too_long'],
    [{ note: 'Rahul 98765 43210' }, 'note: contains_phone_number'],
    [{ kind: 'party' }, 'kind: invalid_shape'],
  ])('refuses %o', (change, issue) => {
    expect(issuesOf(validateCounterBlock({ ...block, ...change }, NOW))).toEqual([issue]);
  });
});

describe('validateCafeCancellation', () => {
  it('needs a reason for a player, and none for a block', () => {
    expect(issuesOf(validateCafeCancellation({ reason: null }, 'app'))).toEqual([
      'reason: missing',
    ]);
    expect(issuesOf(validateCafeCancellation({ reason: '  ' }, 'app'))).toEqual([
      'reason: missing',
    ]);
    expect(validateCafeCancellation({ reason: '  ' }, 'counter')).toEqual({
      ok: true,
      value: { reason: null },
    });
  });

  it.each(['app', 'counter'] as const)(
    'holds the reason for a booking from the %s to the rules',
    (source) => {
      expect(validateCafeCancellation({ reason: ' The power is out ' }, source)).toEqual({
        ok: true,
        value: { reason: 'The power is out' },
      });
      expect(issuesOf(validateCafeCancellation({ reason: 'no' }, source))).toEqual([
        'reason: too_short',
      ]);
      expect(issuesOf(validateCafeCancellation({ reason: 'x'.repeat(201) }, source))).toEqual([
        'reason: too_long',
      ]);
      expect(issuesOf(validateCafeCancellation({ reason: 'Call 98765-43210' }, source))).toEqual([
        'reason: contains_phone_number',
      ]);
    },
  );
});

describe('validateCafeImage', () => {
  it('takes a photo with or without words for what it shows', () => {
    expect(validateCafeImage({ alt: ' The PS5 bay ' })).toEqual({
      ok: true,
      value: { alt: 'The PS5 bay' },
    });
    expect(validateCafeImage({ alt: '  ' })).toEqual({ ok: true, value: { alt: '' } });
  });

  it('counts characters as the database does', () => {
    expect(validateCafeImage({ alt: '🎮'.repeat(140) }).ok).toBe(true);
    expect(issuesOf(validateCafeImage({ alt: 'x'.repeat(141) }))).toEqual(['alt: too_long']);
  });
});
