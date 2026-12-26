import type { PartnerTier, Station } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import { describeStations } from './stations';

function tier(...stations: Pick<Station, 'isActive' | 'isAppBookable'>[]): PartnerTier {
  const id = '00000000-0000-4000-8000-000000000401';
  return {
    id,
    kind: 'pc',
    name: 'Standard PC',
    description: null,
    hourlyRatePaise: 8000,
    groupRatesPaise: [],
    specs: {},
    sortOrder: 0,
    stations: stations.map((station, index) => ({
      id: `00000000-0000-4000-8000-00000000050${index}`,
      tierId: id,
      label: `PC-0${index + 1}`,
      ...station,
    })),
  };
}

const pledged = { isActive: true, isAppBookable: true };
const counterOnly = { isActive: true, isAppBookable: false };
const broken = { isActive: false, isAppBookable: true };

describe('describeStations', () => {
  it('counts the stations and those the app may sell', () => {
    expect(describeStations(tier(pledged, pledged, counterOnly))).toBe('3 stations, 2 for the app');
    expect(describeStations(tier(counterOnly))).toBe('1 station, none for the app');
  });

  it('counts a station that is out of use there, and not for the app', () => {
    expect(describeStations(tier(pledged, broken))).toBe('2 stations, 1 for the app, 1 out of use');
  });

  it('says so when there are none', () => {
    expect(describeStations(tier())).toBe('No stations');
  });
});
