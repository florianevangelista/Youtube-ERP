import type { Metadata } from "next";
import Link from "next/link";
import { listMyBrands } from "@/core/auth/session";
import { createAdminClient } from "@/core/db/admin";
import { brandOverview, change } from "@/core/engine/overview";
import { getQuotaUsageToday } from "@/core/quota";
import { QUOTA_LABELS } from "@/core/quota/time";
import { PLATFORM_LABELS, type Platform } from "@/core/platforms/types";
import { PageHeader, EmptyState } from "@/components/app/page-header";
import { ScoreBadge } from "@/components/app/score-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { fmtCompact, fmtDate, fmtInt, fmtPct } from "@/lib/format";

export const dynamic = "force-dynamic";

function Delta({ cur, prev }: { cur: number | null; prev: number | null }) {
  const c = change(cur, prev);
  if (c == null) return <span className="text-xs text-muted-foreground">—</span>;
  return <span className={`text-xs ${c >= 0 ? "text-success" : "text-danger"}`}>{c >= 0 ? "+" : ""}{fmtPct(c, 0)}</span>;
}

export const metadata: Metadata = { title: "Vue d'ensemble" };

export default async function OverviewPage() {
  const brands = await listMyBrands();
  if (brands.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="Vue d'ensemble" />
        <EmptyState title="Aucune marque">
          Commencez par <Link className="underline" href="/brands/new">créer une marque</Link>.
        </EmptyState>
      </div>
    );
  }
  const admin = createAdminClient();
  const ids = brands.map((b) => b.id);
  const [overviews, { data: alerts }, quotas] = await Promise.all([
    Promise.all(brands.map(async (b) => ({ brand: b, o: await brandOverview(b.id) }))),
    admin.from("alerts").select("id, brand_id, kind, title, body, created_at, payload").in("brand_id", ids).is("resolved_at", null).order("created_at", { ascending: false }).limit(30),
    getQuotaUsageToday(),
  ]);
  const brandName = new Map(brands.map((b) => [b.id, b.name]));

  return (
    <div className="space-y-6">
      <PageHeader title="Vue d'ensemble" description="Toutes les marques : 28 derniers jours comparés aux 28 précédents." actions={<Button asChild variant="outline"><Link href="/brands/new">Nouvelle marque</Link></Button>} />
      <div className="grid gap-4 lg:grid-cols-2">
        {overviews.map(({ brand, o }) => (
          <Card key={brand.id}>
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-base">
                <Link href={`/b/${brand.id}`} className="hover:underline">{brand.name}</Link>
                {o.expired > 0 && <Badge variant="destructive">{o.expired} compte(s) à reconnecter</Badge>}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {o.perPlatform.length === 0 && <p className="text-muted-foreground">Aucun compte connecté. <Link className="underline" href={`/b/${brand.id}/settings`}>Connecter un compte</Link></p>}
              {o.perPlatform.map((p) => (
                <div key={p.platform} className="grid grid-cols-3 gap-2 md:grid-cols-[minmax(0,0.8fr)_repeat(3,minmax(0,1fr))]">
                  <div className="col-span-3 font-medium md:col-span-1">{PLATFORM_LABELS[p.platform as Platform] ?? p.platform}</div>
                  <div>
                    <div className="font-semibold">{fmtCompact(p.current.views)}</div>
                    <div className="text-xs text-muted-foreground">{p.usesEngagedViews ? "vues engagées" : "vues"} <Delta cur={p.current.views} prev={p.previous.views} /></div>
                  </div>
                  <div>
                    <div className="font-semibold">{p.current.watchMinutes != null ? `${fmtCompact(Math.round(p.current.watchMinutes / 60))} h` : "—"}</div>
                    <div className="text-xs text-muted-foreground">visionnage <Delta cur={p.current.watchMinutes} prev={p.previous.watchMinutes} /></div>
                  </div>
                  <div>
                    <div className="font-semibold">{p.current.netSubscribers != null ? fmtInt(p.current.netSubscribers) : "—"}</div>
                    <div className="text-xs text-muted-foreground">abonnés nets <Delta cur={p.current.netSubscribers} prev={p.previous.netSubscribers} /></div>
                  </div>
                </div>
              ))}
              {o.best && (
                <div className="flex items-center justify-between gap-2 border-t pt-2">
                  <Link className="line-clamp-1 hover:underline" href={`/b/${brand.id}/m/dashboard/video/${o.best.id}`}>Meilleure vidéo : {o.best.title}</Link>
                  <ScoreBadge score={o.best.score?.score} confidence={o.best.score?.confidence} agePoint={o.best.score?.agePoint} />
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base">Alertes</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {(alerts ?? []).length === 0 && <p className="text-muted-foreground">Aucune alerte ouverte.</p>}
            {(alerts ?? []).map((a) => (
              <div key={a.id} className="flex items-start justify-between gap-2 rounded border p-2">
                <div>
                  <div className="font-medium">{a.title}</div>
                  {a.body && <div className="text-xs text-muted-foreground">{a.body}</div>}
                </div>
                <div className="shrink-0 text-right text-xs text-muted-foreground">
                  <Link className="underline" href={`/b/${a.brand_id}/m/dashboard`}>{brandName.get(a.brand_id ?? "") ?? "—"}</Link>
                  <div>{fmtDate(a.created_at)}</div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Quotas du jour</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            {quotas.map((q) => (
              <div key={q.key}>
                <div className="flex justify-between text-xs"><span>{QUOTA_LABELS[q.key]}</span><span>{fmtInt(q.units)} / {fmtInt(q.limit)}</span></div>
                <Progress aria-label={`Quota ${QUOTA_LABELS[q.key]}`} value={Math.min(100, q.ratio * 100)} className={q.ratio >= 0.8 ? "[&>div]:bg-destructive" : ""} />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
