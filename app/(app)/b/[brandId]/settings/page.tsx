import type { Metadata } from "next";
import { requireBrandAccess } from "@/core/auth/session";
import { createAdminClient } from "@/core/db/admin";
import { parseBrandSettings, RESOURCE_LABELS } from "@/core/brands/settings";
import { PLATFORM_LABELS, type Platform } from "@/core/platforms/types";
import { ADAPTERS, CONNECTOR_LABELS } from "@/platforms/registry";
import { ActionButton } from "@/components/app/action-button";
import { ActionForm, Field, SubmitButton } from "@/components/app/action-form";
import { CheckboxField } from "@/components/app/checkbox-field";
import { Notice } from "@/components/app/notice";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fmtDateTime } from "@/lib/format";
import { deleteBrandAction, disconnectAccountAction, saveGeneralAction, saveSettingsAction, syncAccountAction } from "./actions";

const ACCOUNT_STATUS: Record<string, string> = { active: "actif", expired: "à reconnecter", error: "erreur", disconnected: "déconnecté" };

function NumberField({ name, label, value, step = "0.1", help }: { name: string; label: string; value: number; step?: string; help?: string }) {
  return (
    <Field label={label} name={name} help={help} className="flex flex-col justify-end">
      <Input name={name} type="number" inputMode="decimal" step={step} defaultValue={value} />
    </Field>
  );
}

export const metadata: Metadata = { title: "Réglages de la marque" };

export default async function BrandSettingsPage({ params, searchParams }: { params: Promise<{ brandId: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { brandId } = await params;
  const sp = await searchParams;
  const { brand, role } = await requireBrandAccess(brandId);
  const s = parseBrandSettings(brand.settings);
  const { data: accounts } = await createAdminClient()
    .from("platform_accounts")
    .select("id, platform, handle, display_name, account_type, auth_method, status, status_detail, last_synced_at, connected_at")
    .eq("brand_id", brandId)
    .order("platform");

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title="Réglages de la marque" description={brand.name} />
      {sp.created && <Notice variant="success">Marque créée. Connectez ses comptes, ajoutez des chaînes suivies dans Veille et des références dans Bibliothèque.</Notice>}
      {sp.connected && <Notice variant="success">Compte connecté. La première synchronisation est en file d&apos;attente.</Notice>}
      {sp.error && <Notice variant="error">{sp.error}</Notice>}

      <Card>
        <CardHeader><CardTitle className="text-base">Comptes connectés</CardTitle><CardDescription>API officielles uniquement. Un seul compte par plateforme : pour en changer, déconnectez d&apos;abord l&apos;actuel ; pour une autre chaîne, créez une autre marque. Les jetons sont chiffrés en base.</CardDescription></CardHeader>
        <CardContent className="space-y-4 text-sm">
          {(accounts ?? []).length === 0 && <p className="text-muted-foreground">Aucun compte connecté.</p>}
          {(accounts ?? []).map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2">
              <div>
                <span className="font-medium">{PLATFORM_LABELS[a.platform as Platform]} · {a.display_name ?? a.handle}</span>
                {a.handle && <span className="ml-1 text-muted-foreground">@{a.handle.replace(/^@/, "")}</span>}
                <Badge className="ml-2" variant={a.status === "active" ? "secondary" : "destructive"}>{ACCOUNT_STATUS[a.status] ?? a.status}</Badge>
                <div className="text-xs text-muted-foreground">
                  {CONNECTOR_LABELS[a.auth_method === "google_oauth" ? "youtube" : a.auth_method === "facebook_login" ? "instagram" : a.auth_method === "tiktok_business" ? "tiktok-business" : "tiktok"]} · synchronisé {fmtDateTime(a.last_synced_at)}
                  {a.status_detail && ` · ${a.status_detail}`}
                </div>
              </div>
              <div className="flex gap-1">
                {a.status === "active" && <ActionButton size="sm" variant="outline" action={syncAccountAction.bind(null, brandId, a.id)}>Synchroniser</ActionButton>}
                {a.status !== "disconnected" && role === "owner" && (
                  <ActionButton size="sm" variant="ghost" confirm={{ title: `Déconnecter ${a.display_name ?? a.handle ?? "ce compte"} ?`, description: "L'accès enregistré sera supprimé et la synchronisation s'arrêtera. Les vidéos déjà importées sont conservées.", confirmLabel: "Déconnecter le compte" }} action={disconnectAccountAction.bind(null, brandId, a.id)}>Déconnecter</ActionButton>
                )}
              </div>
            </div>
          ))}
          <div className="flex flex-wrap gap-2 border-t pt-3">
            {Object.entries(ADAPTERS).map(([id, adapter]) => {
              const live = (accounts ?? []).find((a) => a.auth_method === adapter.authMethod && a.status !== "disconnected");
              if (live?.status === "active") return null;
              const configured = adapter.isConfigured();
              return configured ? (
                <Button key={id} asChild variant="outline" size="sm">
                  <a href={`/api/oauth/${id}/start?brandId=${brandId}`}>{live ? "Reconnecter" : "Connecter"} {CONNECTOR_LABELS[id]}</a>
                </Button>
              ) : (
                <Button key={id} variant="outline" size="sm" disabled title="Variables d'environnement manquantes">
                  {CONNECTOR_LABELS[id]} (non configuré)
                </Button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Marque</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={saveGeneralAction.bind(null, brandId)} className="space-y-3">
            <div className="grid gap-3 md:grid-cols-[1fr_100px]">
              <Field label="Nom" name="name"><Input name="name" defaultValue={brand.name} required /></Field>
              <Field label="Langue" name="language"><Input name="language" defaultValue={brand.language} /></Field>
            </div>
            <Field label="Description de la niche" name="niche"><Textarea name="niche" rows={3} defaultValue={brand.niche_description} /></Field>
            <SubmitButton pendingLabel="Enregistrement…">Enregistrer</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Moyens, veille et alertes</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={saveSettingsAction.bind(null, brandId)} className="space-y-5">
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Moyens disponibles (visuels et miniatures)</legend>
              <div className="flex flex-wrap gap-x-4 text-sm">
                {(Object.keys(RESOURCE_LABELS) as (keyof typeof RESOURCE_LABELS)[]).map((k) => (
                  <CheckboxField key={k} name={k} defaultChecked={s.resources[k]}>{RESOURCE_LABELS[k]}</CheckboxField>
                ))}
              </div>
              <Field label="Précisions" name="resourceNotes"><Input name="resourceNotes" defaultValue={s.resources.notes} placeholder="Décors, matériel, contraintes" /></Field>
            </fieldset>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Score d&apos;opportunité de la veille</legend>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <NumberField name="wF" label="Poids fraîcheur" value={s.watch.weights.wF} />
                <NumberField name="wR" label="Poids force" value={s.watch.weights.wR} />
                <NumberField name="wA" label="Poids adéquation" value={s.watch.weights.wA} />
                <NumberField name="wS" label="Poids saturation" value={s.watch.weights.wS} />
                <NumberField name="clusterThreshold" label="Seuil de regroupement" value={s.watch.clusterThreshold} step="0.01" />
                <NumberField name="halfLifeDays" label="Demi-vie (jours)" value={s.watch.halfLifeDays} step="1" />
                <NumberField name="windowDays" label="Fenêtre (jours)" value={s.watch.windowDays} step="1" />
                <NumberField name="k" label="k (pondération niche/marque)" value={s.k} step="1" help="Nombre de vidéos de la marque pour peser autant que la niche." />
              </div>
            </fieldset>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Alertes et rétention</legend>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <NumberField name="ownOutperform" label="Carton (× médiane)" value={s.alerts.ownOutperform} />
                <NumberField name="ownUnderperform" label="Sous-performance (×)" value={s.alerts.ownUnderperform} />
                <NumberField name="trackedOutlier" label="Vidéo suivie (×)" value={s.alerts.trackedOutlier} />
                <NumberField name="retentionDropFactor" label="Chute de rétention (× pente)" value={s.retentionDropFactor} />
              </div>
            </fieldset>
            <SubmitButton pendingLabel="Enregistrement…">Enregistrer les réglages</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      {role === "owner" && (
        <Card className="border-destructive/30">
          <CardHeader><CardTitle className="text-base text-destructive">Supprimer la marque</CardTitle><CardDescription>Supprime définitivement ses comptes, contenus, bibliothèque, identités et règles. Le catalogue partagé des vidéos est conservé.</CardDescription></CardHeader>
          <CardContent>
            <ActionForm action={deleteBrandAction.bind(null, brandId)} redirectTo="/" className="flex flex-wrap items-end gap-3">
              <Field label={`Pour confirmer, saisissez « ${brand.name} »`} name="confirm" className="w-full max-w-xs"><Input name="confirm" autoComplete="off" /></Field>
              <SubmitButton variant="destructive" pendingLabel="Suppression…">Supprimer la marque</SubmitButton>
            </ActionForm>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
