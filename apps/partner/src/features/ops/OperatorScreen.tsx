'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { Skeleton } from '@/components/Skeleton';
import { ErrorState } from '@/components/StateMessage';
import { copy as cafesCopy, loadErrorMessage } from '@/features/cafes/copy';
import { useIsOperator } from '@/features/cafes/queries';

import { copy } from './copy';

interface Props {
  /** What someone else who comes here reads. */
  refusal: { title: string; message: string };
  children: ReactNode;
}

/** A page for the founder only. The database refuses everyone else whatever this shows. */
export function OperatorScreen({ refusal, children }: Props) {
  const isOperator = useIsOperator();

  if (isOperator.data === undefined) {
    return isOperator.isError ? (
      <ErrorState title={copy.checkFailedTitle} message={loadErrorMessage(isOperator.error)}>
        <button
          type="button"
          disabled={isOperator.isFetching}
          onClick={() => {
            void isOperator.refetch();
          }}
          className="btn btn-primary"
        >
          {cafesCopy.tryAgain}
        </button>
      </ErrorState>
    ) : (
      <div className="page">
        <Skeleton label={copy.loading} rows={4} />
      </div>
    );
  }
  if (!isOperator.data) {
    return (
      <ErrorState {...refusal}>
        <Link href="/cafes" className="btn btn-primary">
          {cafesCopy.backToCafes}
        </Link>
      </ErrorState>
    );
  }
  return <div className="page">{children}</div>;
}
