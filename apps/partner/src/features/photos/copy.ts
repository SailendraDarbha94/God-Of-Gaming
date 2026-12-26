import { formatCount, LISTING_RULES, type PartnerErrorCode } from '@gog/domain';

import { isOffline } from '@/lib/errors';
import { saveErrorMessage } from '@/lib/save-error';

const { imagesMax } = LISTING_RULES;

/** Copy of the photos screen (docs/spec/09-partner-app.md, Copy). */
export const copy = {
  title: 'Photos',
  lead: 'What players see first, on the website and in the app.',
  refusalTitle: 'Only the founder can change photos',
  refusal: 'Send them the photos you would like to see here.',
  backToListing: 'Go to the listing',

  addTitle: 'Add photos',
  addLead:
    'Leave out customers’ faces. Each photo is made smaller on this device before it goes up, and the place stored inside it is left out.',
  take: 'Take a photo',
  choose: 'Choose photos',
  preparing: 'Getting the photos ready…',
  isFull: `This cafe has all ${imagesMax} photos. Remove one to add another.`,
  alt: 'What it shows',
  altHint: 'For players who can’t see it, such as “Ten PCs in two rows”.',
  leaveOut: 'Leave out',
  lostConnection:
    'The connection was lost, so this photo may have been added or not. Look at the list before you try again.',

  listTitle: 'On the listing',
  none: 'No photos yet.',
  cover: 'Cover',
  noAlt: 'No description.',
  moveUp: 'Move up',
  moveDown: 'Move down',
  makeCover: 'Make cover',
  remove: 'Remove',
  removeQuestion: 'Remove this photo? This can’t be undone.',
  removed: 'Removed.',
  fileLeft:
    'The photo is off the listing, but its file could not be deleted. Delete it in the Supabase dashboard, under Storage.',
} as const;

const REFUSALS = { forbidden: `${copy.refusalTitle}.` } as const satisfies Partial<
  Record<PartnerErrorCode, string>
>;

export function photoName(position: number): string {
  return `Photo ${position}`;
}

/** What a button of one photo is called, for someone who hears it without its row. */
export function photoAction(action: string, position: number): string {
  return `${action}: photo ${position}`;
}

export function photoCount(count: number): string {
  return `${count} of ${formatCount(imagesMax, 'photo')}.`;
}

export function uploadLabel(count: number): string {
  return `Upload ${formatCount(count, 'photo')}`;
}

export function uploadingMessage(number: number, total: number): string {
  return `Uploading photo ${number} of ${total}…`;
}

export function uploadedMessage(count: number): string {
  return `Added ${formatCount(count, 'photo')}.`;
}

export function movedMessage(position: number, total: number): string {
  return position === 1 ? 'It is the cover now.' : `It is photo ${position} of ${total} now.`;
}

/** What became of the chosen files that are not among the photos to upload; `null` when all are. */
export function leftOutMessage(unreadable: readonly string[], tooMany: number): string | null {
  const parts = [
    ...(unreadable.length === 0
      ? []
      : [`This browser can’t open ${new Intl.ListFormat('en-IN').format(unreadable)}.`]),
    ...(tooMany === 0
      ? []
      : [`A cafe has at most ${imagesMax} photos, so ${tooMany} did not fit.`]),
  ];
  return parts.length === 0 ? null : parts.join(' ');
}

/** The form has checked all else, so what the database still finds wrong is one photo too many. */
export function uploadErrorMessage(error: unknown): string {
  return isOffline(error)
    ? copy.lostConnection
    : saveErrorMessage(error, { ...REFUSALS, invalid_input: copy.isFull });
}

/** An order that is not allowed is one of photos that have changed since. */
export function changeErrorMessage(error: unknown): string {
  return saveErrorMessage(error, {
    ...REFUSALS,
    invalid_input: 'The photos have changed in the meantime. Look at them again, then try again.',
  });
}
