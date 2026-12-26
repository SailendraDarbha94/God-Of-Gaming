import {
  formatCount,
  minutesBetween,
  OPERATOR_RULES,
  type IsoInstant,
  type PartnerBooking,
} from '@gog/domain';

import { describeBooking } from '@/features/board/copy';

/** Copy of the founder's own pages (docs/spec/09-partner-app.md, Operator pages). */
export const copy = {
  title: 'New draft cafe',
  lead: 'Players see nothing until it is published. Everything here can be changed later in its listing, except the web address.',
  webAddress: 'Web address',
  webAddressHint: 'The end of the cafe’s page on the website, after /cafes/.',
  webAddressTaken: 'Another cafe has this web address. Change it and try again.',
  create: 'Create the draft',
  notOperatorTitle: 'Only the founder adds cafes',
  notOperator: 'Ask them to add yours, and to invite your number to it.',

  loading: 'Checking who you are',
  checkFailedTitle: "We couldn't open this page",

  attention: 'Needs attention',
  attentionLead: `App bookings that nobody at the cafe has marked as seen ${OPERATOR_RULES.unacknowledgedDefaultMinutes} minutes after they were made. Ring the cafe.`,
  attentionRefusedTitle: 'Only the founder sees this page',
  attentionRefused: "Your cafe's own bookings are on its board.",
  loadingAttention: 'Loading the bookings',
  attentionFailedTitle: "We couldn't load the bookings",
  nothingWaiting: 'Every cafe has seen its app bookings.',
  openBoard: "Open the cafe's board",
  showNumber: "Show the player's number",
  showNumberQuestion:
    'Every look at a player’s number is recorded: who looked, when and for which booking. Show it to reach them about this one?',
  showNumberConfirm: 'Show the number',
  noNumber: 'This player has no phone number any more.',
  numberTooLate: 'This booking is over, so its player’s number is no longer shown.',
} as const;

/** "12 minutes ago", then in whole hours. */
export function formatAge(since: IsoInstant, now: IsoInstant): string {
  const minutes = Math.max(0, minutesBetween(since, now));
  return minutes < 60
    ? `${formatCount(minutes, 'minute')} ago`
    : `${formatCount(Math.floor(minutes / 60), 'hour')} ago`;
}

/** "PS5 Lounge, Sat 7:00 pm, 1 seat, code 9000A1. Booked 12 minutes ago." */
export function waitingMessage(booking: PartnerBooking, now: IsoInstant): string {
  return `${describeBooking(booking, now)}. Booked ${formatAge(booking.createdAt, now)}.`;
}

export function attentionTitle(count: number): string {
  return count === 0 ? copy.attention : `(${count}) ${copy.attention}`;
}
