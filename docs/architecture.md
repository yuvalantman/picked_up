# Architecture

## Overview

Picked Up is a Next.js 15 (App Router) application backed by Supabase. There is no separate API server: the browser talks to Supabase directly for RLS-limited reads, and to Next.js server actions for anything privileged.

```mermaid
flowchart TB
  subgraph Client
    UI["React pages and components<br/>app/, components/"]
  end
  subgraph Server["Next.js server (Vercel)"]
    SA["Server actions<br/>app/actions/auth, group, gameday, rating, stats"]
    Guards["Authorization helpers<br/>app/actions/_shared.ts"]
    Logic["lib/stats, balancing, sports, archetype"]
    Cron["GET /api/cron/expire-gamedays"]
  end
  subgraph Supabase
    PG[("Postgres<br/>tables + RLS + SQL functions")]
    AU["Auth"]
    ST["Storage: avatars"]
  end
  UI -->|"anon key + user session"| PG
  UI --> AU
  UI --> ST
  UI --> SA
  SA --> Guards
  SA --> Logic
  SA -->|"service role"| PG
  Cron -->|"service role"| PG
```

## Data model

Defined in [`supabase/schema.sql`](../supabase/schema.sql) (fresh install) with later changes in [`supabase/migrations`](../supabase/migrations).

| Table | Purpose |
|---|---|
| `profiles` | One row per user: display name, photo, height, weight, gender |
| `groups` | A community: code, name, `sport` (basketball, soccer or volleyball), creator, `display_options` JSON |
| `group_players` | Membership, plus `rating_weight` (1, 2 or 3) and `is_manager` (co-manager) |
| `ratings` | One row per rater and ratee, with `values` JSON, `weight` and `source` |
| `gamedays` | A game day in a group: date, team size, split mode, optional `max_players` |
| `gameday_participants`, `gameday_guests`, `gameday_guest_ratings`, `gameday_waitlist`, `gameday_restrictions` | Who is playing, one-off guests, the waitlist, and keep-apart or keep-together pairs |
| `teams`, `team_members` | Generated teams |

## Anonymous ratings

- RLS policy `ratings_select_own` lets a user read only the rows they wrote. Inserts and updates are limited to the user's own rows, with `weight = 1` and `source = 'normal'` enforced by the policy.
- Averages, overall scores, archetypes and balancing vectors are computed in server actions ([`app/actions/stats.ts`](../app/actions/stats.ts), [`lib/stats.ts`](../lib/stats.ts)) using the service-role client. The browser only receives aggregates, filtered by the group's `display_options`.
- Rating weight above 1 is never trusted from the client: [`upsertRating`](../app/actions/rating.ts) looks up the rater's `rating_weight` on the server. Only the manager-inspection action writes `source = 'manager'`, and it re-verifies the caller is a manager.

## Authorization

- A group has one immutable owner (`creator_id`). Co-managers (`is_manager`) get the same day-to-day powers except deleting the group.
- Server actions call `requireGroupManager` or `requireGamedayManager` before using the service-role client, so the elevated client is only used after an explicit check.
- SQL helper functions (`is_group_member`, `is_group_owner`, `is_gameday_manager`, ...) back the RLS policies.

## Game day lifecycle

1. A manager creates a game day (date, team size, split mode, optional cap).
2. Members join (or self-join through the `join_gameday` SQL function, which locks the row so concurrent joins cannot exceed `max_players`). Extra people go on the waitlist and are promoted automatically when someone leaves.
3. A manager adds one-off guests and "keep apart / keep together" restrictions, then generates teams ([docs/algorithms.md](algorithms.md)). They can re-roll, swap players or move them by hand.
4. A daily Vercel cron ([`vercel.json`](../vercel.json)) calls `/api/cron/expire-gamedays`, guarded by `CRON_SECRET`, to delete game days whose date has passed.

## Configuration

Environment variables (see [`.env.local.example`](../.env.local.example)): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only), `NEXT_PUBLIC_APP_EMAIL_DOMAIN`, `NEXT_PUBLIC_SITE_URL`, `CRON_SECRET`.

Usernames map to synthetic emails (`username@<NEXT_PUBLIC_APP_EMAIL_DOMAIN>`), so Supabase's "Confirm email" must be off. Changing the domain on a live deployment would break existing logins.
