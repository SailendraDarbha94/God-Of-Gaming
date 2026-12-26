export interface Coordinates {
  lat: number;
  lng: number;
}

const DEGREES = String.raw`(-?\d{1,3}(?:\.\d+)?)`;
const PAIR = String.raw`${DEGREES}\s*,[\s+]*${DEGREES}`;

/**
 * Where a Google Maps address holds a position, most exact first. `!3d…!4d…` is the pin of the place
 * itself, while `@…` is only the middle of the map as it was on screen, so the pin wins.
 */
const POSITIONS = [
  new RegExp(String.raw`!3d${DEGREES}!4d${DEGREES}`),
  new RegExp(String.raw`[?&](?:q|query|ll)=(?:loc:)?${PAIR}`),
  new RegExp(`@${PAIR}`),
];

const PLAIN_PAIR = new RegExp(String.raw`^\(?\s*${PAIR}\s*\)?$`);

/**
 * The position in a Google Maps link, or in a plain `12.9166, 77.6101`, which is what Google Maps
 * copies for a dropped pin. Null when there is none, as in the short links of its Share button
 * (`maps.app.goo.gl/…`), which this page may not open.
 */
export function coordinatesFromMapsUrl(text: string): Coordinates | null {
  const input = text.trim().replace(/%2C/gi, ',').replace(/%20/g, ' ');
  const patterns = /^https?:\/\//i.test(input) ? POSITIONS : [PLAIN_PAIR];
  for (const pattern of patterns) {
    const match = pattern.exec(input);
    if (match !== null) {
      const [lat, lng] = [Number(match[1]), Number(match[2])];
      return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
    }
  }
  return null;
}
