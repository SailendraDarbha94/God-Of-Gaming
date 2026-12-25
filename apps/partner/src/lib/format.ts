import type { CafeStatus, PartnerRole } from '@gog/domain';

/** Statuses are words, not only colours (docs/spec/09-partner-app.md, Rules every screen follows). */
export const CAFE_STATUS_LABELS: Readonly<Record<CafeStatus, string>> = {
  draft: 'Draft (not public)',
  live: 'Listed',
  paused: 'Hidden',
};

export const PARTNER_ROLE_LABELS: Readonly<Record<PartnerRole, string>> = {
  owner: 'Owner',
  staff: 'Staff',
  operator: 'Operator',
};

export function formatOnOff(isOn: boolean): string {
  return isOn ? 'On' : 'Off';
}
