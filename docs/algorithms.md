# Algorithms

## Sport configuration

[`lib/sports.ts`](../lib/sports.ts) is the single source of truth for each sport's rating attributes: key, labels (English and Hebrew), scale, and weight. Weights for a sport sum to 1. Basketball uses eight equally weighted skills (1–5); soccer and volleyball add an "Overall" field (1–10) with the largest weight.

## Rating aggregation

Implemented in [`aggregateRatings`](../lib/stats.ts).

1. For each attribute, compute a weighted mean over the ratings that included it. Each rating's weight is 1 unless the rater was granted 2x or 3x, or it is a manager inspection rating.
2. Compute a cross-attribute score in 0..1 by weighting the normalized attribute means, **renormalizing the weights over only the attributes that were rated**. A player rated on a single attribute therefore gets a fair score rather than a score pulled toward zero.
3. Display value: `70 + score * 30`, rounded.

Rater counts are plain headcounts and are not inflated by weights.

## Feature vectors

[`buildFeatureVectors`](../lib/stats.ts) builds one vector per player: each attribute normalized across the pool (unrated attributes default to the scale midpoint), the overall score scaled by `sqrt(2 * number of attributes)` so overall strength is not drowned out by the many attribute dimensions, height scaled by 0.6, and gender (soft dimension) scaled by 0.4.

## Team balancing

Implemented in [`balanceTeams`](../lib/balancing.ts).

**Objective:** for each dimension, take the variance of the teams' mean values; sum across dimensions. Teams are compared by per-player mean, so a smaller team is not judged weaker for having fewer players. Each violated restriction adds a penalty of 1000, so restrictions dominate fine-grained balance.

**Team sizes:** `gamedayTeamSizes` supports two modes. In `reserves` mode it keeps the number of full teams and spreads the remainder as reserves. In `extra_team` mode every team stays at the chosen size except one smaller last team.

**Search:**
1. Seed with a snake draft by overall strength (first restart) or a shuffled order.
2. Run pairwise-swap local search (swapping players across teams preserves team sizes) until no swap lowers the cost.
3. Repeat for 40 restarts. All but the first optimize a slightly jittered copy of the features, because testing showed an un-jittered search converges to the same partition regardless of seed. Every candidate is then scored against the true, un-jittered cost.
4. Deduplicate partitions, keep those within an epsilon of the best (`max(0.4 * best, 0.02)`), and pick one with a seeded RNG. The re-roll button changes the seed.

This is a heuristic, not an exact optimizer. Restrictions are satisfied whenever the search finds a zero-violation partition, since the penalty is far larger than the epsilon window.

## Archetypes (basketball)

[`computeArchetype`](../lib/archetype.ts) scores each candidate archetype (Sharpshooter, Slasher, Floor General, ...) from weighted signals over the player's skill averages and picks the highest, plus a tier (Superstar down to Benchwarmer) from the mean skill level.

## Legacy: brackets

[`lib/bracket.ts`](../lib/bracket.ts) generates round-robin schedules, standings and a 4-team knockout. It belongs to the original tournament version, is exercised by `scripts/test-balance.ts`, and is not used by the current group and game-day screens.

## Verification

`npm run test:balance` runs offline checks (no database) for balancing (sizes, evenness, restrictions, re-roll variety, gender spread), brackets and archetypes.
