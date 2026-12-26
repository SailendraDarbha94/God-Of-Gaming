# 02. Domain model (`@gog/domain`)

`@gog/domain` is pure TypeScript: Zod schemas, inferred types, constants and functions with no I/O, no React, no Supabase, no date library. Everything here is unit-tested with Vitest. Field names are camelCase here and snake_case in Postgres; `@gog/data` maps between them.

## Scalars

| Name         | Zod                                                             | Notes                                                                                                                                                                                                |
| ------------ | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Uuid`       | `z.uuid()`                                                      | Zod 4 form; `z.string().uuid()` is deprecated in Zod 4 and accepts the same values                                                                                                                   |
| `Slug`       | `z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).min(2).max(64)` |                                                                                                                                                                                                      |
| `IsoInstant` | `z.iso.datetime({ offset: true })`                              | UTC or offset accepted; our code produces the shortest lossless UTC `Z` form (`2026-11-20T16:30:00Z`, milliseconds only when non-zero), and `@gog/data` mappers normalise PostgREST's `+00:00` to it |
| `LocalDate`  | `z.iso.date()`                                                  | A calendar day in IST; unlike a `YYYY-MM-DD` regex it rejects impossible dates such as `2026-02-30`                                                                                                  |
| `HHMM`       | `z.string().regex(/^([01]\d\|2[0-3]):[0-5]\d$/)`                | Local wall-clock time                                                                                                                                                                                |
| `Paise`      | `z.number().int().nonnegative()`                                | ADR 0009                                                                                                                                                                                             |
| `Minutes`    | `z.number().int()`                                              |                                                                                                                                                                                                      |
| `Weekday`    | `z.number().int().min(0).max(6)`                                | 0 = Sunday, as in `Date#getDay()` and Postgres `extract(dow)`                                                                                                                                        |

## Enums

```ts
StationKind = 'pc' | 'ps5' | 'xbox' | 'switch' | 'vr' | 'sim_racing' | 'other';
CafeStatus = 'draft' | 'live' | 'paused';
BookingStatus = 'held' | 'confirmed' | 'cancelled' | 'expired' | 'completed' | 'no_show';
BookingSource = 'app' | 'counter';
BlockKind = 'walk_in' | 'phone' | 'other_app' | 'maintenance' | 'event' | 'other'; // mirrors booking_block_kind
CafeMemberRole = 'owner' | 'staff'; // mirrors cafe_member_role
PartnerRole = 'owner' | 'staff' | 'operator'; // what cafe_role() returns
```

Export both the Zod enum and a `STATION_KIND_LABELS: Record<StationKind, string>` ("PC", "PlayStation 5", "Xbox", "Nintendo Switch", "VR", "Sim racing", "Other"). `BLOCK_KIND_LABELS` does the same for the kinds of counter block ("Walk-in", "Phone or WhatsApp", "Another app", "Maintenance", "Private event", "Other").

Amenities stay free text (`Cafe.amenities: string[]`, `text[]` in SQL, edited in the dashboard), so their labels are a lookup, not an enum: `AMENITY_LABELS: Readonly<Record<string, string>>` holds the nine spec 08 slugs with one copy for both apps (`ac` "Air conditioning", `parking` "Parking", `food` "Food", `cafe` "Cafe", `private-room` "Private room", `streaming-setup` "Streaming setup", `tournament-ready` "Tournament ready", `wheelchair-access` "Wheelchair access", `late-night` "Open late"), and `amenityLabel(slug)` returns the known label or the dehyphenated, capitalised slug (`rooftop-seating` → "Rooftop seating").

## Entities

```ts
City          { id: Uuid; slug: Slug; name: string; state: string; isLive: boolean }
Area          { id: Uuid; citySlug: Slug; slug: Slug; name: string; lat: number; lng: number }
OpeningHours  { weekday: Weekday; opensAt: HHMM; closesAt: HHMM; isOvernight: boolean }
StationTier   { id: Uuid; cafeId: Uuid; kind: StationKind; name: string; description: string | null;
                hourlyRatePaise: Paise; groupRatesPaise: Paise[]; stationCount: number; bookableStationCount: number;
                specs: Record<string, string>; sortOrder: number }
Game          { id: Uuid; slug: Slug; name: string; kinds: StationKind[] }
CafeImage     { id: Uuid; url: string; alt: string; sortOrder: number }
CafeRef       { id: Uuid; slug: Slug; name: string }
PlaceRef      { slug: Slug; name: string }
CafeCard      { id: Uuid; slug: Slug; name: string; city: PlaceRef; area: PlaceRef; coverImageUrl: string | null;
                kinds: StationKind[]; fromHourlyRatePaise: Paise | null; stationCount: number }
Cafe          { id: Uuid; slug: Slug; name: string; status: CafeStatus; city: PlaceRef; area: PlaceRef;
                addressLine: string; lat: number; lng: number; description: string; amenities: string[];
                whatsapp: string | null; mapsUrl: string | null; appBookingsEnabled: boolean; appNoticeMinutes: number;
                noShowGraceMinutes: number; images: CafeImage[]; hours: OpeningHours[]; tiers: StationTier[];
                games: Game[] }
Promotion     { id: Uuid; slug: Slug; title: string; summary: string; body: string; imageUrl: string | null;
                cafe: CafeRef | null; citySlug: Slug | null; startsAt: IsoInstant; endsAt: IsoInstant | null;
                ctaLabel: string | null; ctaUrl: string | null; isFeatured: boolean }
Profile       { id: Uuid; displayName: string | null; phone: string | null; homeCitySlug: Slug | null }
AvailabilitySlot    { startsAt: IsoInstant; freeSeats: number }
AvailabilityRequest { tierId: Uuid; day: LocalDate; durationMinutes: Minutes; stepMinutes?: Minutes }  // step defaults to 30
BookingRequest      { cafeId: Uuid; tierId: Uuid; startsAt: IsoInstant; durationMinutes: Minutes; seatCount: number;
                      playerCount: number | null }
BookingSeat   { stationId: Uuid; stationLabel: string; releasedAt: IsoInstant | null }
Booking       { id: Uuid; cafe: CafeRef; tier: { id: Uuid; name: string; kind: StationKind }; status: BookingStatus;
                startsAt: IsoInstant; endsAt: IsoInstant; seatCount: number; playerCount: number | null;
                hourlyRatePaise: Paise; groupRatesPaise: Paise[]; totalPaise: Paise; lockFeePaise: Paise;
                holdExpiresAt: IsoInstant | null; source: BookingSource; seats: BookingSeat[]; createdAt: IsoInstant;
                cafeCancelReason: string | null }
```

`cafeCancelReason` is what the cafe's staff wrote when they cancelled the booking, for the player to read; it is null for every other booking, one the player cancelled included.

`Cafe.bookable` is a derived helper, not a field: `isBookable(cafe) = cafe.status === 'live' && cafe.appBookingsEnabled && cafe.tiers.some(t => t.bookableStationCount > 0)`. A live cafe with app bookings off is listed only (ADR 0016). `stationCount` is the stations in service; `bookableStationCount` those of them the cafe pledges to the app, the most a booking can get. `appNoticeMinutes` and `noShowGraceMinutes` are parsed within `CAFE_BOOKING_RULES`. `mapsUrlFor(cafe)` is the other derived helper: `cafe.mapsUrl` or, when null, `https://maps.google.com/?q=<lat>,<lng>`, so both apps build the map link the same way.

Counts are integers in the schemas: `seatCount`, `stationCount`, `bookableStationCount`, `freeSeats` and `sortOrder` are `z.number().int()` (the counts also `.nonnegative()`), so `seatCount: 2.5` fails parsing instead of slipping through the `1 ≤ seats ≤ 10` rule.

`Booking.cafe`, `Booking.tier` and `BookingSeat.stationLabel` are the names at hold time (copied into `bookings` and `booking_seats`, see `03-database.md`), not live catalog values; `Booking.hourlyRatePaise` and `groupRatesPaise` are the rates copied at hold time, so the hold screen can say what the total is made of without re-reading the tier.

`groupRatesPaise` holds the prices of one station for an hour with 2, 3 and 4 players on it, in that order, and `hourlyRatePaise` is then the price for one (ADR 0019). It is empty where the price does not depend on the players, which is always so on `pc`, `vr` and `sim_racing`. `playerCount` is how many play in all, over `seatCount` stations; it is null exactly when `groupRatesPaise` is empty.

`Profile.phone` is digits without `+` (`919999900001`), exactly as GoTrue stores `auth.users.phone`; the sign-in screen sends `+91…` and `+` is rendered only at the display edge.

### Partner entities

What a cafe's own people see (iteration 2, `partner.ts`). They come from the partner functions of `03-database.md`, never from the public catalog, and none of them carries anything about a player (ADR 0017).

```ts
Station            { id: Uuid; tierId: Uuid; label: string; isActive: boolean; isAppBookable: boolean }
PartnerTier        { id: Uuid; kind: StationKind; name: string; description: string | null; hourlyRatePaise: Paise;
                     groupRatesPaise: Paise[]; specs: Record<string, string>; sortOrder: number; stations: Station[] }
CafeClosure        { id: Uuid; startsAt: IsoInstant; endsAt: IsoInstant; note: string | null }
TermsAcceptance    { version: string; acceptedAt: IsoInstant }
PartnerArea        { id: Uuid; slug: Slug; name: string; citySlug: Slug; cityName: string; cityIsLive: boolean }
PartnerCafe        { id: Uuid; slug: Slug; name: string; status: CafeStatus; firstPublishedAt: IsoInstant | null;
                     role: PartnerRole; area: PartnerArea; addressLine: string; lat: number; lng: number;
                     description: string; amenities: string[]; whatsapp: string | null; mapsUrl: string | null;
                     appBookingsEnabled: boolean; appBookingsApprovedAt: IsoInstant | null;
                     suspendedAt: IsoInstant | null; counterTestedAt: IsoInstant | null;
                     appNoticeMinutes: number; noShowGraceMinutes: number;
                     images: CafeImage[]; hours: OpeningHours[]; tiers: PartnerTier[]; gameIds: Uuid[];
                     closures: CafeClosure[]; terms: TermsAcceptance | null }
PartnerCafeSummary { id: Uuid; slug: Slug; name: string; status: CafeStatus; areaName: string; role: PartnerRole;
                     appBookingsEnabled: boolean; unacknowledgedCount: number }
CafeMember         { userId: Uuid; role: CafeMemberRole; displayName: string | null; phoneLast4: string;
                     joinedAt: IsoInstant; isSelf: boolean }
CafeInvite         { id: Uuid; phone: string; role: CafeMemberRole; invitedAt: IsoInstant; expiresAt: IsoInstant }
PartnerBookingSeat { stationId: Uuid; stationLabel: string; startsAt: IsoInstant; endsAt: IsoInstant;
                     releasedAt: IsoInstant | null }
PartnerBooking     { id: Uuid; code: string; cafe: { id: Uuid; name: string };
                     tier: { id: Uuid; name: string; kind: StationKind }; source: BookingSource;
                     blockKind: BlockKind | null; note: string | null; status: BookingStatus;
                     startsAt: IsoInstant; endsAt: IsoInstant; seatCount: number; playerCount: number | null;
                     hourlyRatePaise: Paise; totalPaise: Paise; holdExpiresAt: IsoInstant | null; createdAt: IsoInstant;
                     acknowledgedAt: IsoInstant | null; checkedInAt: IsoInstant | null; closedAt: IsoInstant | null;
                     cancelReason: string | null; noShowGraceMinutes: number | null /* the booking's copy */;
                     seats: PartnerBookingSeat[] }
```

A `PartnerTier` lists every station, inactive and unpledged ones included; the public `StationTier` only counts active ones. `CafeInvite.phone` is stored digits, like `Profile.phone`. `PartnerBooking` is an app booking or a counter block, `code` is `bookingCode(id)`, and nothing in it says who the player is (ADR 0017); a block has no price and no number of players.

What they send (`partner-inputs.ts`):

```ts
NewCafeInput       { slug: string; name: string; areaId: string; addressLine: string; lat: number; lng: number }
CafeDetailsInput   { name: string; areaId: string; addressLine: string; lat: number; lng: number; description: string;
                     amenities: string[]; whatsapp: string | null /* E.164 */; mapsUrl: string | null }
TierInput          { id: Uuid | null /* null for a new tier */; kind: StationKind; name: string;
                     description: string | null; hourlyRatePaise: number; groupRatesPaise: number[] /* [] for one price a station */;
                     specs: Record<string, string>; sortOrder: number }
StationInput       { label: string; isAppBookable: boolean }
InviteInput        { cafeId: Uuid; phone: string /* E.164 */; role: CafeMemberRole }
AppBookingRulesInput { noticeMinutes: number; noShowGraceMinutes: number }
ClosureInput       { cafeId: Uuid; startsAt: IsoInstant | ''; endsAt: IsoInstant | ''; note: string | null }
CounterBlockInput  { cafeId: Uuid; tierId: Uuid; stationIds: Uuid[] | null; seatCount: number | null /* one of the two */;
                     startsAt: IsoInstant | '' | null /* null for now */; durationMinutes: number; kind: BlockKind;
                     note: string | null }
CafeCancellationInput { reason: string | null }
```

The schemas hold only the shape, so that a form with an empty area or a malformed slug hears about it together with its other mistakes; the rules are in the validators below. An empty text for a time is one nobody has chosen yet.

## Booking errors

```ts
BookingErrorCode =
  'auth_required' |
  'invalid_request' |
  'outside_hours' |
  'not_enough_seats' |
  'seat_conflict' |
  'cafe_not_bookable' |
  'not_found' |
  'invalid_state' |
  'limit_reached' |
  'no_rate_for_players' |
  'unknown';
class BookingError extends Error {
  code: BookingErrorCode;
  retryable: boolean; /* true only for seat_conflict */
}
```

The SQLSTATE mapping (`GG001` → `auth_required`, …) is in `03-database.md` and implemented in `@gog/data`, not here. The constructor is `new BookingError(code, message?, options?: ErrorOptions)`: a short developer-facing message per code is the default, `name` is `'BookingError'` and `retryable` is derived from the code.

`PartnerError` (`partner-errors.ts`) is its twin for the partner functions, with the codes `'auth_required' | 'not_found' | 'forbidden' | 'invalid_input' | 'conflict' | 'last_owner' | 'not_ready' | 'invalid_state' | 'not_enough_seats' | 'seat_conflict' | 'unknown'`.

## Constants

```ts
DEFAULT_CITY_SLUG = 'bengaluru';
IST_OFFSET_MINUTES = 330;
BOOKING_RULES = {
  minMinutes: 30,
  maxMinutes: 360,
  stepMinutes: 30,
  minSeats: 1,
  maxSeats: 10,
  minLeadMinutes: 5,
  maxLeadDays: 30,
  holdMinutes: 10,
  maxLiveHolds: 3,
  maxUpcomingBookings: 10,
};
LISTING_RULES = {
  cafeNameMin: 2,
  cafeNameMax: 80,
  addressMin: 3,
  addressMax: 200,
  descriptionMax: 1200,
  amenitiesMax: 12,
  mapsUrlMax: 500,
  mapsUrlPrefixes: [
    'https://maps.app.goo.gl/',
    'https://goo.gl/maps/',
    'https://maps.google.com/',
    'https://www.google.com/maps',
    'https://google.com/maps',
  ],
  latMin: 6,
  latMax: 37.5,
  lngMin: 68,
  lngMax: 97.5,
  tierNameMin: 2,
  tierNameMax: 40,
  tierDescriptionMax: 300,
  tierSortOrderMax: 99,
  hourlyRateMinPaise: 1000,
  hourlyRateMaxPaise: 500000,
  groupRatesMax: 3,
  groupRateKinds: ['ps5', 'xbox', 'switch', 'other'],
  specsMaxKeys: 12,
  specValueMax: 60,
  stationLabelMax: 16,
  stationsPerCall: 50,
  gamesMax: 60,
  imagesMax: 12,
  imageAltMax: 140,
  imageMaxBytes: 5242880, // 5 MiB, as the next line a limit of the cafe-images bucket
  imageTypes: ['image/jpeg', 'image/png', 'image/webp'],
};
CAFE_BOOKING_RULES = {
  noticeMinMinutes: 30,
  noticeMaxMinutes: 1440,
  noticeStepMinutes: 30,
  noticeDefaultMinutes: 180,
  graceMinMinutes: 5,
  graceMaxMinutes: 60,
  graceDefaultMinutes: 15,
};
COUNTER_RULES = {
  blockMinMinutes: 15,
  blockMaxMinutes: 720,
  blockStepMinutes: 15,
  blockMaxSeats: 50,
  blockMaxLeadDays: 30,
  blockBackdateMinutes: 5,
  extendMinMinutes: 15,
  extendMaxMinutes: 240,
  extendAfterEndMinutes: 30,
  checkInEarlyMinutes: 30,
  resolveWithinHours: 24,
  noteMax: 200,
  reasonMin: 3,
  reasonMax: 200,
  closureNoteMax: 120,
  closureMaxDays: 14,
  boardMaxDays: 8,
  acknowledgeMaxIds: 100,
};
OPERATOR_RULES = {
  bookerPhoneWindowHours: 24,
  unacknowledgedDefaultMinutes: 10,
  cafeCancellationsDefaultHours: 24,
};
INVITE_RULES = { expiryDays: 14 };
PARTNER_TERMS_VERSION = '2026-11-17-draft';
```

`BOOKING_RULES` are enforced in `create_booking` in SQL, and the others by the partner functions and the tables' checks. A pgTAP test and a Vitest test both pin each number, so changing one without the other fails CI. `PARTNER_TERMS_VERSION` names the draft terms an owner accepts; counsel's text gets a new version. `maxLiveHolds` and `maxUpcomingBookings` are the per-account caps (`GG009`, `limit_reached`): one signed-in account may have at most three live holds (`held` with a future `holdExpiresAt`) and at most ten upcoming bookings (confirmed, or live held, with `startsAt` in the future) at once, so no single phone number can hoard a cafe's seats. The numbers are a founder call and bound hoarding only; the Seat Lock fee (spec 01, deferred) remains the real deterrent.

## Pure functions

Time (India only, ADR 0009):

- `istToInstant(day: LocalDate, minutesFromMidnight: number): IsoInstant` — minutes may exceed 1440 (next day).
- `instantToIst(instant: IsoInstant): { day: LocalDate; minutesFromMidnight: number; weekday: Weekday }`
- `parseHHMM(value: HHMM): number` and `formatHHMM(minutes: number): HHMM`
- `addMinutes(instant, minutes): IsoInstant`
- `minutesBetween(a: IsoInstant, b: IsoInstant): Minutes` — whole minutes elapsed, truncated towards zero; `instantToIst(...).minutesFromMidnight` likewise drops seconds.
- `weekdayOf(day: LocalDate): Weekday` and `addDays(day: LocalDate, n: number): LocalDate` — no date library: `Date.UTC`.
- `formatIstTime(instant, { style: 'short' }): string` — "7:30 pm" (the options argument is optional and `short` is the only style); `formatIstDate(instant): string` — "Sat, 21 Nov".
- `formatDuration(minutes): string` — "30 min", "1 h", "1 h 30 min". Both apps show lengths with it.
- `formatWeekday(weekday): string` — "Sat"; `formatWallClockTime(minutesFromMidnight): string` — "7:30 pm". Shared by `formatIstTime` and `groupHoursForDisplay`, and exported for the app's day picker.

Opening hours (`openingWindowFor`, `slotStarts` and `AvailabilityRequest.day` take the opening day: slots after midnight belong to the day the cafe opened, so a Saturday 00:30 IST session inside a Friday 22:00–02:00 window is requested with the Friday date, matching `cafe_open_window(p_day)` in SQL):

- `openingWindowFor(hours: OpeningHours[], day: LocalDate): { opensAt: IsoInstant; closesAt: IsoInstant } | null` — null when closed that weekday; overnight closes on the next day.
- `isOpenDuring(hours, startsAt, endsAt): boolean` — true if the range sits inside the window of `day(startsAt)` or inside the overnight window of the previous day; false for an empty or reversed range (SQL's empty-range `<@` would be true, but `create_booking` validates the duration first, so the case never reaches it).
- `slotStarts(hours, day, { durationMinutes, stepMinutes = 30 }): IsoInstant[]` — every start from opening, stepping, such that `start + duration <= closesAt`; `[]` when closed, when the duration exceeds the window, or for a non-positive duration or step (loop guard).
- `groupHoursForDisplay(hours): Array<{ days: string; hours: string }>` — consecutive weekdays with identical hours grouped, running Sunday → Saturday (the `Weekday` order) without wrapping Saturday into Sunday. With the sample hours this gives `{ days: 'Sun – Thu', hours: '10:00 am – 11:00 pm' }` and `{ days: 'Fri – Sat', hours: '10:00 am – 2:00 am (next day)' }`; a cafe closed on Sunday lists `{ days: 'Sun', hours: 'Closed' }` first and then `Mon – Thu`. A single day is `'Wed'`; ranges use an en dash with spaces.

Booking rules:

- `validateBookingRequest(req: unknown, now: IsoInstant, options?: { minLeadMinutes?: Minutes }): Result<BookingRequest, ValidationIssue[]>` — `minLeadMinutes` is `effectiveLeadMinutes(cafe)` where the cafe is known, and otherwise the global minimum. It parses with Zod, then checks: duration within rules and a multiple of step; seat count within rules; start is a multiple of 30 minutes in IST; start ≥ now + minLeadMinutes; start ≤ now + maxLeadDays. `ValidationIssue = { path: string; code: ValidationIssueCode; message: string }` with `ValidationIssueCode = 'invalid_shape' | 'duration_out_of_range' | 'duration_not_multiple_of_step' | 'seat_count_out_of_range' | 'start_not_aligned' | 'start_too_soon' | 'start_too_far'`; a shape failure is returned alone, otherwise every failed rule is reported at once, so the apps map issues to copy by `code`, never by message.
- `effectiveLeadMinutes(cafe): Minutes` — the notice a start at this cafe needs: `max(BOOKING_RULES.minLeadMinutes, cafe.appNoticeMinutes)`, as in `create_booking`.
- `quote({ hourlyRatePaise, groupRatesPaise, durationMinutes, seatCount, playerCount }): { totalPaise: Paise }` — the sum over the stations of `Math.round(rate × minutes / 60)`, with each station's rate as under Pricing. It throws for a squad the tier has no rate for. `Math.round` rounds halves up, which equals SQL `round(numeric)` (ties away from zero) for non-negative values; the test pins odd-paise rates: 8025 paise, 30 min, 1 seat → 4013; 8025, 90 min, 3 seats → 36114 (12037.5 → 12038 × 3); 7001 for one player and 9001 for two, 30 min, 3 players on 2 stations → 8002 (4500.5 → 4501, and 3500.5 → 3501).
- `holdExpiresAt(now: IsoInstant, minutes = BOOKING_RULES.holdMinutes): IsoInstant`
- `hasLapsed(booking, now): boolean` — a hold whose timer has run out, which the database still calls `held` until something sweeps it; `effectiveStatus(booking, now): BookingStatus` reads it as `expired`. For display: whether a hold can still be confirmed is the server's verdict.
- `bookingCode(id: Uuid): string` — the last six hexadecimal characters of the id, in capitals (`…-0000009000a1` → `9000A1`): what the player shows at the desk and staff search for. The last six, because sample ids share a prefix. Not unique across all bookings, though hardly ever repeated within one cafe's week, so a search shows every match.
- `canTransition(from: BookingStatus, to: BookingStatus): boolean` — held → confirmed | cancelled | expired; confirmed → cancelled | completed | no_show; everything else false.

Pricing (ADR 0019; `StationRates` is `{ hourlyRatePaise, groupRatesPaise }`, `Squad` is `{ seatCount, playerCount }`):

- `takesGroupRates(kind): boolean` — whether players share a station of this kind (`LISTING_RULES.groupRateKinds`).
- `maxPlayersPerStation(rates): number | null` — one more than there are group rates; null without any.
- `splitPlayers(playerCount, stationCount): number[]` — players on each station, as evenly as they go and the fuller ones first: 5 on 2 is `[3, 2]`.
- `hasRateFor(rates, squad): boolean` — what `create_booking` checks before it answers `GG015`: with group rates, at least one player a station and no more than each has a rate for; without them, `playerCount` null.
- `stationRatePaise(rates, players): Paise` — what a station with so many players costs an hour. It throws where there is no such rate.
- `formatTierRate(rates): string` — `₹80/hr`, or `from ₹150/hr` with group rates; `formatRateCard(rates): string | null` — `Per hour: 1 player ₹150, 2 players ₹270`, with no line break inside a pair, or null; `formatSquad(squad): string` — `2 seats`, or `4 players on 1 station`.

Listing rules (iteration 2):

- `validateNewCafe`, `validateCafeDetails`, `validateTier`, `validateStation`, `validateStationLabels` (the labels of `add_stations`), `validateInvite`, `validateHours` and `validateAppBookingRules`, each `(input: unknown): Result<X, FieldIssue[]>` — what the partner functions refuse with `GG011`, caught before the call. `FieldIssue = { path: string; code: FieldIssueCode; message: string }` with `FieldIssueCode = 'invalid_shape' | 'missing' | 'too_short' | 'too_long' | 'out_of_range' | 'invalid_format' | 'duplicate' | 'not_on_grid' | 'contains_phone_number' | 'in_the_past' | 'too_far_ahead'`. As above, a shape failure is returned alone and otherwise every failed rule at once; here `message` is fit to show beside the field. The value is what will be stored: text without the spaces around it, and null for an optional field left blank. A number may be `NaN`, a field left empty, which is `missing`. Lengths count characters as Postgres does, so an emoji is one.
- `publishChecklist(cafe): PublishRequirement[]` — what still keeps the cafe from being listed, by the names `GG014` uses and in its order: `'owner_terms' | 'hours' | 'stations' | 'live_city' | 'not_suspended'`; empty when it is ready.
- `appBookingsChecklist(cafe): AppBookingsRequirement[]` — what keeps the caller from switching app bookings on, by the names `set_app_bookings` uses: `'listed' | 'pledged_station' | 'not_suspended' | 'approved'`. `approved` is never missing for an operator. `approvalChecklist(cafe): ApprovalRequirement[]` — `'counter_test'` until an app booking was completed there after a check-in.
- `previewCafe(cafe: PartnerCafe, games: Game[]): Cafe` — the cafe as the website and the player app would show it once listed; game ids missing from `games` are dropped.

Counter (iteration 2):

- `openingDayOf(hours: OpeningHours[], instant: IsoInstant): LocalDate` — the day the cafe opened for that instant: the previous one while its overnight window is still open.
- `boardRange(hours: OpeningHours[], now: IsoInstant): { from: IsoInstant; to: IsoInstant }` — from the opening of the opening day of `now` (IST midnight on a day the cafe is closed) to eight days later, the most `partner_bookings` accepts: today and the next seven.
- `isUnacknowledged(booking, now): boolean` — a confirmed app booking that nobody at the cafe has marked as seen and that has not ended, the condition of `unacknowledged_count` and of the operator's list.
- `counterActions(booking, now, cafe: Pick<PartnerCafe, 'noShowGraceMinutes'>): CounterAction[]` — what the counter can do with a booking or block, in the board's order: `'acknowledge' | 'check_in' | 'no_show' | 'extend' | 'add_time' | 'move' | 'complete' | 'cancel'`. A squad can be checked in from 30 minutes before the start, and marked a no-show once the grace period the booking was made with is over (the cafe's, where it has none), both until 24 hours after the end. A block can be extended until 30 minutes after its end, and ended only while it runs, because one still to come is cancelled instead. `add_time`, a new block that starts when an app booking ends, is for a squad that was checked in, until 5 minutes after the end. Whatever is confirmed and not over can move. A checked-in booking can be completed; any other is cancelled until it is over.
- `validateCounterBlock(input, now)` and `validateClosure(input, now)`, as the validators above; which stations are free, and which bookings are in the way, is for the database to say. `validateCafeCancellation(input, source)` — an app booking needs a reason, a block may have one.
- `validateCafeImage(input)` — what goes with a photo: what it shows (`alt`), trimmed, which may be empty. The file travels beside it.

Money and text:

- `formatPaise(paise: Paise, opts?: { alwaysShowPaise?: boolean }): string` — `₹120`, `₹62.50`, `₹1,250` with `en-IN` grouping: the rupee integer goes through `Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })` and the paise are appended exactly (no floating-point division).
- `formatHourlyRate(paise: Paise): string` — `₹120/hr`, one price per hour; what a tier shows is `formatTierRate`.
- `formatCount(count: number, noun: string, plural?: string): string` — `1 seat`, `12 stations`, `6 cafes`; the plural defaults to `noun + 's'`.
- `INDIA_DIAL_CODE` (`+91`), `normaliseIndianMobileInput(text): string` — what was typed, pasted or autofilled as the ten local digits; `toIndianMobileE164(input): string | null` — the `+91…` form sign-in sends, or null for anything that is not an Indian mobile number. Both apps' sign-in uses them.
- `phoneDigits(e164): string` — E.164 to stored digits; `formatPhoneDigits(digits): string` — `919876543210` as `+91 98765 43210`, any other number with only its `+`. `whatsappUrl(e164): string` — `https://wa.me/919876543210`, a chat with that number.
- `containsPhoneNumber(text): boolean` — seven or more digits in a row once spaces, dots, brackets, plus signs and hyphens are removed; mirrors SQL `has_phone_number`, and pgTAP 007 uses the same strings.
- `slugify(input: string): Slug` — NFKD with combining marks removed, apostrophes dropped (`Rohan's` → `rohans`), everything else non-alphanumeric collapsed to single dashes, cut to 64 characters without a trailing dash. It never throws (an input with no letters yields `''`), so untrusted input is validated with the `Slug` schema afterwards.
- `Result<T, E> = { ok: true; value: T } | { ok: false; error: E }` with `ok()` and `err()` helpers.

## Invariants (tested)

1. A booking's `endsAt` is `startsAt + durationMinutes` and is inside opening hours.
2. `booking.totalPaise === quote({ ...booking, durationMinutes: minutesBetween(booking.startsAt, booking.endsAt) }).totalPaise` (the rates and the number of players are copied at hold time, not referenced, so later price changes do not alter past bookings, and the invariant is checkable from a `Booking` alone).
3. Status transitions follow `canTransition`.
4. Slot starts never produce a session that ends after closing.
5. Overnight hours: a Friday `22:00`–`02:00` window contains Saturday `00:30`–`01:30` IST.
