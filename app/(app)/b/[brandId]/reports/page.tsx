import type { Metadata } from "next";
import Link from "next/link";
import { requireBrandAccess } from "@/core/auth/session";
import { createAdminClient } from "@/core/db/admin";
import { ActionButton } from "@/components/app/action-button";
import { Markdown } from "@/components/app/markdown";
import { PageHeader, EmptyState } from "@/components/app/page-header";
import { PrintButton } from "@/components/app/print-button";
import { Badge } from "@/components/ui/badge";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { generateReportAction } from "./actions";

export const maxDuration = 300;

type Verification = { ok?: boolean; unverified?: string[]; checked?: number; mode?: string } | null;

export const metadata: Metadata = { title: "Bilans" };

export default async function ReportsPage({ params, searchParams }: { params: Promise<{ brandId: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { brandId } = await params;
  const sp = await searchParams;
  await requireBrandAccess(brandId);
  const { data: reports } = await createAdminClient()
    .from("reports")
    .select("id, kind, period_start, period_end, content_md, verification, created_at")
    .eq("brand_id", brandId)
    .order("created_at", { ascending: false })
    .limit(60);
  const list = reports ?? [];
  const current = list.find((r) => r.id === sp.id) ?? list[0];
  const v = (current?.verification ?? null) as Verification;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bilans"
        description="Rédigés par Claude à partir de chiffres calculés par le code. Chaque nombre cité est vérifié ; ceux qui ne figurent pas dans les données sont surlignés."
        actions={
          <div className="no-print flex flex-wrap gap-2">
            <ActionButton variant="outline" action={generateReportAction.bind(null, brandId, "weekly")} pendingLabel="Rédaction… (1 à 3 min)">Bilan hebdomadaire</ActionButton>
            <ActionButton variant="outline" action={generateReportAction.bind(null, brandId, "monthly")} pendingLabel="Rédaction… (1 à 3 min)">Bilan mensuel</ActionButton>
          </div>
        }
      />
      {list.length === 0 ? (
        <EmptyState title="Aucun bilan">Le bilan hebdomadaire est généré automatiquement chaque semaine ; vous pouvez aussi en lancer un maintenant.</EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-6 print:block">
          <nav aria-label="Bilans précédents" className="no-print flex gap-2 overflow-x-auto pb-1 text-sm lg:block lg:space-y-1">
            {list.map((r) => (
              <Link key={r.id} href={`/b/${brandId}/reports?id=${r.id}`} aria-current={r.id === current?.id ? "page" : undefined} className={`flex shrink-0 items-center rounded-md px-2 py-1.5 -outline-offset-2 max-lg:border pointer-coarse:min-h-11 ${r.id === current?.id ? "bg-selected font-medium text-selected-foreground" : "hover:bg-accent"}`}>
                {r.kind === "weekly" ? "Semaine" : "Mois"} du {fmtDate(r.period_start)}
              </Link>
            ))}
          </nav>
          {current && (
            <article className="min-w-0 space-y-3">
              <div className="no-print flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{fmtDate(current.period_start)} → {fmtDate(current.period_end)} · généré le {fmtDateTime(current.created_at)}</span>
                {v?.mode === "data_only" && <Badge variant="outline">données seules (pas de clé Claude)</Badge>}
                {v?.mode === "ai" && (v.ok ? <Badge variant="secondary">{v.checked ?? 0} nombres vérifiés</Badge> : <Badge variant="destructive">{v.unverified?.length ?? 0} nombre(s) non vérifié(s)</Badge>)}
                <PrintButton />
              </div>
              <Markdown source={current.content_md} highlight={v?.unverified ?? []} />
            </article>
          )}
        </div>
      )}
    </div>
  );
}
