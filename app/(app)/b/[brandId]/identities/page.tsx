import type { Metadata } from "next";
import { requireBrandAccess } from "@/core/auth/session";
import { createAdminClient } from "@/core/db/admin";
import { hasEnv } from "@/core/config/env";
import { getBrandContext } from "@/core/brand-context";
import { TEMPLATE_FORMAT_LABELS, type TemplateFormat } from "@/core/identities/format-templates";
import { LIBRARY_TYPE_LABELS, listLibraryItems, type LibraryType } from "@/core/library/service";
import type { Stylometrics } from "@/core/analytics/stylometrics";
import type { VisualProfile, WritingProfile } from "@/prompts/schemas";
import { ActionButton } from "@/components/app/action-button";
import { ActionForm, Field, SubmitButton } from "@/components/app/action-form";
import { CheckboxField } from "@/components/app/checkbox-field";
import { Notice } from "@/components/app/notice";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fmtDate, fmtDecimal } from "@/lib/format";
import type { ActionResult } from "@/lib/action";
import {
  activateIdentityAction,
  generateVisualAction,
  generateWritingAction,
  proposeRevisionAction,
  rejectIdentityAction,
  resetTemplateAction,
  saveIdentityJsonAction,
  saveTemplateAction,
} from "./actions";

const STATUS: Record<string, string> = { draft: "brouillon", active: "active", archived: "archivée", rejected: "rejetée" };
const ORIGIN: Record<string, string> = { generated: "générée", edited: "modifiée à la main", proposed: "révision proposée" };

export const metadata: Metadata = { title: "Identités" };

export default async function IdentitiesPage({ params }: { params: Promise<{ brandId: string }> }) {
  const { brandId } = await params;
  await requireBrandAccess(brandId);
  const admin = createAdminClient();
  const [{ data: versions }, textItems, imageItems, ctx, { count: pendingDiffs }] = await Promise.all([
    admin.from("identities").select("*").eq("brand_id", brandId).order("version", { ascending: false }),
    listLibraryItems(brandId, { types: ["script", "hook", "title"] }),
    listLibraryItems(brandId, { types: ["thumbnail", "visual"], withFileOnly: true }),
    getBrandContext(brandId),
    admin.from("edit_diffs").select("id", { count: "exact", head: true }).eq("brand_id", brandId).is("applied_identity_version", null),
  ]);
  const llm = hasEnv("ANTHROPIC_API_KEY");
  const writing = (versions ?? []).filter((v) => v.kind === "writing");
  const visual = (versions ?? []).filter((v) => v.kind === "visual");

  return (
    <div className="space-y-6">
      <PageHeader title="Identités de la marque" description="Le cerveau de la marque : chaque outil lit la version active. Une proposition n'est appliquée qu'après votre validation." />
      {!llm && <Notice variant="warning">ANTHROPIC_API_KEY absente : la génération est désactivée, l&apos;édition manuelle reste possible.</Notice>}

      <Card>
        <CardHeader>
          <CardTitle>Identité d&apos;écriture</CardTitle>
          <CardDescription>Mesures calculées par le code (longueur des phrases, débit, vocabulaire) et fiche rédigée par Claude à partir de vos références.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ItemPicker items={textItems} action={generateWritingAction.bind(null, brandId)} label="Générer depuis ces références" disabled={!llm} empty="Ajoutez d'abord des scripts, accroches ou titres dans la Bibliothèque." />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <ActionButton variant="outline" action={proposeRevisionAction.bind(null, brandId)} className="h-auto min-h-9 max-w-full whitespace-normal" disabled={!llm || !ctx.writingIdentity || !pendingDiffs} pendingLabel="Analyse…">
              Proposer une révision depuis mes modifications
            </ActionButton>
            <span className="text-muted-foreground">{pendingDiffs ?? 0} script(s) final(aux) modifié(s) non encore exploité(s)</span>
          </div>
          <VersionList brandId={brandId} kind="writing" versions={writing} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Identité visuelle</CardTitle>
          <CardDescription>Palette, typographie, cadrages, style de miniature et rythme de montage, tirés de vos visuels de référence.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ItemPicker items={imageItems} action={generateVisualAction.bind(null, brandId)} label="Générer depuis ces visuels" disabled={!llm} empty="Ajoutez d'abord des miniatures ou des visuels (images) dans la Bibliothèque." />
          <VersionList brandId={brandId} kind="visual" versions={visual} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Gabarits de format</CardTitle>
          <CardDescription>Structure en blocs utilisée par les scripts (par défaut : la formule en 7 blocs). Débit en mots par minute pour estimer les durées.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {(Object.keys(TEMPLATE_FORMAT_LABELS) as TemplateFormat[]).map((f) => {
            const t = ctx.formatTemplates[f];
            if (!t) return null;
            return (
              <details key={f} className="rounded-md border p-3">
                <summary className="cursor-pointer text-sm font-medium">
                  {TEMPLATE_FORMAT_LABELS[f]} — {t.name} ({t.blocks.length} blocs{t.wordsPerMinute ? `, ${t.wordsPerMinute} mots/min` : ""}){!t.id && <Badge variant="outline" className="ml-2">par défaut</Badge>}
                </summary>
                <ActionForm action={saveTemplateAction.bind(null, brandId, f)} className="mt-3 space-y-2">
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,24rem)_10rem]">
                    <Field label="Nom" name="name"><Input name="name" defaultValue={t.name} /></Field>
                    <Field label="Débit (mots/min)" name="wpm"><Input name="wpm" type="number" min={60} max={300} defaultValue={t.wordsPerMinute ?? ""} /></Field>
                  </div>
                  <Field label="Blocs (JSON)" name="blocks"><Textarea name="blocks" rows={14} className="font-mono md:text-xs" defaultValue={JSON.stringify(t.blocks, null, 2)} /></Field>
                  <div className="flex gap-2">
                    <SubmitButton size="sm" pendingLabel="Enregistrement…">Enregistrer</SubmitButton>
                    <ActionButton size="sm" variant="ghost" confirm={{ title: `Réinitialiser le gabarit « ${t.name} » ?`, description: "Vos réglages de ce format seront remplacés par la formule par défaut.", confirmLabel: "Réinitialiser" }} action={resetTemplateAction.bind(null, brandId, f)}>Réinitialiser</ActionButton>
                  </div>
                </ActionForm>
              </details>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

function ItemPicker({ items, action, label, disabled, empty }: { items: Awaited<ReturnType<typeof listLibraryItems>>; action: (fd: FormData) => Promise<ActionResult>; label: string; disabled: boolean; empty: string }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ActionForm action={action} className="space-y-2">
          <div className="grid max-h-56 gap-x-4 overflow-y-auto rounded-md border p-2 text-sm md:grid-cols-2">
            {items.map((it) => (
              <CheckboxField key={it.id} name="items" value={it.id} defaultChecked={it.is_winner} className="min-w-0">
                <span className="min-w-0 truncate">{it.title || "(sans titre)"}</span>
                <span className="text-xs text-muted-foreground">{LIBRARY_TYPE_LABELS[it.type as LibraryType] ?? it.type}</span>
                {it.is_winner && <Badge variant="secondary">gagnant</Badge>}
              </CheckboxField>
            ))}
          </div>
          <SubmitButton disabled={disabled} pendingLabel="Analyse… (1 à 2 min)">{label}</SubmitButton>
    </ActionForm>
  );
}

type VersionRow = { id: string; version: number; status: string; origin: string; profile: unknown; stylometrics: unknown; change_summary: string | null; active: boolean; created_at: string };

function VersionList({ brandId, kind, versions }: { brandId: string; kind: "writing" | "visual"; versions: VersionRow[] }) {
  if (versions.length === 0) return <p className="text-sm text-muted-foreground">Aucune version pour l&apos;instant.</p>;
  return (
    <div className="space-y-3">
      {versions.slice(0, 8).map((v) => (
        <details key={v.id} open={v.active || v.status === "draft"} className={`rounded-md border p-3 ${v.active ? "border-primary" : ""}`}>
          <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">Version {v.version}</span>
            <Badge variant={v.active ? "default" : "outline"}>{STATUS[v.status] ?? v.status}</Badge>
            <span className="text-xs text-muted-foreground">{ORIGIN[v.origin] ?? v.origin} · {fmtDate(v.created_at)}</span>
          </summary>
          <div className="mt-3 space-y-3 text-sm">
            {v.change_summary && <p className="rounded bg-muted p-2 text-xs">Changements : {v.change_summary}</p>}
            {kind === "writing" ? <WritingView p={v.profile as WritingProfile} s={v.stylometrics as Stylometrics | null} /> : <VisualView p={v.profile as VisualProfile} />}
            {v.status === "draft" && (
              <div className="flex gap-2">
                <ActionButton size="sm" action={activateIdentityAction.bind(null, brandId, v.id)}>Valider cette version</ActionButton>
                <ActionButton size="sm" variant="ghost" action={rejectIdentityAction.bind(null, brandId, v.id)}>Rejeter</ActionButton>
              </div>
            )}
            <details>
              <summary className="cursor-pointer text-xs text-muted-foreground">Modifier (crée une nouvelle version)</summary>
              <ActionForm action={saveIdentityJsonAction.bind(null, brandId, kind)} className="mt-2 space-y-2">
                <Field label="Résumé du changement" name="summary"><Input name="summary" /></Field>
                <Field label="Fiche (JSON)" name="profile"><Textarea name="profile" rows={16} className="font-mono md:text-xs" defaultValue={JSON.stringify(v.profile, null, 2)} /></Field>
                <SubmitButton size="sm" variant="outline" pendingLabel="Enregistrement…">Enregistrer comme nouvelle version</SubmitButton>
              </ActionForm>
            </details>
          </div>
        </details>
      ))}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-2 max-md:pb-1 md:grid-cols-[160px_1fr]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function WritingView({ p, s }: { p: WritingProfile; s: Stylometrics | null }) {
  if (!p?.summary) return null;
  return (
    <dl className="space-y-1">
      <Row label="Résumé">{p.summary}</Row>
      <Row label="Ton, persona">{p.tone} · {p.persona}</Row>
      <Row label="Registre, humour">{p.register} · {p.humor}</Row>
      <Row label="Adresse">{p.address}</Row>
      <Row label="Accroches">{p.hookTypes.map((h) => `${h.type} : ${h.description}`).join(" · ")}</Row>
      <Row label="CTA">{p.ctaStyle}</Row>
      <Row label="Expressions">{p.signatureExpressions.join(" · ")}</Row>
      <Row label="Interdits">{p.forbidden.join(" · ") || "—"}</Row>
      <Row label="Rythme">{p.rhythmRules.join(" · ")}</Row>
      <Row label="Titres">{p.titles.preferredStructures.join(", ")} · {p.titles.length}</Row>
      {s && (
        <Row label="Mesures (code)">
          phrases {fmtDecimal(s.sentenceLength.mean)} mots en moyenne · {s.wordsPerMinute ? `${Math.round(s.wordsPerMinute)} mots/min` : "débit inconnu"} · {s.wordCount ?? "—"} mots analysés
        </Row>
      )}
    </dl>
  );
}

function VisualView({ p }: { p: VisualProfile }) {
  if (!p?.summary) return null;
  return (
    <dl className="space-y-1">
      <Row label="Résumé">{p.summary}</Row>
      <Row label="Palette">
        <span className="flex flex-wrap gap-1">
          {p.palette.map((c, i) => (
            <span key={i} className="flex items-center gap-1 rounded border px-1 text-xs">
              <span className="inline-block size-3 rounded-sm border" style={{ background: /^#[0-9a-f]{3,6}$/i.test(c.hex) ? c.hex : undefined }} />
              {c.hex} {c.role}
            </span>
          ))}
        </span>
      </Row>
      <Row label="Typographie">{p.typography.fonts.join(", ")} · {p.typography.onScreenTextStyle}</Row>
      <Row label="Miniatures">visages {p.thumbnailStyle.faces} · émotion {p.thumbnailStyle.emotion} · texte {p.thumbnailStyle.textAmount}</Row>
      <Row label="Montage">plan toutes les {p.editingStyle.shotChangeEverySeconds ?? "?"} s · {p.editingStyle.shotTypes.join(", ")}</Row>
      <Row label="Plan max">{p.maxShotSeconds ? `${p.maxShotSeconds} s` : "—"}</Row>
      <Row label="À éviter">{p.avoid.join(" · ") || "—"}</Row>
    </dl>
  );
}
