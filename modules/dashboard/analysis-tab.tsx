import { createAdminClient } from "@/core/db/admin";
import { getCurrentScript, listPublications } from "@/core/contents/service";
import { getBrandContext } from "@/core/brand-context";
import { ownVideos } from "@/core/engine/queries";
import { alignBlocks, detectEvents, initialRetention } from "@/core/analytics/retention";
import { countWords } from "@/core/embeddings/chunk";
import { watchTimePerImpression } from "@/core/analytics/format";
import type { ContentTabProps } from "@/core/modules/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { ActionForm, Field, SubmitButton } from "@/components/app/action-form";
import { CheckboxField } from "@/components/app/checkbox-field";
import { RetentionChart } from "@/components/app/charts";
import { ScoreBadge } from "@/components/app/score-badge";
import { primaryScores } from "@/core/engine/scores";
import { platformLabel } from "@/lib/labels";
import { fmtDecimal, fmtDuration, fmtInt, fmtPct } from "@/lib/format";
import { linkPublicationAction } from "./actions";
import type { ScriptBlock } from "@/prompts/schemas";

/** Content tab: link the published video, then read metrics and retention against the script blocks. */
export default async function AnalysisTab({ brandId, contentId }: ContentTabProps) {
  const [pubs, own, script, ctx] = await Promise.all([
    listPublications(brandId, contentId),
    ownVideos(brandId, { limit: 60, sinceDays: 120 }),
    getCurrentScript(brandId, contentId),
    getBrandContext(brandId),
  ]);
  const linked = new Set(pubs.map((p) => p.video_id));
  const admin = createAdminClient();
  const videoIds = pubs.map((p) => p.video_id).filter((x): x is string => Boolean(x));
  const { data: metrics } = videoIds.length
    ? await admin.from("own_video_metrics").select("*").eq("brand_id", brandId).eq("kind", "lifetime").in("video_id", videoIds)
    : { data: [] };
  const scores = await primaryScores(videoIds);
  const blocks = ((script?.sections as { blocks?: ScriptBlock[] } | null)?.blocks ?? []) as ScriptBlock[];
  const spans = alignBlocks(blocks.map((b) => ({ id: b.id, words: countWords(b.spoken) })));
  const labels = new Map(blocks.map((b) => [b.id, b.name]));

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Publication reliée</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={linkPublicationAction.bind(null, brandId, contentId)} className="flex flex-wrap items-end gap-3">
            <Field label="Vidéo publiée" name="videoId" className="w-full max-w-md">
              <NativeSelect name="videoId" className="w-full" defaultValue="">
              <option value="">Choisir une vidéo publiée…</option>
              {own.filter((v) => !linked.has(v.id)).map((v) => (
                <option key={v.id} value={v.id}>{platformLabel(v.platform)} · {v.title.slice(0, 70)}</option>
              ))}
            </NativeSelect>
            </Field>
            <CheckboxField name="trial">Trial Reel</CheckboxField>
            <SubmitButton variant="secondary" pendingLabel="Liaison…">Relier</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>
      {pubs.length === 0 && <p className="text-sm text-muted-foreground">Reliez la vidéo publiée pour suivre ses résultats et apprendre de sa rétention.</p>}
      {pubs.map((p) => {
        const v = p.videos as unknown as { id: string; title: string; platform: string; format: string; duration_s: number | null } | null;
        if (!v) return null;
        const m = (metrics ?? []).find((x) => x.video_id === v.id);
        const s = scores.get(v.id);
        const curve = (m?.retention_curve as number[] | null) ?? null;
        const events = curve ? detectEvents(curve, spans, ctx.brand.settings.retentionDropFactor) : [];
        const fmt = v.format === "long" ? "long" : "short";
        const initial = curve && v.duration_s ? initialRetention(curve, v.duration_s, fmt) : null;
        const wtpi = watchTimePerImpression(m?.impressions_ctr != null ? Number(m.impressions_ctr) : null, m?.avg_view_duration_s != null ? Number(m.avg_view_duration_s) : null);
        return (
          <Card key={p.id}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                {v.title} <ScoreBadge score={s?.score} confidence={s?.confidence} agePoint={s?.agePoint} />
                {p.is_trial_reel && <span className="text-xs text-muted-foreground">(Trial Reel)</span>}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-6">
                <div><b>{fmtInt(m?.engaged_views ?? m?.views)}</b><div className="text-xs text-muted-foreground">vues {m?.engaged_views != null ? "engagées" : ""}</div></div>
                <div><b>{fmtPct(m?.impressions_ctr != null ? Number(m.impressions_ctr) : null)}</b><div className="text-xs text-muted-foreground">taux de clic</div></div>
                <div><b>{fmtDuration(m?.avg_view_duration_s != null ? Number(m.avg_view_duration_s) : null)}</b><div className="text-xs text-muted-foreground">durée moyenne</div></div>
                <div><b>{wtpi != null ? `${fmtDecimal(wtpi)} s` : "—"}</b><div className="text-xs text-muted-foreground">temps / impression</div></div>
                <div><b>{initial != null ? fmtPct(initial) : "—"}</b><div className="text-xs text-muted-foreground">{fmt === "short" ? "tenue à 3 s" : "tenue à 30 s"}</div></div>
                <div><b>{fmtInt(m?.shares)}</b><div className="text-xs text-muted-foreground">partages</div></div>
              </div>
              {curve ? (
                <>
                  <RetentionChart curve={curve} relative={(m?.relative_retention as number[] | null) ?? null} spans={spans.map((sp) => ({ ...sp, label: labels.get(sp.blockId) ?? sp.blockId }))} events={events} />
                  <ul className="text-sm">
                    {events.slice(0, 8).map((e) => (
                      <li key={`${e.kind}${e.index}`}>
                        {e.kind === "drop" ? "Décrochage" : "Revisionnage"} à {e.index} % de la vidéo ({fmtDecimal(e.magnitude)} pts)
                        {e.blockId ? ` — bloc « ${labels.get(e.blockId) ?? e.blockId} »` : ""}
                      </li>
                    ))}
                    {events.length === 0 && <li className="text-muted-foreground">Aucun décrochage anormal détecté (seuil ×{ctx.brand.settings.retentionDropFactor}).</li>}
                  </ul>
                  {blocks.length === 0 && <p className="text-xs text-muted-foreground">Aucun script lié : les blocs ne peuvent pas être alignés sur la courbe.</p>}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Courbe de rétention indisponible (YouTube uniquement, quelques jours après la publication).</p>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
