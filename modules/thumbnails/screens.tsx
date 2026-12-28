import Link from "next/link";
import { X } from "lucide-react";
import { nicheTraitTable, nicheVideos } from "@/core/engine/queries";
import { traitLabel, traitsFromFeatures } from "@/core/analytics/traits";
import { formatEffect } from "@/core/analytics/blending";
import type { ModuleScreen, ModuleScreenProps } from "@/core/modules/types";
import { EmptyState, PageHeader } from "@/components/app/page-header";
import { ChipLink } from "@/components/app/link-tabs";
import { ScoreBadge } from "@/components/app/score-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { confidenceLabel, formatLabel, platformLabel } from "@/lib/labels";

async function ThumbnailsHome({ brandId, searchParams }: ModuleScreenProps) {
  const trait = typeof searchParams.trait === "string" ? searchParams.trait : null;
  const format = searchParams.format === "short" ? "short" : searchParams.format === "long" ? "long" : null;
  const [table, videos] = await Promise.all([
    nicheTraitTable(brandId, "thumbnail"),
    nicheVideos(brandId, { minScore: 5, sinceDays: 365, limit: 300, withFeatures: true, format }),
  ]);
  const gallery = trait ? videos.filter((v) => v.features && traitsFromFeatures(v.features)[trait] === true) : videos;
  const base = `/b/${brandId}/m/thumbnails`;
  const href = (p: { trait?: string | null; format?: string | null }) => {
    const q = new URLSearchParams();
    const t = p.trait === undefined ? trait : p.trait;
    const f = p.format === undefined ? format : p.format;
    if (t) q.set("trait", t);
    if (f) q.set("format", f);
    return `${base}${q.size ? `?${q}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Miniatures" description="Ce qui marche dans la niche de la marque : lift entre vidéos fortes et faibles d'une même chaîne, recalculé chaque semaine. Une corrélation, pas une cause." />
      <Card>
        <CardHeader><CardTitle className="text-base">Traits de miniature de la niche</CardTitle></CardHeader>
        <CardContent>
          {table.length === 0 ? (
            <p className="text-sm text-muted-foreground">Pas encore de calcul : il faut des chaînes suivies, des vidéos enrichies et le calcul hebdomadaire des traits.</p>
          ) : (
            <Table className="table-stack">
              <TableHeader>
                <TableRow>
                  <TableHead>Trait</TableHead>
                  <TableHead>Effet niche</TableHead>
                  <TableHead>Vidéos</TableHead>
                  <TableHead>Chaînes</TableHead>
                  <TableHead>Effet marque</TableHead>
                  <TableHead>Confiance</TableHead>
                  <TableHead><span className="sr-only">Exemples</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {table.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>{r.trait_key ? traitLabel(r.trait_key) : r.statement}{r.platform && <span className="ml-1 text-xs text-muted-foreground">({platformLabel(r.platform)}{r.format ? `, ${formatLabel(r.format).toLowerCase()}` : ""})</span>}</TableCell>
                    <TableCell data-label="Effet niche">{formatEffect(r.niche_effect)}</TableCell>
                    <TableCell data-label="Vidéos">{r.niche_n}</TableCell>
                    <TableCell data-label="Chaînes">{r.niche_channels}</TableCell>
                    <TableCell data-label="Effet marque">{r.own_n > 0 ? `${formatEffect(r.own_effect)} (${r.own_n})` : "—"}</TableCell>
                    <TableCell data-label="Confiance"><Badge variant={r.confidence === "high" ? "default" : "outline"}>{confidenceLabel(r.confidence)}</Badge></TableCell>
                    <TableCell>{r.trait_key && <Link className="text-xs underline" href={href({ trait: r.trait_key })}>Voir les exemples</Link>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <h2 className="mr-2 text-lg font-semibold">Galerie : vidéos à 5× ou plus</h2>
          <ChipLink active={!format} href={href({ format: null })}>Tous formats</ChipLink>
          <ChipLink active={format === "long"} href={href({ format: "long" })}>Long</ChipLink>
          <ChipLink active={format === "short"} href={href({ format: "short" })}>Court</ChipLink>
          {trait && (
            <ChipLink active href={href({ trait: null })}>
              {traitLabel(trait)} <X className="size-3.5" aria-hidden="true" /><span className="sr-only">Retirer ce filtre</span>
            </ChipLink>
          )}
        </div>
        {gallery.length === 0 ? (
          <EmptyState title="Aucune miniature">Aucune vidéo suivie à 5× ou plus{trait ? " avec ce trait" : ""} sur les 12 derniers mois.</EmptyState>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {gallery.map((v) => (
              <Link key={v.id} href={`/b/${brandId}/m/dashboard/video/${v.id}`} className="group space-y-1">
                {v.thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.thumbnailUrl} alt="" className="aspect-video w-full rounded object-cover group-hover:opacity-90" loading="lazy" />
                ) : (
                  <div className="aspect-video w-full rounded bg-muted" />
                )}
                <div className="flex flex-wrap items-start justify-between gap-1">
                  <p className="line-clamp-2 text-xs font-medium">{v.title}</p>
                  <ScoreBadge score={v.score?.score} confidence={v.score?.confidence} />
                </div>
                <p className="text-xs text-muted-foreground">{v.channelName}</p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const screens: Record<string, ModuleScreen> = { "": ThumbnailsHome };
export default screens;
