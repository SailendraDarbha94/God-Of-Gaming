import type { PartnerCafe } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import { checkDetails, toDetailsDraft } from './details';

const CAFE: PartnerCafe = {
  id: '00000000-0000-4000-8000-000000000307',
  slug: 'level-up-btm',
  name: 'Level Up Lounge',
  status: 'draft',
  firstPublishedAt: null,
  role: 'owner',
  area: {
    id: '00000000-0000-4000-8000-000000000110',
    slug: 'btm-layout',
    name: 'BTM Layout',
    citySlug: 'bengaluru',
    cityName: 'Bengaluru',
    cityIsLive: true,
  },
  addressLine: '16th Main, BTM Layout 2nd Stage',
  lat: 12.9166,
  lng: 77.6101,
  description: 'Two rooms of PCs.',
  amenities: ['food', 'rooftop-seating'],
  whatsapp: '+919999800021',
  mapsUrl: null,
  appBookingsEnabled: false,
  appBookingsApprovedAt: null,
  suspendedAt: null,
  counterTestedAt: null,
  appNoticeMinutes: 180,
  noShowGraceMinutes: 15,
  images: [],
  hours: [],
  tiers: [],
  gameIds: [],
  closures: [],
  terms: null,
};

const draft = toDetailsDraft(CAFE);

describe('the details as a form', () => {
  it('shows them as people write them and sends back the same', () => {
    expect(draft).toMatchObject({
      lat: '12.9166',
      amenities: ['food'],
      otherAmenities: 'Rooftop seating',
      whatsapp: '+91 99998 00021',
      mapsUrl: '',
    });
    expect(checkDetails(draft)).toEqual({
      ok: true,
      value: {
        name: 'Level Up Lounge',
        areaId: CAFE.area.id,
        addressLine: CAFE.addressLine,
        lat: 12.9166,
        lng: 77.6101,
        description: CAFE.description,
        amenities: ['food', 'rooftop-seating'],
        whatsapp: '+919999800021',
        mapsUrl: null,
      },
    });
  });

  it.each([
    ['', null],
    ['99998 00021', '+919999800021'],
    ['099998-00021', '+919999800021'],
    ['+65 8123 4567', '+6581234567'],
  ])('reads the number %j', (whatsapp, stored) => {
    expect(checkDetails({ ...draft, whatsapp })).toMatchObject({ value: { whatsapp: stored } });
  });

  it('counts an amenity once, however it was given', () => {
    const typed = { ...draft, otherAmenities: 'Food, , rooftop  seating, Rooftop Seating' };
    expect(checkDetails(typed)).toMatchObject({
      value: { amenities: ['food', 'rooftop-seating'] },
    });
  });

  it('puts every issue on a field of the form', () => {
    const result = checkDetails({
      ...draft,
      name: '',
      lat: '',
      lng: 'east',
      whatsapp: '12345',
      otherAmenities: '!!',
      mapsUrl: 'https://example.com',
    });
    expect(result.ok ? [] : result.error.map((issue) => issue.path)).toEqual([
      'name',
      'lat',
      'lng',
      'otherAmenities',
      'whatsapp',
      'mapsUrl',
    ]);
  });
});
