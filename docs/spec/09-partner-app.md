# 09. The partner app (`apps/partner`, `@gog/partner`)

Next.js 16 (App Router, Turbopack), React 19.3, Tailwind CSS 4, TanStack Query, TypeScript strict. Deployed later as its own Vercel project on `partner.<domain>`, functions in `bom1` (`iteration-2/07-launch.md`). ADR 0013 applies: all data access happens in the browser, the server renders static shells only, and nothing is indexed.

This is the partner app's living specification. Milestone M0 of iteration 2 created it from `iteration-2/05-partner-app.md`; it describes the app as specified for the whole iteration, says below what exists so far, and each milestone updates it with what it builds and finds. The milestones and their acceptance checks are in `iteration-2/01-scope.md`.

## Status

**M0, 17 November 2026: the scaffold.** Built: the root layout (fonts, `noindex` metadata, the design tokens); the `(app)` group under the client-only shell (`ClientShell` loads `AppShell` with `next/dynamic` and `ssr: false`); `/`, which sends everyone to `/sign-in` until M1 has sessions; `/sign-in`, the phone step, which does nothing yet ("Sign-in isn't connected yet."); `robots.txt`, `not-found` and `error`; `src/lib/env.ts` with its tests; `next.config.ts` with the build-time gate and the security headers; `pnpm dev:partner` on port 3001 and the `partner` entry of `.claude/launch.json`. CI builds the app against fixtures, runs the two refusal builds, and proves every rule of the gate case by case (`check:gate`).

**M1, 25 December 2026: sign in and see my cafes.** Built: sign-in by phone and code, with "Resend code" after 60 seconds; `src/lib/repositories.ts`, and the query, session and cafe providers; `/`, `/cafes` and `/cafes/[cafeId]`; the header with the cafe switcher, "Check for invitations" and the account menu.

**M2, 25 December 2026: list, staff and publish a cafe.** Built: `/ops/new-cafe`, with "New draft cafe" on `/cafes` for operators; `/cafes/[cafeId]/listing` (details, hours, games) and `/cafes/[cafeId]/stations` (tiers and stations), which staff can read; `/cafes/[cafeId]/team`, and leaving a cafe from the account menu; `/cafes/[cafeId]/preview`, with the publish checklist, the owner's acceptance, Publish, Hide and List again; `/terms` and `/privacy`, both drafts; the navigation bar to these pages; the end-to-end tests, in CI too.

**M3, 26 December 2026: the counter board.** Built: `/cafes/[cafeId]/board`, first in the navigation bar and where `/`, `/cafes` and the cafe switcher now lead: the floor and list views, new bookings with "Seen" and "Mark all seen", the alert sound, what a player cancelled, search by code, and "Keep screen on"; `/ops`, the founder's "Needs attention", linked from `/cafes`; the smoke test. The walk-in, blocks and the out-of-service switch come with M4, and everything else on this page that is marked M4 or later is still to build.

**After M3, 26 December 2026: console prices by the number of players** ([ADR 0019](../adr/0019-console-prices-by-number-of-players.md)). Built: "Prices for more players" on a console's tier, those prices on the tier's card and in the preview, and how many are coming on the board, in its banner and in "Needs attention".

- The three prices show only for a kind that players share. Changing the kind to one they do not share saves the tier without them.
- Leaving out the prices from the end on means that fewer players may share a console. One left out before another is a mistake, and the form says so.

**M4, 26 December 2026: truthful inventory.** Built: on the board, a walk-in in two taps, the other blocks, extending, ending and cancelling them, cancelling an app booking with a reason, and stations out of service (also on `/cafes/[cafeId]/stations`); `/cafes/[cafeId]/settings`, with the app-bookings switch, the approval, the notice, the grace period and the closures; the suspension on the preview; "Cancelled by the cafe" on `/ops`; the walk-in in the smoke test. Check-in, no-show, moving a booking and "Needs attention" on the board are M5.

**M6, 26 December 2026: photos.** Built: `/cafes/[cafeId]/photos`, where the operator takes or chooses photos, sees them made smaller, uploads them, orders them and removes them; "Add or change photos" on the listing leads there; `e2e/photos.spec.ts`.

Decided while building M6, where this page was silent:

- The navigation bar has no "Photos", because only the founder can open the page. An owner or staff who comes to its address reads that only the founder can change photos.
- A photo is drawn again in the browser, at most 1,600 px on its longest side, and always goes up as a JPEG. That turns it upright, and leaves behind what the camera wrote into the file, the place it was taken included.
- "Take a photo" and "Choose photos" are two buttons, because one input cannot be sure to offer both: `capture` opens the camera and nothing else, and what a phone offers without it differs.
- Photos wait on the page until "Upload", so that what each shows can be typed first and a bad one left out. There is no way to change those words later, because the plan has no function for it: remove the photo and add it again.
- They go up one after the other, and what is up is on the listing at once. When one fails, it and the rest wait for another try. After a lost connection the page says that this photo may have been added or not, and reads the list again.
- Photos move with buttons, "Move up", "Move down" and "Make cover", not by dragging, so that a thumb and a keyboard can do it.
- Removing deletes the row first and then the file. When the file cannot be deleted, the page says so, and the founder deletes it in the Supabase dashboard.

Found while building M6: a browser other than Safari cannot open an iPhone's HEIC photos, and the page names the files it could not open. On an iPhone, "Choose photos" asks for JPEG, PNG and WebP, for which iOS is reported to convert them ([civiform#14780](https://github.com/civiform/civiform/pull/14780)); that has not been tried.

**M5, 26 December 2026: the counter lifecycle.** Built, all on the board: "Check in", "No-show", "Move", "Add time" and "Complete" on a booking; "Needs attention"; "Move" next to the bookings that keep a station in service; the whole visit in the smoke test. An app booking can now be checked in and completed, so a cafe can pass its counter test and be approved for app bookings.

Decided while building M5, where this page was silent or could not be followed to the letter:

- "Check in" is one tap, because there may be a queue. "No-show" and "Complete" ask once in place: neither can be taken back, and both free the stations.
- "Move" asks which station the squad leaves, where it has several, and then shows the others of the tier in service. One with something on it in the time that is left cannot be pressed and says "taken then". A station the squad has left is not offered, because the database refuses to go back to it. Blocks move the same way.
- "Add time" is for a squad that was checked in. It makes a walk-in block that starts when the booking ends, on the same stations, with the note "More time for 9000A1", because a booking keeps the times and the price that were agreed. If the squad moves later, that block has to be moved too.
- A station someone moved to is in use at once, although the seat's own start is a few seconds ahead of the board's clock, which ticks every ten seconds.
- "Needs attention" stands under the new bookings, longest overdue first, three at a time with "Show all 8". A squad past its grace period reads "not checked in"; a booking that is over reads "Did they come?".
- It looks back 24 hours, as far as the database lets staff settle a booking. The board's own read begins when the cafe opens today, so a second read (`useEarlierBookings`) fetches what came before; those bookings show in "Needs attention" only.
- The bookings in the way of a closure, new hours or a suspension have "Cancel" but no "Move", because another station of the same cafe would not help them.
- The form for cancelling an app booking says that the player reads the reason too.

Decided while building M4, where this page was silent or could not be followed to the letter:

- A free station's row has two buttons, "Walk-in" and "More"; any other row has "More" alone. "Block" and "Out of service" are in the sheet that "More" opens, with the booking or block that is on the station now. Three buttons do not fit a row at 360 px.
- A block form is opened from a station and is for that station's tier, because `create_counter_block` takes one tier. That station is ticked; others of the tier can be added, or a number given for the database to pick from. A sheet then says which stations it got.
- A walk-in length that would run into the station's next booking cannot be pressed, and the sheet says when that booking starts.
- The up and down arrows move between stations, across the tiers too, and land on the same button of the next row, or on its "More" where it has no "Walk-in".
- The buttons on a booking are "Seen", "Extend", "End now", and "Cancel booking" or "Cancel block". Extending offers 15 min, 30 min, 1 h and 2 h; ending and cancelling a block ask once in place; cancelling a booking opens the form for the reason.
- Where a station, a closure or new hours are refused, the app bookings in the way are read for as far ahead as the app sells, not only the board's eight days, and each can be cancelled there. A checked-in squad's booking is listed too, without the button, because `cafe_cancel_booking` refuses it.
- "Turn on app bookings" shows only when nothing is missing; until then the list of what is missing stands in its place, with a link to the screen that puts it right.
- Approval waits for a booking that was checked in and completed. The founder can switch app bookings on for a cafe without it.
- A booking keeps the no-show grace period it was made with, whatever Settings says later.
- "All day" on a closure is the opening window of that day, so a night past midnight goes with it. A day the cafe is closed anyway is refused.
- Staff can open Settings and Stations. In the first they can only turn app bookings off, in the second only take stations out of service and back.
- While a cafe is suspended, the preview lists its app bookings still to come for the operator, to keep or cancel.
- A new cancellation on `/ops` plays the board's sound once and does not repeat; the page has no "Seen" for it, and it leaves the list an hour after the booking was to start.
- After an action the focus stays where it was, or goes to the button or heading that took its place.

Decided while building M3, where this page was silent:

- The plan's acceptance check for M3 asks for "a walk-in in two taps", but its database functions and `BlockSheet` belong to M4 (`iteration-2/01-scope.md`), so the walk-in and its step of the smoke test are left to M4.
- A station has nothing to press until M4, so its rows are plain text; arrow keys between stations come with the first action on them.
- `/cafes/[cafeId]`, the overview, keeps its address, but nothing links to it any more. What only it showed, the closures, is in Settings since M4.
- From 1024 px the floor and the list stand side by side and the switch between them goes away.
- The list leaves out holds that ran out, which were never bookings; the search finds them, and says "Never confirmed", for a player who shows such a code. The search never matches a counter block, because nobody was shown its code.
- "Today" is the cafe's opening day, so 1:00 am on Sunday belongs to Saturday at a cafe open until 2:00 am. A block that began before today and still runs is listed under today.
- A weekday stands alone up to six days ahead ("Sat 7:00 pm"); from the seventh, when it comes round again, the date is there too.
- The cancelled-by-the-player banner stays until someone presses "OK". It sounds once and does not repeat.
- The operator sees a cafe's board with no "Seen" on it, because `acknowledge_bookings` refuses an operator: only the cafe can say that it has seen a booking (ADR 0016).
- When a booking is marked as seen, or a cancellation is put away, the keyboard's focus goes to the page's heading, since the button that had it is gone.
- When the database refuses a poll, the board reads the cafe again, so someone who was removed from it is told that it isn't available to them. A poll that fails for want of a connection leaves the board as it was, with "No connection, so new bookings can't show here. We keep trying."
- Screens compare bookings with the server's time (`src/lib/clock.ts`), not the computer's.

Found while building M3:

- Signing in counts as touching the page, so sound is on straight after it. After a reload, or in a new tab, it is off until someone taps, as this page says: the banner and "Sound off" in the tab's title were there each time, also where sound had been turned on before, and there a tap anywhere turned it on again (Chrome 159 on Linux, against a local stack).
  - A hidden tab's polls ran 31 seconds apart instead of 30, all 16 of them in the eight and a half minutes it was hidden (Chrome 159 on Linux, with a window and another tab in front, 26 December 2026). Chrome checks chained timers of a hidden, silent page only once a minute after five minutes ([Chrome 88 timer throttling](https://developer.chrome.com/blog/timer-throttling-in-chrome-88), read 26 Dec 2026). It did not happen here, because TanStack Query sets its timer afresh after each answer, so the chain never grows. A hidden tab can still be discarded, and other browsers and Windows were not measured, so the board keeps asking for the tab to stay visible.
- `ServerClock` works in the browser because PostgREST lets a page read its `Date` header (`Access-Control-Expose-Headers`); the sign-in service does not. Checked on the pinned CLI's stack, not on a hosted project.

Decided while building M2, where this page was silent:

- The overview stays at `/cafes/[cafeId]`, first in the navigation bar, until the board takes its place (M3, which it now has).
- A form says nothing until the first attempt to save. That attempt lists what is wrong at the top, with the focus there, and next to each field; from then on each message goes as its field is put right.
- What someone is typing stays when the cafe is read again in the background, and the row with Save says "Not saved yet." until it is. A save is over only once the cafe has been read again, so a form never falls back to what was there before.
- "Sold in the app" saves as it is ticked; a label and a tier open a small form in place, and the focus follows it in and back out.
- Delete is always offered on a tier and a station, and asks once. Whether either was ever booked is not in `partner_cafe`, so the database refuses, and the screen says that it has been booked.
- `coordinatesFromMapsUrl` prefers a link's pin (`!3d…!4d…`) to its `@lat,lng`, which is only the middle of the map on screen.
- A game is listed under each kind of station it runs on, the cafe's own kinds first; ticking it in one place ticks it in all.
- The hours offer every half hour, and a time that was off that grid to begin with stays on show until someone changes it.
- Changing a member's role, removing or leaving, revoking an invitation, publishing and hiding ask once more in place. "Change role" says which role it gives: "Make owner" or "Make staff".
- Nothing is sent to an invited number, so the form says to ask the person to sign in with it. The first invitation offers "Owner", the later ones "Staff".
- An owner who accepted an earlier version of the terms is asked again, because counsel's text will get a new `PARTNER_TERMS_VERSION`. Publishing needs only that some version was accepted, as `set_cafe_status` does.
- What is missing also shows on a listed cafe, because hiding it means passing the same check to list it again.
- The sign-in page links to `/terms` and `/privacy`, which this page says are for everyone without saying from where.
- A refused change reads the cafe again, because what was on screen may be what was wrong.
- `set_cafe_slug` has no screen, because this page names none: the web address is set once, in "New draft cafe".

Decided while building M1, where this page was silent:

- `/cafes/[cafeId]` is a read-only overview: status, app bookings, details, hours, stations and closures. It was where `/` sent someone with one cafe until the board existed (M3). The navigation bar comes with the pages it leads to (M2 and M3), and so do "New draft cafe" and "Needs attention" for operators.
- One component, `components/SessionGate`, sends people to the right side of sign-in, so no screen checks for a session. It keys the screens by the person, so nothing of the last person's screen survives when someone else signs in, in this tab or another.
- The shell reads "My cafes" whenever it has a session, and that read is what accepts invitations. A cafe's own page waits for it, so a link to a cafe the person was only just invited to opens.
- Requests are sent even when the browser says it is offline (`networkMode: 'always'`). TanStack Query would otherwise hold them back: a screen would load for ever, and a change made at the counter would go through by itself later, after the app should have said "Nothing was saved".
- A stored session that needs refreshing while the server does not answer reads "No connection" after 8 seconds, not the sign-in page, and carries on by itself when the connection is back.
- Signing out ends the session on that device only (`docs/spec/04-packages.md`). supabase-js ends every session of the account by default, and signing out of the player app would then have silenced the counter PC, which this page says stays signed in until someone signs out.
- A read that fails says "No connection. Check the internet and try again."; "Nothing was saved" is for writes. What was already loaded stays on screen, marked as possibly out of date.
- The sign-in forms have one field each, so the error sits next to the field, which takes focus, with no summary above it.

Known limit: with no connection, a link to a cafe's page can end on the browser's own offline page, because that page's frame comes from the server. The page already open keeps working.

Found while building M0:

- The server's HTML for `/sign-in` holds only the shell's "Loading…" frame; the screens render in the browser. A `next build` with no environment at all (source `supabase`, no URL or key) succeeds, which shows that `src/lib/env.ts`, imported only from `AppShell`, is not evaluated while pages are prerendered (Next 16.4.5). Modules that M1 imports from the shell's tree get the same treatment.
- `next start` over a fixtures build serves `/sign-in`, `/` and `/robots.txt` with status 200, every security header below and `X-Robots-Tag: noindex, nofollow`; the sign-in page has no horizontal scroll at 360 px or at 1366 by 768, and the browser reports no CSP violation in development (Next's HMR socket passes `connect-src 'self'`).
- Added to this specification in M0: on fixtures the shell shows a one-line note, "Sample data: nothing here is real, and each browser tab has its own copy", because each tab holds its own fixture world; `components/ShellLoading` is what the server renders in place of the shell.
- Three review rounds of the M0 tree (17 November 2026) led to these changes here. The gate refuses an unknown data source, URLs that `env.ts` would refuse, and a secret anywhere in the key's value; the shared rule in `@gog/data` changed with it, and a scratch comparison over 62 keys and 33 URLs found no case where the gate and `env.ts` disagree. `scripts/check-build-gate.sh` proves the gate case by case; with the `anon` test inverted, it failed. Form fields got a border with enough contrast. The lint boundary also refuses `import()`, including a non-literal specifier, in JavaScript files as well (`docs/spec/04-packages.md`).

## Rules every screen follows

- **No data on the server.** No module that creates a client, a repository or a fixture world is evaluated during server rendering. `src/app/(app)/layout.tsx` renders a small client component that loads the signed-in shell with `next/dynamic(() => import(…), { ssr: false })`; Next 16 allows `ssr: false` only inside client components (`node_modules/next/dist/docs/01-app/02-guides/lazy-loading.md`). `src/lib/repositories.ts` starts with `import 'client-only'` and exports a function that builds everything on its first call in the browser; nothing runs at import. No Server Actions, no data Route Handlers, no `cookies()` or `headers()`, no `proxy.ts` (enforced in part by `@gog/eslint-config/partner`).
- **Phone first.** Every screen works at 360 px wide with no horizontal scroll, because the founder builds listings on a phone during visits and some counters have no PC. From 1024 px the board uses a two-column counter layout. Touch targets are at least 44 by 44 px; nothing depends on hover.
- **The role decides what is shown, the database decides what is allowed.** Screens read the caller's role from `partner_cafes` or `partner_cafe` and offer only what `iteration-2/02-roles-and-permissions.md` allows, using the `@gog/domain` helpers (`counterActions`, `publishChecklist`, `appBookingsChecklist`). A refusal from the database still gets clear copy.
- **Validate before sending.** Forms run the `@gog/domain` validators and show each `FieldIssue` next to its field; `GG011` is a backstop.
- **Copy** is plain Indian English: "Bengaluru", rupees through `formatPaise` and `formatTierRate`, times and dates in IST through `formatIstTime` and `formatIstDate` ("7:30 pm", "Sat, 21 Nov"). Statuses are words, not only colours. Cafe status reads Draft (not public), Listed, or Hidden; app bookings read On or Off.

## Routes

Everything except `/terms`, `/privacy` and `robots.txt` lives in the `(app)` route group, under the client-only shell.

| Route                      | Who                                      | Screen                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                        | everyone                                 | Redirects: signed out to `/sign-in`; one cafe and not an operator to that cafe's board; otherwise `/cafes`                                                                                                                                                                                                                                                                                   |
| `/sign-in`                 | everyone                                 | Phone (`+91` fixed, ten digits through `normaliseIndianMobileInput`, no `maxLength` so autofill is not cut), then the six-digit code (`inputmode="numeric"`, `autocomplete="one-time-code"`), "Resend code" after 60 seconds. On success: `acceptInvites()`, then the redirect of `/`. On fixtures a hint says any number works with code 123456                                             |
| `/cafes`                   | signed in                                | My cafes: name, area, my role, status, app bookings on or off, a badge with unacknowledged bookings. Each read runs `acceptInvites()` before `listMyCafes()`. Empty state for someone with no cafe: "Ask the cafe's owner, or the founder, to add your number", with "Check for invitations", which calls `acceptInvites()` again. Operators also get "New draft cafe" and "Needs attention" |
| `/cafes/[cafeId]`          | staff, owner, operator                   | The read-only overview (M1): status, app bookings, details, hours, stations and closures. Someone with no role there reads "This cafe isn't available to you", with the way back to `/cafes`                                                                                                                                                                                                 |
| `/cafes/[cafeId]/board`    | staff, owner, operator                   | The counter board (below)                                                                                                                                                                                                                                                                                                                                                                    |
| `/cafes/[cafeId]/listing`  | staff (read), owner, operator            | Details, weekly hours and games, in three sections; "View public page" when the cafe is listed and `NEXT_PUBLIC_WEBSITE_URL` is set                                                                                                                                                                                                                                                          |
| `/cafes/[cafeId]/stations` | staff (service only), owner, operator    | Tiers and their stations (below)                                                                                                                                                                                                                                                                                                                                                             |
| `/cafes/[cafeId]/settings` | staff (switch off only), owner, operator | App bookings on or off with the gate's checklist, notice period, no-show grace period, closures (M4)                                                                                                                                                                                                                                                                                         |
| `/cafes/[cafeId]/team`     | owner, operator                          | Members and pending invitations (below)                                                                                                                                                                                                                                                                                                                                                      |
| `/cafes/[cafeId]/preview`  | staff (read), owner, operator            | The cafe as the public will see it, the publish checklist, the owner's acceptance, and publishing (below)                                                                                                                                                                                                                                                                                    |
| `/cafes/[cafeId]/photos`   | operator                                 | Take, choose, upload, order and remove photos (below)                                                                                                                                                                                                                                                                                                                                        |
| `/ops`                     | operator                                 | Needs attention: unacknowledged app bookings older than 10 minutes at every cafe, and the cafes' cancellations of upcoming app bookings (below)                                                                                                                                                                                                                                              |
| `/ops/new-cafe`            | operator                                 | A new draft cafe                                                                                                                                                                                                                                                                                                                                                                             |
| `/terms`                   | everyone                                 | The partner terms, labelled draft with `PARTNER_TERMS_VERSION`, until counsel's text replaces them                                                                                                                                                                                                                                                                                           |
| `/privacy`                 | everyone                                 | What the partner app keeps about owners and staff (ADR 0017), labelled draft                                                                                                                                                                                                                                                                                                                 |
| `/robots.txt`              | route file                               | `Disallow: /`                                                                                                                                                                                                                                                                                                                                                                                |

Inside a cafe, a navigation bar (tabs from 768 px, a bottom bar on phones) offers Board, Listing, Stations, Settings, Team and Preview, minus what the role cannot open. A header shows the cafe's name, its status and a cafe switcher, which also offers "Check for invitations", and the account menu holds "Sign out", which a shared counter PC needs to find easily.

## The board

The screen staff keep open all shift. It reads once per poll: `counter.listBookings(cafeId, boardRange(hours, now))`, every 30 seconds (`refetchInterval: 30_000`, `refetchIntervalInBackground: true`), when the window regains focus, and after every write.

- **Floor view** (the default). For each tier, one row per station: its label; a badge when it is pledged to the app; its state now (Free, In use until 8:30 pm with the block kind or booking code, Out of service); and its next booking today. A free station's row has "Walk-in": a sheet with 30 min, 1 h, 2 h and 3 h buttons that creates a `walk_in` block on that station starting now. That is two taps. Every row has "More": a sheet with what is on the station now and its buttons, "Block", the full form (kind, start, duration, stations or a seat count, note), and "Out of service", which toggles the station. The note field is labelled "For staff: no names or numbers", because a phone block's note is where staff would otherwise write who called; the database refuses phone numbers and clears block notes after 30 days (ADR 0017).
- **List view.** Today's bookings and blocks in start order, then the next seven days by day. A booking card shows the booking code in large type, the tier, the stations, start and end, the seat count (or "3 players on 1 station" where the price depends on the players), the status, and for app bookings the listed total ("₹240 at the listed rate", since the cafe collects the money); its buttons come from `counterActions` (M3 acknowledge; M4 extend, end, cancel; M5 check in, no-show, complete, move, add time).
- **New bookings.** A confirmed app booking that is not acknowledged shows in a banner at the top ("New app booking: PS5 Lounge, Sat 7:00 pm, 2 seats, code 9000A1"), with "Seen" on each and "Mark all seen". That includes bookings beyond the board's eight days, which `listBookings` returns whatever their start: the banner shows their date ("Sat, 28 Nov, 7:00 pm"), and they are marked seen there, while the floor and list views keep to the range. The tab title becomes `(2) New bookings · Pixel Den`. An `aria-live="assertive"` region announces each new one.
- **Sound.** Browsers do not play audio before a user gesture: an `AudioContext` created before one starts suspended and needs `resume()` after one ([Chrome autoplay policy](https://developer.chrome.com/blog/autoplay), read 16 Nov 2026). So on every load, and whenever the `AudioContext` is not running, a persistent banner reads "Sound is off: tap to turn on" and the tab title starts with "Sound off". A remembered choice ("Sound on" pressed on this device before) never hides it; it only means the first tap anywhere turns sound on. After a reload (a PC restart, a browser update, a discarded tab) the board is silent until someone taps, and the banner says so. The alert is two short tones made with the Web Audio API (no audio file), played when a new unacknowledged booking appears and repeated every 60 seconds until none is left. "Test sound" plays it once. The banner and the title always show as well, so sound is never the only signal.
- **Changes from the player.** When a poll shows that a booking the board already had was cancelled by the player, a banner says so once, with the sound. The board works this out by comparing polls; nothing is stored.
- **Search by code.** A field filters what the board has loaded by booking code, case-insensitive, from four characters, and shows every match.
- **Needs attention** (M5). App bookings past their start plus the grace period they were made with that are not checked in, and those that ended in the last 24 hours without a check-in ("Did they come?"), with Check in and No-show buttons.
- **Moving and conflicts.** When taking a station out of service, a closure or new hours return `conflict`, the screen shows the bookings in the way, with Cancel next to each, and Move where it is a station that goes out of service.
- **Keeping it awake.** "Keep screen on" uses the Screen Wake Lock API where the browser has it. Browsers slow timers in hidden tabs, so on a desktop the board says to keep the tab visible; how late a hidden tab's polls run is under Status, M3. On phones the board polls and sounds only while it is on screen: a frozen page runs no timers or fetch callbacks ([Page Lifecycle API](https://developer.chrome.com/docs/web-platform/page-lifecycle-api), updated 16 Oct 2026, read 16 Nov 2026), and Chrome's intent to freeze background tabs on desktop says freezing had already shipped on mobile ([blink-dev, 7 Oct 2019](https://groups.google.com/a/chromium.org/g/blink-dev/c/sotCDcI-E7Y), cited by the review of 16 Nov 2026, not reread), so a phone that is locked or showing WhatsApp gets no poll, no banner and no sound. A counter that uses a phone needs a device that keeps the board open, on charge, with "Keep screen on"; the board says so on a phone-sized screen.

## Listing, stations, settings and team

- **Details** (owner, operator): name, area (from `catalog.listAreas('bengaluru')`), address, latitude and longitude, description, amenities (the nine slugs of `AMENITY_LABELS` as checkboxes plus free tags), public WhatsApp number, map link (a Google Maps link only, the rule of `LISTING_RULES.mapsUrlPrefixes`). One Save sends the whole form (`updateDetails`). Coordinates come three ways: "Use my location", which reads the Geolocation API and shows the reading's accuracy with a map link to check it, for the founder standing at the cafe; a "Paste a Google Maps link or coordinates" field, which the app-local `coordinatesFromMapsUrl` fills from the pin (`!3d…!4d…`), `@lat,lng` and `q=lat,lng` forms and from a plain `12.9166, 77.6101` pair (what Google Maps copies for a dropped pin); and typing. The field's hint says that short share links (`maps.app.goo.gl/…`) hold no coordinates and cannot be read here, because `connect-src` lets the page fetch only its own origin and Supabase.
- **Hours**: seven rows, Sunday to Saturday, each closed or with opening and closing times in 30-minute steps; "overnight" is set automatically when closing is at or before opening, and shown as "(next day)"; "Copy to all days". Save sends the week (`setHours`).
- **Games**: a checklist from `catalog.listGames()`, grouped by station kind, with a filter box.
- **Stations** (owner, operator; staff see the page with only the out-of-service switch): a card per tier with kind, name, the hourly rate in rupees (converted to paise; the rule table's limits are shown), on a console also "Prices for more players" (2, 3 and 4 players, each what everyone on that console pays together; all empty for one price, ADR 0019), description, specs as key and value rows, and order; under it the stations with label, "Sold in the app" (the pledge), "Out of service" (M4), and Delete when the station has never been booked. "Add stations" takes labels one per line or a range ("PC-01 to PC-12"), and hints that numbering as on the floor, zero-padded, keeps the order right.
- **Settings** (M4): the app bookings switch, with `appBookingsChecklist` shown when it cannot be turned on (for an owner before approval: "The founder approves app bookings after the test booking at your counter"); for an operator, "Approve app bookings" (disabled with `approvalChecklist` until the counter test has passed) and "Withdraw approval", which also switches them off; notice period (30 minutes to 24 hours, in 30-minute steps); no-show grace period (5 to 60 minutes, applying to bookings made from then on); closures, listed with Remove, and added as "Closed all day on <date>" (the day's opening window) or a custom range with an optional note.
- **Photos** (operator, M6): "Take a photo" and "Choose photos"; under them the new ones, each with its preview, "What it shows" (optional, 140 characters) and "Leave out", and "Upload 3 photos"; then those on the listing, at most 12, in their order, the first marked "Cover", with "Move up", "Move down", "Make cover" and "Remove". The screen asks to leave out customers' faces.
- **Team** (owner, operator): members with display name or "Member", the last four digits, role and joining date; pending invitations with the full number, role and expiry, with Revoke; an invite form (Indian mobile number, owner or staff). An owner sees Change role and Remove on staff rows and on their own row; another owner's row reads "Ask the founder to change or remove an owner". An operator sees both on every row. Anyone can leave a cafe from the account menu, except its last owner.

## Preview and publishing

The preview renders `previewCafe(cafe, games)` with the app's own components (ADR 0007: no UI is shared with the website): cover and gallery, name and area, address with map link, tiers with prices and station counts, grouped hours, games, amenities, and "Not taking app bookings" when the switch is off. Beside it:

- the publish checklist from `publishChecklist`, each item with a link to the screen that fixes it;
- for an owner: "I have checked this listing and I accept the partner terms" (linking to `/terms` and naming the version), and a button that records it (`acceptTerms`). After acceptance, the date and version are shown;
- for an operator: Publish when the checklist is clear; for an owner or operator: Hide, and List again (refused for an owner while the cafe is suspended);
- for an operator (M4): Suspend, which hides the cafe, switches app bookings off and lists its future bookings for the founder to keep or cancel, and Lift suspension.

The website's promise to cafes, "We set your page up and send you the link to check", is this screen. The owner sees it signed in on their own phone during the visit.

## Operator pages

- `/ops`: unacknowledged app bookings older than 10 minutes, at every cafe, polled every 30 seconds with the board's sound: cafe, start, tier, seats, booking code and age, with a link to that cafe's board. Below them, "Cancelled by the cafe" (M4, `listCafeCancellations(24)`): each cancellation of an upcoming app booking with the cafe, the reason, the start time and "Show the player's number", so the founder can ring the squad before they travel; a new one plays the board's sound. "Show the player's number" calls `bookerPhone` after a confirmation that says the lookup is recorded, and shows the number formatted for dialling. The page has the board's limits (sound off until a tap, no polling while hidden on a phone), so during the pilot it stays open on an always-on device through the opening hours of bookable cafes (open decision 5).
- `/ops/new-cafe`: name, area, address, coordinates (with "Use my location" and the maps-link helper) and slug, prefilled with `slugify` of name and area and editable. Create goes straight to the new cafe's Listing.

## Data access, sign-in and session

- `src/lib/env.ts` parses with Zod, at import, in the browser: `NEXT_PUBLIC_GOG_DATA_SOURCE` (`supabase | fixtures`, default `supabase`), `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (both required for `supabase`; the key is refined with `isPublishableKey` from `@gog/data/client`, ADR 0011), and the optional `NEXT_PUBLIC_WEBSITE_URL`. Each variable is read as a literal `process.env.NEXT_PUBLIC_…`, because Next inlines only literal reads into the browser bundle (`node_modules/next/dist/docs/01-app/02-guides/environment-variables.md`). `parseEnv(source)` is exported and unit-tested; `vitest.config.ts` sets the source to `fixtures`.
- `next.config.ts` checks the environment when it loads, inline, because module resolution in `next.config.ts` is limited (`node_modules/next/dist/docs/01-app/03-api-reference/05-config/02-typescript.md`). Next inlines `NEXT_PUBLIC_*` values into the static client chunks at build time, so a check that runs only in the browser would refuse a secret key after it had been served from `/_next/static`. Its rules:
  - Whenever `NEXT_PUBLIC_SUPABASE_ANON_KEY` is set, whatever the data source, it refuses a value that holds `sb_secret_` anywhere, or a JWT (`eyJ…`) whose base64url payload has a `role` other than `anon` or cannot be read, whether the JWT is the whole value or sits inside other text (a quoted or `Bearer ` paste would still be bundled), and every JWT in the value is judged, so a paste of both legacy keys cannot hide the service_role one behind the anon one: the rule of `packages/data/src/publishable-key.ts`, repeated inline. The build fails before the key is bundled.
  - Whenever `NEXT_PUBLIC_GOG_DATA_SOURCE`, `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_WEBSITE_URL` is set, it must be a value `env.ts` accepts, because any other value would build and then fail in every browser: the source is `supabase` or `fixtures` (not `Fixtures` or `fixture`), and each URL starts with `http://` or `https://` and parses, which is Zod's `z.url({ protocol: /^https?$/ })` (so `https:example.com` and `www.example.com` are refused). The Supabase URL's origin then goes into the CSP and the image host. Added in M0 after review.
  - Only when `VERCEL_ENV` is set: it refuses `fixtures` when `VERCEL_ENV` is `production`, and requires the URL and key when the source is `supabase`.
  - `scripts/check-build-gate.sh` (`pnpm --filter @gog/partner check:gate`, also a CI step) proves every rule case by case through `next typegen`: each refused case must fail with its own message, and the accepted ones (no variables, fixtures, a production configuration with a publishable key or an anon JWT, and http or https website URLs) must load. It has 28 cases, 21 refused and 7 accepted; removing any one rule from the gate makes at least one of them fail. Every case sets all five variables, an unset one as an empty string, because Next never overrides a variable already in the environment, so a developer's `.env.local` cannot leak into a case.

  `next typegen` loads the config in the build phase (`node_modules/next/dist/cli/next-typegen.js`), and the partner `typecheck` runs it. It, the smoke test's `next start` and CI's lint, typecheck and test step all run without `VERCEL_ENV` or a key, so the gate does not affect them; a gate that required the URL and key whenever the source is `supabase` (the default) would fail `pnpm check` on every clean clone. `env.ts` still refuses a Supabase source without URL and key in the browser. That makes the partner app's refusal of fixtures and of secret keys a pre-bundle gate, the follow-up ADR 0011 names and the player app still lacks (spec 06).

- On fixtures the shell shows a one-line note above the header, "Sample data: nothing here is real, and each browser tab has its own copy", so nobody mistakes the fixture world for a cafe's real one.
- `src/lib/repositories.ts`: on its first call, the tab's clock (`src/lib/clock.ts`, `createServerClock()`), which the screens read too; for Supabase, `createBrowserSessionClient({ url, key, storageKey: 'gog-partner-auth', clock })`; then `createAuthGateway` and `createPartnerRepositories`, and `createCatalogRepository` from M2, with the same options. On fixtures, `{ source: 'fixtures', now: clock.now }` and the shared fixture world, one per tab.
- Providers: `QueryProvider` (TanStack Query; no retries for `PartnerError`, whose codes are answers); `SessionProvider`, as the player's, subscribing to `onAuthStateChange` and removing every query when the session ends or the user changes; `CafeProvider` with the current cafe id from the route and its role.
- Query keys: `['cafes']`, `['cafe', id]`, `['board', id, from]`, `['members', id]`, `['invites', id]`, `['ops', 'unacknowledged']`, `['ops', 'cafe-cancellations']`, `['catalog', 'areas']`, `['catalog', 'games']`. Every write is a mutation that invalidates the keys it touches.
- Sign-in uses `AuthGateway` with `toIndianMobileE164`. The session lives in `localStorage` under `gog-partner-auth` and supabase-js refreshes it while the tab is open, so a counter PC stays signed in until someone signs out (`config.toml` sets no session time limit).
- Invitations: `acceptInvites()` runs whenever the signed-in shell starts with a session (after sign-in, and on every load with a stored session) and before each `listMyCafes()` on `/cafes`. An owner still signed in from branch one's visit then sees branch two after a reload, and someone who signed in before being invited is not left on the empty state.
- Rate limits: one code request per number every 60 seconds, and 30 sign-ins per five minutes per IP address by default ([Supabase rate limits](https://supabase.com/docs/guides/auth/rate-limits), read 16 Nov 2026). Staff on one cafe's Wi-Fi share the second. The copy for a rate-limit refusal says to wait a minute.
- No CAPTCHA. It is a project-wide Supabase setting that would also make the player app's sign-in send a token, and no React Native widget is documented (unverified).
- Errors: `PartnerError` codes map to copy in each feature's `copy.ts`. `forbidden`: "Your role can't do this. Ask an owner." `not_found` on a cafe: "This cafe isn't available to you", then back to `/cafes` (a removed member lands here). `conflict`: what is in the way, as above. `last_owner`: "Add another owner first." A `DataError` with code `transport`: "No connection. Nothing was saved." `DataError` is imported from `@gog/data/partner`, which re-exports it, because the lint boundary bans the `@gog/data` root.

## Security headers

`next.config.ts` sends, on every route: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=(self)` (`self` for "Use my location"; "Take a photo" is a file input, which opens the phone's own camera, and `camera` is about `getUserMedia`), `X-Robots-Tag: noindex, nofollow`, and a Content-Security-Policy: `default-src 'self'; script-src 'self' 'unsafe-inline'` (plus `'unsafe-eval'` in development only); `style-src 'self' 'unsafe-inline'`; `img-src 'self' data: blob:` plus the Supabase origin, and `https://picsum.photos` on fixtures; `connect-src 'self'` plus the Supabase origin; `font-src 'self'`; `object-src 'none'`; `base-uri 'none'`; `form-action 'self'`; `frame-ancestors 'none'`. Nonces would need dynamic rendering, which this app avoids (`node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md`); Next's experimental hash-based CSP is the later way to drop `'unsafe-inline'` for scripts. The root layout's metadata also sets `robots: { index: false, follow: false }`.

## Accessibility

The target is WCAG 2.2 AA. Every control has a visible label; a control's edge (a form field, a secondary button) uses `--color-field-border` (`#6e6e88`, at least 3:1 against the page and the surfaces, SC 1.4.11), not `--color-border`, which is 1.4:1 and only separates regions; errors are listed in a summary at the top of a form and next to each field, with focus moved to the summary; colour contrast is AA; focus rings are always visible; dialogs and sheets trap focus and close with Escape; the board is fully usable with a keyboard (arrow keys move between stations and Enter opens the actions); status badges carry text; new bookings are announced through a live region; motion respects `prefers-reduced-motion`; the layout survives 200% zoom.

## Layout

```
apps/partner/
  next.config.ts          transpilePackages ['@gog/domain', '@gog/data'], typedRoutes, images.remotePatterns
                          (the Supabase storage host, picsum for fixtures), headers(), the build-time gate
  postcss.config.mjs      @tailwindcss/postcss
  eslint.config.js        from @gog/eslint-config/partner
  tsconfig.json           exactly as iteration-2/04-packages.md
  vitest.config.ts        NEXT_PUBLIC_GOG_DATA_SOURCE=fixtures for tests
  playwright.config.ts    webServer: `next start -p 3101` over a fixtures build; Chromium only
  .env.example
  scripts/check-build-gate.sh   every rule of the build-time gate, case by case
  e2e/                    operator.spec.ts, photos.spec.ts, public-pages.spec.ts, smoke.spec.ts
  src/
    app/
      layout.tsx          html, fonts (next/font), metadata (noindex), globals.css with tokens under @theme
      (app)/layout.tsx    renders ClientShell (the ssr: false boundary)
      (app)/page.tsx, (app)/sign-in/page.tsx, (app)/cafes/page.tsx
      (app)/cafes/[cafeId]/page.tsx
      (app)/cafes/[cafeId]/{board,listing,stations,settings,team,preview,photos}/page.tsx
      (app)/ops/page.tsx, (app)/ops/new-cafe/page.tsx
      terms/page.tsx, privacy/page.tsx, robots.ts, not-found.tsx, error.tsx, globals.css
    components/           ClientShell, AppShell, SessionGate, ShellLoading, AccountMenu, Dropdown, StateMessage
                          (EmptyState, ErrorState), Banner, Badge, Skeleton, ConfirmButton, useInPlace.ts, copy.ts;
                          LegalPage; Sheet, useFocusAfterChange.ts; form/ (Form, fields, SaveRow, useForm.ts, copy.ts)
    features/auth/        SignInScreen, PhoneForm, CodeForm, useSecondsUntil.ts, copy.ts (+ test)
    features/cafes/       queries.ts, home.ts (+ test), stations.ts (+ test), HomeRedirect, CafesScreen, CafeSwitcher,
                          CafeNav, CafeScreen (what every screen inside a cafe waits for), CheckInvitations,
                          CafeOverviewScreen, PublicPageLink, summaries.tsx, copy.ts (+ test)
    features/board/       queries.ts, floor.ts, alerts.ts, attention.ts, search.ts, blocks.ts, upcoming.ts,
                          copy.ts (+ tests, test-booking.ts), sound.ts, useAlertSound.ts, useTabTitle.ts, useWakeLock.ts, BoardScreen,
                          NewBookings, SeenButton, SoundOff, WatchTools, CodeSearch, FloorView, StationRow, ListView,
                          BookingCard, BookingActions, MoreTime, MoveSeat, action-parts.tsx,
                          NeedsAttention, BookingsInTheWay, WalkInSheet, BlockSheet, StationSheet
    features/listing/     queries.ts, coordinates.ts, details.ts, hours.ts, games.ts (+ tests), ListingScreen,
                          DetailsForm, PositionFields, AreaField, HoursForm, GamesPicker, copy.ts
    features/stations/    queries.ts, labels.ts, tier.ts (+ tests), StationsScreen, TierCard, TierForm, StationRow,
                          ServiceSwitch, AddStations, copy.ts
    features/settings/    queries.ts, closures.ts (+ test), SettingsScreen, AppBookingsSwitch, Approval, RulesForm,
                          Closures, copy.ts
    features/photos/      queries.ts, photos.ts, copy.ts (+ tests), shrink.ts (draws a photo smaller), PhotosScreen,
                          AddPhotos, ListedPhotos
    features/team/        queries.ts, members.ts (+ test), TeamScreen, Members, Invites, InviteForm, LeaveCafe, copy.ts
    features/preview/     queries.ts, PreviewScreen, PublicListing, Checklist, TermsAcceptance, PublishControls,
                          Suspension, copy.ts
    features/ops/         queries.ts, new-cafe.ts, copy.ts (+ tests), OperatorScreen (what keeps others out),
                          NewCafeScreen, AttentionScreen, AttentionList, CafeCancellations, PlayerNumber
    providers/            QueryProvider, SessionProvider, CafeProvider
    config/site.ts        name (working title), the legal entity, the founder's support WhatsApp and email
                          (placeholders)
    lib/                  env.ts (+ test), clock.ts, useNow.ts, repositories.ts, errors.ts, save-error.ts (+ test),
                          format.ts, local-time.ts (+ tests), numbers.ts
```

`floor.ts` (each station's state from the bookings and `now`, and where a booking can move), `attention.ts` (which bookings nobody has settled), `blocks.ts` (the lengths on offer, and a block as it is typed), `upcoming.ts` (the bookings a change would have to wait for), `closures.ts`, `photos.ts` (the size of an upload, a photo moved in the list), `alerts.ts` (which bookings are new, when to sound, when to repeat), `search.ts`, `coordinates.ts` and `labels.ts` (expanding "PC-01 to PC-12") are pure and tested with Vitest. Screens compose hooks and components and hold no rules of their own.

## The end-to-end tests

They run in Chromium over a fixtures build: `NEXT_PUBLIC_GOG_DATA_SOURCE=fixtures pnpm --filter @gog/partner build`, then `pnpm --filter @gog/partner e2e`, after one `pnpm --filter @gog/partner exec playwright install chromium` per machine. CI runs them right after its fixtures build.

`e2e/operator.spec.ts` (M2) is the milestone's acceptance at 360 px: the operator starts a draft cafe, sets its week, adds a tier and stations and invites the owner; the owner signs in, joins, opens the preview and accepts the terms; the operator publishes, and the cafe reads Listed with app bookings Off. It is one test, because the sample world lives in the page and a reload starts it again. `e2e/public-pages.spec.ts` checks the pages anyone can open.

`e2e/photos.spec.ts` (M6), at 360 px too: the operator picks two photos of 4,000 by 3,000 pixels and a text file for the draft, sees them made smaller, uploads, reorders with the keyboard, sees the cover in the preview and removes one; an owner is not offered the page, and is turned away from it.

`e2e/smoke.spec.ts` (M3 to M5) signs in as the staff persona (`+91 99999 00003`, code 123456); lands on Pixel Den's board; sees the sample unacknowledged booking in the banner, the tab's title and next on its station, and marks it seen; searches its code and finds it; puts a walk-in on a free PS5 Lounge station for one hour in two taps and sees the station in use (M4); checks the sample booking in, moves it to another station, where the one with the walk-in cannot be chosen, and completes it (M5); signs out. The page's clock is set to a Saturday evening, because the sample bookings are placed around it and the board shows the cafe's opening day.

## Acceptance

- `NEXT_PUBLIC_GOG_DATA_SOURCE=fixtures pnpm --filter @gog/partner build` succeeds with no Supabase; `start` serves `/sign-in`, `/terms`, `/privacy` and `/robots.txt` with status 200 and `X-Robots-Tag: noindex, nofollow`.
- The same build with `VERCEL_ENV=production` fails, naming the fixtures rule.
- A build with `NEXT_PUBLIC_GOG_DATA_SOURCE=supabase`, a URL and `NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_secret_probe` fails at config time, naming the key rule, before anything is bundled.
- `pnpm --filter @gog/partner typecheck` passes with no environment variables set; `typecheck`, `lint`, `test` and `e2e` pass.
- No import of `@supabase/supabase-js`, `@supabase/ssr`, `next/headers`, `@gog/data/booking`, the `@gog/data` root or `createBookingRepository`, and no `'use server'`, anywhere under `apps/partner/src` (lint enforces).
- By hand, on a phone at 360 px and on a 1366 by 768 counter screen: the milestone checks of `iteration-2/01-scope.md`.
