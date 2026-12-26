import { err, ok, validateCafeImage, type FieldIssue, type Result } from '@gog/domain';

/** The longest side of an uploaded photo: twice the width it is shown at, for a sharp screen. */
const LONGEST_SIDE_PX = 1600;

/** A photo made small enough, waiting to be uploaded. */
export interface NewPhoto {
  file: Blob;
  /** Where the browser shows it from (`URL.createObjectURL`), and so different for each. */
  previewUrl: string;
  /** What it shows, as typed. */
  alt: string;
}

export interface Size {
  width: number;
  height: number;
}

/** The size to upload a photo in: never larger than it is, and in its own proportions. */
export function uploadSize({ width, height }: Size): Size {
  const scale = Math.min(1, LONGEST_SIDE_PX / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** The list with one of its entries moved to another place in it. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const rest = list.filter((_, index) => index !== from);
  return [...rest.slice(0, to), ...list.slice(from, from + 1), ...rest.slice(to)];
}

/** The photos with their words checked and trimmed; an issue's path starts with the photo's index. */
export function checkNewPhotos(photos: readonly NewPhoto[]): Result<NewPhoto[], FieldIssue[]> {
  const checked: NewPhoto[] = [];
  const issues: FieldIssue[] = [];
  photos.forEach((photo, index) => {
    const result = validateCafeImage({ alt: photo.alt });
    if (result.ok) {
      checked.push({ ...photo, alt: result.value.alt });
    } else {
      issues.push(...result.error.map((issue) => ({ ...issue, path: `${index}.${issue.path}` })));
    }
  });
  return issues.length === 0 ? ok(checked) : err(issues);
}
