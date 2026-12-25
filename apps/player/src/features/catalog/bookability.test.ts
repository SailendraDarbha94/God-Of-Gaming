import { FixtureCatalogRepository } from '@gog/data/catalog';
import type { Cafe } from '@gog/domain';
import { beforeAll, describe, expect, it } from 'vitest';

import { directBooking, isTierBookable } from './bookability';

let pixelDen: Cafe;

beforeAll(async () => {
  const cafe = await new FixtureCatalogRepository().getCafe('pixel-den-koramangala');
  if (cafe === null) {
    throw new Error('Pixel Den is missing from the sample data');
  }
  pixelDen = cafe;
});

describe('directBooking', () => {
  it('says nothing while the app takes the bookings', () => {
    expect(directBooking({ ...pixelDen, whatsapp: '+919999800031' })).toBeNull();
  });

  it("sends players to the cafe's WhatsApp when it is listed only", () => {
    expect(
      directBooking({ ...pixelDen, appBookingsEnabled: false, whatsapp: '+919999800031' }),
    ).toEqual({
      message: 'Not taking app bookings. Message the cafe on WhatsApp to book.',
      whatsappUrl: 'https://wa.me/919999800031',
    });
  });

  it('sends them to the counter when the cafe gave no number', () => {
    expect(directBooking({ ...pixelDen, appBookingsEnabled: false, whatsapp: null })).toEqual({
      message: "Not taking app bookings. Book at the cafe's counter.",
      whatsappUrl: null,
    });
  });
});

describe('isTierBookable', () => {
  it('needs the switch of the cafe and a pledged station of the tier', () => {
    const [tier] = pixelDen.tiers;
    if (tier === undefined) {
      throw new Error('Pixel Den has no tier');
    }
    expect(isTierBookable(pixelDen, tier)).toBe(true);
    expect(isTierBookable({ ...pixelDen, appBookingsEnabled: false }, tier)).toBe(false);
    expect(isTierBookable(pixelDen, { ...tier, bookableStationCount: 0 })).toBe(false);
  });
});
