# God of Gaming (working title)

A booking aggregator for gaming cafes in India, starting in Bengaluru. Players find a cafe, see its PC tiers, consoles, games, prices and hours, hold seats for their squad in the app and confirm. The website showcases cafes and promotions and sends people to the app.

The research behind the product is in [the report](https://claude.ai/artifact/RJfi7JsMSucfHGEvGhYejQ) (Claude Doc) with its evidence under `research_notes/`. Decisions are recorded in [`docs/adr/`](docs/adr/README.md); the build target for the current iteration is in [`docs/spec/`](docs/spec/README.md).

## What is in the repository

| Path                                          | Package        | What                                                                                                                                                                                                                                                                             |
| --------------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`                                    | `@gog/web`     | Next.js 16 showcase website: cafes, areas, events, download, for cafes. No booking, no accounts (ADR 0004).                                                                                                                                                                      |
| `apps/player`                                 | `@gog/player`  | Expo SDK 58 player app: explore, cafe detail, squad booking (hold → confirm), my bookings, phone OTP sign-in.                                                                                                                                                                    |
| `apps/partner`                                | `@gog/partner` | Next.js 16 partner dashboard for cafe owners, staff and the founder (ADR 0013). Iteration 2: from a new draft to a listed cafe (M2), the counter board (M3), blocks, closures and app-booking settings (M4), check-in, no-shows and moving a squad (M5), and photos (M6) so far. |
| `packages/domain`                             | `@gog/domain`  | Zod schemas, types and pure rules (prices, slots, opening hours, booking validation). No I/O.                                                                                                                                                                                    |
| `packages/data`                               | `@gog/data`    | Repository interfaces with Supabase and fixture implementations, generated database types, mappers, auth gateway.                                                                                                                                                                |
| `packages/tsconfig`, `packages/eslint-config` |                | Shared TypeScript and ESLint configuration.                                                                                                                                                                                                                                      |
| `supabase/`                                   |                | Postgres migrations, SQL functions, RLS policies, pgTAP tests, seed, the Send SMS hook, and a no-Docker local shim.                                                                                                                                                              |
| `scripts/figma-board`                         |                | Draws the player app in Figma from its code: every state of every route, the flow and the tokens (`pnpm board:build`).                                                                                                                                                           |
| `docs/`                                       |                | ADRs, the iteration spec, and design notes (`docs/design`).                                                                                                                                                                                                                      |

## Prerequisites

- Node 22 (`.nvmrc`), pnpm 10 (`corepack enable` or `npm i -g pnpm`).
- For database work: either Docker (full local Supabase stack via the Supabase CLI) or Homebrew Postgres 17 for the schema-only path below. Supabase CLI 2.116.0, the version CI installs (`.github/workflows/ci.yml`). Homebrew no longer installs it: on 16 November 2026 `brew install supabase/tap/supabase` installs v3 (3.1.0) and `supabase/tap/supabase@2` installs 2.122.1, so run the pinned version with `npx supabase@2.116.0 <command>`; upgrade local and CI together, not to v3 on its own (v3 changes the default target and the `--local`/`--db-url` flags). To run the SQL tests without Docker you need the `pgtap` extension; Homebrew has no formula, so build it from source against `postgresql@17` (`make PG_CONFIG="$(brew --prefix postgresql@17)/bin/pg_config" && make install`, then `cpanm TAP::Parser::SourceHandler::pgTAP` for `pg_prove`), or run them with Docker (`pnpm db:test`).
- For the player app: Xcode 26.4 or later (iOS simulator; the minimum for Expo SDK 58) or Android Studio, and EAS CLI (`npm i -g eas-cli`) for cloud builds.

## Getting started

```bash
pnpm install
```

```bash
pnpm check
```

Run the website with sample data, no backend needed:

```bash
GOG_DATA_SOURCE=fixtures pnpm dev:web
```

Then open http://localhost:3000. To point at a Supabase project instead, copy `apps/web/.env.example` to `apps/web/.env.local`, set `GOG_DATA_SOURCE=supabase` and fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the anon key only; the app refuses a service-role key at startup).

Run the player app (needs a development build on a simulator; the first time, `pnpm --filter @gog/player ios`):

```bash
pnpm dev:player
```

Copy `apps/player/.env.example` to `apps/player/.env` first. With `EXPO_PUBLIC_DATA_SOURCE=fixtures` the catalog and booking flow work against in-memory sample data.

Run the partner dashboard with sample data, no backend needed, on port 3001 (the website keeps 3000, so `pnpm dev` runs both):

```bash
NEXT_PUBLIC_GOG_DATA_SOURCE=fixtures pnpm dev:partner
```

Then open http://localhost:3001 and sign in with the code 123456 and a sample number: `99999 00002` owns two cafes, `99999 00003` is on the staff of one, `99999 00009` is the platform operator, and any other number has no cafe. Its environment is described in `apps/partner/.env.example`: everything it reads is public and inlined into the browser bundle, so `next.config.ts` refuses a service-role key before anything is built, and on Vercel it refuses sample data on the production deployment (`docs/spec/09-partner-app.md`).

## Database

With Docker:

```bash
pnpm db:start
```

```bash
pnpm db:reset
```

```bash
pnpm db:test
```

Without Docker (schema, seed, SQL tests and type generation; no Auth, Storage or API). `pnpm db:local:types` runs the generator the Supabase CLI would start in a container (`@supabase/postgres-meta`, a root devDependency pinned to the CLI's image version) directly with Node. `db:types` and `db:local:types` both finish by formatting the file with the repository's Prettier, so it comes out the same with or without Docker. `pnpm db:local:test` reports the SQL tests as skipped until the `pgtap` extension is installed (see Prerequisites):

```bash
pnpm db:local:up && pnpm db:local:reset
```

```bash
pnpm db:local:test
```

```bash
pnpm db:local:types
```

Pointing at a real project: create a Supabase project in `ap-south-1` (Mumbai), run `supabase link --project-ref <ref>` and `supabase db push`, then set the URL and anon key in the apps' env files. Production needs a custom domain for the API (ADR 0003).

## Scripts

`pnpm dev`, `build`, `lint`, `typecheck`, `test`, `check` (lint + typecheck + test), `format`, `format:check`, and the `db:*` scripts above. Every package has `lint` and `typecheck` except the two config-only ones (`@gog/eslint-config` has `lint`, `@gog/tsconfig` has neither); the domain, data, web, player and partner packages have `test` (the player's covers its pure helpers). `pnpm dev:web` and `pnpm dev:partner` start one app each. The partner app also has `check:gate`, which loads its `next.config.ts` once per case to prove the build-time gate, and `e2e`, which runs Playwright over a build on sample data (`docs/spec/09-partner-app.md`, The end-to-end tests). The Send SMS hook (`supabase/functions/send-sms`) is a Deno function outside the workspace: `npx deno@2.1.14 test supabase/functions/send-sms` runs its tests without installing Deno. The player app also has `run doctor` (`expo-doctor`; `pnpm doctor` without `run` is pnpm's own command) and `assets` (regenerates the icon PNGs). `board:build`, `board:preview` and `board:check` build, inspect and check the Figma board of the player app; it is a tool to run on demand, outside `pnpm check` and CI ([`scripts/figma-board/README.md`](scripts/figma-board/README.md)).

## Testing against a real Supabase stack

`pnpm check` runs the fixture implementations of `@gog/data` and skips the Supabase contract suites. To run those too, point them at a seeded stack (`pnpm db:start` with Docker, or a hosted project with the seed applied) and set `GOG_TEST_SUPABASE_URL` and `GOG_TEST_SUPABASE_ANON_KEY` (`supabase status -o env` prints both as `API_URL` and `ANON_KEY`); the suites sign in with the test numbers below, whose operator needs the statement below too. The booking suite holds and then cancels Pixel Den Standard PC seats one week ahead, and the partner suite edits Level Up Lounge and its team and puts them back (only its owner's acceptance of the partner terms stays), so use a stack nobody else is working on. CI does this on every run.

`supabase/config.toml` has five test numbers that sign in with `123456` on a local stack: a player, a cafe owner, a staff member, someone with no cafe, and an operator (`docs/spec/08-sample-data.md`, Test numbers). The seed invites the owner and the staff member, so they join their cafes at their first sign-in. It never makes anyone an operator (ADR 0014); on a local stack, do that once after the start:

```sh
npx supabase@2.116.0 db query --local "insert into public.platform_operators (phone) values ('919999900009') on conflict do nothing"
```

These numbers are public, so never add them to a hosted project; set `GOG_TEST_SUPABASE_PHONE`, `GOG_TEST_SUPABASE_OWNER_PHONE`, `GOG_TEST_SUPABASE_STAFF_PHONE`, `GOG_TEST_SUPABASE_STRANGER_PHONE`, `GOG_TEST_SUPABASE_OPERATOR_PHONE` and `GOG_TEST_SUPABASE_OTP` to that project's own test numbers and code instead.

## How we work

Read [`CONTRIBUTING.md`](CONTRIBUTING.md). In short: small pull requests, Conventional Commits, CI must pass, decisions go in an ADR, the spec says what to build.

CI (`.github/workflows/ci.yml`) runs on every pull request and push to `main`: `check` scans the pushed commits for secrets (gitleaks), installs with a frozen lockfile, checks formatting, lints, typechecks and tests every package, builds the website and the partner app against fixtures, runs the partner app's end-to-end tests over that build, checks that the partner app's build refuses sample data in production and a service-role key and proves every rule of its build gate case by case, lints and tests the Send SMS hook with Deno, and runs `expo-doctor` against the lockfile's own Expo dependency map; `database` starts the local stack with Supabase CLI 2.116.0, applies the migrations and seed, makes the operator test number an operator, runs the pgTAP tests, fails if `packages/data/src/database.types.ts` differs from the generated types, and runs the `@gog/data` contract suites against the real PostgREST and GoTrue. A weekly workflow (`.github/workflows/expo-sdk-patches.yml`) reports when Expo has published newer SDK patches than the lockfile has, so a new Expo release never fails a pull request. VS Code users get Prettier on save, ESLint per package and the recommended extensions from `.vscode/`.

## Status

Iteration 1 (foundations): see `docs/spec/01-product-scope.md` for what is in and out. Iteration 2, the partner dashboard, is planned in `docs/spec/iteration-2/` and being built milestone by milestone: M0 (foundations), M1 (sign in and see my cafes), M2 (list, staff and publish a cafe), M3 (the counter board), M4 (walk-ins, closures and the app-bookings switch), M5 (check-in, no-shows and completing a visit), M6 (photos) and M7 (deleting an account) are built. Nothing here is deployed yet. The sample cafes are fictional.

## Open decisions for the founder

- Decided on 16 November 2026: the partner surface for cafes is a Next.js web app, `apps/partner`, with an Expo partner app possibly later ([ADR 0013](docs/adr/0013-partner-dashboard-on-the-web.md)). Iteration 2 builds it; the plan, with its own open decisions, is in [`docs/spec/iteration-2/`](docs/spec/iteration-2/README.md).
- Product name and domain (the report flagged "God of Gaming" for a trademark check); the legal entity that DLT registration, the partner terms and organisation store accounts need, which comes first; Apple and Google developer accounts, individual or organisation (a personal Google Play account needs a 14-day closed test with 12 testers before production); the Supabase projects. [`docs/spec/iteration-2/07-launch.md`](docs/spec/iteration-2/07-launch.md) lists each with its cost, lead time and what it blocks, and [`01-scope.md`](docs/spec/iteration-2/01-scope.md) has the iteration's open decisions with recommendations.
