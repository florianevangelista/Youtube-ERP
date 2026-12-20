import Link from "next/link";
import { requireBrandAccess } from "@/core/auth/session";
import { CONTENT_STATUSES, CONTENT_STATUS_LABELS, listContents } from "@/core/contents/service";
import { PLATFORM_LABELS, type Platform } from "@/core/platforms/types";
import { ActionForm } from "@/components/app/action-form";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fmtDate } from "@/lib/format";
import { createContentAction, moveContentAction } from "./actions";
import { StatusSelect } from "./status-select";

export default async function StudioPage({ params }: { params: Promise<{ brandId: string }> }) {
  const { brandId } = await params;
  await requireBrandAccess(brandId);
  const contents = await listContents(brandId);
  const options = CONTENT_STATUSES.map((s) => [s, CONTENT_STATUS_LABELS[s]] as [string, string]);

  return (
    <div className="space-y-6">
      <PageHeader title="Studio" description="Chaque contenu passe de l'idée à l'analyse. Ouvrez une carte pour le brief, le script, les titres, la miniature et les visuels." />
      <ActionForm action={createContentAction.bind(null, brandId)} redirectTo={(id) => `/b/${brandId}/content/${id}`} className="flex flex-wrap items-end gap-2 rounded-md border p-3">
        {(pending) => (
          <>
            <div className="min-w-64 flex-1">
              <label className="text-xs text-muted-foreground" htmlFor="title">Nouveau contenu</label>
              <Input id="title" name="title" placeholder="Titre de travail" required />
            </div>
            <Input name="topic" placeholder="Sujet (facultatif)" className="w-56" />
            <select name="format" className="h-9 rounded-md border bg-background px-2 text-sm" defaultValue="long" aria-label="Format">
              <option value="long">Format long</option>
              <option value="short">Format court</option>
            </select>
            <div className="flex gap-2 text-sm">
              {(["youtube", "instagram", "tiktok"] as Platform[]).map((p) => (
                <label key={p} className="flex items-center gap-1">
                  <input type="checkbox" name="platforms" value={p} defaultChecked={p === "youtube"} /> {PLATFORM_LABELS[p]}
                </label>
              ))}
            </div>
            <Button type="submit" disabled={pending}>Créer</Button>
          </>
        )}
      </ActionForm>
      <div className="flex gap-3 overflow-x-auto pb-4">
        {CONTENT_STATUSES.map((status) => {
          const items = contents.filter((c) => c.status === status);
          return (
            <div key={status} className="w-64 shrink-0 rounded-md bg-muted/50 p-2">
              <div className="mb-2 flex items-center justify-between px-1 text-sm font-medium">
                {CONTENT_STATUS_LABELS[status]} <Badge variant="outline">{items.length}</Badge>
              </div>
              <div className="space-y-2">
                {items.map((c) => (
                  <div key={c.id} className="rounded-md border bg-background p-2 text-sm shadow-xs">
                    <Link href={`/b/${brandId}/content/${c.id}`} className="font-medium hover:underline">{c.working_title}</Link>
                    <div className="mt-1 flex flex-wrap gap-1 text-xs text-muted-foreground">
                      <span>{c.format === "long" ? "long" : "court"}</span>·<span>{c.target_platforms.map((p) => PLATFORM_LABELS[p as Platform] ?? p).join(", ")}</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">{fmtDate(c.updated_at)}</span>
                      <StatusSelect value={c.status} options={options} move={moveContentAction.bind(null, brandId, c.id)} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
