import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ScoreBadge } from "./score-badge";
import { fmtDate, fmtDuration } from "@/lib/format";
import type { CatalogVideo } from "@/core/engine/queries";

const FORMAT_LABELS: Record<string, string> = { long: "Long", short: "Short", live: "Live", reel: "Reel", tiktok: "TikTok", carousel: "Carrousel", post: "Post" };

export function VideoTable({ videos, brandId, showChannel = true, extra }: { videos: CatalogVideo[]; brandId: string; showChannel?: boolean; extra?: (v: CatalogVideo) => React.ReactNode }) {
  if (videos.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">Aucune vidéo.</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-24" />
          <TableHead>Titre</TableHead>
          {showChannel && <TableHead>Chaîne</TableHead>}
          <TableHead>Format</TableHead>
          <TableHead>Publiée</TableHead>
          <TableHead>Score</TableHead>
          {extra && <TableHead />}
        </TableRow>
      </TableHeader>
      <TableBody>
        {videos.map((v) => (
          <TableRow key={v.id}>
            <TableCell>
              {v.thumbnailUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={v.thumbnailUrl} alt="" className="h-12 w-20 rounded object-cover" loading="lazy" />
              ) : (
                <div className="h-12 w-20 rounded bg-muted" />
              )}
            </TableCell>
            <TableCell className="max-w-md">
              <Link href={`/b/${brandId}/m/dashboard/video/${v.id}`} className="line-clamp-2 font-medium hover:underline">
                {v.title || "(sans titre)"}
              </Link>
              <div className="text-xs text-muted-foreground">
                {v.platform}
                {v.durationS ? ` · ${fmtDuration(v.durationS)}` : ""}
                {v.viewEra === "pre_2026_08_24" ? " · avant le 24/08/2026" : ""}
              </div>
            </TableCell>
            {showChannel && <TableCell className="text-sm">{v.channelName ?? "—"}</TableCell>}
            <TableCell>
              <Badge variant="outline">{FORMAT_LABELS[v.format] ?? v.format}</Badge>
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
