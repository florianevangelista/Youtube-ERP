import { requireAdmin } from "@/core/auth/session";
import { hasEnv, type EnvKey } from "@/core/config/env";
import { MODEL_TIERS, resolveAllModels, TIER_LABELS } from "@/core/config/models";
import { createAdminClient } from "@/core/db/admin";
import { getQuotaHistory, getQuotaUsageToday } from "@/core/quota";
import { QUOTA_LABELS, type QuotaKey } from "@/core/quota/time";
import { ActionButton } from "@/components/app/action-button";
import { ActionForm } from "@/components/app/action-form";
import { SeriesChart } from "@/components/app/charts";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDateTime, fmtEuro, fmtInt } from "@/lib/format";
import { daysAgoIso } from "@/lib/dates";
import { cancelJobAction, retryJobAction, runSchedulerAction, runWorkerNowAction, saveModelsAction } from "./actions";

export const maxDuration = 300;

const CONFIG_GROUPS: { label: string; keys: EnvKey[] }[] = [
  { label: "Supabase", keys: ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"] },
  { label: "Application", keys: ["APP_URL", "TOKEN_ENCRYPTION_KEY", "CRON_SECRET"] },
  { label: "Claude", keys: ["ANTHROPIC_API_KEY", "CLAUDE_MODEL_OPUS", "CLAUDE_MODEL_SONNET", "CLAUDE_MODEL_HAIKU"] },
  { label: "Voyage AI (embeddings)", keys: ["VOYAGE_API_KEY"] },
  { label: "Gemini (analyse des vidéos par lien)", keys: ["GEMINI_API_KEY"] },
  { label: "YouTube (Google)", keys: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_API_KEY"] },
  { label: "Instagram (Meta)", keys: ["META_APP_ID", "META_APP_SECRET"] },
  { label: "TikTok", keys: ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"] },
  { label: "TikTok Business", keys: ["TIKTOK_BUSINESS_APP_ID", "TIKTOK_BUSINESS_SECRET"] },
];
const JOB_STATUS: Record<string, string> = { pending: "en attente", running: "en cours", done: "terminée", failed: "échouée", cancelled: "annulée" };

export default async function GlobalSettingsPage() {
  await requireAdmin();
  const admin = createAdminClient();
  const since30 = daysAgoIso(30);
  const [models, quotas, history, { data: calls }, { data: jobs }, { data: jobCounts }] = await Promise.all([
    resolveAllModels(),
    getQuotaUsageToday(),
    getQuotaHistory(14),
    admin.from("llm_calls").select("module, prompt_key, model, status, cost_estimate, input_tokens, output_tokens, created_at").gte("created_at", since30).limit(10000),
    admin.from("jobs").select("id, type, status, attempts, max_attempts, last_error, run_after, updated_at, brand_id").in("status", ["pending", "running", "failed"]).order("updated_at", { ascending: false }).limit(60),
    admin.from("jobs").select("status").gte("created_at", daysAgoIso(7)).limit(20000),
  ]);
  const counts = (jobCounts ?? []).reduce<Record<string, number>>((m, j) => ({ ...m, [j.status]: (m[j.status] ?? 0) + 1 }), {});
  const byPrompt = new Map<string, { calls: number; cost: number; failures: number; tokens: number }>();
  for (const c of calls ?? []) {
    const k = `${c.module} · ${c.prompt_key}`;
    const e = byPrompt.get(k) ?? { calls: 0, cost: 0, failures: 0, tokens: 0 };
    e.calls++;
    e.cost += Number(c.cost_estimate);
    e.tokens += c.input_tokens + c.output_tokens;
    if (c.status !== "ok") e.failures++;
    byPrompt.set(k, e);
  }
  const totalCost = [...byPrompt.values()].reduce((s, e) => s + e.cost, 0);
  const days = [...new Set(history.map((h) => h.day))].sort();
  const quotaKeys = [...new Set(history.map((h) => h.key))] as QuotaKey[];
  const chart = days.map((d) => ({ x: d.slice(5), ...Object.fromEntries(quotaKeys.map((k) => [k, history.find((h) => h.day === d && h.key === k)?.units ?? 0])) }));

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title="Réglages globaux" description="Configuration, modèles, quotas, coûts et tâches de fond. Les valeurs secrètes ne sont jamais affichées." />

      <Card>
        <CardHeader><CardTitle className="text-base">Configuration</CardTitle><CardDescription>Variables d&apos;environnement présentes (dans .env.local ou l&apos;hébergeur).</CardDescription></CardHeader>
        <CardContent className="grid gap-3 text-sm md:grid-cols-2">
          {CONFIG_GROUPS.map((g) => (
            <div key={g.label}>
              <p className="font-medium">{g.label}</p>
              <ul className="text-xs">
                {g.keys.map((k) => (
                  <li key={k} className={hasEnv(k) ? "text-emerald-700" : "text-muted-foreground"}>{hasEnv(k) ? "✓" : "○"} {k}</li>
                ))}
              </ul>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Modèles Claude</CardTitle><CardDescription>Par défaut ceux des variables d&apos;environnement ; une valeur saisie ici les remplace sans redéploiement.</CardDescription></CardHeader>
        <CardContent>
          <ActionForm action={saveModelsAction} className="space-y-2">
            {MODEL_TIERS.map((tier) => (
              <div key={tier} className="grid grid-cols-[180px_1fr_auto] items-center gap-2 text-sm">
                <span>{TIER_LABELS[tier]}</span>
                <Input name={tier} defaultValue={models[tier].source === "override" ? (models[tier].model ?? "") : ""} placeholder={models[tier].model ?? "non configuré"} />
                <Badge variant="outline">{models[tier].source === "override" ? "remplacé" : models[tier].source === "env" ? "variable d'env." : "absent"}</Badge>
              </div>
            ))}
            <Button type="submit" size="sm">Enregistrer</Button>
          </ActionForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Quotas</CardTitle><CardDescription>Tout appel passe par le compteur ; les tâches s&apos;arrêtent avant la limite (marge de sécurité comprise) et reprennent après la remise à zéro.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            {quotas.map((q) => (
              <div key={q.key} className="text-sm">
                <div className="flex justify-between text-xs"><span>{QUOTA_LABELS[q.key]} ({q.day})</span><span>{fmtInt(q.units)} / {fmtInt(q.limit)} · {fmtInt(q.calls)} appels</span></div>
                <Progress value={Math.min(100, q.ratio * 100)} />
              </div>
            ))}
          </div>
          {chart.length > 0 && <SeriesChart data={chart} series={quotaKeys.map((k) => ({ key: k, label: QUOTA_LABELS[k] ?? k }))} height={200} />}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Coûts Claude (30 jours)</CardTitle><CardDescription>Estimation à partir des jetons journalisés : {fmtEuro(totalCost)}.</CardDescription></CardHeader>
        <CardContent>
          {byPrompt.size === 0 ? <p className="text-sm text-muted-foreground">Aucun appel.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Module · prompt</TableHead><TableHead>Appels</TableHead><TableHead>Échecs</TableHead><TableHead>Jetons</TableHead><TableHead>Coût</TableHead></TableRow></TableHeader>
              <TableBody>
                {[...byPrompt.entries()].sort((a, b) => b[1].cost - a[1].cost).map(([k, e]) => (
                  <TableRow key={k}><TableCell>{k}</TableCell><TableCell>{e.calls}</TableCell><TableCell>{e.failures}</TableCell><TableCell>{fmtInt(e.tokens)}</TableCell><TableCell>{fmtEuro(e.cost)}</TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tâches de fond</CardTitle>
          <CardDescription>
            7 derniers jours : {Object.entries(counts).map(([s, n]) => `${n} ${JOB_STATUS[s] ?? s}`).join(" · ") || "aucune"}. En production, pg_cron appelle le worker chaque minute.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <ActionButton action={runWorkerNowAction} pendingLabel="Exécution… (≤ 45 s)">Lancer le worker maintenant</ActionButton>
            <ActionButton variant="outline" action={runSchedulerAction.bind(null, "daily")}>Planification quotidienne</ActionButton>
            <ActionButton variant="outline" action={runSchedulerAction.bind(null, "weekly")}>Planification hebdomadaire</ActionButton>
            <ActionButton variant="outline" action={runSchedulerAction.bind(null, "monthly")}>Planification mensuelle</ActionButton>
          </div>
          {(jobs ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Aucune tâche en attente ni en échec.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Type</TableHead><TableHead>Statut</TableHead><TableHead>Essais</TableHead><TableHead>Prochaine exécution</TableHead><TableHead>Erreur</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {(jobs ?? []).map((j) => (
                  <TableRow key={j.id}>
                    <TableCell className="font-mono text-xs">{j.type}</TableCell>
                    <TableCell><Badge variant={j.status === "failed" ? "destructive" : "outline"}>{JOB_STATUS[j.status]}</Badge></TableCell>
                    <TableCell className="text-xs">{j.attempts}/{j.max_attempts}</TableCell>
                    <TableCell className="text-xs">{fmtDateTime(j.run_after)}</TableCell>
                    <TableCell className="max-w-xs truncate text-xs" title={j.last_error ?? ""}>{j.last_error}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {j.status === "failed" && <ActionButton size="sm" variant="ghost" action={retryJobAction.bind(null, j.id)}>Relancer</ActionButton>}
                      {j.status !== "running" && <ActionButton size="sm" variant="ghost" action={cancelJobAction.bind(null, j.id)}>Annuler</ActionButton>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
