import Link from "next/link";
import { createAdminClient } from "@/core/db/admin";
import { LIBRARY_TYPE_LABELS, LIBRARY_TYPES, searchLibrary, signedFileUrl } from "@/core/library/service";
import type { ModuleScreen, ModuleScreenProps } from "@/core/modules/types";
import { PageHeader, EmptyState } from "@/components/app/page-header";
import { ActionButton } from "@/components/app/action-button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { fmtDate } from "@/lib/format";
import { VideoImports, VideoSheet } from "./video-imports";
import { AddItemForm } from "./add-item-form";
import { addLibraryItemAction, deleteLibraryItemAction, toggleWinnerAction } from "./actions";

function param(sp: ModuleScreenProps["searchParams"], key: string): string {
  const v = sp[key];
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
}

const LibraryHome: ModuleScreen = async ({ brandId, searchParams }) => {
  const q = param(searchParams, "q");
  const type = param(searchParams, "type");
  const platform = param(searchParams, "platform");
  const winners = param(searchParams, "winners") === "1";
  const admin = createAdminClient();

  let items: { id: string; type: string; platform: string | null; title: string; content_text: string; is_winner: boolean; tags: string[]; index_status: string; index_error: string | null; file_path: string | null; import_id: string | null; created_at: string; metadata: unknown }[] = [];
  let hits: Awaited<ReturnType<typeof searchLibrary>> = [];
  if (q) {
    hits = await searchLibrary(brandId, q, { types: type ? [type] : undefined, platform: platform || null, winnersOnly: winners, limit: 30 });
  } else {
    let query = admin
      .from("library_items")
      .select("id, type, platform, title, content_text, is_winner, tags, index_status, index_error, file_path, import_id, created_at, metadata")
      .eq("brand_id", brandId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (type) query = query.eq("type", type);
    if (platform) query = query.eq("platform", platform);
    if (winners) query = query.eq("is_winner", true);
    items = (await query).data ?? [];
  }
  const images = new Map<string, string>();
  for (const it of items) {
    const meta = (it.metadata ?? {}) as Record<string, unknown>;
    if (it.file_path && typeof meta.fileType === "string" && meta.fileType.startsWith("image/")) {
      const url = await signedFileUrl(it.file_path);
      if (url) images.set(it.id, url);
    }
  }

  return (
    <div>
      <PageHeader title="Bibliothèque" description="Vos références. La recherche combine le sens (embeddings) et les mots (plein texte français)." />
      <VideoImports brandId={brandId} />
      <div className="mb-4">
        <AddItemForm brandId={brandId} action={addLibraryItemAction.bind(null, brandId)} types={LIBRARY_TYPES.map((t) => [t, LIBRARY_TYPE_LABELS[t]])} />
      </div>
      <form className="mb-4 flex flex-wrap gap-2" method="get">
        <Input name="q" defaultValue={q} placeholder="Rechercher (ex. accroche sur la peur de rater)" className="max-w-md" />
        <select name="type" defaultValue={type} className="rounded-md border bg-background px-2 text-sm">
          <option value="">Tous les types</option>
          {LIBRARY_TYPES.map((t) => (
            <option key={t} value={t}>{LIBRARY_TYPE_LABELS[t]}</option>
          ))}
        </select>
        <select name="platform" defaultValue={platform} className="rounded-md border bg-background px-2 text-sm">
          <option value="">Toutes plateformes</option>
          <option value="youtube">YouTube</option>
          <option value="instagram">Instagram</option>
          <option value="tiktok">TikTok</option>
        </select>
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" name="winners" value="1" defaultChecked={winners} /> Gagnantes
        </label>
        <Button type="submit" variant="secondary">Filtrer</Button>
      </form>

      {q ? (
        hits.length === 0 ? (
          <EmptyState title="Aucun résultat" />
        ) : (
          <div className="space-y-2">
            {hits.map((h) => (
              <div key={h.chunkId} className="rounded-md border p-3 text-sm">
                <div className="mb-1 flex items-center gap-2">
                  <Badge variant="secondary">{LIBRARY_TYPE_LABELS[h.type as keyof typeof LIBRARY_TYPE_LABELS] ?? h.type}</Badge>
                  {h.isWinner && <Badge>Gagnante</Badge>}
                  <span className="font-medium">{h.title}</span>
                  <span className="ml-auto text-xs text-muted-foreground">score {h.score.toFixed(3)}</span>
                </div>
                <p className="whitespace-pre-line text-muted-foreground">{h.text.slice(0, 600)}</p>
              </div>
            ))}
          </div>
        )
      ) : items.length === 0 ? (
        <EmptyState title="Bibliothèque vide">Collez un lien YouTube ci-dessus, ou ajoutez vos scripts, accroches et miniatures : ils nourrissent les identités et les générations.</EmptyState>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((it) => (
            <div key={it.id} className="flex gap-3 rounded-md border p-3 text-sm">
              {images.has(it.id) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={images.get(it.id)} alt="" className="h-20 w-32 rounded object-cover" />
              )}
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary">{LIBRARY_TYPE_LABELS[it.type as keyof typeof LIBRARY_TYPE_LABELS] ?? it.type}</Badge>
                  {it.platform && <Badge variant="outline">{it.platform}</Badge>}
                  {it.is_winner && <Badge>Gagnante</Badge>}
                  {it.index_status !== "indexed" && (
                    <Badge variant={it.index_status === "error" ? "destructive" : "outline"} title={it.index_error ?? ""}>
                      {it.index_status === "error" ? "erreur d'indexation" : "indexation…"}
                    </Badge>
                  )}
                </div>
                <div className="truncate font-medium">{it.title || "(sans titre)"}</div>
                <p className="line-clamp-2 text-muted-foreground">{it.content_text}</p>
                <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                  <span>{fmtDate(it.created_at)}</span>
                  {it.import_id && <Link className="underline" href={`/b/${brandId}/m/library/video/${it.import_id}`}>Fiche vidéo</Link>}
                  {it.tags.map((t) => (
                    <span key={t}>#{t}</span>
                  ))}
                  <div className="ml-auto flex gap-1">
                    <ActionButton size="sm" variant="ghost" action={toggleWinnerAction.bind(null, brandId, it.id, !it.is_winner)}>
                      {it.is_winner ? "Retirer gagnante" : "Marquer gagnante"}
                    </ActionButton>
                    <ActionButton size="sm" variant="ghost" confirm="Supprimer cette référence ?" action={deleteLibraryItemAction.bind(null, brandId, it.id)}>
                      Supprimer
                    </ActionButton>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="mt-6 text-xs text-muted-foreground">
        Astuce : les identités d&apos;écriture et visuelle se construisent à partir de ces références, depuis{" "}
        <Link className="underline" href={`/b/${brandId}/identities`}>Identités</Link>.
      </p>
    </div>
  );
};

const screens: Record<string, ModuleScreen> = { "": LibraryHome, video: VideoSheet };
export default screens;
