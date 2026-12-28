import type { Metadata } from "next";
import Link from "next/link";
import { requireBrandAccess } from "@/core/auth/session";
import { CONTENT_STATUSES, CONTENT_STATUS_LABELS, listContents } from "@/core/contents/service";
import { PLATFORM_LABELS, type Platform } from "@/core/platforms/types";
import { ActionForm, Field, SubmitButton } from "@/components/app/action-form";
import { CheckboxField } from "@/components/app/checkbox-field";
import { PageHeader } from "@/components/app/page-header";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { fmtDate } from "@/lib/format";
import { formatLabel, platformLabel } from "@/lib/labels";
import { Board } from "./board";
import { createContentAction, moveContentAction } from "./actions";
import { StatusSelect } from "./status-select";

export const metadata: Metadata = { title: "Studio" };

export default async function StudioPage({ params }: { params: Promise<{ brandId: string }> }) {
  const { brandId } = await params;
  await requireBrandAccess(brandId);
  const contents = await listContents(brandId);
  const options = CONTENT_STATUSES.map((s) => [s, CONTENT_STATUS_LABELS[s]] as [string, string]);

  return (
    <div className="space-y-6">
      <PageHeader title="Studio" description="Chaque contenu passe de l'idée à l'analyse. Ouvrez une carte pour le brief, le script, les titres, la miniature et les visuels." />
      <ActionForm action={createContentAction.bind(null, brandId)} redirectTo={`/b/${brandId}/content/{data}`} className="grid gap-3 rounded-lg border p-4 md:grid-cols-[2fr_1.3fr_auto]">
        <Field label="Nouveau contenu" name="title"><Input name="title" placeholder="Titre de travail" required /></Field>
        <Field label="Sujet (facultatif)" name="topic"><Input name="topic" /></Field>
        <Field label="Format" name="format">
          <NativeSelect name="format" defaultValue="long">
            <option value="long">Format long</option>
            <option value="short">Format court</option>
          </NativeSelect>
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-3">
          <fieldset className="flex flex-wrap gap-x-4">
            <legend className="sr-only">Plateformes</legend>
            {(["youtube", "instagram", "tiktok"] as Platform[]).map((p) => (
              <CheckboxField key={p} name="platforms" value={p} defaultChecked={p === "youtube"}>{PLATFORM_LABELS[p]}</CheckboxField>
            ))}
          </fieldset>
          <SubmitButton pendingLabel="Création…">Créer</SubmitButton>
        </div>
      </ActionForm>
      <Board
        columns={CONTENT_STATUSES.map((status) => {
          const items = contents.filter((c) => c.status === status);
          return {
            id: status,
            label: CONTENT_STATUS_LABELS[status],
            count: items.length,
            cards: items.map((c) => (
              <div key={c.id} className="rounded-md border bg-background p-3 text-sm shadow-xs">
                <Link href={`/b/${brandId}/content/${c.id}`} className="block font-medium hover:underline pointer-coarse:py-2">{c.working_title}</Link>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatLabel(c.format)} · {c.target_platforms.map(platformLabel).join(", ")}
                </p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-xs whitespace-nowrap text-muted-foreground">{fmtDate(c.updated_at)}</span>
                  <StatusSelect label={`Étape de « ${c.working_title} »`} value={c.status} options={options} move={moveContentAction.bind(null, brandId, c.id)} />
                </div>
              </div>
            )),
          };
        })}
      />
    </div>
  );
}
