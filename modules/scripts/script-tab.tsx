import Link from "next/link";
import { getContent, listScripts } from "@/core/contents/service";
import { hasEnv } from "@/core/config/env";
import { LOCK_IN_LABELS } from "@/core/identities/format-templates";
import type { ContentTabProps } from "@/core/modules/types";
import type { ScriptCritique, ScriptPrep } from "@/prompts/schemas";
import { ActionButton } from "@/components/app/action-button";
import { Notice } from "@/components/app/notice";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fmtDateTime, fmtDecimal } from "@/lib/format";
import type { ScriptSections } from "./context";
import { PrepNotes, ScriptEditor, TransformControls } from "./script-editor";
import {
  critiqueAction,
  finalizeAction,
  prepareAction,
  regenerateBlockAction,
  rewriteAction,
  saveEditAction,
  savePrepNotesAction,
  transformAction,
  useHookVariantAction,
  writeAction,
} from "./actions";

const STAGE_LABELS: Record<string, string> = {
  prep: "préparation",
  draft: "brouillon",
  rewritten: "réécrit",
  edited: "modifié",
  final: "final",
  transformed: "transformé",
};

const ORIGIN_LABELS: Record<string, string> = { generated: "généré", edited: "modifié à la main", final: "final" };

export default async function ScriptTab({ brandId, contentId }: ContentTabProps) {
  const [content, versions] = await Promise.all([getContent(brandId, contentId), listScripts(brandId, contentId)]);
  if (!content) return null;
  const llm = hasEnv("ANTHROPIC_API_KEY");
  const selectedVersion = versions[0];
  const latestPrep = versions.find((v) => (v.sections as ScriptSections).stage === "prep");
  const current = versions.find((v) => (v.sections as ScriptSections).stage !== "prep");
  const sections = (current?.sections ?? {}) as ScriptSections;
  const critique = current?.critique as ScriptCritique | null;
  const checks = sections.checks;

  return (
    <div className="space-y-4">
      {!llm && <Notice variant="warning">ANTHROPIC_API_KEY absente : la génération est désactivée, l&apos;édition manuelle reste possible.</Notice>}

      <Card>
        <CardHeader><CardTitle className="text-base">0. Préparation</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          {!latestPrep ? (
            <ActionButton action={prepareAction.bind(null, brandId, contentId)} disabled={!llm} pendingLabel="Préparation…">Lancer la préparation</ActionButton>
          ) : (
            <PrepView prep={(latestPrep.sections as ScriptSections).prep as ScriptPrep} />
          )}
          {latestPrep && (
            <>
              <PrepNotes initial={(latestPrep.sections as ScriptSections).prepNotes ?? ""} save={savePrepNotesAction.bind(null, brandId, latestPrep.id)} />
              <div className="flex flex-wrap gap-2">
                <ActionButton action={writeAction.bind(null, brandId, contentId, latestPrep.id)} disabled={!llm} pendingLabel="Écriture… (1 à 2 min)">
                  {current ? "Réécrire depuis la préparation" : "Valider et écrire le script"}
                </ActionButton>
                <ActionButton variant="ghost" action={prepareAction.bind(null, brandId, contentId)} disabled={!llm} pendingLabel="Préparation…">Refaire la préparation</ActionButton>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {current && (
        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              Script v{current.version} {sections.stage && <Badge variant="secondary">{STAGE_LABELS[sections.stage] ?? sections.stage}</Badge>}
              <span className="text-xs font-normal text-muted-foreground">{fmtDateTime(current.created_at)}</span>
              <Link className="ml-auto text-sm font-normal underline pointer-coarse:py-3" href={`/b/${brandId}/m/scripts/print/${contentId}`}>Livrable imprimable</Link>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {checks && (
              <div className="rounded-md bg-muted p-3 text-sm">
                <div className="mb-1 font-medium">Contrôles du code</div>
                <div className="text-xs">{checks.wordCount} mots · ≈ {checks.estimatedSeconds} s à {checks.wordsPerMinute} mots/min · phrases {fmtDecimal(checks.sentenceLengthMean)} mots en moyenne · adresse : {checks.address}</div>
                <ul className="mt-1 space-y-0.5">
                  {checks.issues.map((i) => (
                    <li key={i.code} className={i.severity === "error" ? "text-destructive" : i.severity === "warning" ? "text-warning" : ""}>• {i.message}</li>
                  ))}
                  {checks.issues.length === 0 && <li className="text-success">• Aucun problème détecté.</li>}
                </ul>
                {checks.placeholders.length > 0 && <div className="mt-1 text-xs">Emplacements à remplir : {checks.placeholders.join(" ")}</div>}
              </div>
            )}
            <ScriptEditor
              key={current.id}
              blocks={sections.blocks ?? []}
              save={saveEditAction.bind(null, brandId, current.id)}
              regenerate={regenerateBlockAction.bind(null, brandId, current.id)}
            />
            {sections.hookVariants && sections.hookVariants.length > 0 && (
              <div>
                <div className="mb-1 text-sm font-medium">Variantes d&apos;accroche + lock-in</div>
                <div className="space-y-2">
                  {sections.hookVariants.map((v, i) => (
                    <div key={i} className="flex items-start gap-2 rounded-md border p-2 text-sm">
                      <div className="flex-1">
                        <div>{v.hook}</div>
                        <div className="text-muted-foreground">{v.lockIn}</div>
                        <div className="text-xs text-muted-foreground">{LOCK_IN_LABELS[v.method] ?? v.method}</div>
                      </div>
                      <ActionButton size="sm" variant="ghost" action={useHookVariantAction.bind(null, brandId, current.id, i)}>Utiliser</ActionButton>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-2 border-t pt-3">
              <ActionButton variant="secondary" action={critiqueAction.bind(null, brandId, current.id)} disabled={!llm} pendingLabel="Critique…">Critiquer</ActionButton>
              <ActionButton variant="secondary" action={rewriteAction.bind(null, brandId, current.id)} disabled={!llm || !critique} pendingLabel="Réécriture…">Réécrire selon la critique</ActionButton>
              <ActionButton action={finalizeAction.bind(null, brandId, current.id, false)}>Marquer comme final</ActionButton>
              <ActionButton variant="ghost" action={finalizeAction.bind(null, brandId, current.id, true)}>Final + ajouter à la bibliothèque</ActionButton>
            </div>
            {llm && <TransformControls action={transformAction.bind(null, brandId, current.id)} />}
          </CardContent>
        </Card>
      )}

      {critique && (
        <Card>
          <CardHeader><CardTitle className="text-base">Critique : {critique.overall}/10</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>{critique.summary}</p>
            {critique.criteria.map((c) => (
              <div key={c.id} className={`rounded-md border p-2 ${c.ok ? "" : "border-warning/30 bg-warning-soft"}`}>
                <div className="font-medium">{c.label} — {c.score}/10</div>
                {!c.ok && <div>{c.issue}</div>}
                {!c.ok && <div className="text-muted-foreground">Correction : {c.fix}</div>}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {versions.length > 1 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">Historique ({versions.length} versions)</summary>
          <ul className="mt-2 space-y-1">
            {versions.map((v) => (
              <li key={v.id}>v{v.version} · {STAGE_LABELS[(v.sections as ScriptSections).stage] ?? "script"} · {ORIGIN_LABELS[v.origin] ?? v.origin} · {fmtDateTime(v.created_at)}{v.id === selectedVersion?.id ? " (dernière)" : ""}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function PrepView({ prep }: { prep: ScriptPrep | undefined }) {
  if (!prep) return null;
  return (
    <div className="space-y-2">
      {prep.noveltyWarning && <Notice variant="warning">{prep.noveltyWarning}</Notice>}
      <div><b>Avatar :</b> {prep.avatar.who} ({prep.avatar.level}) — douleur : {prep.avatar.pain}</div>
      <div><b>Titre :</b> {prep.title.text} — attente : {prep.title.expectation}</div>
      <div>
        <b>Points (ordre) :</b>
        <ol className="list-decimal pl-5">
          {prep.points.map((p, i) => (
            <li key={i}>{p.text} {p.isBest && <Badge>meilleur</Badge>} {p.isSecondBest && <Badge variant="secondary">2e meilleur</Badge>} <span className="text-muted-foreground">— {p.whyUnique}</span></li>
          ))}
        </ol>
      </div>
      <div><b>« Aha » :</b> {prep.aha.join(" · ")}</div>
      <div><b>CTA :</b> {prep.ctaPlacement} · <b>Lock-in :</b> {LOCK_IN_LABELS[prep.lockInMethod] ?? prep.lockInMethod} ({prep.hookRisk}){prep.methodName ? ` · méthode « ${prep.methodName} »` : ""}</div>
      {prep.assumptions.length > 0 && <div><b>Hypothèses :</b> {prep.assumptions.join(" ; ")}</div>}
      {prep.questions.length > 0 && (
        <div>
          <b>Questions :</b>
          <ul className="list-disc pl-5">{prep.questions.map((q, i) => <li key={i}>{q}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
