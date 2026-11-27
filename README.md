# Picked Up

A mobile-first web app for running recurring pickup-sports communities (basketball, soccer, volleyball). Members join a persistent group, rate each other anonymously, and managers open game days that are split into balanced teams.

**Status:** working application, used with a small real community. Not load-tested.
**Setup:** see [DEPLOYMENT.md](DEPLOYMENT.md).

## Overview

Friend groups that play pickup games regularly tend to have the same problems: uneven teams, arguments over who is good, and organizers doing the roster by hand. Picked Up addresses this with:

- **Groups** that persist over time. A group has one sport, a 5-letter join code, an owner and optional co-managers.
- **Anonymous peer ratings.** Players rate each other on sport-specific attributes. Nobody, including the managers, can see who gave which score.
- **Game days** that managers create on demand. Players join (or self-join up to a cap), and the app generates teams balanced across skills, height and gender, honoring "keep apart" and "keep together" requests.

## Features (implemented)

| Area | What the code does |
|---|---|
| Accounts | Username + password login (no real email needed), profile with photo, height, weight, gender, optional recovery email, password reset |
| Groups | Create or join by code; owner and co-manager roles; remove members; per-group display settings controlling what ratings members can see |
| Sports | Basketball, soccer and volleyball, each with its own weighted rating attributes (single config in [`lib/sports.ts`](lib/sports.ts)) |
| Ratings | Partial, editable, anonymous ratings; managers can grant a member 2x or 3x rating weight and submit their own weighted "inspection" rating |
| Player cards | Overall (shown on a 70–100 scale), per-attribute averages, radar chart, best and worst attribute; basketball players also get an NBA2K-style archetype |
| Game days | Date, team size and split mode (reserves or one smaller extra team); members and one-off guests; waitlist with auto-promotion; optional `max_players` self-join cap |
| Team generation | Multi-dimensional balancer, re-roll, manual swap, team renaming |
| Cleanup | A daily cron deletes game days after their date has passed |
| Localization | English and Hebrew |
| Installable | PWA manifest for adding to a phone's home screen |

## Architecture

```mermaid
flowchart LR
  Browser["Browser / PWA<br/>Next.js App Router, React 19"]
  Actions["Server actions<br/>app/actions/*"]
  Lib["Pure logic<br/>lib/balancing, stats, sports, archetype"]
  DB[("Supabase Postgres<br/>RLS + SQL functions")]
  Auth["Supabase Auth"]
  Store["Supabase Storage<br/>avatars"]
  Cron["Vercel Cron<br/>/api/cron/expire-gamedays"]

  Browser -->|"user session, RLS-limited reads"| DB
  Browser --> Auth
  Browser --> Store
  Browser -->|"mutations"| Actions
  Actions -->|"service role, after manager checks"| DB
  Actions --> Lib
  Cron -->|"CRON_SECRET"| DB
```

Key points (details in [docs/architecture.md](docs/architecture.md)):

- **Anonymity is enforced in the database.** Row-level security lets a user read only their own rating rows. All aggregation (averages, overall, archetype, balancing vectors) runs on the server with the service-role client, so raw ratings never reach the browser.
- **Authorization lives in server actions** (`requireGroupManager`, `requireGamedayManager` in [`app/actions/_shared.ts`](app/actions/_shared.ts)) and in RLS policies and SQL helpers.
- **Self-join is race-safe.** `join_gameday` is a SQL function that locks the game day so the player cap cannot be exceeded by concurrent joins.
- **Sport behavior is data, not code.** Rating forms, aggregation, radar charts and balancing read attribute lists and weights from `lib/sports.ts`.

## Technical approach

- **Rating aggregation** ([`lib/stats.ts`](lib/stats.ts)): per-attribute weighted means, then a weighted cross-attribute score renormalized over only the attributes that were actually rated, so partial ratings are not dragged toward zero.
- **Team balancing** ([`lib/balancing.ts`](lib/balancing.ts)): minimizes the variance of per-team feature means across every dimension (skills, height, gender), with a large penalty for violated restrictions. It uses snake-draft seeding, pairwise-swap local search, 40 jittered restarts, and a pick among near-optimal distinct partitions so re-rolls differ. See [docs/algorithms.md](docs/algorithms.md).
- **Archetypes** ([`lib/archetype.ts`](lib/archetype.ts)): signal-weighted scoring of a basketball skill profile.

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Framer Motion, html-to-image |
| Backend / data | Supabase (Postgres, Auth, Storage, Row-Level Security, SQL functions), zod |
| Hosting | Vercel (including a daily cron) |
| Tooling | tsx for scripts, GitHub Actions for type-check and logic checks |

## Repository structure

```
app/                  Next.js routes and server actions (app/actions)
components/           Shared UI components
lib/                  Pure logic (balancing, stats, sports config, archetypes, i18n) and Supabase clients
scripts/              seed.ts (demo data) and test-balance.ts (offline logic checks)
supabase/             schema.sql (fresh install) and numbered migrations
docs/                 Architecture and algorithm notes; docs/legacy holds the one-time v1 migration guide
public/               PWA manifest and icons
```

## Getting started

Full steps, including Supabase and Vercel setup, are in [DEPLOYMENT.md](DEPLOYMENT.md). In short:

```bash
cp .env.local.example .env.local   # fill in Supabase keys
npm install
npm run dev                        # http://localhost:3000
```

Run `supabase/schema.sql` in your Supabase SQL editor first and turn off "Confirm email".

```bash
npx tsc --noEmit          # type-check
npm run test:balance      # offline checks for balancing, bracket and archetype logic
npm run seed              # optional: demo players, groups and a sample game day (needs real keys)
```

## Limitations

- The only automated tests are the offline logic checks in `scripts/test-balance.ts`; there are no UI or database integration tests.
- Ratings are subjective peer input; the balancer is only as good as that data.
- [`lib/bracket.ts`](lib/bracket.ts) (round-robin and knockout scheduling) is left over from the original tournament version. It is covered by the offline checks but is not used by the current group and game-day screens.
- The balancer is a heuristic local search, not an exact optimizer.

## Project history

The project started as a single basketball tournament app for a friend group and was migrated to persistent multi-sport groups with on-demand game days ([`supabase/migrations/0002_to_groups_multisport.sql`](supabase/migrations/0002_to_groups_multisport.sql)). The one-time guide for that data migration is kept in [docs/legacy](docs/legacy/schema-update-guide.md).

## License

No license has been specified for this repository.
