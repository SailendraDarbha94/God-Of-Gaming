'use client';

import { LISTING_RULES, type PartnerCafe } from '@gog/domain';
import { useQueryClient } from '@tanstack/react-query';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';

import { TextField } from '@/components/form/fields';
import { Form } from '@/components/form/Form';
import { useForm } from '@/components/form/useForm';
import { useFocusAfterChange } from '@/components/useFocusAfterChange';
import { cafeKeys } from '@/features/cafes/queries';
import { Panel } from '@/features/cafes/summaries';

import {
  copy,
  leftOutMessage,
  photoAction,
  photoName,
  uploadedMessage,
  uploadErrorMessage,
  uploadingMessage,
  uploadLabel,
} from './copy';
import { checkNewPhotos, type NewPhoto } from './photos';
import { useAddImage } from './queries';
import { shrinkPhoto } from './shrink';

interface PickerProps {
  label: string;
  className: string;
  accept: string;
  /** Opens the camera, the one on the back, instead of the photos already taken. */
  isCamera?: boolean;
  isDisabled: boolean;
  onPick: (files: File[]) => void;
}

/** A button over a hidden file input, whose own look and words belong to the browser. */
function Picker({ label, className, accept, isCamera = false, isDisabled, onPick }: PickerProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        aria-disabled={isDisabled}
        className={`btn ${className} aria-disabled:opacity-60`}
        onClick={() => {
          if (!isDisabled) {
            input.current?.click();
          }
        }}
      >
        {label}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        multiple={!isCamera}
        {...(isCamera ? { capture: 'environment' } : {})}
        onChange={(event) => {
          onPick([...(event.target.files ?? [])]);
          // Or choosing the same file again would change nothing, and so do nothing.
          event.target.value = '';
        }}
      />
    </>
  );
}

/** The photos waiting to be uploaded, whose previews the browser keeps until they are let go. */
function useNewPhotos() {
  const [photos, setPhotos] = useState<NewPhoto[]>([]);
  const previews = useRef(new Set<string>());

  useEffect(() => {
    const open = previews.current;
    return () => {
      open.forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, []);

  return {
    photos,
    add: (file: Blob) => {
      const previewUrl = URL.createObjectURL(file);
      previews.current.add(previewUrl);
      setPhotos((current) => [...current, { file, previewUrl, alt: '' }]);
    },
    describe: (previewUrl: string, alt: string) => {
      setPhotos((current) =>
        current.map((photo) => (photo.previewUrl === previewUrl ? { ...photo, alt } : photo)),
      );
    },
    drop: (previewUrl: string) => {
      URL.revokeObjectURL(previewUrl);
      previews.current.delete(previewUrl);
      setPhotos((current) => current.filter((photo) => photo.previewUrl !== previewUrl));
    },
  };
}

/** Takes or chooses photos, makes them smaller here, and uploads them one after the other. */
export function AddPhotos({ cafe }: { cafe: PartnerCafe }) {
  const queryClient = useQueryClient();
  const { photos, add, describe, drop } = useNewPhotos();
  const upload = useAddImage(cafe.id);
  /** What is going on, or how it went. */
  const [message, setMessage] = useState<string | null>(null);
  const [leftOut, setLeftOut] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const area = useFocusAfterChange<HTMLDivElement>(photos.length);
  const isFull = cafe.images.length >= LISTING_RULES.imagesMax && photos.length === 0;

  async function prepare(files: File[]) {
    if (files.length === 0) {
      return;
    }
    setIsBusy(true);
    setLeftOut(null);
    setMessage(copy.preparing);
    const room = Math.max(0, LISTING_RULES.imagesMax - cafe.images.length - photos.length);
    const unreadable: string[] = [];
    // One by one: a phone may not have the memory to open a dozen photos at once.
    for (const file of files.slice(0, room)) {
      try {
        add(await shrinkPhoto(file));
      } catch {
        unreadable.push(file.name);
      }
    }
    setLeftOut(leftOutMessage(unreadable, Math.max(0, files.length - room)));
    setMessage(null);
    setIsBusy(false);
  }

  async function uploadAll(chosen: NewPhoto[]) {
    setIsBusy(true);
    setLeftOut(null);
    let added = 0;
    try {
      for (const photo of chosen) {
        setMessage(uploadingMessage(added + 1, chosen.length));
        await upload.mutateAsync(photo);
        added += 1;
        drop(photo.previewUrl);
      }
    } catch {
      // `upload.error` says why, and the photos not uploaded stay for another try. Whether this one was
      // added is unknown when the answer got lost, so the list has to be read again.
      void queryClient.invalidateQueries({ queryKey: cafeKeys.one(cafe.id) });
    }
    setMessage(added === 0 ? null : uploadedMessage(added));
    setIsBusy(false);
  }

  const form = useForm(checkNewPhotos(photos), {
    isPending: isBusy,
    onValid: (chosen) => {
      void uploadAll(chosen);
    },
  });

  return (
    <Panel title={copy.addTitle}>
      <div ref={area} tabIndex={-1}>
        {isFull ? (
          <p className="text-muted">{copy.isFull}</p>
        ) : (
          <>
            <p className="text-muted">{copy.addLead}</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <Picker
                label={copy.take}
                className="btn-primary"
                accept="image/*"
                isCamera
                isDisabled={isBusy}
                onPick={(files) => void prepare(files)}
              />
              <Picker
                label={copy.choose}
                className="btn-secondary"
                // Not `image/*`: asked for these, an iPhone hands over its HEIC photos as JPEG.
                accept={LISTING_RULES.imageTypes.join(',')}
                isDisabled={isBusy}
                onPick={(files) => void prepare(files)}
              />
            </div>
          </>
        )}
      </div>
      {photos.length === 0 ? null : (
        <Form
          issues={form.issues}
          failedAttempts={form.failedAttempts}
          nameOf={(path) => photoAction(copy.alt, Number.parseInt(path, 10) + 1)}
          onSubmit={form.submit}
          className="mt-2"
        >
          <ul className="divide-border divide-y">
            {photos.map(({ previewUrl, alt }, index) => (
              <li key={previewUrl} className="grid gap-4 py-4">
                <div className="bg-surface-2 relative aspect-3/2 overflow-hidden rounded-md">
                  <Image
                    src={previewUrl}
                    alt={alt || photoName(index + 1)}
                    fill
                    className="object-cover"
                  />
                </div>
                <TextField
                  path={`${index}.alt`}
                  label={copy.alt}
                  hint={copy.altHint}
                  isOptional
                  value={alt}
                  onChange={(value) => {
                    describe(previewUrl, value);
                  }}
                />
                <button
                  type="button"
                  aria-label={photoAction(copy.leaveOut, index + 1)}
                  aria-disabled={isBusy}
                  className="btn btn-secondary justify-self-start aria-disabled:opacity-60"
                  onClick={() => {
                    if (!isBusy) {
                      upload.reset();
                      drop(previewUrl);
                    }
                  }}
                >
                  {copy.leaveOut}
                </button>
              </li>
            ))}
          </ul>
          <button
            type="submit"
            aria-disabled={isBusy}
            className="btn btn-primary aria-disabled:opacity-60"
          >
            {uploadLabel(photos.length)}
          </button>
        </Form>
      )}
      <p role="status" className="text-muted mt-3 empty:hidden">
        {message}
      </p>
      <p role="alert" className="text-danger mt-3 empty:hidden">
        {upload.isError ? uploadErrorMessage(upload.error) : leftOut}
      </p>
    </Panel>
  );
}
