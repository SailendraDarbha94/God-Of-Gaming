'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useCurrentCafe } from '@/providers/CafeProvider';

import { copy } from './copy';

function Tab<T extends string>({ href, label }: { href: Route<T>; label: string }) {
  const pathname = usePathname();
  return (
    <li className="flex-1 md:flex-none">
      <Link
        href={href}
        aria-current={pathname === href ? 'page' : undefined}
        className="text-muted hover:text-text aria-[current=page]:border-accent aria-[current=page]:text-text flex min-h-14 items-center justify-center border-t-2 border-transparent px-1 text-xs font-semibold md:min-h-11 md:border-t-0 md:border-b-2 md:px-3 md:text-sm"
      >
        {label}
      </Link>
    </li>
  );
}

/**
 * The way around a cafe, to the pages this role can open: tabs under the header, and on a phone a bar at
 * the bottom, by the thumb.
 */
export function CafeNav() {
  const { cafe } = useCurrentCafe();
  if (cafe === null) {
    return null;
  }
  return (
    <nav
      aria-label={copy.navLabel}
      className="border-border bg-bg fixed inset-x-0 bottom-0 z-20 border-t md:static md:border-t-0 md:border-b"
    >
      <ul className="mx-auto flex w-full max-w-6xl md:gap-2 md:px-4">
        <Tab href={`/cafes/${cafe.id}/board`} label={copy.board} />
        <Tab href={`/cafes/${cafe.id}/listing`} label={copy.listing} />
        <Tab href={`/cafes/${cafe.id}/stations`} label={copy.stationsTitle} />
        <Tab href={`/cafes/${cafe.id}/settings`} label={copy.settings} />
        {cafe.role === 'staff' ? null : <Tab href={`/cafes/${cafe.id}/team`} label={copy.team} />}
        <Tab href={`/cafes/${cafe.id}/preview`} label={copy.preview} />
      </ul>
    </nav>
  );
}
