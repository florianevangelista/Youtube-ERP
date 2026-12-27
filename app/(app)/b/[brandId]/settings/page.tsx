import { requireBrandAccess } from "@/core/auth/session";
import { createAdminClient } from "@/core/db/admin";
import { parseBrandSettings, RESOURCE_LABELS } from "@/core/brands/settings";
import { PLATFORM_LABELS, type Platform } from "@/core/platforms/types";
import { ADAPTERS, CONNECTOR_LABELS } from "@/platforms/registry";
import { ActionButton } from "@/components/app/action-button";
import { ActionForm } from "@/components/app/action-form";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fmtDateTime } from "@/lib/format";
import { deleteBrandAction, disconnectAccountAction, saveGeneralAction, saveSettingsAction, syncAccountAction } from "./actions";

const ACCOUNT_STATUS: Record<string, string> = { active: "actif", expired: "à reconnecter", error: "erreur", disconnected: "déconnecté" };

function NumberField({ name, label, value, step = "0.1", help }: { name: string; label: string; value: number; step?: string; help?: string }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={name} className="text-xs">{label}</Label>
      <Input id={name} name={name} type="number" step={step} defaultValue={value} className="h-8" />
      {help && <p className="text-[11px] text-muted-foreground">{help}</p>}
    </div>
  );
}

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
      {sp.created && <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-900">Marque créée. Connectez ses comptes, ajoutez des chaînes suivies dans Veille et des références dans Bibliothèque.</p>}
      {sp.connected && <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-900">Compte connecté. La première synchronisation est en file d&apos;attente.</p>}
      {sp.error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-900">{sp.error}</p>}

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
                  <ActionButton size="sm" variant="ghost" confirm="Déconnecter ce compte ? Les jetons seront supprimés." action={disconnectAccountAction.bind(null, brandId, a.id)}>Déconnecter</ActionButton>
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
              <div className="space-y-1"><Label htmlFor="name">Nom</Label><Input id="name" name="name" defaultValue={brand.name} required /></div>
              <div className="space-y-1"><Label htmlFor="language">Langue</Label><Input id="language" name="language" defaultValue={brand.language} /></div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="niche">Description de la niche</Label>
              <Textarea id="niche" name="niche" rows={3} defaultValue={brand.niche_description} />
            </div>
            <Button type="submit" size="sm">Enregistrer</Button>
          </ActionForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Moyens, veille et alertes</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={saveSettingsAction.bind(null, brandId)} className="space-y-5">
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Moyens disponibles (visuels et miniatures)</legend>
              <div className="flex flex-wrap gap-4 text-sm">
                {(Object.keys(RESOURCE_LABELS) as (keyof typeof RESOURCE_LABELS)[]).map((k) => (
                  <label key={k} className="flex items-center gap-1"><input type="checkbox" name={k} defaultChecked={s.resources[k]} /> {RESOURCE_LABELS[k]}</label>
                ))}
              </div>
              <Input name="resourceNotes" defaultValue={s.resources.notes} placeholder="Précisions (décors, matériel, contraintes)" />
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
            <Button type="submit" size="sm">Enregistrer les réglages</Button>
          </ActionForm>
        </CardContent>
      </Card>

      {role === "owner" && (
        <Card className="border-red-200">
          <CardHeader><CardTitle className="text-base text-red-800">Supprimer la marque</CardTitle><CardDescription>Supprime définitivement ses comptes, contenus, bibliothèque, identités et règles. Le catalogue partagé des vidéos est conservé.</CardDescription></CardHeader>
          <CardContent>
            <ActionForm action={deleteBrandAction.bind(null, brandId)} redirectTo="/" className="flex gap-2">
              <Input name="confirm" placeholder={`Saisissez « ${brand.name} »`} className="max-w-xs" />
              <Button type="submit" variant="destructive" size="sm">Supprimer</Button>
            </ActionForm>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
