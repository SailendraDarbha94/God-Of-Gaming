import { formatCount, formatPaise, LISTING_RULES } from '@gog/domain';

const { hourlyRateMinPaise, hourlyRateMaxPaise } = LISTING_RULES;

/** Copy of the stations editor (docs/spec/09-partner-app.md, Copy). */
export const copy = {
  title: 'Stations',
  lead: 'A tier is a group of stations that are alike and cost the same, such as “Standard PC”. Players choose a tier, not a station.',
  readOnly:
    'Staff can take a station out of service, or put it back. Ask an owner to change the rest.',
  noTiers: 'No tiers yet. Add one, then its stations.',
  newTier: 'New tier',
  addTier: 'Add a tier',
  editTier: 'Edit tier',
  cancel: 'Cancel',
  kind: 'Kind',
  name: 'Name',
  rate: 'Price per hour, in rupees',
  rateHint: `${formatPaise(hourlyRateMinPaise)} to ${formatPaise(hourlyRateMaxPaise)}.`,
  groupRates: 'Prices for more players',
  groupRatesHint:
    'What everyone on one console pays together per hour, in rupees. Fill these in if you charge more when players share a console; the price above is then for one player. Leave them empty to charge the same however many play.',
  description: 'Description',
  specs: 'Specs',
  specsHint: 'What a player would ask about: graphics card, screen, headset.',
  specName: 'Spec',
  specValue: 'Value',
  addSpec: 'Add a spec',
  remove: 'Remove',
  sortOrder: 'Order on the page',
  sortOrderHint: 'The lowest number comes first.',
  tierNameTaken: 'Another tier of this cafe has this name. Nothing was saved.',
  deleteTier: 'Delete tier',
  tierBooked: "This tier has been booked, so it can't be deleted.",
  addStations: 'Add stations',
  labels: 'Labels',
  labelsHint:
    'One on a line, or a range such as PC-01 to PC-12. Number them as on the floor, with the zeros, so they stay in order.',
  labelTaken: 'This cafe already has a station with one of these labels. Nothing was added.',
  label: 'Label',
  soldInApp: 'Sold in the app',
  outOfService: 'Out of service',
  forApp: 'Sold in the app',
  counterOnly: 'Counter only',
  rename: 'Rename',
  oneLabelTaken: 'Another station here has this label. Nothing was saved.',
  delete: 'Delete',
  stationBooked: "This station has been booked, so it can't be deleted.",
} as const;

/** "2 players", over the first of the prices for more players. */
export function groupRateLabel(index: number): string {
  return formatCount(index + 2, 'player');
}

/** Why a station stays in service. */
export function stationInTheWay(label: string): string {
  return `App bookings are on ${label}, so it stays in service. Move or cancel them, or wait until they are over.`;
}

export function stationsAdded(count: number): string {
  return `Added ${formatCount(count, 'station')}.`;
}

export function deleteTierQuestion(name: string, stations: number): string {
  return stations === 0
    ? `Delete ${name}? This can't be undone.`
    : `Delete ${name} and its ${formatCount(stations, 'station')}? This can't be undone.`;
}

export function deleteStationQuestion(label: string): string {
  return `Delete ${label}? This can't be undone.`;
}

/** The numbered rows of the specs, for the summary of what is wrong and for a screen reader. */
export function specFieldName(row: number, field: string): string {
  return `${copy.specs}, row ${row}, ${field.toLowerCase()}`;
}
