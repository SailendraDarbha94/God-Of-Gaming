import { formatPhoneDigits, INVITE_RULES, type CafeMember, type CafeMemberRole } from '@gog/domain';

/** Copy of the team page and of leaving a cafe (docs/spec/09-partner-app.md, Copy). */
export const copy = {
  title: 'Team',
  lead: 'Owners can change everything here. Staff run the counter and read the rest.',
  notForStaff: 'Only owners see the team. Ask one of them to invite or remove someone.',
  loading: 'Loading the team',
  failed: "We couldn't load the team",
  membersTitle: 'Members',
  noMembers: 'Nobody has joined yet. Invite the owner first.',
  you: 'You',
  member: 'Member',
  askFounder: 'Ask the founder to change or remove an owner.',
  remove: 'Remove',
  lastOwner: 'This is the only owner. Add another owner first.',
  invitesTitle: 'Invited, not joined yet',
  noInvites: 'Nobody is waiting to join.',
  revoke: 'Revoke',
  alreadyDone: 'This invitation was already used or revoked.',
  inviteTitle: 'Invite someone',
  phone: 'Mobile number',
  phoneHint: 'Ten digits. +91 is added for you.',
  role: 'Role',
  roleHint: 'An owner can change prices, hours and the team. Staff can only run the counter.',
  invite: 'Invite',
  alreadyThere: 'This number is already on the team or already invited.',
  leave: 'Leave',
  leaving: 'Leaving…',
  onlyOwner: "You're the only owner. Add another owner first.",
} as const;

export const ROLE_LABELS: Readonly<Record<CafeMemberRole, string>> = {
  owner: 'Owner',
  staff: 'Staff',
};

export function endsIn(phoneLast4: string): string {
  return `number ending in ${phoneLast4}`;
}

/** Whom a question is about: a name nobody has set yet leaves the end of the number. */
export function whoIs({ displayName, phoneLast4, isSelf }: CafeMember): string {
  if (isSelf) {
    return 'yourself';
  }
  return displayName ?? `the member with the ${endsIn(phoneLast4)}`;
}

export function changeRoleLabel(role: CafeMemberRole): string {
  return role === 'owner' ? 'Make owner' : 'Make staff';
}

export function changeRoleQuestion(member: CafeMember, role: CafeMemberRole): string {
  return role === 'owner'
    ? `Make ${whoIs(member)} an owner? Owners can change prices, hours and the team, and only the founder can remove them.`
    : `Make ${whoIs(member)} staff? Staff can't change the listing or the team.`;
}

export function removeQuestion(member: CafeMember, cafeName: string): string {
  return member.isSelf
    ? leaveQuestion(cafeName)
    : `Remove ${whoIs(member)} from ${cafeName}? They lose access at once.`;
}

export function leaveQuestion(cafeName: string): string {
  return `Leave ${cafeName}? You lose access at once, and only an owner or the founder can invite you back.`;
}

export function leaveLabel(cafeName: string): string {
  return `Leave ${cafeName}`;
}

export function revokeQuestion(phone: string): string {
  return `Revoke the invitation for ${formatPhoneDigits(phone)}?`;
}

/** Nothing is sent to the number, so whoever invites has to say so in person. */
export function invitedMessage(phone: string): string {
  return `Invited ${formatPhoneDigits(phone)}. No message is sent: ask them to sign in here with that number within ${INVITE_RULES.expiryDays} days.`;
}
