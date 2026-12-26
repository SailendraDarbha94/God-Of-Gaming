import {
  PARTNER_TERMS_VERSION,
  type IsoInstant,
  type PublishRequirement,
  type TermsAcceptance,
} from '@gog/domain';

import { formatFullDate } from '@/lib/format';

/** Copy of the preview, the owner's acceptance and publishing (docs/spec/09-partner-app.md, Copy). */
export const copy = {
  title: 'Preview',
  lead: 'How players see this cafe, on the website and in the app, while it is listed.',
  listingLabel: 'The listing as players see it',
  loading: 'Loading the preview',
  noPhotos: 'No photos yet',
  noDescription: 'No description yet.',
  notTakingBookings: 'Not taking app bookings',
  notTakingBookingsLead: 'Book with the cafe directly.',
  whatsapp: 'Book on WhatsApp',
  openMap: 'Open in Maps',
  priceTitle: 'Stations and prices',
  noTiers: 'No stations yet.',
  hoursTitle: 'Opening hours',
  gamesTitle: 'Games',
  noGames: 'No games yet.',
  gamesFailed: "We couldn't load the games. Reload the page to see them.",
  amenitiesTitle: 'Amenities',
  statusTitle: 'Status',
  checklistTitle: 'Before it can be listed',
  checklistTitleLive: 'If you hide it, needed to list it again',
  checklistClear: 'Nothing is missing.',
  termsTitle: 'Partner terms',
  termsLink: 'Read the partner terms',
  acceptLabel: 'I have checked this listing and I accept the partner terms',
  accept: 'Accept the terms',
  acceptUnticked: 'Tick the box first.',
  ownerAccepts: 'An owner accepts them here, signed in on their own phone.',
  newVersion: 'The terms have changed since. Read the new version and accept it.',
  publishTitle: 'Publishing',
  publish: 'Publish',
  publishing: 'Publishing…',
  founderPublishes: 'The founder publishes the cafe once nothing is missing.',
  hide: 'Hide this cafe',
  hiding: 'Hiding…',
  listAgain: 'List again',
  listing: 'Listing…',
  hiddenUntil: 'It can be listed again once nothing is missing.',
  notReady: 'Something is still missing. Check the list above.',
  suspensionTitle: 'Suspension',
  suspendLead: 'Takes the cafe off the website and the app until you lift it.',
  suspend: 'Suspend this cafe',
  suspending: 'Suspending…',
  liftLead:
    'Nobody can list it or turn app bookings on. After you lift it, it stays hidden until it is listed again.',
  lift: 'Lift the suspension',
  lifting: 'Lifting…',
  stillBooked: 'App bookings still to come',
  nothingBooked: 'None.',
} as const;

/** What `publishChecklist` found missing, in words. */
export const REQUIREMENTS: Readonly<Record<PublishRequirement, string>> = {
  owner_terms: "An owner's acceptance of the partner terms.",
  hours: 'Opening hours, on at least one day.',
  stations: 'At least one station in service.',
  live_city: 'The city, which the founder has not opened yet.',
  not_suspended: 'The founder has suspended this cafe. Ask them why.',
};

/** What the link to the screen that fixes it says. */
export const FIXES = {
  owner_terms: 'Invite an owner',
  hours: 'Set the hours',
  stations: 'Add stations',
} as const satisfies Partial<Record<PublishRequirement, string>>;

export function currentVersion(): string {
  return `Version ${PARTNER_TERMS_VERSION}.`;
}

export function acceptedMessage({ acceptedAt, version }: TermsAcceptance): string {
  return `An owner accepted version ${version} on ${formatFullDate(acceptedAt)}.`;
}

export function publishQuestion(name: string): string {
  return `Publish ${name}? Players see it in the app and on the website at once, and its web address is fixed from then on.`;
}

export function suspendQuestion(name: string): string {
  return `Suspend ${name}? It is hidden and its app bookings are turned off, and nobody there can undo either. Bookings already made stay; you see them next, to keep or cancel.`;
}

export function suspendedMessage(suspendedAt: IsoInstant): string {
  return `Suspended on ${formatFullDate(suspendedAt)}.`;
}

export function hideQuestion(name: string): string {
  return `Hide ${name}? Players stop seeing it until you list it again. Bookings already made stay.`;
}
