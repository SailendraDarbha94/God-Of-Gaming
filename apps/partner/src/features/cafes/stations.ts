import { formatCount, type PartnerTier } from '@gog/domain';

/**
 * A tier's stations in words: "12 stations, 8 for the app, 1 out of use". An inactive station counts as
 * out of use only, because the app cannot sell it whatever the cafe pledged (ADR 0016).
 */
export function describeStations({ stations }: PartnerTier): string {
  if (stations.length === 0) {
    return 'No stations';
  }
  const active = stations.filter((station) => station.isActive);
  const outOfUse = stations.length - active.length;
  const forApp = active.filter((station) => station.isAppBookable).length;
  return [
    formatCount(stations.length, 'station'),
    `${forApp === 0 ? 'none' : forApp} for the app`,
    ...(outOfUse === 0 ? [] : [`${outOfUse} out of use`]),
  ].join(', ');
}
