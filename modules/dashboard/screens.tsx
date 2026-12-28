import { notFound } from "next/navigation";
import { createAdminClient } from "@/core/db/admin";
import type { ModuleScreen } from "@/core/modules/types";
import { brandAlerts, ownVideos, videoDetail } from "@/core/engine/queries";
import { PLATFORM_LABELS, type Platform } from "@/core/platforms/types";
import { PageHeader, EmptyState } from "@/components/app/page-header";
import { Notice } from "@/components/app/notice";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SeriesChart } from "@/components/app/charts";
import { VideoTable } from "@/components/app/video-table";
import { ActionButton } from "@/components/app/action-button";
import { ScoreBadge } from "@/components/app/score-badge";
import { fmtCompact, fmtDate, fmtDay, fmtDecimal, fmtDateTime, fmtDuration, fmtInt, fmtPct, fmtScore } from "@/lib/format";
import { formatLabel, platformLabel } from "@/lib/labels";
import { resolveAlertAction } from "./actions";
import Link from "next/link";
import { daysAgoDate } from "@/lib/dates";

const BrandDashboard: ModuleScreen = async ({ brandId }) => {
  const admin = createAdminClient();
  const since = daysAgoDate(28);
  const [{ data: accounts }, { data: daily }, videos, alerts] = await Promise.all([
    admin.from("platform_accounts").select("id, platform, handle, display_name, status, last_synced_at, source_channels(follower_count)").eq("brand_id", brandId).neq("status", "disconnected"),
    admin.from("account_daily_metrics").select("platform_account_id, day, views, engaged_views, subscribers_gained, subscribers_lost, followers").eq("brand_id", brandId).gte("day", since).order("day"),
    ownVideos(brandId, { limit: 30 }),
    brandAlerts(brandId),
  ]);

  const days = [...new Set((daily ?? []).map((d) => d.day))].sort();
  const accountById = new Map((accounts ?? []).map((a) => [a.id, a]));
  const chart = days.map((day) => {
    const row: Record<string, number | string | null> = { x: fmtDay(day) };
    for (const d of (daily ?? []).filter((r) => r.day === day)) {
      const acc = accountById.get(d.platform_account_id);
      if (!acc) continue;
      // YouTube brand channels: engaged views (former definition) when available.
      const value = acc.platform === "youtube" ? (d.engaged_views ?? d.views) : d.views;
      if (value != null) row[acc.platform] = ((row[acc.platform] as number | null) ?? 0) + value;
    }
    return row;
  });
  const platforms = [...new Set((accounts ?? []).map((a) => a.platform))];

  return (
    <div className="space-y-6">
      <PageHeader title="Tableau de bord" description="28 derniers jours. YouTube : vues engagées (ancienne définition) pour vos chaînes." />
      {(accounts ?? []).length === 0 ? (
        <EmptyState title="Aucun compte connecté">
          Connectez vos comptes dans <Link className="underline" href={`/b/${brandId}/settings`}>Réglages de la marque</Link>.
        </EmptyState>
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          {(accounts ?? []).map((a) => {
            const rows = (daily ?? []).filter((d) => d.platform_account_id === a.id);
            const views = rows.reduce((s, r) => s + ((a.platform === "youtube" ? (r.engaged_views ?? r.views) : r.views) ?? 0), 0);
            const net = rows.reduce((s, r) => s + (r.subscribers_gained ?? 0) - (r.subscribers_lost ?? 0), 0);
            const followers = (a.source_channels as unknown as { follower_count: number | null } | null)?.follower_count;
            return (
              <Card key={a.id}>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between text-sm">
                    <span>{PLATFORM_LABELS[a.platform as Platform]} · {a.display_name ?? a.handle}</span>
                    {a.status !== "active" && <Badge variant="destructive">{a.status === "expired" ? "à reconnecter" : "erreur"}</Badge>}
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-3 gap-2 text-sm">
                  <div><div className="text-lg font-semibold">{fmtCompact(views || null)}</div><div className="text-xs text-muted-foreground">vues 28 j</div></div>
                  <div><div className="text-lg font-semibold">{a.platform === "youtube" ? (net >= 0 ? `+${fmtInt(net)}` : fmtInt(net)) : "—"}</div><div className="text-xs text-muted-foreground">abonnés nets</div></div>
                  <div><div className="text-lg font-semibold">{fmtCompact(followers)}</div><div className="text-xs text-muted-foreground">abonnés</div></div>
                  <div className="col-span-3 text-xs text-muted-foreground">Synchronisé : {fmtDateTime(a.last_synced_at)}</div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      <Card>
        <CardHeader><CardTitle className="text-base">Vues par jour</CardTitle></CardHeader>
        <CardContent>
          <SeriesChart data={chart} series={platforms.map((p) => ({ key: p, label: PLATFORM_LABELS[p as Platform] }))} />
        </CardContent>
      </Card>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base">Vos dernières publications</CardTitle></CardHeader>
          <CardContent><VideoTable videos={videos} brandId={brandId} showChannel={false} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Alertes</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {alerts.length === 0 && <p className="text-sm text-muted-foreground">Aucune alerte ouverte.</p>}
            {alerts.map((al) => {
              const videoId = (al.payload as Record<string, unknown>)?.videoId;
              return (
                <div key={al.id} className="rounded-md border p-2 text-sm">
                  <div className="font-medium">{al.title}</div>
                  {al.body && <div className="text-xs text-muted-foreground">{al.body}</div>}
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-muted-foreground">{fmtDate(al.created_at)}</span>
                    {typeof videoId === "string" && <Link className="underline" href={`/b/${brandId}/m/dashboard/video/${videoId}`}>Voir la vidéo</Link>}
                    <ActionButton size="sm" variant="ghost" className="ml-auto" action={resolveAlertAction.bind(null, brandId, al.id)}>Marquer comme traitée</ActionButton>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

const VideoScreen: ModuleScreen = async ({ brandId, path }) => {
  const detail = await videoDetail(brandId, path[1] ?? "");
  if (!detail) notFound();
  const { video, snapshots, scores, metrics, isOwn } = detail;
  const useEngaged = isOwn && video.platform === "youtube" && snapshots.some((s) => s.engaged_views != null);
  const chart = snapshots.map((s) => ({ x: `${Math.round(Number(s.age_hours))} h`, vues: s.views, ...(useEngaged ? { engagees: s.engaged_views } : {}) }));
  const lifetime = metrics.find((m) => m.kind === "lifetime");
  const f = video.features as Record<string, unknown> | null | undefined;
  return (
    <div className="space-y-6">
      <PageHeader
        title={video.title || "(sans titre)"}
        description={<>{video.channelName} · {platformLabel(video.platform)} · {formatLabel(video.format)} · publiée le {fmtDate(video.publishedAt)} {video.permalink && <a className="underline" href={video.permalink} target="_blank" rel="noreferrer">ouvrir</a>}</>}
      />
      {video.viewEra === "pre_2026_08_24" && (
        <Notice variant="warning">Vidéo publiée avant le 24 août 2026 : ses vues suivent l&apos;ancienne définition. Elle n&apos;est jamais comparée aux vidéos publiées après ; ses scores sont approximatifs.</Notice>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base">Évolution (captures)</CardTitle></CardHeader>
          <CardContent>
            <SeriesChart data={chart} series={[{ key: "vues", label: "Vues" }, ...(useEngaged ? [{ key: "engagees", label: "Vues engagées" }] : [])]} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Scores de surperformance</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {scores.length === 0 && <p className="text-muted-foreground">Pas encore assez de captures ou de vidéos de comparaison.</p>}
            {scores.map((s) => (
              <div key={s.age_point} className="flex items-center justify-between">
                <span>{s.age_point === "current_band" ? "actuel (âge comparable)" : `à ${s.age_point.replace("d", "J+")}`}</span>
                <span className="flex items-center gap-2">
                  <ScoreBadge score={s.score} confidence={s.confidence} />
                  <span className="text-xs text-muted-foreground">{s.percentile_in_class != null ? `centile ${Math.round(s.percentile_in_class)}` : ""}</span>
                </span>
              </div>
            ))}
            {scores.some((s) => s.velocity_score != null) && (
              <div className="text-xs text-muted-foreground">Vélocité 48 h : {fmtScore(scores.find((s) => s.velocity_score != null)?.velocity_score)}</div>
            )}
          </CardContent>
        </Card>
      </div>
      {lifetime && (
        <Card>
          <CardHeader><CardTitle className="text-base">Métriques de la plateforme</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm md:grid-cols-5">
            <Metric label="Vues" value={fmtInt(lifetime.views)} />
            <Metric label="Vues engagées" value={fmtInt(lifetime.engaged_views)} />
            <Metric label="Impressions" value={fmtInt(lifetime.impressions)} />
            <Metric label="Taux de clic" value={fmtPct(lifetime.impressions_ctr != null ? Number(lifetime.impressions_ctr) : null)} />
            <Metric label="Durée moyenne" value={fmtDuration(lifetime.avg_view_duration_s != null ? Number(lifetime.avg_view_duration_s) : lifetime.avg_watch_time_s != null ? Number(lifetime.avg_watch_time_s) : null)} />
            <Metric label="% regardé" value={lifetime.avg_view_pct != null ? `${fmtDecimal(Number(lifetime.avg_view_pct))} %` : "—"} />
            <Metric label="Portée" value={fmtInt(lifetime.reach)} />
            <Metric label="Partages" value={fmtInt(lifetime.shares)} />
            <Metric label="Enregistrements" value={fmtInt(lifetime.saves)} />
            <Metric label="Visionnage complet" value={fmtPct(lifetime.full_watch_rate != null ? Number(lifetime.full_watch_rate) : null)} />
          </CardContent>
        </Card>
      )}
      {f && (
        <Card>
          <CardHeader><CardTitle className="text-base">Fiche d&apos;analyse (IA)</CardTitle></CardHeader>
          <CardContent className="grid gap-2 text-sm md:grid-cols-2">
            <div><b>Sujet :</b> {String(f.topic ?? "")}</div>
            <div><b>Angle :</b> {String(f.angle ?? "")}</div>
            <div><b>Promesse :</b> {String(f.promise ?? "")}</div>
            <div><b>Public :</b> {String(f.audience ?? "")}</div>
            <div className="md:col-span-2"><b>Résumé :</b> {String(f.summary ?? "")}</div>
            <div className="md:col-span-2 text-muted-foreground">Miniature : {String((f.thumbnail as Record<string, unknown> | undefined)?.description ?? "")}</div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="font-semibold">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

const screens: Record<string, ModuleScreen> = { "": BrandDashboard, video: VideoScreen };
export default screens;
