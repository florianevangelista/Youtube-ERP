import Link from "next/link";
import { getContent, scriptMaterial } from "@/core/contents/service";
import { hasEnv } from "@/core/config/env";
import type { ContentTabProps } from "@/core/modules/types";
import { ActionButton } from "@/components/app/action-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { generatePlanAction, savePlanAction } from "./actions";
import { deliverables, latestPlan, SHOT_LABELS } from "./plan";
import { PlanEditor } from "./plan-editor";

export default async function VisualsTab({ brandId, contentId }: ContentTabProps) {
  const [content, plan, script] = await Promise.all([getContent(brandId, contentId), latestPlan(brandId, contentId), scriptMaterial(brandId, contentId, 10)]);
  if (!content) return null;
  const llm = hasEnv("ANTHROPIC_API_KEY");
  const checks = plan?.checks;
  const flagged = [...new Set((checks?.issues ?? []).map((i) => i.index).filter((i): i is number => i != null))];
  const outdated = plan && script.scriptId && plan.script_id !== script.scriptId;
  const d = plan ? deliverables(plan.segments) : null;

  return (
    <div className="space-y-4">
      {!llm && <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">ANTHROPIC_API_KEY absente : le découpage automatique est désactivé.</p>}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Plan de tournage et de montage</CardTitle>
          <CardDescription>
            Un type de visuel par séquence, selon l&apos;identité visuelle et les moyens déclarés de la marque. Durées calculées au débit de l&apos;identité.
            {!script.isFinal && script.hasScript && " Le script n'est pas encore finalisé."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2 text-sm">
          <ActionButton action={generatePlanAction.bind(null, brandId, contentId)} disabled={!llm || !script.hasScript} pendingLabel="Découpage… (1 à 2 min)">
            {plan ? "Refaire le découpage" : "Découper le script"}
          </ActionButton>
          {plan && (
            <Link className="text-sm underline" href={`/b/${brandId}/m/visuals/print/${contentId}`} target="_blank">Version imprimable / PDF</Link>
          )}
          {!script.hasScript && <span className="text-muted-foreground">Écrivez d&apos;abord le script.</span>}
          {outdated && <Badge variant="outline">Le script a changé depuis ce plan</Badge>}
        </CardContent>
      </Card>

      {plan && checks && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Contrôles (v{plan.version})</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>
              {plan.segments.length} séquences · {checks.totalSeconds} s · {checks.shotChanges} changements de plan · plan moyen {checks.averageShotSeconds ?? "—"} s · maximum autorisé {checks.maxShotSeconds} s
            </p>
            <p className="text-xs text-muted-foreground">Moyens disponibles : {checks.allowed.map((a) => SHOT_LABELS[a] ?? a).join(", ")}</p>
            {checks.issues.length === 0 ? <p className="text-emerald-700">✓ Aucun problème détecté</p> : (
              <ul className="text-amber-800">{checks.issues.map((i, k) => <li key={k}>⚠ {i.message}</li>)}</ul>
            )}
          </CardContent>
        </Card>
      )}

      {plan && (
        <Card>
          <CardContent className="pt-6">
            <PlanEditor key={plan.id} initial={plan.segments} flagged={flagged} save={savePlanAction.bind(null, brandId, contentId)} fileName={`plan-visuel-v${plan.version}`} />
          </CardContent>
        </Card>
      )}

      {d && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Plans à tourner, par lieu</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              {d.byLocation.length === 0 && <p className="text-muted-foreground">Aucun plan à tourner.</p>}
              {d.byLocation.map(([loc, items]) => (
                <div key={loc}>
                  <p className="font-medium">{loc}</p>
                  <ul className="list-inside list-disc text-xs">
                    {items.map(({ index, s }) => <li key={index}>#{index + 1} {SHOT_LABELS[s.shotType]} — {s.description} ({s.framing})</li>)}
                  </ul>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Visuels à trouver ou à créer</CardTitle></CardHeader>
            <CardContent className="text-sm">
              {d.toCreate.length === 0 ? <p className="text-muted-foreground">Rien à créer.</p> : (
                <ul className="list-inside list-disc space-y-1 text-xs">
                  {d.toCreate.map(({ index, s }) => (
                    <li key={index}>#{index + 1} {SHOT_LABELS[s.shotType]} — {s.description}{s.assetsNeeded.length ? ` (${s.assetsNeeded.join(", ")})` : ""}</li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
