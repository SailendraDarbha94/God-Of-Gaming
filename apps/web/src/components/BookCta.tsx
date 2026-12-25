import { formatPhoneDigits, isBookable, phoneDigits, whatsappUrl, type Cafe } from '@gog/domain';

import { BookInAppButton } from '@/components/BookInAppButton';
import { cafeDeepLink, type StoreLink } from '@/lib/store-links';

/**
 * The cafe page's one call to action (ADR 0004: download conversion is the website's metric). The
 * page renders it twice, under the address for phones and in the sticky aside for wide screens, and
 * shows exactly one instance per breakpoint; this component decides what it says. A cafe that is
 * listed without app bookings sends players to its own number (ADR 0016).
 */
export function BookCta({ cafe, stores }: { cafe: Cafe; stores: StoreLink[] }) {
  if (isBookable(cafe)) {
    return (
      <BookInAppButton cafeName={cafe.name} deepLink={cafeDeepLink(cafe.slug)} stores={stores} />
    );
  }
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="font-semibold">Not taking app bookings</p>
      {cafe.whatsapp === null ? (
        <p className="text-muted text-sm">Book at the cafe&apos;s counter.</p>
      ) : (
        <>
          <a
            href={whatsappUrl(cafe.whatsapp)}
            rel="noopener noreferrer"
            className="btn btn-primary btn-lg w-full sm:w-auto"
          >
            Book on WhatsApp
          </a>
          <p className="text-muted text-sm">
            Or call the cafe on{' '}
            <a href={`tel:${cafe.whatsapp}`} className="link-accent whitespace-nowrap">
              {formatPhoneDigits(phoneDigits(cafe.whatsapp))}
            </a>
            .
          </p>
        </>
      )}
    </div>
  );
}
