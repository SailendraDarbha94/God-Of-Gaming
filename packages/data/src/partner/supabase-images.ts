import { PartnerError, type Uuid } from '@gog/domain';
import type { DataClient } from '../client';
import { DataError } from '../errors';
import { imageExtension } from './image-file';

/** The files behind the photos of a listing (spec 03 §Storage), the one direct write there is (ADR 0015). */
const BUCKET = 'cafe-images';
const PUBLIC_PATH = `/storage/v1/object/public/${BUCKET}/`;

export interface UploadedImage {
  url: string;
  /** The bucket's policies refused the file, so there is none at `url`. They do not say why. */
  isRefused: boolean;
}

/** Uploads a photo into the cafe's folder, under a name nobody can guess and nothing overwrites. */
export async function uploadCafeImage(
  client: DataClient,
  cafeId: Uuid,
  file: Blob,
): Promise<UploadedImage> {
  const path = `${cafeId}/${randomName()}.${imageExtension(file)}`;
  const bucket = client.storage.from(BUCKET);
  const { error } = await bucket.upload(path, file, { upsert: false });
  if (error !== null && error.statusCode !== '403') {
    // Without a status there was no answer at all.
    if (error.status === undefined) {
      throw new DataError('transport', `photo upload: ${error.message}`, { cause: error });
    }
    const isBadFile = error.statusCode === '413' || error.statusCode === '415';
    throw new PartnerError(isBadFile ? 'invalid_input' : 'unknown', error.message, {
      cause: error,
    });
  }
  return { url: bucket.getPublicUrl(path).data.publicUrl, isRefused: error !== null };
}

/** Deletes the file at a photo's address. One that is not in the bucket, as a sample photo, is left. */
export async function deleteCafeImageFile(client: DataClient, url: string): Promise<void> {
  const [, path] = url.split(PUBLIC_PATH);
  if (path === undefined) {
    return;
  }
  const { error } = await client.storage.from(BUCKET).remove([decodeURIComponent(path)]);
  if (error !== null) {
    throw new DataError('rejected', `photo file not deleted: ${error.message}`, { cause: error });
  }
}

/** Not `crypto.randomUUID`, which a browser has on https and localhost only. */
function randomName(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}
