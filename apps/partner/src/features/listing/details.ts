import {
  AMENITY_LABELS,
  amenityLabel,
  err,
  formatPhoneDigits,
  phoneDigits,
  slugify,
  toIndianMobileE164,
  validateCafeDetails,
  type CafeDetailsInput,
  type FieldIssue,
  type PartnerCafe,
  type Result,
  type Uuid,
} from '@gog/domain';

import { numberFrom } from '@/lib/numbers';

/** The details form as typed: every field is text until it is saved. */
export interface DetailsDraft {
  name: string;
  areaId: Uuid;
  addressLine: string;
  lat: string;
  lng: string;
  description: string;
  /** The ticked amenities of `AMENITY_LABELS`. */
  amenities: readonly string[];
  /** The cafe's own, in words, separated by commas. */
  otherAmenities: string;
  whatsapp: string;
  mapsUrl: string;
}

export const KNOWN_AMENITIES: readonly string[] = Object.keys(AMENITY_LABELS);

export function toDetailsDraft(cafe: PartnerCafe): DetailsDraft {
  const others = cafe.amenities.filter((slug) => !KNOWN_AMENITIES.includes(slug));
  return {
    name: cafe.name,
    areaId: cafe.area.id,
    addressLine: cafe.addressLine,
    lat: String(cafe.lat),
    lng: String(cafe.lng),
    description: cafe.description,
    amenities: cafe.amenities.filter((slug) => KNOWN_AMENITIES.includes(slug)),
    otherAmenities: others.map(amenityLabel).join(', '),
    whatsapp: cafe.whatsapp === null ? '' : formatPhoneDigits(phoneDigits(cafe.whatsapp)),
    mapsUrl: cafe.mapsUrl ?? '',
  };
}

/**
 * The public number in E.164: ten digits are an Indian number, and one that starts with `+` keeps its
 * own country code. Anything else stays as typed, for the validator to refuse.
 */
function toPublicNumber(text: string): string {
  const compact = text.replace(/[\s().-]/g, '');
  return compact.startsWith('+') ? compact : (toIndianMobileE164(compact) ?? compact);
}

function toAmenities({ amenities, otherAmenities }: DetailsDraft): string[] {
  const others = otherAmenities
    .split(',')
    .map((words) => words.trim())
    .filter((words) => words !== '')
    // Words that hold no letter a slug can keep stay as typed, for the validator to refuse.
    .map((words) => slugify(words) || words);
  return [...new Set([...amenities, ...others])];
}

/** The draft against the listing rules, with every issue on the field that shows it. */
export function checkDetails(draft: DetailsDraft): Result<CafeDetailsInput, FieldIssue[]> {
  const { name, areaId, addressLine, description, mapsUrl } = draft;
  const result = validateCafeDetails({
    name,
    areaId,
    addressLine,
    description,
    mapsUrl,
    lat: numberFrom(draft.lat),
    lng: numberFrom(draft.lng),
    amenities: toAmenities(draft),
    whatsapp: toPublicNumber(draft.whatsapp),
  });
  return result.ok
    ? result
    : err(
        result.error.map((issue) =>
          issue.path.startsWith('amenities') ? { ...issue, path: 'otherAmenities' } : issue,
        ),
      );
}
