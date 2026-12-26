import {
  CAFE_BOOKING_RULES,
  COUNTER_RULES,
  formatDuration,
  type ApprovalRequirement,
  type AppBookingsRequirement,
  type IsoInstant,
} from '@gog/domain';

import { formatFullDate } from '@/lib/format';

const { graceMinMinutes, graceMaxMinutes } = CAFE_BOOKING_RULES;

/** Copy of a cafe's settings (docs/spec/09-partner-app.md, Copy). */
export const copy = {
  title: 'Settings',
  lead: 'What the app may sell here, and when.',
  staffLead: 'Staff can turn app bookings off. Ask an owner to change the rest.',

  appBookings: 'App bookings',
  turnOn: 'Turn on app bookings',
  turningOn: 'Turning on…',
  turnOff: 'Turn off app bookings',
  turnOffQuestion:
    'Stop taking app bookings? Players can book again only once they are turned on. Bookings already made stay.',
  turnOffQuestionStaff:
    'Stop taking app bookings? Only an owner or the founder can turn them on again. Bookings already made stay.',
  missingTitle: 'Before they can be turned on:',
  ownerTurnsOn: 'An owner, or the founder, turns them on.',
  notReady: 'Something is still missing. Check the list again.',

  approval: 'Approval',
  approvalLead: 'Once approved, an owner can turn app bookings on and off alone.',
  notApproved: 'Not approved yet.',
  approve: 'Approve app bookings',
  approving: 'Approving…',
  withdraw: 'Withdraw approval',
  withdrawQuestion:
    'Withdraw the approval? App bookings are turned off with it, and only you can turn them on again. Bookings already made stay.',
  approvalNeeds: 'Before you can approve it:',

  rules: 'Booking rules',
  rulesLead: 'For bookings made from now on. Those already made keep what they had.',
  notice: 'Notice',
  noticeHint: 'How long before it starts a booking has to be made in the app.',
  grace: 'No-show grace period, in minutes',
  graceHint: `How late a squad may be before you can mark a no-show, ${graceMinMinutes} to ${graceMaxMinutes} minutes.`,

  closures: 'Closures',
  closuresLead:
    'Holidays, private events or a power cut. The app sells nothing then; blocks on the board still work.',
  noClosures: 'No closures ahead.',
  remove: 'Remove',
  addTitle: 'Add a closure',
  howLong: 'Closed',
  allDay: 'All day',
  someHours: 'Some hours, or several days',
  day: 'Date',
  dayHint: 'The whole time the cafe would be open that day, past midnight too.',
  startsAt: 'From',
  endsAt: 'Until',
  endsAtHint: `At most ${COUNTER_RULES.closureMaxDays} days at a time.`,
  note: 'Note',
  noteHint: 'For staff: no names or numbers.',
  add: 'Add the closure',
  added: 'Added. The app sells nothing then.',
  closureInTheWay:
    'App bookings overlap this, so nothing was added. Cancel them, or wait until they are over.',

  chooseDay: 'Choose a date',
  closedAnyway: 'The cafe is closed that day anyway',
} as const;

/** What `appBookingsChecklist` found missing, in words. */
export const REQUIREMENTS: Readonly<Record<AppBookingsRequirement, string>> = {
  listed: 'The cafe has to be listed.',
  pledged_station: 'At least one station in service has to be sold in the app.',
  not_suspended: 'The founder has suspended this cafe. Ask them why.',
  approved: 'The founder approves app bookings after the test booking at your counter.',
};

/** What the link to the screen that puts it right says. */
export const FIXES = {
  listed: 'Open the preview',
  pledged_station: 'Choose stations',
} as const satisfies Partial<Record<AppBookingsRequirement, string>>;

/** What `approvalChecklist` found missing, in words. */
export const APPROVAL_REQUIREMENTS: Readonly<Record<ApprovalRequirement, string>> = {
  counter_test: 'A test booking in the app that the counter checked in and completed.',
};

export function approvedMessage(approvedAt: IsoInstant): string {
  return `Approved on ${formatFullDate(approvedAt)}.`;
}

/** "Players book at least 3 h ahead. A squad that is 15 min late can be marked as a no-show." */
export function rulesSummary(noticeMinutes: number, graceMinutes: number): string {
  return `Players book at least ${formatDuration(noticeMinutes)} ahead. A squad that is ${formatDuration(graceMinutes)} late can be marked as a no-show.`;
}

export function removeQuestion(period: string): string {
  return `Remove the closure of ${period}? The app can sell these hours again.`;
}
