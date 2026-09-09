import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getGamedayDetail, getGroup, getGroupPlayerMeta, getMyProfile, getRoster } from "@/lib/data";
import { getGamedayTeamStrength } from "@/app/actions/stats";
import { GamedayRealtimeRefresh } from "@/components/RealtimeRefresh";
import { getServerT } from "@/lib/i18n/server";
import { GamedayView } from "./GamedayView";

export default async function GamedayPage({ params }: { params: Promise<{ id: string; gid: string }> }) {
  const { id, gid } = await params;

  const [profile, group, detail, roster, playerMeta, teamStrength] = await Promise.all([
    getMyProfile(),
    getGroup(id),
    getGamedayDetail(gid),
    getRoster(id),
    getGroupPlayerMeta(id),
    getGamedayTeamStrength(gid),
  ]);
  if (!profile) redirect("/login");
  if (!group) notFound();
  if (!detail || detail.gameday.group_id !== id) notFound();
  const { t } = await getServerT();

  const isManager =
    detail.gameday.creator_id === profile.id ||
    group.creator_id === profile.id ||
    (playerMeta[profile.id]?.isManager ?? false);

  // Stricter than isManager above: a gameday-only creator who isn't also a
  // true group manager does NOT qualify — per-player scores are gated to
  // this tier only, with no regular-member reveal option at all (unlike
  // group strength below).
  const isTrueGroupManager = group.creator_id === profile.id || (playerMeta[profile.id]?.isManager ?? false);

  // Managers always see it; regular members only if the group's manager
  // turned the display_options.group_strength toggle on. Computed either
  // way above (cheap), but only forwarded to the client when allowed —
  // same "strip before it reaches a non-manager's page" approach used for
  // rating weights.
  const canSeeGroupStrength = isManager || (group.display_options.group_strength ?? false);

  // Per-player scores are stripped server-side here — never passed to a
  // non-true-manager's props at all, regardless of what the client does
  // with them (matches the ratingWeight-stripping precedent elsewhere).
  const visibleTeamStrength = canSeeGroupStrength
    ? (teamStrength ?? []).map((ts) => (isTrueGroupManager ? ts : { ...ts, perPlayer: {} }))
    : null;

  return (
    <main className="max-w-md mx-auto w-full px-4 pb-28 pt-5">
      <header className="flex items-center justify-between mb-1">
        <Link href={`/group/${id}`} className="text-[var(--muted)] text-sm" prefetch>
          {t("common.backArrow")} {group.name}
        </Link>
        <span className="w-12" />
      </header>
      <h1 className="font-bold text-xl mb-4">{detail.gameday.name}</h1>

      <GamedayRealtimeRefresh gamedayId={gid} />

      <GamedayView
        group={group}
        detail={detail}
        roster={roster}
        myUserId={profile.id}
        isManager={isManager}
        isTrueGroupManager={isTrueGroupManager}
        teamStrength={visibleTeamStrength}
      />
    </main>
  );
}
