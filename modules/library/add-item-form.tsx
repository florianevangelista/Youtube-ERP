"use client";

import { useState } from "react";
import { ActionForm } from "@/components/app/action-form";
import { FileUploadInput } from "@/components/app/file-upload-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
    <ActionForm action={action} resetOnSuccess className="w-full space-y-3 rounded-lg border p-4" onDone={() => setOpen(false)}>
      {(pending) => (
        <>
          <div className="grid gap-3 md:grid-cols-4">
            <div className="space-y-1">
              <Label>Type</Label>
              <select name="type" className="w-full rounded-md border bg-background px-2 py-2 text-sm" defaultValue="script">
                {types.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Plateforme</Label>
              <select name="platform" className="w-full rounded-md border bg-background px-2 py-2 text-sm" defaultValue="">
                <option value="">Toutes</option>
                <option value="youtube">YouTube</option>
                <option value="instagram">Instagram</option>
                <option value="tiktok">TikTok</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Format (scripts)</Label>
              <select name="format" className="w-full rounded-md border bg-background px-2 py-2 text-sm" defaultValue="">
                <option value="">—</option>
                <option value="short">Court</option>
                <option value="long">Long</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Durée réelle (s)</Label>
              <Input name="durationS" type="number" min={0} />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Titre</Label>
            <Input name="title" />
          </div>
          <div className="space-y-1">
            <Label>Texte (script, accroche, titre…)</Label>
            <Textarea name="contentText" rows={6} />
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1">
              <Label>Fichier (image, PDF… 50 Mo max.)</Label>
              <FileUploadInput brandId={brandId} kind="library" />
            </div>
            <div className="space-y-1">
              <Label>Lien source</Label>
              <Input name="sourceUrl" type="url" />
            </div>
            <div className="space-y-1">
              <Label>Tags (séparés par des virgules)</Label>
              <Input name="tags" />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Notes</Label>
            <Input name="notes" />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="isWinner" /> Référence gagnante
          </label>
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>{pending ? "Ajout…" : "Ajouter"}</Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
          </div>
        </>
      )}
    </ActionForm>
  );
}
