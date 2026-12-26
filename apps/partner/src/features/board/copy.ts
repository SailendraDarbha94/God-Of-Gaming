import {
  BLOCK_KIND_LABELS,
  effectiveStatus,
  formatIstDate,
  formatIstTime,
  formatPaise,
  formatSquad,
  formatWeekday,
  instantToIst,
  isUnacknowledged,
  weekdayOf,
  type BookingStatus,
  type IsoInstant,
  type PartnerBooking,
} from '@gog/domain';

import { isOffline, isSignedOutError } from '@/lib/errors';

import { currentSeats, isWithinWeek, type Occupancy, type StationState } from './floor';
import { MIN_SEARCH_LENGTH } from './search';

/** Copy of the counter board (docs/spec/09-partner-app.md, The board). */
export const copy = {
  title: 'Board',
  loading: 'Loading the board',
  failedTitle: "We couldn't load the board",
  offline: "No connection, so new bookings can't show here. We keep trying.",
  refreshFailed: "We couldn't check for new bookings. We keep trying.",
  signInEnded: 'Your sign-in has ended. Sign out from the Account menu, then sign in again.',

  soundOff: 'Sound off',
  turnSoundOn: 'Sound is off: tap to turn on',
  soundOn: 'Sound is on.',
  testSound: 'Test sound',
  keepScreenOn: 'Keep screen on',
  keepScreenOnFailed: "This device won't let us keep its screen on. Its battery may be low.",
  keepTabVisible: 'Keep this tab visible: a browser slows down the tabs it hides.',
  keepPhoneOpen:
    'On a phone, bookings and the sound come only while this page is on its screen. Use one that stays here, on charge.',

  newBookings: 'New bookings',
  seen: 'Seen',
  markAllSeen: 'Mark all seen',
  dismiss: 'OK',

  view: 'View',
  floor: 'Floor',
  list: 'List',
  noStations: 'No stations yet. Add them under Stations.',
  forTheApp: 'App',
  free: 'Free',
  outOfService: 'Out of service',

  walkIn: 'Walk-in',
  walkInLead: 'It starts now. How long do they play?',
  more: 'More',
  close: 'Close',
  done: 'Done',
  block: 'Block',
  blocked: 'Blocked',
  blockLead:
    'Keeps stations for people who did not book in the app, or for a repair. The app stops selling them for that time.',
  blockKind: 'What for',
  start: 'Starts',
  startNow: 'Now',
  startLater: 'At another time',
  startsAt: 'Day and time',
  duration: 'For how long',
  stations: 'Which stations',
  stationsChosen: 'These',
  stationsAny: 'Any that are free',
  stationList: 'Stations',
  takenThen: 'taken then',
  seatCount: 'How many',
  note: 'Note',
  noteHint: 'For staff: no names or numbers.',
  createBlock: 'Block',
  stationTaken:
    'Someone else took it a moment ago, so nothing was blocked. The board shows who has it.',
  notEnoughFree: 'Not enough of these stations are free then, so nothing was blocked.',

  needsAttention: 'Needs attention',
  didTheyCome: 'Did they come?',
  showFewer: 'Show fewer',

  checkIn: 'Check in',
  noShow: 'No-show',
  move: 'Move',
  moveFrom: 'Which station do they leave?',
  moveNowhere: 'No other station of this kind is free for that time.',
  moveTaken: 'Someone else has that station then. Nothing was changed.',
  addTime: 'Add time',
  addTimeTaken: 'Something else is on the station after them. Nothing was added.',
  complete: 'Complete',

  extend: 'Extend',
  extendLead: 'How much longer?',
  extendTaken: 'Something else starts on the station before that. Nothing was changed.',
  endNow: 'End now',
  keep: 'Keep it',
  cancelBooking: 'Cancel booking',
  cancelBlock: 'Cancel block',
  reason: 'Why is it cancelled?',
  reasonHint:
    'The player reads this in the app, and the founder sees it at once. No names or phone numbers.',
  reasonLabel: 'Reason',

  inTheWay: 'In the way',
  loadingInTheWay: 'Looking for the bookings in the way',
  nothingInTheWay: 'Nothing is in the way any more. Try again.',

  today: 'Today',
  nothingToday: 'Nothing booked today.',
  nothingLater: 'Nothing booked in the seven days after.',
  isNew: 'New',

  search: 'Find a booking by its code',
  searchHint: `The player's app shows it. Type at least ${MIN_SEARCH_LENGTH} characters.`,
  searchResults: 'Bookings with this code',
  noMatch: 'No booking on this board has that code. The board goes seven days ahead.',
} as const;

const STATUS_LABELS: Readonly<Record<BookingStatus, string>> = {
  held: 'Being booked now',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  expired: 'Never confirmed',
  completed: 'Completed',
  no_show: 'No-show',
};

/** `null` for a counter block that stands, whose kind says it all. */
export function statusLabel(booking: PartnerBooking, now: IsoInstant): string | null {
  if (isUnacknowledged(booking, now)) {
    return copy.isNew;
  }
  const status = effectiveStatus(booking, now);
  if (status === 'confirmed' && booking.source === 'counter') {
    return null;
  }
  return status === 'confirmed' && booking.checkedInAt !== null
    ? 'Checked in'
    : STATUS_LABELS[status];
}

/** "PS5-01 and PS5-02", where the booking is now, or was at its end. */
export function stationLabels(booking: PartnerBooking): string {
  return new Intl.ListFormat('en-IN', { type: 'conjunction' }).format(
    currentSeats(booking).map(({ stationLabel }) => stationLabel),
  );
}

/** "PS5-01, PS5-02", for a line that has more on it. */
export function stationList(booking: PartnerBooking): string {
  return currentSeats(booking)
    .map(({ stationLabel }) => stationLabel)
    .join(', ');
}

export function walkInTitle(stationLabel: string): string {
  return `Walk-in on ${stationLabel}`;
}

export function blockTitle(tierName: string): string {
  return `Block: ${tierName}`;
}

/** "until 8:10 pm", under each length of a walk-in. */
export function untilTime(endsAt: IsoInstant): string {
  return `until ${formatIstTime(endsAt)}`;
}

/** Why the longer walk-ins are not on offer. */
export function bookedFrom(startsAt: IsoInstant, now: IsoInstant): string {
  return `The next booking on it starts ${formatWhen(startsAt, now)}.`;
}

/** "Phone or WhatsApp: STD-05 and STD-06, Sat 8:00 pm to 10:00 pm." */
export function blockedMessage(block: PartnerBooking, now: IsoInstant): string {
  const { startsAt, endsAt } = block;
  return `${bookingName(block)}: ${stationLabels(block)}, ${formatWhen(startsAt, now)} to ${formatIstTime(endsAt)}.`;
}

/** Which one a button acts on, for someone who hears it without the card around it. */
export function actionName(label: string, booking: PartnerBooking): string {
  return booking.source === 'app'
    ? `${label}: ${booking.code}`
    : `${label}: ${bookingName(booking)}, ${stationLabels(booking)}`;
}

/** What becomes of the stations when it ends before its time. */
function freeAtOnce(booking: PartnerBooking): string {
  return `${stationLabels(booking)} ${isOne(booking) ? 'is' : 'are'} free at once.`;
}

export function endQuestion(booking: PartnerBooking, now: IsoInstant): string {
  const question = booking.source === 'app' ? 'Complete it now?' : 'End it now?';
  return isOver(booking, now) ? question : `${question} ${freeAtOnce(booking)}`;
}

export function noShowQuestion(booking: PartnerBooking, now: IsoInstant): string {
  const question = 'Nobody came? You cannot take this back.';
  return isOver(booking, now) ? question : `${question} ${freeAtOnce(booking)}`;
}

/** "Move PS5-01 to". */
export function moveLead(stationLabel: string): string {
  return `Move ${stationLabel} to`;
}

/** The note on the block that gives a squad more time. */
export function moreTimeNote({ code }: PartnerBooking): string {
  return `More time for ${code}`;
}

/** "Added: PS5-01 is theirs until 10:00 pm." */
export function addedTime(block: PartnerBooking): string {
  return `Added: ${stationLabels(block)} ${isOne(block) ? 'is' : 'are'} theirs until ${formatIstTime(block.endsAt)}.`;
}

/** Why a booking needs attention: "Sat 7:30 pm, not checked in", or "Sat 7:30 pm. Did they come?". */
export function overdue(booking: PartnerBooking, now: IsoInstant): string {
  const when = formatWhen(booking.startsAt, now);
  return isOver(booking, now) ? `${when}. ${copy.didTheyCome}` : `${when}, not checked in`;
}

/** "Show all 8". */
export function showAll(count: number): string {
  return `Show all ${count}`;
}

export function cancelBlockQuestion(block: PartnerBooking): string {
  return `Cancel this block? The app can sell ${stationLabels(block)} again.`;
}

function isOne(booking: PartnerBooking): boolean {
  return currentSeats(booking).length === 1;
}

function isOver({ endsAt }: PartnerBooking, now: IsoInstant): boolean {
  return Date.parse(endsAt) <= Date.parse(now);
}

/** What staff call it: the code the player shows, or the kind of block. */
export function bookingName({ blockKind, code }: PartnerBooking): string {
  return blockKind === null ? code : BLOCK_KIND_LABELS[blockKind];
}

/** "7:00 pm to 9:00 pm". */
export function formatSpan({
  startsAt,
  endsAt,
}: {
  startsAt: IsoInstant;
  endsAt: IsoInstant;
}): string {
  return `${formatIstTime(startsAt)} to ${formatIstTime(endsAt)}`;
}

/** "Sat 7:00 pm", or "Sat, 28 Nov, 7:00 pm" when the weekday alone could mean another day. */
export function formatWhen(startsAt: IsoInstant, now: IsoInstant): string {
  const time = formatIstTime(startsAt);
  return isWithinWeek(startsAt, now)
    ? `${formatWeekday(weekdayOf(instantToIst(startsAt).day))} ${time}`
    : `${formatIstDate(startsAt)}, ${time}`;
}

/** "PS5 Lounge, Sat 7:00 pm, 3 players on 1 station, code 9000A1". */
export function describeBooking(booking: PartnerBooking, now: IsoInstant): string {
  const { tier, startsAt, code } = booking;
  return `${tier.name}, ${formatWhen(startsAt, now)}, ${formatSquad(booking)}, code ${code}`;
}

export function newBookingMessage(booking: PartnerBooking, now: IsoInstant): string {
  return `New app booking: ${describeBooking(booking, now)}`;
}

export function cancelledMessage(booking: PartnerBooking, now: IsoInstant): string {
  return `The player cancelled: ${describeBooking(booking, now)}`;
}

/** The cafe collects the money, so the app only says what its listed rate comes to. */
export function listedTotal({ totalPaise }: PartnerBooking): string {
  return `${formatPaise(totalPaise)} at the listed rate`;
}

/** "In use until 8:30 pm, 9000A1". */
export function inUse({ booking, endsAt }: Occupancy): string {
  return `In use until ${formatIstTime(endsAt)}, ${bookingName(booking)}`;
}

/** The station's state in words, which its colour only repeats. */
export function stationState(state: StationState): string {
  switch (state.kind) {
    case 'free':
      return copy.free;
    case 'in_use':
      return inUse(state.by);
    case 'out_of_service':
      return copy.outOfService;
  }
}

/** "Next: 8:00 pm, Phone or WhatsApp". */
export function nextUp({ booking, startsAt }: Occupancy): string {
  return `Next: ${formatIstTime(startsAt)}, ${booking.status === 'held' ? 'being booked now' : bookingName(booking)}`;
}

/** "(2) New bookings · Pixel Den", which a counter reads off the tab. */
export function boardTitle(newCount: number, cafeName: string): string {
  const heading =
    newCount === 0
      ? copy.title
      : `(${newCount}) ${newCount === 1 ? 'New booking' : copy.newBookings}`;
  return `${heading} · ${cafeName}`;
}

/** Why the board may be missing something. */
export function pollErrorMessage(error: unknown): string {
  if (isOffline(error)) {
    return copy.offline;
  }
  return isSignedOutError(error) ? copy.signInEnded : copy.refreshFailed;
}
