'use client';

import type { PartnerBooking } from '@gog/domain';

import { Banner } from '@/components/Banner';
import { Skeleton } from '@/components/Skeleton';
import { ErrorState } from '@/components/StateMessage';
import { pollErrorMessage } from '@/features/board/copy';
import { SoundOff } from '@/features/board/SoundOff';
import { useAlertSound } from '@/features/board/useAlertSound';
import { useTabTitle } from '@/features/board/useTabTitle';
import { WatchTools } from '@/features/board/WatchTools';
import { copy as cafesCopy, loadErrorMessage } from '@/features/cafes/copy';
import { useNow } from '@/lib/useNow';

import { AttentionList } from './AttentionList';
import { CafeCancellations } from './CafeCancellations';
import { attentionTitle, copy } from './copy';
import { OperatorScreen } from './OperatorScreen';
import { useCafeCancellations, useUnacknowledged } from './queries';

const NONE: PartnerBooking[] = [];

function Attention() {
  const now = useNow();
  const unacknowledged = useUnacknowledged();
  const cancellations = useCafeCancellations();
  const waiting = unacknowledged.data ?? NONE;
  const cancelled = cancellations.data ?? NONE;
  const isSoundOn = useAlertSound({
    untilSeen: waiting.map(({ id }) => id),
    once: cancelled.map(({ id }) => `cancelled ${id}`),
  });
  useTabTitle(attentionTitle(waiting.length), isSoundOn);

  const failed = unacknowledged.error ?? cancellations.error;
  if (unacknowledged.data === undefined || cancellations.data === undefined) {
    return failed !== null ? (
      <ErrorState title={copy.attentionFailedTitle} message={loadErrorMessage(failed)}>
        <button
          type="button"
          disabled={unacknowledged.isFetching || cancellations.isFetching}
          onClick={() => {
            void unacknowledged.refetch();
            void cancellations.refetch();
          }}
          className="btn btn-primary"
        >
          {cafesCopy.tryAgain}
        </button>
      </ErrorState>
    ) : (
      <Skeleton label={copy.loadingAttention} />
    );
  }

  return (
    <>
      <h1 className="page-title">{copy.attention}</h1>
      <p className="text-muted mt-1 max-w-2xl">{copy.attentionLead}</p>
      <div className="mt-6 grid gap-3">
        {isSoundOn ? null : <SoundOff />}
        {failed === null ? null : <Banner>{pollErrorMessage(failed)}</Banner>}
        {waiting.length === 0 ? <p className="text-muted">{copy.nothingWaiting}</p> : null}
        <AttentionList waiting={waiting} now={now} />
      </div>
      <CafeCancellations cancelled={cancelled} now={now} />
      <div className="mt-6">
        <WatchTools isSoundOn={isSoundOn} />
      </div>
    </>
  );
}

/** What stands between an unread booking and a squad at a cafe that has no seats for it (ADR 0016). */
export function AttentionScreen() {
  return (
    <OperatorScreen refusal={{ title: copy.attentionRefusedTitle, message: copy.attentionRefused }}>
      <Attention />
    </OperatorScreen>
  );
}
