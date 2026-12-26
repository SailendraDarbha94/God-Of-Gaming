import { DataError } from '@gog/data/partner';
import type { Uuid } from '@gog/domain';

import { useCafeWrite } from '@/features/cafes/queries';

import type { NewPhoto } from './photos';

export function useAddImage(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, { file, alt }: NewPhoto) =>
    listing.addImage(cafeId, file, alt),
  );
}

/** Resolves once the photo is off the listing, with whether its file is gone as well. */
export function useRemoveImage(cafeId: Uuid) {
  return useCafeWrite(cafeId, async ({ listing }, imageId: Uuid) => {
    try {
      await listing.removeImage(imageId);
      return { isFileDeleted: true };
    } catch (error) {
      if (error instanceof DataError && error.code === 'rejected') {
        return { isFileDeleted: false };
      }
      throw error;
    }
  });
}

export function useReorderImages(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ listing }, imageIds: Uuid[]) =>
    listing.reorderImages(cafeId, imageIds),
  );
}
