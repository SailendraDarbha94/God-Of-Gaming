'use client';

import {
  boardRange,
  COUNTER_RULES,
  type PartnerBooking,
  type PartnerCafe,
  type Uuid,
} from '@gog/domain';
import { useEffect, useRef, useState } from 'react';

import { Banner } from '@/components/Banner';
import { Skeleton } from '@/components/Skeleton';
import { ErrorState } from '@/components/StateMessage';
import { CafeScreen } from '@/features/cafes/CafeScreen';
import { copy as cafesCopy, loadErrorMessage } from '@/features/cafes/copy';
import { saveErrorMessage } from '@/lib/save-error';
import { useNow } from '@/lib/useNow';

import { cancelledByPlayer, newBookings } from './alerts';
import { needingAttention } from './attention';
import type { CounterContext } from './BookingActions';
import { SearchResults } from './BookingCard';
import { CodeSearch } from './CodeSearch';
import { boardTitle, copy, pollErrorMessage } from './copy';
import { boardDays } from './floor';
import { FloorView } from './FloorView';
import { ListView } from './ListView';
import { NeedsAttention } from './NeedsAttention';
import { NewBookings } from './NewBookings';
import { useAcknowledge, useBoard, useEarlierBookings } from './queries';
import { searchByCode } from './search';
import type { Acknowledging } from './SeenButton';
import { SoundOff } from './SoundOff';
import { useAlertSound } from './useAlertSound';
import { useTabTitle } from './useTabTitle';
import { WatchTools } from './WatchTools';

const VIEWS = ['floor', 'list'] as const;
type View = (typeof VIEWS)[number];

const NO_BOOKINGS: PartnerBooking[] = [];

/** What a player cancelled between two reads of the board, until someone has said OK to it. */
function useCancelled(bookings: PartnerBooking[]) {
  const [seen, setSeen] = useState({ bookings, cancelled: NO_BOOKINGS });
  if (seen.bookings !== bookings) {
    setSeen({
      bookings,
      cancelled: [...seen.cancelled, ...cancelledByPlayer(seen.bookings, bookings)],
    });
  }
  return {
    cancelled: seen.cancelled,
    dismiss: (bookingId: Uuid) => {
      setSeen({ ...seen, cancelled: seen.cancelled.filter(({ id }) => id !== bookingId) });
    },
  };
}

/**
 * "Seen" and "OK" go away with what they were pressed for, and the keyboard's place on the page with
 * them, so the heading takes the focus.
 */
function useFocusAfterRemoval(itemCount: number) {
  const heading = useRef<HTMLHeadingElement>(null);
  const isExpected = useRef(false);
  useEffect(() => {
    if (isExpected.current && document.activeElement === document.body) {
      heading.current?.focus({ preventScroll: true });
      isExpected.current = false;
    }
  }, [itemCount]);
  return {
    heading,
    expectRemoval: () => {
      isExpected.current = true;
    },
  };
}

/** One view at a time on a phone; from 1024 px both stand side by side and need no switch. */
function ViewSwitch({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  return (
    <div role="group" aria-label={copy.view} className="mb-4 grid grid-cols-2 gap-2 lg:hidden">
      {VIEWS.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={view === option}
          onClick={() => {
            onChange(option);
          }}
          className="btn btn-secondary aria-pressed:border-accent aria-pressed:text-accent"
        >
          {copy[option]}
        </button>
      ))}
    </div>
  );
}

function Board({ cafe }: { cafe: PartnerCafe }) {
  const now = useNow();
  const board = useBoard(cafe, now);
  const bookings = board.data ?? NO_BOOKINGS;
  const earlier = useEarlierBookings(cafe, now).data ?? NO_BOOKINGS;
  const waiting = newBookings(bookings, now);
  const { cancelled, dismiss } = useCancelled(bookings);

  const isSoundOn = useAlertSound({
    untilSeen: waiting.map(({ id }) => id),
    once: cancelled.map(({ id }) => `cancelled ${id}`),
  });
  useTabTitle(boardTitle(waiting.length, cafe.name), isSoundOn);

  const { heading, expectRemoval } = useFocusAfterRemoval(waiting.length + cancelled.length);
  const seen = useAcknowledge(cafe.id);
  const acknowledging: Acknowledging | null =
    cafe.role === 'operator'
      ? null
      : {
          isPending: seen.isPending,
          acknowledge: (marked) => {
            expectRemoval();
            seen.mutate(marked.slice(0, COUNTER_RULES.acknowledgeMaxIds).map(({ id }) => id));
          },
        };

  const counter: CounterContext = { cafe, others: bookings, now, acknowledging };

  const [typed, setTyped] = useState('');
  const found = searchByCode(bookings, typed);
  const [view, setView] = useState<View>('floor');

  if (board.data === undefined) {
    return board.isError ? (
      <ErrorState title={copy.failedTitle} message={loadErrorMessage(board.error)}>
        <button
          type="button"
          disabled={board.isFetching}
          onClick={() => {
            void board.refetch();
          }}
          className="btn btn-primary"
        >
          {cafesCopy.tryAgain}
        </button>
      </ErrorState>
    ) : (
      <Skeleton label={copy.loading} rows={4} />
    );
  }

  return (
    <>
      <h1 ref={heading} tabIndex={-1} className="page-title">
        {copy.title}
      </h1>
      <div className="mt-4 grid gap-3">
        {isSoundOn ? null : <SoundOff />}
        {board.isError ? <Banner>{pollErrorMessage(board.error)}</Banner> : null}
        <NewBookings
          waiting={waiting}
          cancelled={cancelled}
          now={now}
          acknowledging={acknowledging}
          onDismiss={(bookingId) => {
            expectRemoval();
            dismiss(bookingId);
          }}
        />
        {seen.isError ? (
          <p role="alert" className="text-danger text-sm">
            {saveErrorMessage(seen.error)}
          </p>
        ) : null}
        <NeedsAttention
          overdueBookings={needingAttention([...earlier, ...bookings], now, cafe)}
          {...counter}
          onDone={() => {
            heading.current?.focus({ preventScroll: true });
          }}
        />
      </div>

      <div className="my-6 grid items-start gap-6 lg:grid-cols-2">
        <CodeSearch typed={typed} onChange={setTyped} />
        <WatchTools isSoundOn={isSoundOn} />
      </div>
      {found === null ? (
        <>
          <ViewSwitch view={view} onChange={setView} />
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <section className={view === 'floor' ? '' : 'max-lg:hidden'}>
              <h2 className="page-title mb-3 max-lg:sr-only">{copy.floor}</h2>
              <FloorView cafe={cafe} bookings={bookings} now={now} acknowledging={acknowledging} />
            </section>
            <section className={view === 'list' ? '' : 'max-lg:hidden'}>
              <h2 className="page-title mb-3 max-lg:sr-only">{copy.list}</h2>
              <ListView
                days={boardDays(cafe.hours, bookings, boardRange(cafe.hours, now), now)}
                {...counter}
              />
            </section>
          </div>
        </>
      ) : (
        <SearchResults found={found} {...counter} />
      )}
    </>
  );
}

/** The screen staff keep open all shift (docs/spec/09-partner-app.md, The board). */
export function BoardScreen() {
  return <CafeScreen>{(cafe) => <Board key={cafe.id} cafe={cafe} />}</CafeScreen>;
}
