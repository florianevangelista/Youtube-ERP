import type { ActionResult } from "@/lib/action";
import { getContent, scriptMaterial } from "@/core/contents/service";
import { hasEnv } from "@/core/config/env";
import type { ContentTabProps } from "@/core/modules/types";
import { ActionButton } from "@/components/app/action-button";
import { ActionForm, Field, SubmitButton } from "@/components/app/action-form";
import { Notice } from "@/components/app/notice";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { fmtDecimal } from "@/lib/format";
import { addManualTitleAction, generateHookTextsAction, generateTitlesAction, selectTitleAction } from "./actions";
import { titleBatches, type TitleCandidate } from "./queries";

const STRUCTURE_LABELS: Record<string, string> = {
  question: "question",
  numbered_list: "liste chiffrée",
  how_to: "« comment »",
  strong_statement: "affirmation forte",
  contrast: "contraste",
  result: "résultat",
  challenge: "défi",
  manual: "manuel",
};
const CONFIDENCE_LABELS: Record<string, string> = { low: "confiance faible", medium: "confiance moyenne", high: "confiance élevée" };
const METHOD_LABELS: Record<string, string> = {
  claude: "classement qualitatif par Claude",
  knn: "plus proches voisins de la niche",
  ridge: "régression sur embeddings",
  manual: "saisi à la main",
};

function scoreLabel(c: TitleCandidate): string {
  if (c.predicted_score == null) return "";
  return c.scoring_method === "claude" ? `${Math.round(c.predicted_score)}/100 (subjectif)` : `${fmtDecimal(c.predicted_score, 2)}× prédit`;
}

export default async function TitlesTab({ brandId, contentId }: ContentTabProps) {
  const [content, batches, script] = await Promise.all([getContent(brandId, contentId), titleBatches(brandId, contentId), scriptMaterial(brandId, contentId, 200)]);
  if (!content) return null;
  const llm = hasEnv("ANTHROPIC_API_KEY");
  const isShort = content.format === "short";
  const onlyYoutube = content.target_platforms.every((p) => p === "youtube");
  const { titles, hooks } = batches;
  const kept = titles.batch.filter((t) => t.status === "kept").sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
  const top = kept.filter((t) => t.ab_variant);
  const rest = kept.filter((t) => !t.ab_variant);
  const rejected = titles.batch.filter((t) => t.status === "rejected");
  const select = (id: string) => selectTitleAction.bind(null, brandId, contentId, id);

  return (
    <div className="space-y-4">
      {!llm && <Notice variant="warning">ANTHROPIC_API_KEY absente : la génération est désactivée, l&apos;ajout manuel reste possible.</Notice>}
      {!script.hasScript && <Notice>Pas encore de script : les titres seront générés depuis le sujet, sans vérification de la promesse.</Notice>}

      {isShort && !onlyYoutube && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Texte d&apos;accroche à l&apos;écran</CardTitle>
            <CardDescription>Formats courts : pas d&apos;A/B test de titre. Testez les variantes via Trial Reels (Instagram) ou une expérience.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <ActionButton action={generateHookTextsAction.bind(null, brandId, contentId)} disabled={!llm || !script.hasScript} pendingLabel="Génération…">
              {hooks.batch.length ? "Proposer 5 nouvelles variantes" : "Proposer 5 variantes"}
            </ActionButton>
            <CandidateList items={[...hooks.batch, ...hooks.manual]} selectedId={hooks.selected?.id} select={select} />
            <ManualAdd brandId={brandId} contentId={contentId} kind="hook_text" />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Titres</CardTitle>
          <CardDescription>25 propositions, filtrées (doublons, longueur, mots interdits, promesse), classées. Le modèle élimine et priorise ; l&apos;A/B test YouTube désigne le gagnant.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <ActionButton action={generateTitlesAction.bind(null, brandId, contentId)} disabled={!llm} pendingLabel="Génération et classement… (≈ 1 min)">
            {titles.batch.length ? "Régénérer 25 titres" : "Générer 25 titres"}
          </ActionButton>

          {top.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-medium">3 variantes pour l&apos;A/B test</h3>
              <p className="text-xs text-muted-foreground">
                Structures différentes, similarité &lt; 0,85 entre elles. Méthode : {METHOD_LABELS[top[0]!.scoring_method ?? "claude"]}. À lancer dans YouTube Studio (Test &amp; Compare), puis saisir le résultat dans Apprentissage.
              </p>
              <div className="grid gap-2 md:grid-cols-3">
                {top.map((t) => (
                  <div key={t.id} className={`rounded-md border p-3 ${titles.selected?.id === t.id ? "border-primary ring-1 ring-primary" : ""}`}>
                    <div className="mb-1 flex items-center justify-between">
                      <Badge>Variante {t.ab_variant}</Badge>
                      <span className="text-xs text-muted-foreground">{t.text.length} car.</span>
                    </div>
                    <p className="font-medium">{t.text}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {STRUCTURE_LABELS[t.structure ?? ""] ?? t.structure} · {scoreLabel(t)} · {CONFIDENCE_LABELS[t.confidence ?? "low"]}
                    </p>
                    {t.promise_reason && <p className="mt-1 text-xs">{t.promise_reason}</p>}
                    <div className="mt-2">
                      {titles.selected?.id === t.id ? <Badge variant="secondary">Titre retenu</Badge> : <ActionButton size="sm" variant="outline" action={select(t.id)}>Retenir</ActionButton>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {rest.length > 0 && (
            <details>
              <summary className="cursor-pointer font-medium">Autres titres retenus ({rest.length})</summary>
              <div className="mt-2"><CandidateList items={rest} selectedId={titles.selected?.id} select={select} /></div>
            </details>
          )}
          {rejected.length > 0 && (
            <details>
              <summary className="cursor-pointer font-medium">Titres écartés ({rejected.length})</summary>
              <ul className="mt-2 space-y-1">
                {rejected.map((t) => (
                  <li key={t.id} className="text-muted-foreground">
                    <span className="line-through">{t.text}</span> — {t.reject_reason}
                  </li>
                ))}
              </ul>
            </details>
          )}

          {titles.manual.length > 0 && (
            <div>
              <h3 className="mb-1 font-medium">Titres ajoutés à la main</h3>
              <CandidateList items={titles.manual} selectedId={titles.selected?.id} select={select} />
            </div>
          )}
          <ManualAdd brandId={brandId} contentId={contentId} kind="title" />
        </CardContent>
      </Card>
    </div>
  );
}

function CandidateList({ items, selectedId, select }: { items: TitleCandidate[]; selectedId?: string; select: (id: string) => () => Promise<ActionResult> }) {
  if (items.length === 0) return null;
  return (
    <ul className="divide-y rounded-md border">
      {items.map((t) => (
        <li key={t.id} className="flex items-center justify-between gap-3 p-2">
          <div>
            <p>{t.text}</p>
            <p className="text-xs text-muted-foreground">
              {[STRUCTURE_LABELS[t.structure ?? ""] ?? t.structure, scoreLabel(t), t.confidence ? CONFIDENCE_LABELS[t.confidence] : null].filter(Boolean).join(" · ")}
            </p>
          </div>
          {selectedId === t.id ? (
            <Badge variant="secondary">Retenu</Badge>
          ) : (
            <ActionButton size="sm" variant="ghost" action={select(t.id)}>Retenir</ActionButton>
          )}
        </li>
      ))}
    </ul>
  );
}

function ManualAdd({ brandId, contentId, kind }: { brandId: string; contentId: string; kind: "title" | "hook_text" }) {
  return (
    <ActionForm action={addManualTitleAction.bind(null, brandId, contentId)} resetOnSuccess className="flex items-end gap-2">
      <input type="hidden" name="kind" value={kind} />
      <Field label={kind === "title" ? "Ajouter un titre à la main" : "Ajouter une accroche à la main"} name="text" className="flex-1"><Input name="text" required /></Field>
      <SubmitButton variant="outline" pendingLabel="Ajout…">Ajouter</SubmitButton>
    </ActionForm>
  );
}
