'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { TextField } from '@/components/form/fields';
import { Form } from '@/components/form/Form';
import { SaveRow } from '@/components/form/SaveRow';
import { useDraft, useForm } from '@/components/form/useForm';
import { Skeleton } from '@/components/Skeleton';
import { ErrorState } from '@/components/StateMessage';
import { copy as cafesCopy, loadErrorMessage } from '@/features/cafes/copy';
import { useIsOperator } from '@/features/cafes/queries';
import { AreaField } from '@/features/listing/AreaField';
import { copy as listingCopy } from '@/features/listing/copy';
import { PositionFields } from '@/features/listing/PositionFields';
import { saveErrorMessage } from '@/lib/save-error';

import { copy } from './copy';
import { checkNewCafe, EMPTY_CAFE, slugOf } from './new-cafe';
import { useCreateCafe } from './queries';

const FIELD_NAMES: Readonly<Record<string, string>> = {
  name: listingCopy.name,
  areaId: listingCopy.area,
  addressLine: listingCopy.address,
  lat: listingCopy.latitude,
  lng: listingCopy.longitude,
  slug: copy.webAddress,
};

function NewCafeForm() {
  const router = useRouter();
  const { draft, isEdited, edit } = useDraft(EMPTY_CAFE);
  const create = useCreateCafe();
  const form = useForm(checkNewCafe(draft), {
    isPending: create.isPending || create.isSuccess,
    onValid: (cafe) => {
      create.mutate(cafe, {
        onSuccess: (cafeId) => {
          router.push(`/cafes/${cafeId}/listing`);
        },
      });
    },
  });

  return (
    <Form
      issues={form.issues}
      failedAttempts={form.failedAttempts}
      nameOf={(path) => FIELD_NAMES[path] ?? copy.title}
      onSubmit={form.submit}
    >
      <div className="grid gap-6">
        <TextField
          path="name"
          label={listingCopy.name}
          value={draft.name}
          onChange={(name) => {
            edit({ name });
          }}
        />
        <AreaField
          value={draft.areaId}
          onChange={(areaId, areaName) => {
            edit({ areaId, areaName });
          }}
        />
        <TextField
          path="addressLine"
          label={listingCopy.address}
          hint={listingCopy.addressHint}
          value={draft.addressLine}
          onChange={(addressLine) => {
            edit({ addressLine });
          }}
        />
        <PositionFields lat={draft.lat} lng={draft.lng} onChange={edit} />
        <TextField
          path="slug"
          label={copy.webAddress}
          hint={copy.webAddressHint}
          value={slugOf(draft)}
          onChange={(slug) => {
            edit({ slug });
          }}
        />
      </div>
      <SaveRow
        isPending={create.isPending || create.isSuccess}
        isEdited={isEdited}
        isSaved={create.isSuccess}
        label={copy.create}
        error={
          create.isError ? saveErrorMessage(create.error, { conflict: copy.webAddressTaken }) : null
        }
      />
    </Form>
  );
}

/** Where the founder starts a cafe, usually on a phone inside it. */
export function NewCafeScreen() {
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
      <ErrorState title={copy.notOperatorTitle} message={copy.notOperator}>
        <Link href="/cafes" className="btn btn-primary">
          {cafesCopy.backToCafes}
        </Link>
      </ErrorState>
    );
  }
  return (
    <div className="page">
      <h1 className="page-title">{copy.title}</h1>
      <p className="text-muted mt-1 max-w-2xl">{copy.lead}</p>
      <div className="mt-6 max-w-2xl">
        <NewCafeForm />
      </div>
    </div>
  );
}
