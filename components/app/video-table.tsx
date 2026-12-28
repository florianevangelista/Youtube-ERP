import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ScoreBadge } from "./score-badge";
import { fmtDate, fmtDuration } from "@/lib/format";
import { formatLabel, platformLabel } from "@/lib/labels";
import type { CatalogVideo } from "@/core/engine/queries";

export function VideoTable({ videos, brandId, showChannel = true, extra }: { videos: CatalogVideo[]; brandId: string; showChannel?: boolean; extra?: (v: CatalogVideo) => React.ReactNode }) {
  if (videos.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">Aucune vidéo.</p>;
  return (
    <Table className="table-stack">
      <TableHeader>
        <TableRow>
          <TableHead className="w-24"><span className="sr-only">Miniature</span></TableHead>
          <TableHead>Titre</TableHead>
          {showChannel && <TableHead>Chaîne</TableHead>}
          <TableHead>Format</TableHead>
          <TableHead>Publiée</TableHead>
          <TableHead>Score</TableHead>
          {extra && <TableHead><span className="sr-only">Actions</span></TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {videos.map((v) => (
          <TableRow key={v.id} className="max-md:relative max-md:pl-24">
            <TableCell className="max-md:absolute max-md:left-0">
              {v.thumbnailUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={v.thumbnailUrl} alt="" className="h-12 w-20 rounded object-cover" loading="lazy" />
              ) : (
                <div className="h-12 w-20 rounded bg-muted" />
              )}
            </TableCell>
            <TableCell className="max-w-md whitespace-normal">
              <Link href={`/b/${brandId}/m/dashboard/video/${v.id}`} className="line-clamp-2 font-medium hover:underline pointer-coarse:min-h-11">
                {v.title || "(sans titre)"}
              </Link>
              <div className="text-xs text-muted-foreground">
                {platformLabel(v.platform)}
                <span className="md:hidden"> · {formatLabel(v.format)}</span>
                {v.durationS ? ` · ${fmtDuration(v.durationS)}` : ""}
                {v.viewEra === "pre_2026_08_24" ? " · avant le 24/08/2026" : ""}
              </div>
            </TableCell>
            {showChannel && <TableCell className="text-sm text-muted-foreground md:text-foreground">{v.channelName ?? "—"}</TableCell>}
            <TableCell className="max-md:hidden">
              <Badge variant="outline">{formatLabel(v.format)}</Badge>
            </TableCell>
            <TableCell className="text-sm">{fmtDate(v.publishedAt)}</TableCell>
            <TableCell>
              <ScoreBadge score={v.score?.score} confidence={v.score?.confidence} agePoint={v.score?.agePoint} />
            </TableCell>
            {extra && <TableCell>{extra(v)}</TableCell>}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
