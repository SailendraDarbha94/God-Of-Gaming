import type { PartnerTier } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import { addSpec, checkTier, newTierDraft, toTierDraft, type TierDraft } from './tier';

const TIER: PartnerTier = {
  id: '00000000-0000-4000-8000-000000000371',
  kind: 'pc',
  name: 'Standard PC',
  description: null,
  hourlyRatePaise: 6250,
  groupRatesPaise: [],
  specs: { gpu: 'RTX 4060', refresh: '144 Hz' },
  sortOrder: 1,
  stations: [],
};

const draft = toTierDraft(TIER);

function problems(change: Partial<TierDraft>): [string, string][] {
  const result = checkTier({ ...draft, ...change }, TIER.id);
  return result.ok ? [] : result.error.map((issue) => [issue.path, issue.code]);
}

describe('a tier as a form', () => {
  it('shows rupees and sends back paise', () => {
    expect(draft.rate).toBe('62.5');
    const { stations: _stations, ...tier } = TIER;
    expect(checkTier(draft, TIER.id)).toEqual({ ok: true, value: tier });
    expect(checkTier({ ...draft, rate: '62.55' }, null)).toMatchObject({
      value: { id: null, hourlyRatePaise: 6255 },
    });
  });

  it('shows a price for each number of players, and leaves out those the cafe does not have', () => {
    const console = { ...TIER, kind: 'ps5' as const, groupRatesPaise: [9000, 12050] };
    const typed = toTierDraft(console);
    expect(typed.groupRates).toEqual(['90', '120.5', '']);
    expect(checkTier(typed, TIER.id)).toMatchObject({ value: { groupRatesPaise: [9000, 12050] } });
    expect(checkTier({ ...typed, groupRates: ['', ' ', ''] }, TIER.id)).toMatchObject({
      value: { groupRatesPaise: [] },
    });
  });

  it('sends no price per player for a kind players do not share, whatever was typed', () => {
    expect(checkTier({ ...draft, groupRates: ['90', '', ''] }, TIER.id)).toMatchObject({
      value: { kind: 'pc', groupRatesPaise: [] },
    });
  });

  it('puts a new tier after the others', () => {
    expect(newTierDraft([]).sortOrder).toBe('0');
    expect(newTierDraft([TIER]).sortOrder).toBe('2');
  });

  it('names specs as they are stored and leaves out empty lines', () => {
    const specs = addSpec([
      { id: 0, name: 'Graphics card', value: ' RTX 5070 ' },
      { id: 4, name: 'cpu_model', value: 'Ryzen 7' },
    ]);
    expect(specs[2]?.id).toBe(5);
    expect(checkTier({ ...draft, specs }, TIER.id)).toMatchObject({
      value: { specs: { graphics_card: 'RTX 5070', cpu_model: 'Ryzen 7' } },
    });
  });

  it.each([
    [{ rate: '' }, [['hourlyRatePaise', 'missing']]],
    [{ rate: '5' }, [['hourlyRatePaise', 'out_of_range']]],
    [{ rate: '80.555' }, [['hourlyRatePaise', 'out_of_range']]],
    [{ kind: 'ps5' as const, groupRates: ['', '120', ''] }, [['groupRatesPaise.0', 'missing']]],
    [
      { kind: 'ps5' as const, groupRates: ['90', '80', ''] },
      [['groupRatesPaise.1', 'out_of_range']],
    ],
    [{ kind: 'ps5' as const, groupRates: ['60', '', ''] }, [['groupRatesPaise.0', 'out_of_range']]],
    [
      { name: '', sortOrder: '1.5' },
      [
        ['name', 'missing'],
        ['sortOrder', 'out_of_range'],
      ],
    ],
    [
      {
        specs: [
          { id: 0, name: '', value: '' },
          { id: 1, name: 'GPU', value: '' },
          { id: 2, name: '', value: 'RTX 4060' },
          { id: 3, name: '4K', value: 'yes' },
        ],
      },
      [
        ['specs.1.value', 'missing'],
        ['specs.3.name', 'invalid_format'],
        ['specs.2.name', 'missing'],
      ],
    ],
    [
      {
        specs: [
          { id: 0, name: 'gpu', value: 'RTX 4060' },
          { id: 1, name: 'GPU', value: 'RTX 4070' },
        ],
      },
      [['specs.1.name', 'duplicate']],
    ],
  ])('puts every issue on its field: %j', (change, expected) => {
    expect(problems(change)).toEqual(expected);
  });
});
