'use client';

import { PARTNER_TERMS_VERSION, type PartnerCafe, type Uuid } from '@gog/domain';
import Link from 'next/link';
import { useState } from 'react';

import { Checkbox } from '@/components/form/fields';
import { copy as formCopy } from '@/components/form/copy';
import { saveErrorMessage } from '@/lib/save-error';

import { acceptedMessage, copy, currentVersion } from './copy';
import { useAcceptTerms } from './queries';

function AcceptForm({ cafeId }: { cafeId: Uuid }) {
  const accept = useAcceptTerms(cafeId);
  const [isTicked, setIsTicked] = useState(false);
  const [isRefused, setIsRefused] = useState(false);
  return (
    <form
      className="mt-2"
      onSubmit={(event) => {
        event.preventDefault();
        setIsRefused(!isTicked);
        if (isTicked && !accept.isPending) {
          accept.mutate();
        }
      }}
    >
      <Checkbox
        label={copy.acceptLabel}
        isChecked={isTicked}
        onChange={(isChecked) => {
          setIsTicked(isChecked);
          setIsRefused(false);
        }}
      />
      <button
        type="submit"
        aria-disabled={accept.isPending}
        className="btn btn-primary mt-3 aria-disabled:opacity-60"
      >
        {accept.isPending ? formCopy.saving : copy.accept}
      </button>
      <p role="alert" className="text-danger mt-2 text-sm empty:hidden">
        {isRefused ? copy.acceptUnticked : accept.isError ? saveErrorMessage(accept.error) : null}
      </p>
    </form>
  );
}

/** What was accepted and when; for an owner, the way to accept the version there is now. */
export function TermsAcceptance({ cafe }: { cafe: PartnerCafe }) {
  const isCurrent = cafe.terms?.version === PARTNER_TERMS_VERSION;
  return (
    <>
      {cafe.terms === null ? null : <p>{acceptedMessage(cafe.terms)}</p>}
      <p>
        {/* In its own tab, so that nothing ticked or typed here is lost. */}
        <Link href="/terms" target="_blank" className="text-link">
          {copy.termsLink}
        </Link>
      </p>
      {isCurrent ? null : cafe.role === 'owner' ? (
        <>
          {cafe.terms === null ? null : <p>{copy.newVersion}</p>}
          <p className="text-muted">{currentVersion()}</p>
          <AcceptForm cafeId={cafe.id} />
        </>
      ) : (
        <p className="text-muted">{copy.ownerAccepts}</p>
      )}
    </>
  );
}
