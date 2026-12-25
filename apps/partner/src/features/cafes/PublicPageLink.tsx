import type { PartnerCafe } from '@gog/domain';

import { env } from '@/lib/env';

import { copy } from './copy';

/** The way to the cafe's page on the website, while it has one. */
export function PublicPageLink({ cafe }: { cafe: PartnerCafe }) {
  if (cafe.status !== 'live' || env.websiteUrl === null) {
    return null;
  }
  return (
    <a
      href={`${env.websiteUrl}/cafes/${cafe.slug}`}
      target="_blank"
      rel="noreferrer"
      className="text-link text-sm"
    >
      {copy.viewPublicPage}
    </a>
  );
}
