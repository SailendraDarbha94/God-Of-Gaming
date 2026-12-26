'use client';

import type { IsoInstant, PartnerBooking, PartnerCafe, Uuid } from '@gog/domain';
import { useState } from 'react';

import { useInPlace } from '@/components/useInPlace';
import { saveErrorMessage } from '@/lib/save-error';

import { apply, Refusal, type ActionProps } from './action-parts';
import { actionName, copy, moveLead } from './copy';
import { currentSeats, stationsToMoveTo } from './floor';
import { useMoveSeat } from './queries';

interface Props extends ActionProps {
  cafe: PartnerCafe;
  /** What is known to be on the cafe's stations, to say which ones are taken. */
  others: readonly PartnerBooking[];
  now: IsoInstant;
}

/** Which station the squad leaves, where it has several, and then the one it goes to. */
export function MoveSeat({ booking, cafe, others, now, onDone }: Props) {
  const { isOpen, open, close, openerRef, contentRef } = useInPlace();
  const [chosen, setChosen] = useState<Uuid | null>(null);
  const move = useMoveSeat(booking);
  const seats = currentSeats(booking);
  const from = seats.length === 1 ? seats[0] : seats.find(({ stationId }) => stationId === chosen);

  if (!isOpen) {
    return (
      <>
        <button
          ref={openerRef}
          type="button"
          aria-label={actionName(copy.move, booking)}
          aria-disabled={move.isPending}
          onClick={() => {
            if (!move.isPending) {
              setChosen(null);
              open();
            }
          }}
          className="btn btn-secondary aria-disabled:opacity-60"
        >
          {copy.move}
        </button>
        <Refusal>
          {move.isError ? saveErrorMessage(move.error, { not_enough_seats: copy.moveTaken }) : null}
        </Refusal>
      </>
    );
  }

  const targets = from === undefined ? [] : stationsToMoveTo(cafe, booking, from, others, now);
  return (
    <div ref={contentRef} role="group" aria-label={copy.move} className="grid w-full gap-3">
      {seats.length === 1 ? null : (
        <div role="group" aria-label={copy.moveFrom} className="flex flex-wrap items-center gap-2">
          <p className="w-full text-sm">{copy.moveFrom}</p>
          {seats.map(({ stationId, stationLabel }) => (
            <button
              key={stationId}
              type="button"
              aria-pressed={stationId === chosen}
              onClick={() => {
                setChosen(stationId);
              }}
              className="btn btn-secondary aria-pressed:border-accent aria-pressed:text-accent"
            >
              {stationLabel}
            </button>
          ))}
        </div>
      )}
      {from === undefined ? null : targets.every(({ isTaken }) => isTaken) ? (
        <p role="status" className="text-sm">
          {copy.moveNowhere}
        </p>
      ) : (
        <div
          role="group"
          aria-label={moveLead(from.stationLabel)}
          className="flex flex-wrap items-center gap-2"
        >
          <p className="w-full text-sm">{moveLead(from.stationLabel)}</p>
          {targets.map(({ station, isTaken }) => (
            <button
              key={station.id}
              type="button"
              aria-disabled={isTaken}
              onClick={() => {
                if (!isTaken) {
                  close();
                  apply(move, { fromStationId: from.stationId, toStationId: station.id }, onDone);
                }
              }}
              className="btn btn-primary flex-col gap-0 aria-disabled:opacity-60"
            >
              {station.label}
              {isTaken ? <span className="text-xs font-normal">{copy.takenThen}</span> : null}
            </button>
          ))}
        </div>
      )}
      <div>
        <button type="button" onClick={close} className="btn btn-secondary">
          {copy.keep}
        </button>
      </div>
    </div>
  );
}
