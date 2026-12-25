import {
  slugify,
  validateNewCafe,
  type FieldIssue,
  type NewCafeInput,
  type Result,
  type Uuid,
} from '@gog/domain';

import { numberFrom } from '@/lib/numbers';

/** A new cafe as typed. */
export interface NewCafeDraft {
  name: string;
  /** Empty until one is chosen. */
  areaId: Uuid;
  areaName: string;
  addressLine: string;
  lat: string;
  lng: string;
  /** Null while the web address still follows the name and the area. */
  slug: string | null;
}

export const EMPTY_CAFE: NewCafeDraft = {
  name: '',
  areaId: '',
  areaName: '',
  addressLine: '',
  lat: '',
  lng: '',
  slug: null,
};

/** The last part of the cafe's web address: as typed, or from its name and area until then. */
export function slugOf({ slug, name, areaName }: NewCafeDraft): string {
  return slug ?? (name.trim() === '' ? '' : slugify(`${name} ${areaName}`));
}

/** The draft against the listing rules, with every issue on the field that shows it. */
export function checkNewCafe(draft: NewCafeDraft): Result<NewCafeInput, FieldIssue[]> {
  const { name, areaId, addressLine, lat, lng } = draft;
  return validateNewCafe({
    slug: slugOf(draft),
    name,
    areaId,
    addressLine,
    lat: numberFrom(lat),
    lng: numberFrom(lng),
  });
}
