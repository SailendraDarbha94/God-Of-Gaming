import { FixtureCatalogRepository } from '@gog/data/catalog';
import type { Cafe } from '@gog/domain';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { storeLinks } from '@/lib/store-links';
import { BookCta } from './BookCta';

const stores = storeLinks({ appStoreUrl: null, playStoreUrl: null });

async function pixelDen(changes: Partial<Cafe>): Promise<Cafe> {
  const cafe = await new FixtureCatalogRepository().getCafe('pixel-den-koramangala');
  if (cafe === null) {
    throw new Error('Pixel Den is missing from the sample data');
  }
  return { ...cafe, ...changes };
}

const render = (cafe: Cafe): string =>
  renderToStaticMarkup(<BookCta cafe={cafe} stores={stores} />);

describe('BookCta', () => {
  it('leads to the app for a cafe that takes app bookings', async () => {
    const html = render(await pixelDen({ whatsapp: '+919999800031' }));
    expect(html).toContain('gog://cafe/pixel-den-koramangala');
    expect(html).not.toContain('Not taking app bookings');
    expect(html).not.toContain('wa.me');
  });

  it("leads to the cafe's own number when it is listed only", async () => {
    const html = render(await pixelDen({ appBookingsEnabled: false, whatsapp: '+919999800031' }));
    expect(html).toContain('Not taking app bookings');
    expect(html).toContain('href="https://wa.me/919999800031"');
    expect(html).toContain('href="tel:+919999800031"');
    expect(html).toContain('+91 99998 00031');
    expect(html).not.toContain('gog://');
  });

  it('says where to book when the cafe gave no number', async () => {
    const html = render(await pixelDen({ appBookingsEnabled: false, whatsapp: null }));
    expect(html).toContain('Not taking app bookings');
    expect(html).toContain('counter');
    expect(html).not.toContain('href');
  });
});
