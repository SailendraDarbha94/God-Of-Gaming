'use client';

import Link from 'next/link';

import { Badge } from '@/components/Badge';
import { Dropdown } from '@/components/Dropdown';
import { CAFE_STATUS_LABELS } from '@/lib/format';
import { useCurrentCafe } from '@/providers/CafeProvider';

import { CheckInvitations } from './CheckInvitations';
import { copy } from './copy';
import { useMyCafes } from './queries';

/** Inside a cafe: which one it is, its status, and the way to the caller's others. */
export function CafeSwitcher() {
  const { cafe } = useCurrentCafe();
  const cafes = useMyCafes().data ?? [];
  if (cafe === null) {
    return null;
  }
  return (
    <div className="flex w-full min-w-0 flex-wrap items-center gap-3">
      <Dropdown
        className="min-w-0"
        ariaLabel={`${cafe.name}. ${copy.switcherLabel}`}
        label={<span className="truncate">{cafe.name}</span>}
      >
        {(close) => (
          <>
            <ul className="max-h-72 overflow-y-auto">
              {cafes.map(({ id, name, areaName }) => (
                <li key={id}>
                  <Link
                    href={`/cafes/${id}/board`}
                    onClick={close}
                    aria-current={id === cafe.id ? 'page' : undefined}
                    className="menu-item aria-[current=page]:text-accent"
                  >
                    <span className="font-semibold">{name}</span>
                    <span className="text-muted text-sm">{areaName}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="border-border mt-2 grid gap-1 border-t pt-2">
              <Link href="/cafes" onClick={close} className="menu-item">
                {copy.allCafes}
              </Link>
              <CheckInvitations className="menu-item" />
            </div>
          </>
        )}
      </Dropdown>
      <Badge tone={cafe.status === 'live' ? 'accent' : 'neutral'}>
        {CAFE_STATUS_LABELS[cafe.status]}
      </Badge>
    </div>
  );
}
