'use client';

import type { PartnerCafe } from '@gog/domain';

import { ConfirmButton } from '@/components/ConfirmButton';
import { saveErrorMessage } from '@/lib/save-error';

import { copy, hideQuestion, publishQuestion } from './copy';
import { useSetStatus } from './queries';

/** Publish, hide and list again, each for those who may and only when nothing is in the way. */
export function PublishControls({ cafe, isReady }: { cafe: PartnerCafe; isReady: boolean }) {
  const setStatus = useSetStatus(cafe.id);
  const { isPending } = setStatus;
  const error = (
    <p role="alert" className="text-danger mt-2 text-sm empty:hidden">
      {setStatus.isError ? saveErrorMessage(setStatus.error, { not_ready: copy.notReady }) : null}
    </p>
  );

  switch (cafe.status) {
    case 'draft':
      return cafe.role === 'operator' && isReady ? (
        <>
          <ConfirmButton
            label={isPending ? copy.publishing : copy.publish}
            question={publishQuestion(cafe.name)}
            confirmLabel={copy.publish}
            className="btn btn-primary"
            isPending={isPending}
            onConfirm={() => {
              setStatus.mutate('live');
            }}
          />
          {error}
        </>
      ) : (
        <>
          <p className="text-muted">{copy.founderPublishes}</p>
          {error}
        </>
      );
    case 'live':
      return (
        <>
          <ConfirmButton
            label={isPending ? copy.hiding : copy.hide}
            question={hideQuestion(cafe.name)}
            confirmLabel={copy.hide}
            isPending={isPending}
            onConfirm={() => {
              setStatus.mutate('paused');
            }}
          />
          {error}
        </>
      );
    case 'paused':
      return (
        <>
          {isReady ? (
            <button
              type="button"
              aria-disabled={isPending}
              onClick={() => {
                if (!isPending) {
                  setStatus.mutate('live');
                }
              }}
              className="btn btn-primary aria-disabled:opacity-60"
            >
              {isPending ? copy.listing : copy.listAgain}
            </button>
          ) : (
            <p className="text-muted">{copy.hiddenUntil}</p>
          )}
          {error}
        </>
      );
  }
}
