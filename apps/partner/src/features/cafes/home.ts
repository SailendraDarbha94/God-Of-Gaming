import type { PartnerCafeSummary, Uuid } from '@gog/domain';

/** Where `/` leads someone signed in. `null` is their list, for an operator or any number but one. */
export function onlyCafeId(cafes: readonly PartnerCafeSummary[]): Uuid | null {
  const [first, ...others] = cafes;
  return first !== undefined && others.length === 0 && first.role !== 'operator' ? first.id : null;
}
