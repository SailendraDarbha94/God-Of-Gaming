import type { CafeStatus, PartnerRole } from '@gog/domain';

import { isOffline, isSignedOutError } from '@/lib/errors';

/** Copy of "My cafes", the switcher and a cafe's overview (docs/spec/09-partner-app.md, Copy). */
export const copy = {
  title: 'My cafes',
  loadingCafes: 'Loading your cafes',
  loadingCafe: 'Loading the cafe',
  noCafesTitle: 'No cafes yet',
  noCafes: "Ask the cafe's owner, or the founder, to add your number.",
  tryAgain: 'Try again',
  cafesFailedTitle: "We couldn't load your cafes",
  cafeFailedTitle: "We couldn't load this cafe",
  offline: 'No connection. Check the internet and try again.',
  failed: 'Something went wrong on our side. Try again in a minute.',
  signInEnded: 'Your sign-in has ended. Sign out from the Account menu, then sign in again.',
  outOfDate: 'No connection. This may be out of date.',
  refreshFailed: "We couldn't refresh this. It may be out of date.",
  needsAttention: 'Needs attention',
  newCafe: 'New draft cafe',
  checkInvitations: 'Check for invitations',
  checking: 'Checking…',
  noInvitations: 'No new invitations.',
  switcherLabel: 'Switch cafe',
  navLabel: 'This cafe',
  board: 'Board',
  listing: 'Listing',
  settings: 'Settings',
  team: 'Team',
  preview: 'Preview',
  viewPublicPage: 'View public page',
  allCafes: 'All my cafes',
  unavailableTitle: "This cafe isn't available to you",
  unavailable: 'You may have been removed from it, or the link is wrong.',
  backToCafes: 'Go to my cafes',
  appBookings: 'App bookings',
  detailsTitle: 'Details',
  hoursTitle: 'Opening hours',
  noHours: 'No opening hours yet.',
  stationsTitle: 'Stations',
  noStations: 'No stations yet.',
  openMap: 'Open in Maps',
  whatsapp: 'WhatsApp',
  noWhatsapp: 'not added yet',
  closuresTitle: 'Closures',
} as const;

/** What each status means for players, said under it on the overview. */
export const STATUS_MEANING: Readonly<Record<CafeStatus, string>> = {
  draft: "Players can't see this cafe yet.",
  live: 'Players can see this cafe in the app and on the website.',
  paused: "Players can't see this cafe while it is hidden.",
};

export const ROLE_SENTENCE: Readonly<Record<PartnerRole, string>> = {
  owner: "You're an owner here.",
  staff: "You're on the staff here.",
  operator: "You're seeing this cafe as the operator.",
};

export function appBookingsMeaning(isOn: boolean): string {
  return isOn
    ? 'Players can book stations here in the app.'
    : "The app doesn't take bookings for this cafe.";
}

/** "You've joined Pixel Den and Level Up Lounge." */
export function joinedMessage(names: readonly string[]): string {
  if (names.length === 0) {
    return copy.noInvitations;
  }
  return `You've joined ${new Intl.ListFormat('en-IN', { type: 'conjunction' }).format(names)}.`;
}

/** Why a screen could not load. */
export function loadErrorMessage(error: unknown): string {
  if (isOffline(error)) {
    return copy.offline;
  }
  return isSignedOutError(error) ? copy.signInEnded : copy.failed;
}

/** Why what is on screen could not be refreshed. */
export function refreshErrorMessage(error: unknown): string {
  if (isOffline(error)) {
    return copy.outOfDate;
  }
  return isSignedOutError(error) ? copy.signInEnded : copy.refreshFailed;
}
