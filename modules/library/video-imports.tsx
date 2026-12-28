import Link from "next/link";
import { notFound } from "next/navigation";
import { timecode } from "@/core/library/breakdown";
import { getVideoImport, listVideoImports } from "@/core/library/import";
import { LIBRARY_TYPE_LABELS, type LibraryType } from "@/core/library/types";
import type { ModuleScreen } from "@/core/modules/types";
import { ActionButton } from "@/components/app/action-button";
import { ActionMenu } from "@/components/app/action-menu";
import { ActionForm, Field, SubmitButton } from "@/components/app/action-form";
import { AutoRefresh } from "@/components/app/auto-refresh";
import { Notice } from "@/components/app/notice";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { fmtDate, fmtDuration, fmtInt } from "@/lib/format";
import { deleteVideoImportAction, importVideoAction, retryVideoImportAction } from "./actions";

function StatusBadge({ status }: { status: string }) {
  if (status === "pending") return <Badge variant="outline">analyse en cours…</Badge>;
  if (status === "partial") return <Badge variant="destructive">incomplète</Badge>;
  return <Badge variant="secondary">décortiquée</Badge>;
}

/** Link field and imported videos, on top of the library home. */
export async function VideoImports({ brandId }: { brandId: string }) {
  const imports = await listVideoImports(brandId);
  return (
    <section className="mb-6 space-y-3 rounded-lg border p-4">
      {imports.some((i) => i.status === "pending") && <AutoRefresh />}
      <div>
        <h2 className="font-medium">Décortiquer une vidéo YouTube</h2>
        <p className="text-sm text-muted-foreground">Collez un lien : script, accroche, titre, miniature, structure et style visuel sont récupérés et rangés tout seuls.</p>
      </div>
      <ActionForm action={importVideoAction.bind(null, brandId)} resetOnSuccess className="flex flex-wrap items-end gap-3">
        <Field label="Lien de la vidéo" name="url" className="min-w-56 flex-1"><Input name="url" type="url" required placeholder="https://www.youtube.com/watch?v=…" /></Field>
        <SubmitButton pendingLabel="Lecture du lien…">Décortiquer</SubmitButton>
      </ActionForm>
      {imports.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {imports.map((i) => (
            <Link key={i.id} href={`/b/${brandId}/m/library/video/${i.id}`} className="rounded-md border p-2 text-sm hover:bg-accent">
              {i.videos?.thumbnail_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={i.videos.thumbnail_url} alt="" className="mb-2 aspect-video w-full rounded object-cover" loading="lazy" />
              )}
              <div className="line-clamp-2 font-medium">{i.videos?.title}</div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <StatusBadge status={i.status} />
                <span className="truncate">{i.videos?.source_channels?.display_name}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-2 text-sm">{children}</CardContent>
    </Card>
  );
}

function Fields({ rows }: { rows: [string, string | string[]][] }) {
  const filled = rows.map(([k, v]) => [k, Array.isArray(v) ? v.join(", ") : v] as const).filter(([, v]) => v.trim());
  return (
    <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[160px_1fr]">
      {filled.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export const VideoSheet: ModuleScreen = async ({ brandId, path }) => {
  const importId = path[1] ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(importId)) notFound();
  const data = await getVideoImport(brandId, importId);
  if (!data) notFound();
  const { row, video, breakdown: b, items, snapshot } = data;
  const tags = ((video.raw as { tags?: string[] } | null)?.tags ?? []) as string[];
  const thumbnailItem = items.find((i) => i.type === "thumbnail");
  const thumbnailText = (thumbnailItem?.metadata as { description?: string } | null)?.description;
  const at = (seconds: number) => `${row.source_url}&t=${Math.max(0, Math.round(seconds))}s`;
  const time = (seconds: number) => (
    <a href={at(seconds)} target="_blank" rel="noreferrer" className="shrink-0 font-mono text-xs text-muted-foreground underline">{timecode(seconds)}</a>
  );

  return (
    <div className="max-w-5xl space-y-4">
      {row.status === "pending" && <AutoRefresh />}
      <Link href={`/b/${brandId}/m/library`} className="text-sm underline">← Bibliothèque</Link>
      <PageHeader title={video.title || "(sans titre)"} description={[video.source_channels?.display_name, video.duration_s ? fmtDuration(video.duration_s) : null, `importée le ${fmtDate(row.created_at)}`].filter(Boolean).join(" · ")} />
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={row.status} />
        <a href={row.source_url} target="_blank" rel="noreferrer" className="text-sm underline">Voir sur YouTube</a>
        <div className="ml-auto flex gap-2">
          {row.status === "partial" && <ActionButton size="sm" action={retryVideoImportAction.bind(null, brandId, importId)}>Réessayer l&apos;analyse</ActionButton>}
          <ActionMenu
            label="Autres actions"
            items={[
              {
                label: "Supprimer la vidéo",
                destructive: true,
                confirm: { title: `Supprimer « ${video.title || "cette vidéo"} » ?`, description: "La vidéo et toutes ses références seront retirées de la bibliothèque. Cette action est définitive.", confirmLabel: "Supprimer la vidéo", cancelLabel: "Garder" },
                redirectTo: `/b/${brandId}/m/library`,
                action: deleteVideoImportAction.bind(null, brandId, importId),
              },
            ]}
          />
        </div>
      </div>
      {row.status === "pending" && <Notice>Analyse en cours : comptez 1 à 5 minutes selon la durée de la vidéo. La page se met à jour toute seule.{row.error ? ` Dernier essai : ${row.error}` : ""}</Notice>}
      {row.status === "partial" && <Notice variant="warning">{row.error}</Notice>}
      {b && !data.hasTranscript && <Notice variant="warning">Gemini a refusé de recopier les paroles de cette vidéo : le reste de l&apos;analyse est complet.</Notice>}

      <div className="grid gap-4 md:grid-cols-2">
        <Section title="Miniature">
          {video.thumbnail_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={video.thumbnail_url} alt="" className="w-full rounded" />
          )}
          {thumbnailText && <p>{thumbnailText}</p>}
        </Section>
        <Section title="Informations publiques">
          {snapshot && <p>{fmtInt(snapshot.views)} vues · {fmtInt(snapshot.likes)} j&apos;aime · {fmtInt(snapshot.comments)} commentaires <span className="text-muted-foreground">(le {fmtDate(snapshot.captured_at)})</span></p>}
          {tags.length > 0 ? <div className="flex flex-wrap gap-1">{tags.map((t) => <Badge key={t} variant="outline">{t}</Badge>)}</div> : <p className="text-muted-foreground">Aucun tag publié par la chaîne.</p>}
          <p className="max-h-60 overflow-y-auto whitespace-pre-line break-words text-muted-foreground">{video.description || "Pas de description."}</p>
        </Section>
      </div>

      {b && (
        <>
          <Section title="Sujet"><Fields rows={[["Sujet", b.topic], ["Angle", b.angle], ["Promesse", b.promise], ["Résumé", b.summary], ["Langue", b.language], ["Mots-clés", b.tags]]} /></Section>
          <Section title="Accroche">
            {b.hook.text && <blockquote className="border-l-2 pl-3 italic">{b.hook.text}</blockquote>}
            <Fields rows={[["Type", b.hook.type], ["Pourquoi elle marche", b.hook.why], ["Se termine à", timecode(b.hook.endSeconds)]]} />
          </Section>
          <Section title="Structure">
            <ol className="space-y-2">{b.structure.map((p, i) => <li key={i} className="flex gap-3">{time(p.start)}<span><strong>{p.role}</strong> : {p.content}</span></li>)}</ol>
            <Fields rows={[["Appel à l'action", b.callToAction]]} />
          </Section>
          <Section title="Identité visuelle et sonore">
            <Fields rows={[["Style", b.visual.style], ["Couleurs", b.visual.colors], ["Décor et lumière", b.visual.setting], ["Cadrages", b.visual.framing], ["Textes à l'écran", b.visual.onScreenText], ["Illustrations", b.visual.graphics], ["Montage", b.visual.editing], ["Rythme", b.visual.pace], ["Éléments récurrents", b.visual.recurring], ["Voix", b.sound.voice], ["Musique et sons", b.sound.music]]} />
            {b.scenes.length > 0 && <h3 className="pt-2 font-medium">Moments marquants</h3>}
            <ol className="space-y-1">{b.scenes.map((s, i) => <li key={i} className="flex gap-3">{time(s.start)}<span>{s.description}</span></li>)}</ol>
          </Section>
          {b.transcript.length > 0 && (
            <Section title="Script complet">
              <div className="max-h-[32rem] space-y-3 overflow-y-auto">{b.transcript.map((t, i) => <p key={i} className="flex gap-3">{time(t.start)}<span>{t.text}</span></p>)}</div>
            </Section>
          )}
          <p className="text-xs text-muted-foreground">Analyse produite par une IA à partir de la vidéo : vérifiez un passage avant de le citer.</p>
        </>
      )}
      {items.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Rangé dans la bibliothèque : {items.map((i) => LIBRARY_TYPE_LABELS[i.type as LibraryType] ?? i.type).join(", ")}.
        </p>
      )}
    </div>
  );
};
