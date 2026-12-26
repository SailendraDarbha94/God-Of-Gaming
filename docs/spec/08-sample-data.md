# 08. Sample data

Used by `@gog/data/fixtures` and `supabase/seed.sql`, except the cities, areas and games, which every project needs: those rows come from migration `supabase/migrations/20261117115900_reference_data.sql` (with the same UUIDs) instead of the seed, so production, which never runs the seed, has them too; the fixtures keep them as before. Everything else here is fictional development data; cafe names, addresses and prices are invented and must not be presented as real venues. Area names and coordinates are real public geography (approximate centres). UUIDs are fixed so both encodings agree; use the pattern `00000000-0000-4000-8000-0000000000NN` with a distinct two- or three-digit suffix per row and a leading group per table as shown.

## Cities

| id suffix        | slug        | name      | state       | lat     | lng     | live |
| ---------------- | ----------- | --------- | ----------- | ------- | ------- | ---- |
| `…-000000000001` | `bengaluru` | Bengaluru | Karnataka   | 12.9716 | 77.5946 | yes  |
| `…-000000000002` | `pune`      | Pune      | Maharashtra | 18.5204 | 73.8567 | no   |
| `…-000000000003` | `hyderabad` | Hyderabad | Telangana   | 17.3850 | 78.4867 | no   |

## Areas (Bengaluru), ids `…-0000000001NN`

| slug              | name            | lat     | lng     |
| ----------------- | --------------- | ------- | ------- |
| `koramangala`     | Koramangala     | 12.9352 | 77.6245 |
| `indiranagar`     | Indiranagar     | 12.9784 | 77.6408 |
| `hsr-layout`      | HSR Layout      | 12.9116 | 77.6389 |
| `whitefield`      | Whitefield      | 12.9698 | 77.7500 |
| `marathahalli`    | Marathahalli    | 12.9591 | 77.6974 |
| `jayanagar`       | Jayanagar       | 12.9308 | 77.5838 |
| `jp-nagar`        | JP Nagar        | 12.9063 | 77.5857 |
| `electronic-city` | Electronic City | 12.8399 | 77.6770 |
| `bellandur`       | Bellandur       | 12.9260 | 77.6762 |
| `btm-layout`      | BTM Layout      | 12.9166 | 77.6101 |
| `malleshwaram`    | Malleshwaram    | 13.0035 | 77.5647 |
| `rajajinagar`     | Rajajinagar     | 12.9915 | 77.5527 |
| `hebbal`          | Hebbal          | 13.0358 | 77.5970 |
| `yelahanka`       | Yelahanka       | 13.1007 | 77.5963 |
| `banashankari`    | Banashankari    | 12.9255 | 77.5468 |
| `sarjapur-road`   | Sarjapur Road   | 12.9100 | 77.6870 |
| `kalyan-nagar`    | Kalyan Nagar    | 13.0247 | 77.6400 |
| `basavanagudi`    | Basavanagudi    | 12.9416 | 77.5750 |

## Games, ids `…-0000000002NN`

| slug                         | name                       | kinds                 |
| ---------------------------- | -------------------------- | --------------------- |
| `valorant`                   | Valorant                   | pc                    |
| `counter-strike-2`           | Counter-Strike 2           | pc                    |
| `gta-vi`                     | Grand Theft Auto VI        | ps5, xbox             |
| `gta-v`                      | Grand Theft Auto V         | pc, ps5, xbox         |
| `ea-sports-fc-26`            | EA Sports FC 26            | pc, ps5, xbox, switch |
| `fortnite`                   | Fortnite                   | pc, ps5, xbox, switch |
| `call-of-duty-warzone`       | Call of Duty: Warzone      | pc, ps5, xbox         |
| `tekken-8`                   | Tekken 8                   | pc, ps5, xbox         |
| `mortal-kombat-1`            | Mortal Kombat 1            | pc, ps5, xbox, switch |
| `apex-legends`               | Apex Legends               | pc, ps5, xbox         |
| `dota-2`                     | Dota 2                     | pc                    |
| `marvel-rivals`              | Marvel Rivals              | pc, ps5, xbox         |
| `gran-turismo-7`             | Gran Turismo 7             | ps5                   |
| `assetto-corsa-competizione` | Assetto Corsa Competizione | pc, sim_racing        |
| `beat-saber`                 | Beat Saber                 | vr                    |
| `mario-kart-world`           | Mario Kart World           | switch                |

## Cafes

Ids: cafes `…-00000000030C` (C = 1…7, the six below in table order and then the draft; Pixel Den = `…-000000000301`). Tiers `…-0000000003CT` (T = 1…3 in the order listed per cafe; Pixel Den Standard PC = `…-000000000311`). Stations `…-00000003CTSS` (SS = 01…24; Pixel Den Standard PC station 7 = `…-000000031107`). Images `…-0000000005CN` (N = 1…3). Promotions `…-000000000401`…`0404`. All keep version nibble `4` and variant `8`, which Zod 4's strict `z.uuid()` requires. Station labels are a per-tier prefix plus two digits, so two PC tiers in one cafe never share a label: `STD-01` (Standard PC), `PRM-` (Premium PC), `PRO-` (Pro PC), `ELT-` (Elite PC), `STG-` (Stage PC), `ROOM-` (Private Squad Room), `PS5-`, `XBX-`, `NSW-` (Switch), `VR-`, `SIM-`.

All six are `live` and take app bookings: `app_bookings_enabled` true, every station pledged (`is_app_bookable`), a notice of 30 minutes (Clutch Arena: 180, so the player app shows a longer one somewhere), a grace period of 15, `first_published_at` and `app_bookings_approved_at` 2026-11-04 10:00 IST. Hours unless noted: Sun–Thu 10:00–23:00; Fri–Sat 10:00–02:00 overnight. Images use `https://picsum.photos/seed/<cafe-slug>-<n>/1200/800` (three per cafe; placeholders only). Amenities are chosen from: `ac`, `parking`, `food`, `cafe`, `private-room`, `streaming-setup`, `tournament-ready`, `wheelchair-access`, `late-night`.

| slug                          | name             | area         | address (fictional)            | whatsapp | tiers (name · kind · ₹/hr · stations · specs)                                                                                                 | games                                                                              |
| ----------------------------- | ---------------- | ------------ | ------------------------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `pixel-den-koramangala`       | Pixel Den        | koramangala  | 12, 5th Block, Koramangala     | —        | Standard PC · pc · 80 · 12 · RTX 4060, 165 Hz; Premium PC · pc · 120 · 8 · RTX 5070, 240 Hz; PS5 Lounge · ps5 · 150 · 4 · 55" 4K              | valorant, counter-strike-2, ea-sports-fc-26, gta-v, fortnite, marvel-rivals        |
| `frame-rate-indiranagar`      | Frame Rate       | indiranagar  | 100 Feet Road, Indiranagar     | —        | Pro PC · pc · 110 · 16 · RTX 5070 Ti, 360 Hz; Sim Rig · sim_racing · 300 · 2 · Fanatec, triple screen                                         | valorant, counter-strike-2, apex-legends, dota-2, assetto-corsa-competizione       |
| `respawn-room-hsr`            | Respawn Room     | hsr-layout   | 27th Main, HSR Layout Sector 1 | —        | Standard PC · pc · 70 · 20 · RTX 4060, 144 Hz; PS5 · ps5 · 140 · 6 · 4K TV; Private Squad Room · pc · 150 · 5 · RTX 5080, 240 Hz, closed room | valorant, counter-strike-2, call-of-duty-warzone, ea-sports-fc-26, tekken-8, gta-v |
| `overclock-lounge-whitefield` | Overclock Lounge | whitefield   | ITPL Main Road, Whitefield     | —        | Elite PC · pc · 130 · 10 · RTX 5080, 240 Hz OLED; VR Bay · vr · 250 · 2 · Quest 3, roomscale                                                  | valorant, counter-strike-2, apex-legends, beat-saber, marvel-rivals                |
| `side-quest-jayanagar`        | Side Quest       | jayanagar    | 4th Block, Jayanagar           | —        | PS5 · ps5 · 150 · 6 · 4K TV; Xbox · xbox · 140 · 2 · Series X; Switch Corner · switch · 100 · 2 · Switch 2                                    | gta-vi, gta-v, ea-sports-fc-26, mortal-kombat-1, gran-turismo-7, mario-kart-world  |
| `clutch-arena-marathahalli`   | Clutch Arena     | marathahalli | Outer Ring Road, Marathahalli  | —        | Standard PC · pc · 75 · 24 · RTX 4060, 165 Hz; Stage PC · pc · 140 · 10 · RTX 5080, 360 Hz, tournament stage                                  | valorant, counter-strike-2, dota-2, apex-legends, fortnite, call-of-duty-warzone   |

Two tiers have group rates for 2, 3 and 4 players (ADR 0019), and the price in the table is then the one for a single player: PS5 Lounge at Pixel Den (₹270, ₹375, ₹480) and Switch Corner at Side Quest (₹150, ₹200, ₹250). The other consoles keep one price, so both kinds of tier are there to test.

Side Quest hours: daily 11:00–23:30, no overnight. Clutch Arena: Fri–Sat 10:00–04:00 overnight.

Descriptions: two or three sentences each, plain, no superlatives. Give each cafe a `maps_url` of the form `https://maps.google.com/?q=<lat>,<lng>`. `whatsapp` is `null` for every sample cafe: India has no reserved fictional mobile range (the 99999 series is allocated to live operators), and the website publishes the column as schema.org `telephone`, so a seeded project behind a public deployment must not advertise a number nobody controls. The only 99999-series numbers in the repository are the local test-OTP entries in `supabase/config.toml` (Test numbers, below), for which GoTrue sends no SMS, and the `9199998000NN` numbers the SQL tests insert as users and invite targets, which nothing sends a message to.

### A draft cafe

Level Up Lounge (`…-000000000307`, slug `level-up-btm`) is a `draft`, so only its own people and an operator see it. BTM Layout, 16th Main, BTM Layout 2nd Stage (fictional); amenities `ac`, `food`; hours daily 11:00–23:00; games valorant, counter-strike-2, ea-sports-fc-26, gta-v; no images. App bookings off, notice 180, grace 15 (the defaults), never published or approved. Tiers: Standard PC (`…-000000000371`) · pc · 70 · RTX 4060, 144 Hz, with `STD-01` to `STD-06`, of which the first two are pledged and the last is inactive; PS5 (`…-000000000372`) · ps5 · 130 · 4K TV, with `PS5-01` and `PS5-02`, not pledged. In `@gog/data` it lives in the fixture world (`fixtures/world.ts`), with the invites below: the public dataset (`fixtures/bengaluru.ts`) holds only what an anonymous reader may see.

## Test numbers

Entries of `[auth.sms.test_otp]` in `supabase/config.toml`, each with the code `123456`. For local stacks and CI only: the repository is public, so no hosted project may ever accept them.

| Persona  | Phone           | After the first sign-in and `accept_cafe_invites`                                                                          |
| -------- | --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Player   | `+919999900001` | no cafe                                                                                                                    |
| Owner    | `+919999900002` | owner of Pixel Den and of Level Up Lounge (seeded invites `…-000000000601` and `…0602`)                                    |
| Staff    | `+919999900003` | staff of Pixel Den (seeded invite `…-000000000603`)                                                                        |
| Stranger | `+919999900004` | no cafe                                                                                                                    |
| Operator | `+919999900009` | operator, once its row is inserted by hand (`README.md`, "Testing against a real Supabase stack"); never seeded (ADR 0014) |

The seeded invites are pending, name no inviter, and expire on 2099-12-31 23:59 IST, so a long-lived local stack keeps its personas; an invite made in the app expires after 14 days.

On fixtures any number signs in with `123456`, and these five behave as the table says; the operator is built in there.

## Board content, on fixtures only

`sharedFixtureWorld()`, and so the partner app on fixtures, starts with these rows at Pixel Den, placed around the clock's time whatever the opening hours. The seed has no bookings, and a world made for a test has none unless it passes `sampleBookings: true`.

| id               | Kind                                        | Tier and stations          | Time                                                                     | State                                    |
| ---------------- | ------------------------------------------- | -------------------------- | ------------------------------------------------------------------------ | ---------------------------------------- |
| `…-000000910001` | app, 3 players on 1 station                 | PS5 Lounge, `PS5-01`       | from the next half hour (so inside its check-in window), for 120 minutes | confirmed, not acknowledged (the banner) |
| `…-000000910002` | app, 3 seats                                | Standard PC, `STD-01`–`03` | from the half hour before now, for 120 minutes                           | confirmed, acknowledged, checked in      |
| `…-000000910003` | counter block, walk-in, note "Window seats" | Standard PC, `STD-04`      | from 15 minutes ago, for 60 minutes                                      | confirmed                                |
| `…-000000910004` | counter block, phone, 2 seats               | Premium PC, `PRM-01`–`02`  | the next 20:00 IST, for 120 minutes                                      | confirmed                                |
| `…-000000910005` | app, 1 seat                                 | Standard PC, `STD-05`      | from the first half hour at least 120 minutes ahead, for 60 minutes      | held, with a live hold                   |

The app bookings belong to two invented players, `…-000000920001` and `…-000000920002`, who have no phone number, so the founder's page has none to show for them. Row 1 was made 12 minutes ago, which puts it on that page too. The codes are the last six characters of the ids.

## Promotions, ids `…-0000000004NN`

| slug                     | title                                       | cafe                      | city      | starts (IST)     | ends (IST)       | featured | CTA                                                            |
| ------------------------ | ------------------------------------------- | ------------------------- | --------- | ---------------- | ---------------- | -------- | -------------------------------------------------------------- |
| `gta-vi-launch-night`    | GTA VI launch night                         | side-quest-jayanagar      | bengaluru | 2026-11-19 18:00 | 2026-11-20 02:00 | yes      | "Reserve a PS5 in the app" → `gog://cafe/side-quest-jayanagar` |
| `squad-saturdays`        | Squad Saturdays: book 5 seats, play 6 hours | —                         | bengaluru | 2026-11-07 00:00 | 2027-01-31 23:59 | yes      | "Find a cafe" → `/cafes`                                       |
| `valorant-community-cup` | Valorant community cup, December qualifiers | clutch-arena-marathahalli | bengaluru | 2026-12-05 11:00 | 2026-12-06 22:00 | no       | "Read the rules" → `/events/valorant-community-cup`            |
| `late-night-pc-rates`    | Late-night PC rates at Pixel Den            | pixel-den-koramangala     | bengaluru | 2026-11-04 00:00 | —                | no       | —                                                              |

Each has a `summary` of one sentence and a `body` of two short markdown paragraphs; `is_published = true`; images from picsum with the promotion slug as the seed.
