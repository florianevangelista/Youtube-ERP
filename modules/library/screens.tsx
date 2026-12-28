import Link from "next/link";
import { createAdminClient } from "@/core/db/admin";
import { LIBRARY_TYPE_LABELS, LIBRARY_TYPES, searchLibrary, signedFileUrl } from "@/core/library/service";
import type { ModuleScreen, ModuleScreenProps } from "@/core/modules/types";
import { PageHeader, EmptyState } from "@/components/app/page-header";
import { ActionMenu } from "@/components/app/action-menu";
import { CheckboxField } from "@/components/app/checkbox-field";
import { FilterForm } from "@/components/app/filter-form";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { fmtDate, fmtDecimal } from "@/lib/format";
import { platformLabel } from "@/lib/labels";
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
      <FilterForm className="mb-4">
        <Input type="search" name="q" defaultValue={q} aria-label="Rechercher" placeholder="Rechercher (ex. accroche sur la peur de rater)" className="max-w-md" />
        <NativeSelect name="type" defaultValue={type} aria-label="Type">
          <option value="">Tous les types</option>
          {LIBRARY_TYPES.map((t) => (
            <option key={t} value={t}>{LIBRARY_TYPE_LABELS[t]}</option>
          ))}
        </NativeSelect>
        <NativeSelect name="platform" defaultValue={platform} aria-label="Plateforme">
          <option value="">Toutes plateformes</option>
          <option value="youtube">YouTube</option>
          <option value="instagram">Instagram</option>
          <option value="tiktok">TikTok</option>
        </NativeSelect>
        <CheckboxField name="winners" value="1" defaultChecked={winners}>Gagnantes</CheckboxField>
        <Button type="submit" variant="secondary">Rechercher</Button>
      </FilterForm>

      {q ? (
        hits.length === 0 ? (
          <EmptyState title="Aucun résultat" />
        ) : (
          <div className="space-y-2">
            {hits.map((h) => (
              <div key={h.chunkId} className="rounded-md border p-3 text-sm">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{LIBRARY_TYPE_LABELS[h.type as keyof typeof LIBRARY_TYPE_LABELS] ?? h.type}</Badge>
                  {h.isWinner && <Badge>Gagnante</Badge>}
                  <span className="font-medium">{h.title}</span>
                  <span className="ml-auto text-xs text-muted-foreground">score {fmtDecimal(h.score, 3)}</span>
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
                <img src={images.get(it.id)} alt="" className="h-20 w-32 rounded object-cover max-sm:h-14 max-sm:w-24" />
              )}
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary">{LIBRARY_TYPE_LABELS[it.type as keyof typeof LIBRARY_TYPE_LABELS] ?? it.type}</Badge>
                  {it.platform && <Badge variant="outline">{platformLabel(it.platform)}</Badge>}
                  {it.is_winner && <Badge>Gagnante</Badge>}
                  {it.index_status !== "indexed" && (
                    <Badge variant={it.index_status === "error" ? "destructive" : "outline"} title={it.index_error ?? ""}>
                      {it.index_status === "error" ? "erreur d'indexation" : "indexation…"}
                    </Badge>
                  )}
                </div>
                <div className="truncate font-medium">{it.title || "(sans titre)"}</div>
                <p className="line-clamp-2 text-muted-foreground">{it.content_text}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>{fmtDate(it.created_at)}</span>
                  {it.import_id && <Link className="underline" href={`/b/${brandId}/m/library/video/${it.import_id}`}>Fiche vidéo</Link>}
                  {it.tags.map((t) => (
                    <span key={t}>#{t}</span>
                  ))}
                </div>
              </div>
              <ActionMenu
                label={`Actions pour « ${it.title || "sans titre"} »`}
                items={[
                  { label: it.is_winner ? "Retirer des gagnantes" : "Marquer comme gagnante", action: toggleWinnerAction.bind(null, brandId, it.id, !it.is_winner) },
                  {
                    label: "Supprimer la référence",
                    destructive: true,
                    confirm: { title: `Supprimer « ${it.title || "sans titre"} » ?`, description: "Cette référence ne nourrira plus les identités ni les générations. Cette action est définitive.", confirmLabel: "Supprimer la référence", cancelLabel: "Garder" },
                    action: deleteLibraryItemAction.bind(null, brandId, it.id),
                  },
                ]}
              />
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
