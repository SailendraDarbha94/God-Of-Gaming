import type { PartnerCafeSummary } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import { onlyCafeId } from './home';

const PIXEL_DEN: PartnerCafeSummary = {
  id: '00000000-0000-4000-8000-000000000301',
  slug: 'pixel-den-koramangala',
  name: 'Pixel Den',
  status: 'live',
  areaName: 'Koramangala',
  role: 'staff',
  appBookingsEnabled: true,
  unacknowledgedCount: 0,
};
const LEVEL_UP: PartnerCafeSummary = {
  ...PIXEL_DEN,
  id: '00000000-0000-4000-8000-000000000307',
  name: 'Level Up Lounge',
};

describe('onlyCafeId', () => {
  it('is the cafe of someone with exactly one', () => {
    expect(onlyCafeId([PIXEL_DEN])).toBe(PIXEL_DEN.id);
  });

  it('is null for no cafe and for several, which the list shows', () => {
    expect(onlyCafeId([])).toBeNull();
    expect(onlyCafeId([PIXEL_DEN, LEVEL_UP])).toBeNull();
  });

  it('is null for an operator, even while there is one cafe in all', () => {
    expect(onlyCafeId([{ ...PIXEL_DEN, role: 'operator' }])).toBeNull();
  });
});
