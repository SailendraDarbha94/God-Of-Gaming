import {
  formatIstDate,
  instantToIst,
  type CafeStatus,
  type IsoInstant,
  type PartnerRole,
} from '@gog/domain';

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

/** "Fri, 25 Dec 2026", for a date that may be years old. */
export function formatFullDate(instant: IsoInstant): string {
  return `${formatIstDate(instant)} ${instantToIst(instant).day.slice(0, 4)}`;
}

export function formatOnOff(isOn: boolean): string {
  return isOn ? 'On' : 'Off';
}
