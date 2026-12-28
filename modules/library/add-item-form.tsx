"use client";

import { useState } from "react";
import { ActionForm, Field, SubmitButton } from "@/components/app/action-form";
import { CheckboxField } from "@/components/app/checkbox-field";
import { FileUploadInput } from "@/components/app/file-upload-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action";

export function AddItemForm({
  brandId,
  action,
  types,
}: {
  brandId: string;
  action: (fd: FormData) => Promise<ActionResult<unknown>>;
  types: [string, string][];
}) {
  const [open, setOpen] = useState(false);
  if (!open) return <Button onClick={() => setOpen(true)} variant="outline">Ajouter une référence à la main</Button>;
  return (
    <ActionForm action={action} resetOnSuccess guard className="w-full space-y-3 rounded-lg border p-4" onDone={() => setOpen(false)}>
      <>
          <div className="grid gap-3 md:grid-cols-4">
            <Field label="Type"><NativeSelect name="type" className="w-full" defaultValue="script">
                {types.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </NativeSelect></Field>
            <Field label="Plateforme"><NativeSelect name="platform" className="w-full" defaultValue="">
                <option value="">Toutes</option>
                <option value="youtube">YouTube</option>
                <option value="instagram">Instagram</option>
                <option value="tiktok">TikTok</option>
              </NativeSelect></Field>
            <Field label="Format (scripts)"><NativeSelect name="format" className="w-full" defaultValue="">
                <option value="">—</option>
                <option value="short">Court</option>
                <option value="long">Long</option>
              </NativeSelect></Field>
            <Field label="Durée réelle (s)"><Input name="durationS" type="number" min={0} /></Field>
          </div>
          <Field label="Titre"><Input name="title" /></Field>
          <Field label="Texte (script, accroche, titre…)"><Textarea name="contentText" rows={6} /></Field>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Fichier (image, PDF… 50 Mo max.)"><FileUploadInput brandId={brandId} kind="library" /></Field>
            <Field label="Lien source"><Input name="sourceUrl" type="url" /></Field>
            <Field label="Tags (séparés par des virgules)"><Input name="tags" /></Field>
          </div>
          <Field label="Notes"><Input name="notes" /></Field>
          <CheckboxField name="isWinner">Référence gagnante</CheckboxField>
          <div className="flex gap-2">
            <SubmitButton pendingLabel="Ajout…">Ajouter</SubmitButton>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
          </div>
        </>
    </ActionForm>
  );
}
