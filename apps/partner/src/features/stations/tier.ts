import {
  err,
  LISTING_RULES,
  slugify,
  validateTier,
  type FieldIssue,
  type PartnerTier,
  type Result,
  type StationKind,
  type TierInput,
} from '@gog/domain';

import { numberFrom } from '@/lib/numbers';

/** One line of a tier's specs. */
export interface SpecDraft {
  /** What React tells the lines apart by, since names and values change. */
  id: number;
  name: string;
  value: string;
}

/** A tier as typed. */
export interface TierDraft {
  kind: StationKind;
  name: string;
  /** Rupees an hour. */
  rate: string;
  description: string;
  specs: readonly SpecDraft[];
  sortOrder: string;
}

const PAISE = 100;
const SPEC_KEY_MAX = 32;

/** An empty tier, after the cafe's others. */
export function newTierDraft(tiers: readonly PartnerTier[]): TierDraft {
  const last = Math.max(-1, ...tiers.map((tier) => tier.sortOrder));
  return {
    kind: 'pc',
    name: '',
    rate: '',
    description: '',
    specs: [],
    sortOrder: String(Math.min(last + 1, LISTING_RULES.tierSortOrderMax)),
  };
}

export function toTierDraft(tier: PartnerTier): TierDraft {
  return {
    kind: tier.kind,
    name: tier.name,
    rate: String(tier.hourlyRatePaise / PAISE),
    description: tier.description ?? '',
    specs: Object.entries(tier.specs).map(([name, value], id) => ({ id, name, value })),
    sortOrder: String(tier.sortOrder),
  };
}

export function addSpec(specs: readonly SpecDraft[]): SpecDraft[] {
  const id = Math.max(-1, ...specs.map((spec) => spec.id)) + 1;
  return [...specs, { id, name: '', value: '' }];
}

/** A spec's name as it is stored: "Graphics card" is `graphics_card`. A stored one stays as it is. */
function specKey(name: string): string {
  const trimmed = name.trim();
  return /^[a-z][a-z0-9_]*$/.test(trimmed)
    ? trimmed
    : slugify(trimmed).replace(/-/g, '_').slice(0, SPEC_KEY_MAX) || trimmed;
}

/** Rupees to paise without the dust of floating point: 62.55 is 6255, and 80.555 is not whole. */
function toPaise(rupees: number): number {
  return Number((rupees * PAISE).toFixed(3));
}

/** The draft against the listing rules, with every issue on the field that shows it. */
export function checkTier(draft: TierDraft, id: TierInput['id']): Result<TierInput, FieldIssue[]> {
  const rows = draft.specs
    .map((spec, index) => ({ index, key: specKey(spec.name), value: spec.value }))
    .filter(({ key, value }) => key !== '' || value.trim() !== '');
  const rowIssues = rows.flatMap(({ index, key }, position): FieldIssue[] => {
    const path = `specs.${index}.name`;
    if (key === '') {
      return [{ path, code: 'missing', message: 'Fill this in' }];
    }
    return rows.slice(0, position).some((earlier) => earlier.key === key)
      ? [{ path, code: 'duplicate', message: 'This spec is there twice' }]
      : [];
  });
  const result = validateTier({
    id,
    kind: draft.kind,
    name: draft.name,
    description: draft.description,
    hourlyRatePaise: toPaise(numberFrom(draft.rate)),
    specs: Object.fromEntries(rows.map(({ key, value }) => [key, value])),
    sortOrder: numberFrom(draft.sortOrder),
  });
  if (result.ok) {
    return rowIssues.length > 0 ? err(rowIssues) : result;
  }
  const issues = result.error
    .filter((issue) => issue.path !== 'specs.')
    .map((issue) => {
      const row = rows.findLast(({ key }) => issue.path === `specs.${key}`);
      const field = issue.code === 'invalid_format' ? 'name' : 'value';
      return row === undefined ? issue : { ...issue, path: `specs.${row.index}.${field}` };
    });
  return err([...issues, ...rowIssues]);
}
