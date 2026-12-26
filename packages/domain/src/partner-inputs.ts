import { z } from 'zod';
import { CAFE_BOOKING_RULES, COUNTER_RULES, LISTING_RULES } from './constants';
import { OpeningHours } from './entities';
import { BlockKind, CafeMemberRole, StationKind, type BookingSource } from './enums';
import { formatPaise } from './money';
import { containsPhoneNumber } from './phone';
import { takesGroupRates } from './pricing';
import { err, ok, type Result } from './result';
import { IsoInstant, Slug, Uuid } from './scalars';
import { addMinutes, parseHHMM } from './time';

/**
 * What a cafe's people send, and the rules the partner functions of spec 03 hold it to. A form runs
 * the validator and shows each issue beside its field; the database refuses the same input with
 * `GG011`. A validator returns what will be stored: text without the spaces around it, and null for an
 * optional field left blank.
 */

export type FieldIssueCode =
  | 'invalid_shape'
  | 'missing'
  | 'too_short'
  | 'too_long'
  | 'out_of_range'
  | 'invalid_format'
  | 'duplicate'
  | 'not_on_grid'
  | 'contains_phone_number'
  | 'in_the_past'
  | 'too_far_ahead';

export interface FieldIssue {
  /** Dotted field path, such as `name` or `specs.gpu`. */
  path: string;
  code: FieldIssueCode;
  /** Fit to show beside the field. */
  message: string;
}

/** A number from a form; `NaN` is a field left empty, which the rules report as `missing`. */
const FormNumber = z.union([z.number(), z.nan()]);

/** An instant from a form; an empty text is a time not chosen yet, reported as `missing` too. */
const FormInstant = z.union([IsoInstant, z.literal('')]);

export const NewCafeInput = z.object({
  slug: z.string(),
  name: z.string(),
  areaId: z.string(),
  addressLine: z.string(),
  lat: FormNumber,
  lng: FormNumber,
});
export type NewCafeInput = z.infer<typeof NewCafeInput>;

export const CafeDetailsInput = z.object({
  name: z.string(),
  areaId: z.string(),
  addressLine: z.string(),
  lat: FormNumber,
  lng: FormNumber,
  description: z.string(),
  amenities: z.array(z.string()),
  /** The number players may message, in E.164. */
  whatsapp: z.string().nullable(),
  mapsUrl: z.string().nullable(),
});
export type CafeDetailsInput = z.infer<typeof CafeDetailsInput>;

export const TierInput = z.object({
  /** Null for a new tier. */
  id: Uuid.nullable(),
  kind: StationKind,
  name: z.string(),
  description: z.string().nullable(),
  hourlyRatePaise: FormNumber,
  /** For 2, 3 and 4 players; empty for one price a station. */
  groupRatesPaise: z.array(FormNumber),
  specs: z.record(z.string(), z.string()),
  sortOrder: FormNumber,
});
export type TierInput = z.infer<typeof TierInput>;

export const StationInput = z.object({ label: z.string(), isAppBookable: z.boolean() });
export type StationInput = z.infer<typeof StationInput>;

export const InviteInput = z.object({
  cafeId: Uuid,
  /** E.164, as `toIndianMobileE164` returns it. */
  phone: z.string(),
  role: CafeMemberRole,
});
export type InviteInput = z.infer<typeof InviteInput>;

export const AppBookingRulesInput = z.object({
  noticeMinutes: FormNumber,
  noShowGraceMinutes: FormNumber,
});
export type AppBookingRulesInput = z.infer<typeof AppBookingRulesInput>;

export const ClosureInput = z.object({
  cafeId: Uuid,
  startsAt: FormInstant,
  endsAt: FormInstant,
  /** For the cafe's own people. */
  note: z.string().nullable(),
});
export type ClosureInput = z.infer<typeof ClosureInput>;

export const CounterBlockInput = z.object({
  cafeId: Uuid,
  tierId: Uuid,
  /** Either these stations, or null and `seatCount` for the database to pick. */
  stationIds: z.array(Uuid).nullable(),
  seatCount: FormNumber.nullable(),
  /** Null for the current minute. */
  startsAt: FormInstant.nullable(),
  durationMinutes: FormNumber,
  kind: BlockKind,
  /** For the cafe's own people: never a name or a number (ADR 0017). */
  note: z.string().nullable(),
});
export type CounterBlockInput = z.infer<typeof CounterBlockInput>;

export const CafeCancellationInput = z.object({ reason: z.string().nullable() });
export type CafeCancellationInput = z.infer<typeof CafeCancellationInput>;

/** What goes with a photo; the file travels beside it. */
export const CafeImageInput = z.object({
  /** What it shows, for someone who cannot see it. */
  alt: z.string(),
});
export type CafeImageInput = z.infer<typeof CafeImageInput>;

const E164 = /^\+[1-9]\d{6,14}$/;
const INDIAN_MOBILE_E164 = /^\+91[6-9]\d{9}$/;
const SPEC_KEY = /^[a-z][a-z0-9_]{0,31}$/;
const STATION_LABEL = /^[A-Za-z0-9][A-Za-z0-9 ._-]*$/;
const GRID_MINUTES = 30;
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;

/** `operator_create_cafe` */
export function validateNewCafe(input: unknown): Result<NewCafeInput, FieldIssue[]> {
  const parsed = NewCafeInput.safeParse(input);
  if (!parsed.success) {
    return err(shapeIssues(parsed.error));
  }
  const cafe = { ...trimBasics(parsed.data), slug: parsed.data.slug.trim() };
  return resultOf(cafe, [...basicsIssues(cafe), ...slugIssues('slug', cafe.slug)]);
}

/** `update_cafe_details` */
export function validateCafeDetails(input: unknown): Result<CafeDetailsInput, FieldIssue[]> {
  const parsed = CafeDetailsInput.safeParse(input);
  if (!parsed.success) {
    return err(shapeIssues(parsed.error));
  }
  const cafe: CafeDetailsInput = {
    ...trimBasics(parsed.data),
    description: parsed.data.description.trim(),
    whatsapp: blankToNull(parsed.data.whatsapp),
    mapsUrl: blankToNull(parsed.data.mapsUrl),
  };
  return resultOf(cafe, [
    ...basicsIssues(cafe),
    ...lengthIssues('description', cafe.description, { max: LISTING_RULES.descriptionMax }),
    ...amenityIssues(cafe.amenities),
    ...whatsappIssues(cafe.whatsapp),
    ...mapsUrlIssues(cafe.mapsUrl),
  ]);
}

/** `save_station_tier` */
export function validateTier(input: unknown): Result<TierInput, FieldIssue[]> {
  const parsed = TierInput.safeParse(input);
  if (!parsed.success) {
    return err(shapeIssues(parsed.error));
  }
  const { data } = parsed;
  const tier: TierInput = {
    ...data,
    name: data.name.trim(),
    description: blankToNull(data.description),
    specs: Object.fromEntries(
      Object.entries(data.specs).map(([key, value]) => [key, value.trim()]),
    ),
  };
  const { tierNameMin, tierNameMax, tierDescriptionMax, tierSortOrderMax } = LISTING_RULES;
  return resultOf(tier, [
    ...lengthIssues('name', tier.name, { min: tierNameMin, max: tierNameMax }),
    ...lengthIssues('description', tier.description ?? '', { max: tierDescriptionMax }),
    ...rateIssues('hourlyRatePaise', tier.hourlyRatePaise),
    ...groupRateIssues(tier),
    ...rangeIssues('sortOrder', tier.sortOrder, {
      min: 0,
      max: tierSortOrderMax,
      whole: true,
      message: `Use a whole number from 0 to ${tierSortOrderMax}`,
    }),
    ...specIssues(tier.specs),
  ]);
}

/** `update_station` */
export function validateStation(input: unknown): Result<StationInput, FieldIssue[]> {
  const parsed = StationInput.safeParse(input);
  if (!parsed.success) {
    return err(shapeIssues(parsed.error));
  }
  const station = { ...parsed.data, label: parsed.data.label.trim() };
  return resultOf(station, labelIssues('label', station.label));
}

/** `add_stations`: the labels of up to fifty new stations. */
export function validateStationLabels(input: unknown): Result<string[], FieldIssue[]> {
  const parsed = z.array(z.string()).safeParse(input);
  if (!parsed.success) {
    return err(shapeIssues(parsed.error));
  }
  const labels = parsed.data.map((label) => label.trim());
  if (labels.length === 0) {
    return err([{ path: '', code: 'missing', message: 'Enter at least one label' }]);
  }
  if (labels.length > LISTING_RULES.stationsPerCall) {
    const message = `Add at most ${LISTING_RULES.stationsPerCall} stations at a time`;
    return err([{ path: '', code: 'too_long', message }]);
  }
  return resultOf(labels, [
    ...labels.flatMap((label, index) => labelIssues(String(index), label)),
    ...repeats(labels).map(({ index, value }) => ({
      path: String(index),
      code: 'duplicate' as const,
      message: `${value} is there twice`,
    })),
  ]);
}

/** `invite_cafe_member` */
export function validateInvite(input: unknown): Result<InviteInput, FieldIssue[]> {
  const parsed = InviteInput.safeParse(input);
  if (!parsed.success) {
    return err(shapeIssues(parsed.error));
  }
  const issues: FieldIssue[] = INDIAN_MOBILE_E164.test(parsed.data.phone)
    ? []
    : [
        {
          path: 'phone',
          code: 'invalid_format',
          message: 'Enter a ten-digit Indian mobile number',
        },
      ];
  return resultOf(parsed.data, issues);
}

/**
 * `set_cafe_hours`: the week, a missing weekday meaning closed. Times are on the half-hour grid
 * bookings use, and a day closes after it opens or, when it runs overnight, at or before that time on
 * the next day.
 */
export function validateHours(input: unknown): Result<OpeningHours[], FieldIssue[]> {
  const parsed = z.array(OpeningHours).safeParse(input);
  if (!parsed.success) {
    return err(shapeIssues(parsed.error));
  }
  const hours = parsed.data;
  const issues = hours.flatMap((row, index): FieldIssue[] => {
    const opens = parseHHMM(row.opensAt);
    const closes = parseHHMM(row.closesAt);
    const offGrid = (['opensAt', 'closesAt'] as const).filter(
      (field) => parseHHMM(row[field]) % GRID_MINUTES !== 0,
    );
    const inOrder = row.isOvernight ? closes <= opens : closes > opens;
    return [
      ...offGrid.map((field) => ({
        path: `${index}.${field}`,
        code: 'not_on_grid' as const,
        message: 'Use a time on the hour or half hour',
      })),
      ...(inOrder
        ? []
        : [
            {
              path: `${index}.closesAt`,
              code: 'out_of_range' as const,
              message: row.isOvernight
                ? 'An overnight day closes by its opening time the next day'
                : 'Close after opening',
            },
          ]),
    ];
  });
  return resultOf(hours, [
    ...issues,
    ...repeats(hours.map((row) => row.weekday)).map(({ index }) => ({
      path: `${index}.weekday`,
      code: 'duplicate' as const,
      message: 'This day is there twice',
    })),
  ]);
}

/** `set_app_booking_rules` */
export function validateAppBookingRules(
  input: unknown,
): Result<AppBookingRulesInput, FieldIssue[]> {
  const parsed = AppBookingRulesInput.safeParse(input);
  if (!parsed.success) {
    return err(shapeIssues(parsed.error));
  }
  const { noticeMinMinutes, noticeMaxMinutes, noticeStepMinutes } = CAFE_BOOKING_RULES;
  const { graceMinMinutes, graceMaxMinutes } = CAFE_BOOKING_RULES;
  return resultOf(parsed.data, [
    ...stepIssues('noticeMinutes', parsed.data.noticeMinutes, {
      min: noticeMinMinutes,
      max: noticeMaxMinutes,
      step: noticeStepMinutes,
      message: `Use ${noticeMinMinutes} minutes to ${noticeMaxMinutes / MINUTES_PER_HOUR} hours, in steps of ${noticeStepMinutes} minutes`,
    }),
    ...rangeIssues('noShowGraceMinutes', parsed.data.noShowGraceMinutes, {
      min: graceMinMinutes,
      max: graceMaxMinutes,
      whole: true,
      message: `Use a whole number from ${graceMinMinutes} to ${graceMaxMinutes}`,
    }),
  ]);
}

/** `add_cafe_closure`; whether a booking is in the way is for the database to say. */
export function validateClosure(
  input: unknown,
  now: IsoInstant,
): Result<ClosureInput, FieldIssue[]> {
  const parsed = ClosureInput.safeParse(input);
  if (!parsed.success) {
    return err(shapeIssues(parsed.error));
  }
  const closure: ClosureInput = { ...parsed.data, note: blankToNull(parsed.data.note) };
  return resultOf(closure, [
    ...closureTimeIssues(closure, now),
    ...staffTextIssues('note', closure.note, { max: COUNTER_RULES.closureNoteMax }),
  ]);
}

/** `create_counter_block`; which stations are free is for the database to say. */
export function validateCounterBlock(
  input: unknown,
  now: IsoInstant,
): Result<CounterBlockInput, FieldIssue[]> {
  const parsed = CounterBlockInput.safeParse(input);
  if (!parsed.success) {
    return err(shapeIssues(parsed.error));
  }
  const block: CounterBlockInput = { ...parsed.data, note: blankToNull(parsed.data.note) };
  const { blockMinMinutes, blockMaxMinutes, blockStepMinutes, noteMax } = COUNTER_RULES;
  return resultOf(block, [
    ...blockStationIssues(block),
    ...blockStartIssues(block.startsAt, now),
    ...stepIssues('durationMinutes', block.durationMinutes, {
      min: blockMinMinutes,
      max: blockMaxMinutes,
      step: blockStepMinutes,
      message: `Use ${blockMinMinutes} minutes to ${blockMaxMinutes / MINUTES_PER_HOUR} hours, in steps of ${blockStepMinutes} minutes`,
    }),
    ...staffTextIssues('note', block.note, { max: noteMax }),
  ]);
}

/** `cafe_cancel_booking`: the player reads the reason, so only a block can go without one. */
export function validateCafeCancellation(
  input: unknown,
  source: BookingSource,
): Result<CafeCancellationInput, FieldIssue[]> {
  const parsed = CafeCancellationInput.safeParse(input);
  if (!parsed.success) {
    return err(shapeIssues(parsed.error));
  }
  const reason = blankToNull(parsed.data.reason);
  const { reasonMin: min, reasonMax: max } = COUNTER_RULES;
  return resultOf(
    { reason },
    reason === null && source === 'app'
      ? [{ path: 'reason', code: 'missing', message: 'Say why it is cancelled' }]
      : staffTextIssues('reason', reason, { min, max }),
  );
}

/** `add_cafe_image` */
export function validateCafeImage(input: unknown): Result<CafeImageInput, FieldIssue[]> {
  const parsed = CafeImageInput.safeParse(input);
  if (!parsed.success) {
    return err(shapeIssues(parsed.error));
  }
  const alt = parsed.data.alt.trim();
  return resultOf({ alt }, lengthIssues('alt', alt, { max: LISTING_RULES.imageAltMax }));
}

function resultOf<T>(value: T, issues: FieldIssue[]): Result<T, FieldIssue[]> {
  return issues.length > 0 ? err(issues) : ok(value);
}

function shapeIssues(error: z.ZodError): FieldIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    code: 'invalid_shape',
    message: issue.message,
  }));
}

type CafeBasics = Pick<NewCafeInput, 'name' | 'areaId' | 'addressLine' | 'lat' | 'lng'>;

function trimBasics<T extends CafeBasics>(cafe: T): T {
  return { ...cafe, name: cafe.name.trim(), addressLine: cafe.addressLine.trim() };
}

/** What creating and editing a cafe share, as `check_cafe_basics` does in SQL. */
function basicsIssues(cafe: CafeBasics): FieldIssue[] {
  const { cafeNameMin, cafeNameMax, addressMin, addressMax } = LISTING_RULES;
  const { latMin, latMax, lngMin, lngMax } = LISTING_RULES;
  return [
    ...lengthIssues('name', cafe.name, { min: cafeNameMin, max: cafeNameMax }),
    ...(Uuid.safeParse(cafe.areaId).success
      ? []
      : [{ path: 'areaId', code: 'missing' as const, message: 'Choose an area' }]),
    ...lengthIssues('addressLine', cafe.addressLine, { min: addressMin, max: addressMax }),
    ...rangeIssues('lat', cafe.lat, {
      min: latMin,
      max: latMax,
      message: `Use a latitude in India, ${latMin} to ${latMax}`,
    }),
    ...rangeIssues('lng', cafe.lng, {
      min: lngMin,
      max: lngMax,
      message: `Use a longitude in India, ${lngMin} to ${lngMax}`,
    }),
  ];
}

function blankToNull(text: string | null): string | null {
  const trimmed = text?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

/** Characters as Postgres counts them: `'🎮'.length` is 2 here and `char_length` 1 there. */
function characters(text: string): number {
  return [...text].length;
}

/** `min` is left out for an optional text. */
function lengthIssues(
  path: string,
  text: string,
  { min = 0, max }: { min?: number; max: number },
): FieldIssue[] {
  const length = characters(text);
  if (length === 0 && min > 0) {
    return [{ path, code: 'missing', message: 'Fill this in' }];
  }
  if (length < min) {
    return [{ path, code: 'too_short', message: `Use at least ${min} characters` }];
  }
  if (length > max) {
    return [{ path, code: 'too_long', message: `Use at most ${max} characters` }];
  }
  return [];
}

function rangeIssues(
  path: string,
  value: number,
  rule: { min: number; max: number; whole?: boolean; message: string },
): FieldIssue[] {
  if (Number.isNaN(value)) {
    return [{ path, code: 'missing', message: 'Enter a number' }];
  }
  const isWhole = rule.whole !== true || Number.isInteger(value);
  return value >= rule.min && value <= rule.max && isWhole
    ? []
    : [{ path, code: 'out_of_range', message: rule.message }];
}

/** A number of minutes on a grid that starts at zero. */
function stepIssues(
  path: string,
  value: number,
  { step, ...range }: { min: number; max: number; step: number; message: string },
): FieldIssue[] {
  const issues = rangeIssues(path, value, range);
  return issues.length === 0 && value % step !== 0
    ? [{ path, code: 'not_on_grid', message: range.message }]
    : issues;
}

/** Text a cafe writes about a booking, where a player's number must never end up (ADR 0017). */
function staffTextIssues(
  path: string,
  text: string | null,
  length: { min?: number; max: number },
): FieldIssue[] {
  if (text === null) {
    return [];
  }
  return [
    ...lengthIssues(path, text, length),
    ...(containsPhoneNumber(text)
      ? [
          {
            path,
            code: 'contains_phone_number' as const,
            message: 'Leave out phone numbers',
          },
        ]
      : []),
  ];
}

function closureTimeIssues({ startsAt, endsAt }: ClosureInput, now: IsoInstant): FieldIssue[] {
  const notChosen = Object.entries({ startsAt, endsAt }).flatMap(([path, at]): FieldIssue[] =>
    at === '' ? [{ path, code: 'missing', message: 'Choose a day and time' }] : [],
  );
  if (notChosen.length > 0) {
    return notChosen;
  }
  const { closureMaxDays } = COUNTER_RULES;
  if (Date.parse(endsAt) <= Date.parse(startsAt)) {
    return [{ path: 'endsAt', code: 'out_of_range', message: 'End after it starts' }];
  }
  if (Date.parse(endsAt) <= Date.parse(now)) {
    return [{ path: 'endsAt', code: 'in_the_past', message: 'This is already over' }];
  }
  const latestEnd = addMinutes(startsAt, closureMaxDays * MINUTES_PER_DAY);
  return Date.parse(endsAt) > Date.parse(latestEnd)
    ? [
        {
          path: 'endsAt',
          code: 'out_of_range',
          message: `Close for at most ${closureMaxDays} days at a time`,
        },
      ]
    : [];
}

function blockStationIssues({ stationIds, seatCount }: CounterBlockInput): FieldIssue[] {
  const max = COUNTER_RULES.blockMaxSeats;
  if ((stationIds === null) === (seatCount === null)) {
    const message = 'Choose the stations, or how many';
    return [{ path: 'stationIds', code: 'missing', message }];
  }
  if (stationIds === null) {
    return rangeIssues('seatCount', seatCount ?? NaN, {
      min: 1,
      max,
      whole: true,
      message: `Use a whole number from 1 to ${max}`,
    });
  }
  if (stationIds.length === 0) {
    return [{ path: 'stationIds', code: 'missing', message: 'Choose at least one station' }];
  }
  if (stationIds.length > max) {
    const message = `Choose at most ${max} stations`;
    return [{ path: 'stationIds', code: 'too_long', message }];
  }
  return repeats(stationIds).map(({ index }) => ({
    path: `stationIds.${index}`,
    code: 'duplicate',
    message: 'This station is there twice',
  }));
}

function blockStartIssues(startsAt: IsoInstant | null, now: IsoInstant): FieldIssue[] {
  if (startsAt === null) {
    return [];
  }
  if (startsAt === '') {
    return [{ path: 'startsAt', code: 'missing', message: 'Choose a day and time' }];
  }
  const { blockBackdateMinutes, blockMaxLeadDays } = COUNTER_RULES;
  const start = Date.parse(startsAt);
  if (start < Date.parse(addMinutes(now, -blockBackdateMinutes))) {
    return [{ path: 'startsAt', code: 'in_the_past', message: 'This time has passed' }];
  }
  return start > Date.parse(addMinutes(now, blockMaxLeadDays * MINUTES_PER_DAY))
    ? [
        {
          path: 'startsAt',
          code: 'too_far_ahead',
          message: `Start within ${blockMaxLeadDays} days`,
        },
      ]
    : [];
}

function rateIssues(path: string, paise: number): FieldIssue[] {
  const { hourlyRateMinPaise, hourlyRateMaxPaise } = LISTING_RULES;
  return rangeIssues(path, paise, {
    min: hourlyRateMinPaise,
    max: hourlyRateMaxPaise,
    whole: true,
    message: `Use ${formatPaise(hourlyRateMinPaise)} to ${formatPaise(hourlyRateMaxPaise)} an hour`,
  });
}

/** Rates for more players: on a kind they share, for at most four, and never less than for fewer. */
function groupRateIssues({ kind, hourlyRatePaise, groupRatesPaise }: TierInput): FieldIssue[] {
  if (groupRatesPaise.length > 0 && !takesGroupRates(kind)) {
    const message = 'Only consoles are priced by the number of players';
    return [{ path: 'groupRatesPaise', code: 'invalid_format', message }];
  }
  if (groupRatesPaise.length > LISTING_RULES.groupRatesMax) {
    const message = `Price at most ${LISTING_RULES.groupRatesMax + 1} players`;
    return [{ path: 'groupRatesPaise', code: 'too_long', message }];
  }
  const rates = [hourlyRatePaise, ...groupRatesPaise];
  return groupRatesPaise.flatMap((paise, index): FieldIssue[] => {
    const path = `groupRatesPaise.${index}`;
    const issues = rateIssues(path, paise);
    // A comparison with a price left empty is false, and that price has its own issue.
    return issues.length === 0 && paise < (rates[index] ?? NaN)
      ? [{ path, code: 'out_of_range', message: 'Not less than the price for fewer players' }]
      : issues;
  });
}

function slugIssues(path: string, slug: string): FieldIssue[] {
  if (slug === '') {
    return [{ path, code: 'missing', message: 'Fill this in' }];
  }
  return Slug.safeParse(slug).success
    ? []
    : [
        {
          path,
          code: 'invalid_format',
          message: 'Use 2 to 64 small letters, digits and single hyphens',
        },
      ];
}

function amenityIssues(amenities: string[]): FieldIssue[] {
  const tooMany: FieldIssue[] =
    amenities.length > LISTING_RULES.amenitiesMax
      ? [
          {
            path: 'amenities',
            code: 'too_long',
            message: `Choose at most ${LISTING_RULES.amenitiesMax}`,
          },
        ]
      : [];
  return [
    ...tooMany,
    ...amenities.flatMap((amenity, index) => slugIssues(`amenities.${index}`, amenity)),
    ...repeats(amenities).map(({ index }) => ({
      path: `amenities.${index}`,
      code: 'duplicate' as const,
      message: 'This is there twice',
    })),
  ];
}

function whatsappIssues(whatsapp: string | null): FieldIssue[] {
  return whatsapp === null || E164.test(whatsapp)
    ? []
    : [
        {
          path: 'whatsapp',
          code: 'invalid_format',
          message: 'Enter the number with its country code, such as +91',
        },
      ];
}

function mapsUrlIssues(mapsUrl: string | null): FieldIssue[] {
  if (mapsUrl === null) {
    return [];
  }
  if (!LISTING_RULES.mapsUrlPrefixes.some((prefix) => mapsUrl.startsWith(prefix))) {
    return [{ path: 'mapsUrl', code: 'invalid_format', message: 'Use a Google Maps link' }];
  }
  return lengthIssues('mapsUrl', mapsUrl, { max: LISTING_RULES.mapsUrlMax });
}

function specIssues(specs: Record<string, string>): FieldIssue[] {
  const entries = Object.entries(specs);
  const tooMany: FieldIssue[] =
    entries.length > LISTING_RULES.specsMaxKeys
      ? [
          {
            path: 'specs',
            code: 'too_long',
            message: `Use at most ${LISTING_RULES.specsMaxKeys} specs`,
          },
        ]
      : [];
  return [
    ...tooMany,
    ...entries.flatMap(([key, value]): FieldIssue[] => {
      const path = `specs.${key}`;
      return SPEC_KEY.test(key)
        ? lengthIssues(path, value, { min: 1, max: LISTING_RULES.specValueMax })
        : [
            {
              path,
              code: 'invalid_format',
              message: 'Name it with small letters, digits and underscores, starting with a letter',
            },
          ];
    }),
  ];
}

function labelIssues(path: string, label: string): FieldIssue[] {
  if (label !== '' && !STATION_LABEL.test(label)) {
    return [
      {
        path,
        code: 'invalid_format',
        message: 'Use letters, digits, spaces, dots, hyphens and underscores',
      },
    ];
  }
  return lengthIssues(path, label, { min: 1, max: LISTING_RULES.stationLabelMax });
}

/** Every value that already came earlier in the list. */
function repeats<T>(values: readonly T[]): { index: number; value: T }[] {
  return values.flatMap((value, index) =>
    values.indexOf(value) < index ? [{ index, value }] : [],
  );
}
