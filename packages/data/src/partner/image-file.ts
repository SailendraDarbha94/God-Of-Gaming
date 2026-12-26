import { LISTING_RULES, PartnerError } from '@gog/domain';

type ImageType = (typeof LISTING_RULES.imageTypes)[number];

const EXTENSIONS: Readonly<Record<ImageType, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/** The file's extension, or `invalid_input` for a file that the photo bucket would refuse. */
export function imageExtension(file: Blob): string {
  const type = LISTING_RULES.imageTypes.find((allowed) => allowed === file.type);
  if (type === undefined) {
    throw new PartnerError('invalid_input', 'file: must be a JPEG, PNG or WebP picture');
  }
  if (file.size > LISTING_RULES.imageMaxBytes) {
    throw new PartnerError('invalid_input', `file: at most ${LISTING_RULES.imageMaxBytes} bytes`);
  }
  return EXTENSIONS[type];
}
