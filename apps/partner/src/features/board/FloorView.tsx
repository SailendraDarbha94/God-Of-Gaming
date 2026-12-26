'use client';

import type { IsoInstant, PartnerBooking, PartnerCafe, Uuid } from '@gog/domain';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import { Sheet } from '@/components/Sheet';

import { BlockSheet } from './BlockSheet';
import { blockedMessage, copy } from './copy';
import { floorOf } from './floor';
import type { Acknowledging } from './SeenButton';
import { moreButtonId, StationRow } from './StationRow';
import { StationSheet } from './StationSheet';
import { WalkInSheet } from './WalkInSheet';

type Opened =
  | { sheet: 'walk-in' | 'station' | 'block'; stationId: Uuid }
  /** Which stations a block got that asked for any. */
  | { sheet: 'blocked'; stationId: Uuid; block: PartnerBooking };

/**
 * Which sheet is open. When it closes the browser gives the focus back to the button that opened it, but
 * a station that has just been taken no longer has its "Walk-in"; then its "More" gets the focus.
 */
function useOpened() {
  const [opened, setOpened] = useState<Opened | null>(null);
  const last = useRef<Uuid | null>(null);
  useEffect(() => {
    if (opened !== null) {
      last.current = opened.stationId;
    } else if (last.current !== null) {
      if (document.activeElement === document.body) {
        document.getElementById(moreButtonId(last.current))?.focus({ preventScroll: true });
      }
      last.current = null;
    }
  }, [opened]);
  return { opened, setOpened };
}

/** The up and down arrows go from station to station, to the same button where the next one has it. */
function moveBetweenStations(event: KeyboardEvent<HTMLElement>) {
  const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
  if (step === 0 || !(event.target instanceof HTMLElement)) {
    return;
  }
  const { target } = event;
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-station]')];
  const row = rows[rows.findIndex((candidate) => candidate.contains(target)) + step];
  const button =
    row?.querySelector<HTMLElement>(`[data-action="${target.dataset.action ?? 'more'}"]`) ??
    row?.querySelector<HTMLElement>('[data-action="more"]');
  if (button) {
    event.preventDefault();
    button.focus();
  }
}

interface Props {
  cafe: PartnerCafe;
  bookings: readonly PartnerBooking[];
  now: IsoInstant;
  acknowledging: Acknowledging | null;
}

/** Every station, tier by tier, and the sheets that open from them. */
export function FloorView({ cafe, bookings, now, acknowledging }: Props) {
  const { opened, setOpened } = useOpened();
  const tiers = floorOf(cafe, bookings, now);
  const close = () => {
    setOpened(null);
  };

  if (tiers.every(({ stations }) => stations.length === 0)) {
    return <p className="text-muted">{copy.noStations}</p>;
  }

  const sheet = () => {
    if (opened === null) {
      return null;
    }
    const { stationId } = opened;
    const floorTier = tiers.find(({ stations }) =>
      stations.some(({ station }) => station.id === stationId),
    );
    const onFloor = floorTier?.stations.find(({ station }) => station.id === stationId);
    if (floorTier === undefined || onFloor === undefined) {
      return null;
    }
    switch (opened.sheet) {
      case 'walk-in':
        return <WalkInSheet cafe={cafe} onFloor={onFloor} now={now} onClose={close} />;
      case 'station':
        return (
          <StationSheet
            cafe={cafe}
            others={bookings}
            now={now}
            acknowledging={acknowledging}
            onFloor={onFloor}
            onBlock={() => {
              setOpened({ sheet: 'block', stationId });
            }}
            onClose={close}
          />
        );
      case 'block':
        return (
          <BlockSheet
            cafe={cafe}
            tier={floorTier.tier}
            onFloor={onFloor}
            bookings={bookings}
            now={now}
            onCreated={(block) => {
              setOpened({ sheet: 'blocked', stationId, block });
            }}
            onClose={close}
          />
        );
      case 'blocked':
        return (
          <Sheet title={copy.blocked} closeLabel={copy.done} onClose={close}>
            <p role="status">{blockedMessage(opened.block, now)}</p>
          </Sheet>
        );
    }
  };

  return (
    <>
      <div className="grid gap-3" onKeyDown={moveBetweenStations}>
        {tiers.map(({ tier, stations }) =>
          stations.length === 0 ? null : (
            <section key={tier.id} className="panel">
              <h3 className="panel-title">{tier.name}</h3>
              <ul className="divide-border mt-1 divide-y">
                {stations.map((onFloor) => (
                  <StationRow
                    key={onFloor.station.id}
                    onFloor={onFloor}
                    onWalkIn={() => {
                      setOpened({ sheet: 'walk-in', stationId: onFloor.station.id });
                    }}
                    onMore={() => {
                      setOpened({ sheet: 'station', stationId: onFloor.station.id });
                    }}
                  />
                ))}
              </ul>
            </section>
          ),
        )}
      </div>
      {sheet()}
    </>
  );
}
