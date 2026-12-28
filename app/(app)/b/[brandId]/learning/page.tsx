import type { Metadata } from "next";
import Link from "next/link";
import { requireBrandAccess } from "@/core/auth/session";
import { createAdminClient } from "@/core/db/admin";
import { listContents } from "@/core/contents/service";
import { formatEffect } from "@/core/analytics/blending";
import { PLATFORM_LABELS, type Platform } from "@/core/platforms/types";
import { ActionButton } from "@/components/app/action-button";
import { ActionForm, Field, SubmitButton } from "@/components/app/action-form";
import { CheckboxField } from "@/components/app/checkbox-field";
import { ChipLink } from "@/components/app/link-tabs";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDate, fmtPct } from "@/lib/format";
import { confidenceLabel, formatLabel, platformLabel } from "@/lib/labels";
import { StatusSelect } from "../studio/status-select";
import {
  addRuleAction,
  concludeExperimentAction,
  createExperimentAction,
  decideReviewAction,
  recordAbTestAction,
  setExperimentStatusAction,
  setRuleStatusAction,
} from "./actions";

const SCOPE_LABELS: Record<string, string> = { topic: "Sujet", title: "Titre", thumbnail: "Miniature", hook: "Accroche", script: "Script", visual: "Visuel", cadence: "Rythme de publication" };
const RULE_STATUS: [string, string][] = [["hypothesis", "Hypothèse"], ["confirmed", "Confirmée"], ["rejected", "Rejetée"]];
const SOURCE_LABELS: Record<string, string> = { niche: "niche", own: "marque", retention: "rétention", ab_test: "A/B test", trial_reel: "Trial Reel", experiment: "expérience", edit: "modifications", manual: "manuelle" };
const OUTCOME: Record<string, string> = { winner: "gagnant", preferred: "préféré", same: "identique", inconclusive: "non concluant" };
const EXP_STATUS: Record<string, string> = { planned: "planifiée", running: "en cours", done: "terminée", cancelled: "annulée" };

export const metadata: Metadata = { title: "Apprentissage" };

export default async function LearningPage({ params, searchParams }: { params: Promise<{ brandId: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { brandId } = await params;
  const sp = await searchParams;
  await requireBrandAccess(brandId);
  const admin = createAdminClient();
  const scope = sp.scope && sp.scope in SCOPE_LABELS ? sp.scope : null;
  const status = sp.status && ["hypothesis", "confirmed", "rejected"].includes(sp.status) ? sp.status : null;
  let rq = admin.from("learned_rules").select("*").eq("brand_id", brandId).order("status").order("updated_at", { ascending: false }).limit(300);
  if (scope) rq = rq.eq("scope", scope);
  if (status) rq = rq.eq("status", status);
  const [{ data: rules }, { data: reviews }, { data: tests }, { data: experiments }, contents, { data: allRules }] = await Promise.all([
    rq,
    admin.from("rule_reviews").select("id, rule_id, proposed_status, reason, created_at, learned_rules(statement, status)").eq("brand_id", brandId).eq("decision", "pending").order("created_at"),
    admin.from("ab_tests").select("*").eq("brand_id", brandId).order("recorded_at", { ascending: false }).limit(30),
    admin.from("experiments").select("*").eq("brand_id", brandId).order("created_at", { ascending: false }).limit(50),
    listContents(brandId),
    admin.from("learned_rules").select("id, statement, scope, status").eq("brand_id", brandId).in("scope", ["title", "thumbnail", "hook", "script", "topic"]).neq("status", "rejected").limit(200),
  ]);
  const contentTitle = new Map(contents.map((c) => [c.id, c.working_title]));
  const filterHref = (p: { scope?: string | null; status?: string | null }) => {
    const q = new URLSearchParams();
    const s1 = p.scope === undefined ? scope : p.scope;
    const s2 = p.status === undefined ? status : p.status;
    if (s1) q.set("scope", s1);
    if (s2) q.set("status", s2);
    return `/b/${brandId}/learning${q.size ? `?${q}` : ""}`;
  };
  const testRules = (allRules ?? []).filter((r) => ["title", "thumbnail", "hook"].includes(r.scope));

  return (
    <div className="space-y-6">
      <PageHeader title="Apprentissage" description="Règles apprises (niche, marque, tests), propositions de révision, A/B tests et expériences. Une hypothèse ne devient confirmée qu'avec des preuves." />

      {(reviews ?? []).length > 0 && (
        <Card className="border-warning/40">
          <CardHeader><CardTitle className="text-base">Propositions de révision à valider</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {(reviews ?? []).map((r) => {
              const rule = r.learned_rules as unknown as { statement: string; status: string } | null;
              return (
                <div key={r.id} className="flex flex-wrap items-start justify-between gap-3 rounded border p-2">
                  <div>
                    <p className="font-medium">{rule?.statement}</p>
                    <p className="text-xs text-muted-foreground">{RULE_STATUS.find(([k]) => k === rule?.status)?.[1]} → {RULE_STATUS.find(([k]) => k === r.proposed_status)?.[1]} : {r.reason}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <ActionButton size="sm" action={decideReviewAction.bind(null, brandId, r.id, true)}>Accepter</ActionButton>
                    <ActionButton size="sm" variant="ghost" action={decideReviewAction.bind(null, brandId, r.id, false)}>Refuser</ActionButton>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Règles apprises</CardTitle>
          <CardDescription>Effets en écart relatif entre vidéos fortes et faibles. L&apos;effet combiné pondère la niche et la marque selon le nombre de vidéos de la marque.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div role="group" aria-label="Filtrer par portée" className="flex flex-wrap gap-2">
            <ChipLink href={filterHref({ scope: null })} active={!scope}>Toutes</ChipLink>
            {Object.entries(SCOPE_LABELS).map(([k, v]) => (
              <ChipLink key={k} href={filterHref({ scope: k })} active={scope === k}>{v}</ChipLink>
            ))}
          </div>
          <div role="group" aria-label="Filtrer par statut" className="flex flex-wrap gap-2">
            <ChipLink href={filterHref({ status: null })} active={!status}>Tous statuts</ChipLink>
            {RULE_STATUS.map(([k, v]) => (
              <ChipLink key={k} href={filterHref({ status: k })} active={status === k}>{v}</ChipLink>
            ))}
          </div>
          {(rules ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune règle. Elles apparaissent avec le calcul hebdomadaire des traits, les A/B tests et les expériences.</p>
          ) : (
            <Table className="table-stack">
              <TableHeader>
                <TableRow>
                  <TableHead>Énoncé</TableHead>
                  <TableHead>Portée</TableHead>
                  <TableHead>Niche</TableHead>
                  <TableHead>Marque</TableHead>
                  <TableHead>Combiné</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Statut</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(rules ?? []).map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="max-w-md whitespace-normal">{r.statement}{(r.platform || r.format) && <span className="ml-1 text-xs text-muted-foreground">({[r.platform && platformLabel(r.platform), r.format && formatLabel(r.format).toLowerCase()].filter(Boolean).join(", ")})</span>}</TableCell>
                    <TableCell data-label="Portée">{SCOPE_LABELS[r.scope] ?? r.scope}</TableCell>
                    <TableCell data-label="Niche" className="text-xs">{r.niche_effect != null ? `${formatEffect(r.niche_effect)} · ${r.niche_n} vidéos, ${r.niche_channels} chaînes` : "—"}</TableCell>
                    <TableCell data-label="Marque" className="text-xs">{r.own_n > 0 ? `${formatEffect(r.own_effect)} · ${r.own_n} vidéos` : "—"}</TableCell>
                    <TableCell data-label="Combiné" className="text-xs">{formatEffect(r.blended_effect)} <Badge variant="outline" className="ml-1">confiance {confidenceLabel(r.confidence)}</Badge></TableCell>
                    <TableCell data-label="Source" className="text-xs">{SOURCE_LABELS[r.source] ?? r.source}</TableCell>
                    <TableCell data-label="Statut"><StatusSelect label={`Statut de la règle : ${r.statement}`} value={r.status} options={RULE_STATUS} move={setRuleStatusAction.bind(null, brandId, r.id)} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <ActionForm action={addRuleAction.bind(null, brandId)} resetOnSuccess className="flex flex-wrap items-end gap-3 border-t pt-4">
            <Field label="Portée" name="scope"><NativeSelect name="scope" className="w-full">
              {Object.entries(SCOPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </NativeSelect></Field>
            <Field label="Plateforme" name="platform"><NativeSelect name="platform" className="w-full">
              <option value="">Toutes plateformes</option>
              {Object.entries(PLATFORM_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </NativeSelect></Field>
            <Field label="Format" name="format"><NativeSelect name="format" className="w-full">
              <option value="">Tous formats</option>
              <option value="long">Long</option>
              <option value="short">Court</option>
            </NativeSelect></Field>
            <Field label="Nouvelle règle (hypothèse)" name="statement" className="min-w-64 flex-1"><Input name="statement" placeholder="Ex. « Changer de visuel avant 8 s en format court »" required /></Field>
            <SubmitButton variant="outline" pendingLabel="Ajout…">Ajouter</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">A/B tests et Trial Reels</CardTitle>
          <CardDescription>Aucune API ne fournit ces résultats : saisissez-les depuis YouTube Studio (Test &amp; Compare, au temps de visionnage) ou Instagram.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ActionForm action={recordAbTestAction.bind(null, brandId)} resetOnSuccess className="grid gap-3 rounded-md border p-3 md:grid-cols-2">
            <div className="grid gap-3 sm:grid-cols-3 md:col-span-2">
              <Field label="Source" name="source"><NativeSelect name="source" className="w-full"><option value="ab_test">A/B test YouTube</option><option value="trial_reel">Trial Reel Instagram</option></NativeSelect></Field>
              <Field label="Objet" name="kind"><NativeSelect name="kind" className="w-full"><option value="title">Titre</option><option value="thumbnail">Miniature</option><option value="combo">Titre + miniature</option></NativeSelect></Field>
              <Field label="Contenu (facultatif)" name="contentId"><NativeSelect name="contentId" className="w-full">
                <option value="">Aucun</option>
                {contents.map((c) => <option key={c.id} value={c.id}>{c.working_title}</option>)}
              </NativeSelect></Field>
            </div>
            {["A", "B", "C"].map((l) => (
              <div key={l} className="grid grid-cols-[1fr_7rem] items-end gap-3 md:col-span-2 md:grid-cols-[1fr_12rem]">
                <Field label={`Variante ${l}${l === "C" ? " (facultative)" : ""}`} name={`variant${l}`}><Input name={`variant${l}`} /></Field>
                <Field label={`% visionnage ${l}`} name={`share${l}`}><Input name={`share${l}`} inputMode="decimal" /></Field>
              </div>
            ))}
            <div className="grid gap-3 sm:grid-cols-2 md:col-span-2">
              <Field label="Résultat" name="outcome"><NativeSelect name="outcome" className="w-full">
                {Object.entries(OUTCOME).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </NativeSelect></Field>
              <Field label="Gagnant" name="winner"><NativeSelect name="winner" className="w-full"><option value="">Aucun</option><option value="A">A</option><option value="B">B</option><option value="C">C</option></NativeSelect></Field>
            </div>
            {testRules.length > 0 && (
              <details className="text-sm md:col-span-2">
                <summary className="cursor-pointer text-muted-foreground">Règles concernées (le gagnant confirme ou contredit)</summary>
                <div className="mt-2 grid max-h-48 gap-1 overflow-y-auto">
                  {testRules.map((r) => (
                    <div key={r.id} className="flex flex-wrap items-center gap-x-3 text-xs">
                      <CheckboxField name="supports" value={r.id}>soutient</CheckboxField>
                      <CheckboxField name="contradicts" value={r.id}>contredit</CheckboxField>
                      <span>{r.statement}</span>
                    </div>
                  ))}
                </div>
              </details>
            )}
            <div className="md:col-span-2"><SubmitButton pendingLabel="Enregistrement…">Enregistrer le résultat</SubmitButton></div>
          </ActionForm>
          {(tests ?? []).length > 0 && (
            <Table className="table-stack">
              <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Contenu</TableHead><TableHead>Variantes</TableHead><TableHead>Résultat</TableHead></TableRow></TableHeader>
              <TableBody>
                {(tests ?? []).map((t) => {
                  const variants = (t.variants ?? []) as { label: string; text: string; watchTimeShare?: number | null }[];
                  return (
                    <TableRow key={t.id}>
                      <TableCell className="text-xs">{fmtDate(t.recorded_at)}</TableCell>
                      <TableCell data-label="Contenu" className="text-xs">{t.content_item_id ? <Link className="underline" href={`/b/${brandId}/content/${t.content_item_id}`}>{contentTitle.get(t.content_item_id) ?? "contenu"}</Link> : "—"}</TableCell>
                      <TableCell className="text-xs">
                        {variants.map((v) => (
                          <div key={v.label} className={t.winner === v.label ? "font-semibold" : ""}>{v.label} : {v.text}{v.watchTimeShare != null ? ` (${fmtPct(v.watchTimeShare, 1)})` : ""}</div>
                        ))}
                      </TableCell>
                      <TableCell data-label="Résultat" className="text-xs">{OUTCOME[t.outcome ?? ""] ?? "—"}{t.winner ? ` : ${t.winner}` : ""}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Expériences</CardTitle>
          <CardDescription>Une variable à la fois, avec un critère de réussite fixé à l&apos;avance (TikTok, Shorts : variantes publiées à des dates différentes).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ActionForm action={createExperimentAction.bind(null, brandId)} resetOnSuccess className="grid gap-3 rounded-md border p-3 md:grid-cols-2">
            <Field label="Hypothèse" name="hypothesis" className="md:col-span-2"><Input name="hypothesis" required /></Field>
            <Field label="Variable testée" name="variable"><Input name="variable" placeholder="Ex. type d'accroche" required /></Field>
            <Field label="Plateforme" name="platform"><NativeSelect name="platform" className="w-full">
              <option value="">Toutes plateformes</option>
              {Object.entries(PLATFORM_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </NativeSelect></Field>
            <Field label="Variantes (une par ligne)" name="variants"><Textarea name="variants" rows={2} /></Field>
            <Field label="Critère de réussite" name="criterion"><Textarea name="criterion" rows={2} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Début" name="start"><Input type="date" name="start" /></Field>
              <Field label="Fin" name="end"><Input type="date" name="end" /></Field>
            </div>
            <Field label="Règle testée (facultatif)" name="ruleId"><NativeSelect name="ruleId" className="w-full">
              <option value="">Aucune</option>
              {(allRules ?? []).map((r) => <option key={r.id} value={r.id}>{r.statement.slice(0, 90)}</option>)}
            </NativeSelect></Field>
            <div className="md:col-span-2"><SubmitButton variant="outline" pendingLabel="Enregistrement…">Planifier</SubmitButton></div>
          </ActionForm>
          {(experiments ?? []).map((e) => (
            <div key={e.id} className="space-y-2 rounded-md border p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{e.hypothesis}</p>
                <Badge variant={e.status === "done" ? "default" : "outline"}>{EXP_STATUS[e.status]}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Variable : {e.variable} · {e.platform ? PLATFORM_LABELS[e.platform as Platform] : "toutes plateformes"} · {e.start_at ? fmtDate(e.start_at) : "?"} → {e.end_at ? fmtDate(e.end_at) : "?"} · critère : {e.success_criterion || "—"}
              </p>
              {Array.isArray(e.variants) && e.variants.length > 0 && <p className="text-xs">Variantes : {(e.variants as string[]).join(" · ")}</p>}
              {e.conclusion && <p className="rounded bg-muted p-2 text-xs">Conclusion : {e.conclusion}</p>}
              {e.status === "planned" && (
                <div className="flex gap-2">
                  <ActionButton size="sm" variant="outline" action={setExperimentStatusAction.bind(null, brandId, e.id, "running")}>Démarrer</ActionButton>
                  <ActionButton size="sm" variant="ghost" action={setExperimentStatusAction.bind(null, brandId, e.id, "cancelled")}>Annuler l&apos;expérience</ActionButton>
                </div>
              )}
              {(e.status === "running" || e.status === "planned") && (
                <ActionForm action={concludeExperimentAction.bind(null, brandId, e.id)} className="flex flex-wrap items-end gap-3">
                  <Field label="Conclusion (avec les chiffres observés)" name="conclusion" className="min-w-56 flex-1"><Input name="conclusion" required /></Field>
                  <Field label="Issue" name="outcome"><NativeSelect name="outcome" className="w-full">
                    <option value="supports">Confirme l&apos;hypothèse</option>
                    <option value="contradicts">Infirme l&apos;hypothèse</option>
                    <option value="inconclusive">Non concluant</option>
                  </NativeSelect></Field>
                  <SubmitButton pendingLabel="Enregistrement…">Conclure</SubmitButton>
                </ActionForm>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
