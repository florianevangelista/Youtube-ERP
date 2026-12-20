import Link from "next/link";
import { createAdminClient } from "@/core/db/admin";
import type { ModuleScreen } from "@/core/modules/types";
import { listTrackedSources } from "@/core/sources/service";
import { nicheVideos } from "@/core/engine/queries";
import { hasEnv } from "@/core/config/env";
import { PageHeader, EmptyState } from "@/components/app/page-header";
import { ActionButton } from "@/components/app/action-button";
import { ActionForm } from "@/components/app/action-form";
import { VideoTable } from "@/components/app/video-table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fmtCompact, fmtDateTime } from "@/lib/format";
import { Discover } from "./discover";
import {
  addDiscoveredAction,
  addSourceAction,
  createContentFromOpportunityAction,
  discoverAction,
  generateAngleAction,
  refreshTopicsAction,
  removeSourceAction,
  setOpportunityStatusAction,
  toggleSourceAction,
} from "./actions";

function Tabs({ brandId, active }: { brandId: string; active: string }) {
  const tabs = [
    ["", "Opportunités"],
    ["outliers", "Surperformances"],
    ["sources", "Comptes suivis"],
  ];
  return (
    <div className="mb-4 flex gap-1 border-b">
      {tabs.map(([id, label]) => (
        <Link key={id} href={`/b/${brandId}/m/watch${id ? `/${id}` : ""}`} className={`border-b-2 px-3 py-2 text-sm ${active === id ? "border-primary font-medium" : "border-transparent text-muted-foreground"}`}>
          {label}
        </Link>
      ))}
    </div>
  );
}

const Opportunities: ModuleScreen = async ({ brandId, searchParams }) => {
  const platform = typeof searchParams.platform === "string" ? searchParams.platform : "";
  const admin = createAdminClient();
  let q = admin
    .from("topic_opportunities")
    .select("id, platform, score, components, evidence_video_ids, common_traits, suggested_formats, suggested_angle, status, computed_at, topic_clusters(label)")
    .eq("brand_id", brandId)
    .eq("status", "open")
    .order("score", { ascending: false })
    .limit(30);
  if (platform) q = q.eq("platform", platform);
  const { data: opps } = await q;
  const evidenceIds = [...new Set((opps ?? []).flatMap((o) => o.evidence_video_ids.slice(0, 3)))];
  const { data: evVideos } = evidenceIds.length ? await admin.from("videos").select("id, title, thumbnail_url").in("id", evidenceIds) : { data: [] };
  const ev = new Map((evVideos ?? []).map((v) => [v.id, v]));

  return (
    <div>
      <PageHeader
        title="Veille"
        description="Sujets qui surperforment chez les comptes suivis, classés par score d'opportunité (force × fraîcheur × adéquation × non-saturation × nouveauté)."
        actions={<ActionButton variant="secondary" action={refreshTopicsAction.bind(null, brandId)}>Recalculer</ActionButton>}
      />
      <Tabs brandId={brandId} active="" />
      <form method="get" className="mb-4 flex gap-2 text-sm">
        <select name="platform" defaultValue={platform} className="rounded-md border bg-background px-2 py-1">
          <option value="">Toutes plateformes</option>
          <option value="youtube">YouTube</option>
          <option value="instagram">Instagram</option>
        </select>
        <Button size="sm" variant="secondary" type="submit">Filtrer</Button>
      </form>
      {!hasEnv("VOYAGE_API_KEY") && <p className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900">VOYAGE_API_KEY absente : le regroupement par sujet est désactivé.</p>}
      {(opps ?? []).length === 0 ? (
        <EmptyState title="Pas encore d'opportunités">Ajoutez des comptes suivis ; après la collecte, l&apos;enrichissement et le calcul des scores, les sujets apparaissent ici (recalcul chaque lundi ou à la demande).</EmptyState>
      ) : (
        <div className="space-y-3">
          {(opps ?? []).map((o) => {
            const c = (o.components ?? {}) as Record<string, number>;
            const angle = o.suggested_angle as { angle?: string; promise?: string; whyNow?: string; formats?: string[] } | null;
            const traits = (o.common_traits ?? []) as { label: string; share: number }[];
            return (
              <Card key={o.id}>
                <CardContent className="space-y-2 pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-semibold">{(o.topic_clusters as unknown as { label: string } | null)?.label || ev.get(o.evidence_video_ids[0] ?? "")?.title || "Sujet"}</span>
                    <Badge>{o.score.toFixed(2)}</Badge>
                    <Badge variant="outline">{o.platform}</Badge>
                    {o.suggested_formats.map((f) => <Badge key={f} variant="secondary">{f}</Badge>)}
                    <span className="ml-auto text-xs text-muted-foreground">calculé {fmtDateTime(o.computed_at)}</span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                    <span>Force {c.F?.toFixed(2)}</span><span>Fraîcheur {c.R?.toFixed(2)}</span><span>Adéquation {c.A?.toFixed(2)}</span>
                    <span>Saturation {c.Sat?.toFixed(2)}</span><span>Nouveauté {c.N?.toFixed(2)}</span>
                    <span>{c.strongCount ?? 0} vidéos fortes sur {c.channels ?? 0} chaînes</span>
                  </div>
                  <div className="flex gap-2 overflow-x-auto">
                    {o.evidence_video_ids.slice(0, 3).map((id) => {
                      const v = ev.get(id);
                      return v ? (
                        <Link key={id} href={`/b/${brandId}/m/dashboard/video/${id}`} className="w-48 shrink-0 text-xs hover:underline">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {v.thumbnail_url && <img src={v.thumbnail_url} alt="" className="mb-1 h-24 w-48 rounded object-cover" />}
                          <span className="line-clamp-2">{v.title}</span>
                        </Link>
                      ) : null;
                    })}
                  </div>
                  {traits.length > 0 && <div className="text-sm">Traits communs : {traits.map((t) => t.label).join(" · ")}</div>}
                  {angle && (
                    <div className="rounded-md bg-muted p-3 text-sm">
                      <div><b>Angle :</b> {angle.angle}</div>
                      <div><b>Promesse :</b> {angle.promise}</div>
                      <div><b>Pourquoi maintenant :</b> {angle.whyNow}</div>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <ActionButton size="sm" variant="secondary" action={generateAngleAction.bind(null, brandId, o.id)} pendingLabel="Génération…">
                      {angle ? "Nouvel angle" : "Proposer un angle"}
                    </ActionButton>
                    <CreateButtons brandId={brandId} id={o.id} />
                    <ActionButton size="sm" variant="ghost" action={setOpportunityStatusAction.bind(null, brandId, o.id, "ignored")}>Ignorer</ActionButton>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

function CreateButtons({ brandId, id }: { brandId: string; id: string }) {
  return (
    <>
      {(["short", "long"] as const).map((f) => (
        <ActionButton key={f} size="sm" action={createContentFromOpportunityAction.bind(null, brandId, id, f)} redirectTo={`/b/${brandId}/studio`}>
          Créer un contenu {f === "short" ? "court" : "long"}
        </ActionButton>
      ))}
    </>
  );
}

const Outliers: ModuleScreen = async ({ brandId, searchParams }) => {
  const platform = typeof searchParams.platform === "string" ? searchParams.platform : "";
  const format = typeof searchParams.format === "string" ? searchParams.format : "";
  const days = Number(typeof searchParams.days === "string" ? searchParams.days : "30") || 30;
  const videos = await nicheVideos(brandId, { platform: platform || null, format: format || null, sinceDays: days, minScore: 1.5, limit: 60 });
  return (
    <div>
      <PageHeader title="Veille" description="Vidéos des comptes suivis au-dessus de la médiane de leur propre chaîne (même format, même définition des vues)." />
      <Tabs brandId={brandId} active="outliers" />
      <form method="get" className="mb-4 flex flex-wrap gap-2 text-sm">
        <select name="platform" defaultValue={platform} className="rounded-md border bg-background px-2 py-1">
          <option value="">Toutes plateformes</option><option value="youtube">YouTube</option><option value="instagram">Instagram</option>
        </select>
        <select name="format" defaultValue={format} className="rounded-md border bg-background px-2 py-1">
          <option value="">Tous formats</option><option value="long">Long</option><option value="short">Short</option><option value="reel">Reel</option><option value="carousel">Carrousel</option>
        </select>
        <select name="days" defaultValue={String(days)} className="rounded-md border bg-background px-2 py-1">
          <option value="7">7 jours</option><option value="30">30 jours</option><option value="90">90 jours</option><option value="365">1 an</option>
        </select>
        <Button size="sm" variant="secondary" type="submit">Filtrer</Button>
      </form>
      <VideoTable videos={videos} brandId={brandId} />
    </div>
  );
};

const Sources: ModuleScreen = async ({ brandId }) => {
  const sources = await listTrackedSources(brandId);
  return (
    <div>
      <PageHeader title="Veille" description="Comptes concurrents ou inspirants. Un compte suivi par plusieurs marques n'est collecté qu'une fois (catalogue partagé, quota dépensé une seule fois)." />
      <Tabs brandId={brandId} active="sources" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Ajouter un compte</CardTitle></CardHeader>
          <CardContent>
            <ActionForm action={addSourceAction.bind(null, brandId)} resetOnSuccess className="flex flex-wrap gap-2">
              <select name="platform" className="rounded-md border bg-background px-2 text-sm" defaultValue="youtube">
                <option value="youtube">YouTube</option>
                <option value="instagram">Instagram (pro)</option>
              </select>
              <Input name="input" placeholder="URL, @nom ou ID de chaîne" className="flex-1" />
              <Button type="submit">Ajouter</Button>
            </ActionForm>
            <p className="mt-2 text-xs text-muted-foreground">TikTok : aucune API officielle ne permet de suivre des comptes concurrents.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Découvrir des chaînes YouTube</CardTitle></CardHeader>
          <CardContent>
            <Discover search={discoverAction.bind(null, brandId)} add={addDiscoveredAction.bind(null, brandId)} />
          </CardContent>
        </Card>
      </div>
      <div className="mt-6 space-y-2">
        {sources.length === 0 && <EmptyState title="Aucun compte suivi" />}
        {sources.map((s) => {
          const ch = s.source_channels as unknown as { handle: string | null; display_name: string | null; avatar_url: string | null; follower_count: number | null; size_class: string | null; last_collected_at: string | null; collect_error: string | null } | null;
          return (
            <div key={s.id} className="flex items-center gap-3 rounded-md border p-2 text-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {ch?.avatar_url ? <img src={ch.avatar_url} alt="" className="size-8 rounded-full" /> : <div className="size-8 rounded-full bg-muted" />}
              <div className="min-w-0 flex-1">
                <div className="font-medium">{ch?.display_name ?? ch?.handle} <span className="text-muted-foreground">{ch?.handle}</span></div>
                <div className="text-xs text-muted-foreground">
                  {s.platform} · {fmtCompact(ch?.follower_count)} abonnés · classe {ch?.size_class ?? "?"} · collecté {fmtDateTime(ch?.last_collected_at)}
                  {s.origin === "discovered" ? " · découvert" : ""}
                </div>
                {ch?.collect_error && <div className="text-xs text-destructive">{ch.collect_error}</div>}
              </div>
              {!s.active && <Badge variant="outline">en pause</Badge>}
              <ActionButton size="sm" variant="ghost" action={toggleSourceAction.bind(null, brandId, s.id, !s.active)}>{s.active ? "Pause" : "Reprendre"}</ActionButton>
              <ActionButton size="sm" variant="ghost" confirm="Retirer ce compte du suivi ?" action={removeSourceAction.bind(null, brandId, s.id)}>Retirer</ActionButton>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const screens: Record<string, ModuleScreen> = { "": Opportunities, outliers: Outliers, sources: Sources };
export default screens;
