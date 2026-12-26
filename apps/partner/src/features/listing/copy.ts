import { formatCount } from '@gog/domain';

/** Copy of the listing editor (docs/spec/09-partner-app.md, Copy). */
export const copy = {
  title: 'Listing',
  lead: 'What players see on the website and in the app.',
  readOnly: 'Staff can read this. Ask an owner to change it.',
  changePhotos: 'Add or change photos',
  detailsTitle: 'Details',
  name: 'Cafe name',
  area: 'Area',
  chooseArea: 'Choose an area',
  areasFailed: "We couldn't load the other areas. Reload the page to choose one.",
  address: 'Address',
  addressHint: 'The street and a landmark. Players see it under the name.',
  position: 'Position on the map',
  positionHint: 'Where the map link opens. Check it before you save.',
  useMyLocation: 'Use my location',
  locating: 'Finding you…',
  pasteLabel: 'Paste a Google Maps link or coordinates',
  pasteHint:
    "Short links (maps.app.goo.gl/…) hold no coordinates and can't be read here. Open one, then copy the address from the browser, or press and hold the place and copy its numbers.",
  pasteFailed: 'This holds no coordinates.',
  latitude: 'Latitude',
  longitude: 'Longitude',
  checkOnMap: 'Check it on the map',
  locationDenied: 'This browser may not use your location. Allow it, or paste a link instead.',
  locationFailed: "We couldn't find your location. Try again outside, or paste a link instead.",
  description: 'Description',
  descriptionHint: 'Two or three plain sentences.',
  amenities: 'Amenities',
  otherAmenities: 'Other amenities',
  otherAmenitiesHint: 'In a few words each, with commas between them.',
  whatsapp: 'Public WhatsApp number',
  whatsappHint: 'Players see this number and can message or call it.',
  mapsUrl: 'Google Maps link',
  mapsUrlHint: 'From the Share button in Google Maps. Without one, the link uses the position.',
  hoursTitle: 'Opening hours',
  hoursLead: 'A closing time at or before the opening time means the next day.',
  open: 'Open',
  closed: 'Closed',
  opensAt: 'Opens',
  closesAt: 'Closes',
  nextDay: '(next day)',
  copyToAllDays: 'Copy to all days',
  hoursOffGrid: 'Choose times on the hour or half hour. Nothing was saved.',
  hoursConflict:
    'App bookings would fall outside these hours, so nothing was saved. Cancel them, or keep the old hours until they are over.',
  gamesTitle: 'Games',
  gamesFilter: 'Find a game',
  noGames: 'No game matches that.',
  gamesFailed: "We couldn't load the games. Reload the page to try again.",
  loadingGames: 'Loading the games',
  noGamesChosen: 'No games yet.',
} as const;

export function accuracyMessage(metres: number): string {
  return `Found you, to within about ${formatCount(Math.ceil(metres), 'metre')}.`;
}

export function chosenGames(count: number): string {
  return count === 0 ? copy.noGamesChosen : `${formatCount(count, 'game')} chosen.`;
}

/** What a time field of the week is called, for someone who hears it without its row. */
export function timeFieldName(day: string, field: string): string {
  return `${day}, ${field.toLowerCase()}`;
}
