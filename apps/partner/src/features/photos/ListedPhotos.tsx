'use client';

import type { CafeImage, PartnerCafe } from '@gog/domain';
import Image from 'next/image';
import { useState } from 'react';

import { Badge } from '@/components/Badge';
import { ConfirmButton } from '@/components/ConfirmButton';
import { useFocusAfterChange } from '@/components/useFocusAfterChange';
import { Panel } from '@/features/cafes/summaries';

import { changeErrorMessage, copy, movedMessage, photoAction, photoCount, photoName } from './copy';
import { moved } from './photos';
import { useRemoveImage, useReorderImages } from './queries';

interface MoveButtonProps {
  label: string;
  /** The photo's place now, counted from one. */
  position: number;
  isDisabled: boolean;
  onMove: () => void;
}

function MoveButton({ label, position, isDisabled, onMove }: MoveButtonProps) {
  const [isPressed, setIsPressed] = useState(false);
  // The browser takes the focus from a row that moves; whoever pressed may want to press again.
  const button = useFocusAfterChange<HTMLButtonElement>(isPressed ? position : null);
  return (
    <button
      ref={button}
      type="button"
      aria-label={photoAction(label, position)}
      aria-disabled={isDisabled}
      className="btn btn-secondary px-3 aria-disabled:opacity-60"
      onClick={() => {
        if (!isDisabled) {
          setIsPressed(true);
          onMove();
        }
      }}
      onBlur={() => {
        setIsPressed(false);
      }}
    >
      {label}
    </button>
  );
}

interface PhotoProps {
  image: CafeImage;
  position: number;
  total: number;
  isBusy: boolean;
  onMove: (position: number) => void;
  onRemove: () => void;
}

function Photo({ image, position, total, isBusy, onMove, onRemove }: PhotoProps) {
  return (
    <li className="py-4">
      <div className="flex gap-4">
        <div className="bg-surface-2 relative aspect-3/2 w-32 shrink-0 self-start overflow-hidden rounded-md">
          <Image
            src={image.url}
            alt={image.alt || photoName(position)}
            fill
            sizes="8rem"
            className="object-cover"
          />
        </div>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {photoName(position)}
            {position === 1 ? <Badge tone="accent">{copy.cover}</Badge> : null}
          </p>
          <p className="text-muted mt-1 wrap-anywhere">{image.alt || copy.noAlt}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {total === 1 ? null : (
          <>
            <MoveButton
              label={copy.moveUp}
              position={position}
              isDisabled={isBusy || position === 1}
              onMove={() => {
                onMove(position - 1);
              }}
            />
            <MoveButton
              label={copy.moveDown}
              position={position}
              isDisabled={isBusy || position === total}
              onMove={() => {
                onMove(position + 1);
              }}
            />
            <MoveButton
              label={copy.makeCover}
              position={position}
              isDisabled={isBusy || position === 1}
              onMove={() => {
                onMove(1);
              }}
            />
          </>
        )}
        <ConfirmButton
          label={copy.remove}
          name={photoAction(copy.remove, position)}
          question={copy.removeQuestion}
          confirmLabel={copy.remove}
          className="btn btn-secondary px-3"
          isPending={isBusy}
          onConfirm={onRemove}
        />
      </div>
    </li>
  );
}

/** The photos players see, in their order, the first as the cover. */
export function ListedPhotos({ cafe }: { cafe: PartnerCafe }) {
  const images = [...cafe.images].sort((a, b) => a.sortOrder - b.sortOrder);
  const reorder = useReorderImages(cafe.id);
  const remove = useRemoveImage(cafe.id);
  const [message, setMessage] = useState<string | null>(null);
  const list = useFocusAfterChange<HTMLDivElement>(images.length);
  const isBusy = reorder.isPending || remove.isPending;

  /** One change at a time, so only the last one has something to say. */
  function start() {
    setMessage(null);
    reorder.reset();
    remove.reset();
  }

  return (
    <Panel title={copy.listTitle}>
      <p className="text-muted">{images.length === 0 ? copy.none : photoCount(images.length)}</p>
      <p role="status" className="text-muted mt-2 empty:hidden">
        {message}
      </p>
      <p role="alert" className="text-danger mt-2 empty:hidden">
        {reorder.isError
          ? changeErrorMessage(reorder.error)
          : remove.isError
            ? changeErrorMessage(remove.error)
            : remove.data?.isFileDeleted === false
              ? copy.fileLeft
              : null}
      </p>
      <div ref={list} tabIndex={-1}>
        <ol className="divide-border divide-y">
          {images.map((image, index) => (
            <Photo
              key={image.id}
              image={image}
              position={index + 1}
              total={images.length}
              isBusy={isBusy}
              onMove={(position) => {
                start();
                reorder.mutate(
                  moved(images, index, position - 1).map(({ id }) => id),
                  {
                    onSuccess: () => {
                      setMessage(movedMessage(position, images.length));
                    },
                  },
                );
              }}
              onRemove={() => {
                start();
                remove.mutate(image.id, {
                  onSuccess: ({ isFileDeleted }) => {
                    setMessage(isFileDeleted ? copy.removed : null);
                  },
                });
              }}
            />
          ))}
        </ol>
      </div>
    </Panel>
  );
}
