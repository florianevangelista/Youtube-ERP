import { createAdminClient } from "@/core/db/admin";
import { getContent, getSelectedTitle } from "@/core/contents/service";
import { hasEnv } from "@/core/config/env";
import { signedFileUrl } from "@/core/library/service";
import type { ContentTabProps } from "@/core/modules/types";
import type { ThumbnailCheck } from "@/core/analytics/thumbnail-checks";
import type { ThumbnailConcept } from "@/prompts/schemas";
import { ActionButton } from "@/components/app/action-button";
import { ActionForm } from "@/components/app/action-form";
import { FileUploadInput } from "@/components/app/file-upload-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { generateConceptsAction, selectConceptAction, uploadThumbnailAction } from "./actions";

export default async function ThumbnailsTab({ brandId, contentId }: ContentTabProps) {
  const content = await getContent(brandId, contentId);
  if (!content) return null;
  const { data } = await createAdminClient()
    .from("thumbnail_concepts")
    .select("*")
    .eq("brand_id", brandId)
    .eq("content_item_id", contentId)
    .order("created_at", { ascending: false })
    .limit(30);
  const rows = data ?? [];
  const latestBatch = rows[0]?.batch_id;
  const concepts = rows.filter((r) => r.batch_id === latestBatch || r.selected);
  const title = await getSelectedTitle(brandId, contentId);
  const images = new Map(await Promise.all(concepts.filter((c) => c.image_path).map(async (c) => [c.id, await signedFileUrl(c.image_path!)] as const)));
  const llm = hasEnv("ANTHROPIC_API_KEY");

  return (
    <div className="space-y-4">
      {!llm && <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">ANTHROPIC_API_KEY absente : la génération des concepts est désactivée.</p>}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Concepts de miniature</CardTitle>
          <CardDescription>
            Fondés sur les traits gagnants de la niche (corrélations, pas des certitudes), l&apos;identité visuelle et le titre {title ? <>retenu : « {title} »</> : "de travail (aucun titre retenu pour l'instant)"}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ActionButton action={generateConceptsAction.bind(null, brandId, contentId)} disabled={!llm} pendingLabel="Conception… (≈ 1 min)">
            {concepts.length ? "Proposer 3 nouveaux concepts" : "Proposer 3 concepts"}
          </ActionButton>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-3">
        {concepts.map((row) => {
          const c = row.brief as unknown as ThumbnailConcept;
          const checks = (row.checks ?? []) as unknown as ThumbnailCheck[];
          const img = images.get(row.id);
          return (
            <Card key={row.id} className={row.selected ? "border-primary ring-1 ring-primary" : ""}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <Badge variant="outline">Concept {row.ab_variant}</Badge>
                  {row.selected ? <Badge>Retenu</Badge> : <ActionButton size="sm" variant="outline" action={selectConceptAction.bind(null, brandId, contentId, row.id)}>Retenir</ActionButton>}
                </div>
                <CardTitle className="text-sm">{c.idea}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {row.sketch_svg && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img alt="Croquis de mise en page" className="w-full rounded border" src={`data:image/svg+xml;utf8,${encodeURIComponent(row.sketch_svg)}`} />
                )}
                {img && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img alt="Miniature réalisée" className="w-full rounded border" src={img} />
                )}
                <p className="text-muted-foreground">{c.why}</p>
                {c.nicheTraits.length > 0 && <p className="text-xs">Traits de niche : {c.nicheTraits.join(" · ")}</p>}
                <dl className="grid grid-cols-[110px_1fr] gap-x-2 gap-y-1 text-xs">
                  <dt className="text-muted-foreground">Texte</dt><dd className="font-semibold">{c.text || "(aucun)"}</dd>
                  <dt className="text-muted-foreground">Typographie</dt><dd>{c.typography}</dd>
                  <dt className="text-muted-foreground">Sujet</dt><dd>{c.composition.subject} — {c.composition.position}</dd>
                  <dt className="text-muted-foreground">Visage</dt><dd>{c.composition.faceSize}</dd>
                  <dt className="text-muted-foreground">Arrière-plan</dt><dd>{c.composition.background}</dd>
                  <dt className="text-muted-foreground">Émotion, regard</dt><dd>{c.emotion} · {c.gaze}</dd>
                  <dt className="text-muted-foreground">Contraste</dt><dd>{c.contrast}</dd>
                  <dt className="text-muted-foreground">Relation au titre</dt><dd>{c.titleRelation}</dd>
                  <dt className="text-muted-foreground">Plan à tourner</dt><dd>{c.shotToFilm}</dd>
                </dl>
                <div className="flex flex-wrap gap-1">
                  {c.colors.map((col, i) => (
                    <span key={i} className="flex items-center gap-1 rounded border px-1 text-xs">
                      <span className="inline-block size-3 rounded-sm border" style={{ background: /^#[0-9a-f]{3,6}$/i.test(col.hex) ? col.hex : undefined }} />
                      {col.hex} {col.role}
                    </span>
                  ))}
                </div>
                <ul className="space-y-0.5 text-xs">
                  {checks.map((ch) => (
                    <li key={ch.code} className={ch.ok ? "text-emerald-700" : "text-amber-700"}>{ch.ok ? "✓" : "⚠"} {ch.message}</li>
                  ))}
                </ul>
                <ActionForm action={uploadThumbnailAction.bind(null, brandId, row.id)} className="flex items-start gap-2">
                  <FileUploadInput brandId={brandId} kind="thumbnail" accept="image/*" className="text-xs" />
                  <Button type="submit" size="sm" variant="outline">Joindre</Button>
                </ActionForm>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
