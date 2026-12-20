import { PLATFORM_LABELS, type Platform } from "@/core/platforms/types";
import type { ContentItem } from "@/core/contents/service";
import { ActionForm } from "@/components/app/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action";

export function BriefForm({ content, save }: { content: ContentItem; save: (fd: FormData) => Promise<ActionResult> }) {
  const b = content.brief;
  const field = (name: string, label: string, value: string | undefined, rows = 2, help?: string) => (
    <div className="space-y-1">
      <Label htmlFor={name}>{label}</Label>
      <Textarea id={name} name={name} rows={rows} defaultValue={value ?? ""} />
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
    </div>
  );
  return (
    <ActionForm action={save} className="grid gap-4 md:grid-cols-2">
      {(pending) => (
        <>
          <div className="space-y-1 md:col-span-2">
            <Label htmlFor="workingTitle">Titre de travail</Label>
            <Input id="workingTitle" name="workingTitle" defaultValue={content.working_title} required />
          </div>
          <div className="flex flex-wrap items-center gap-4 md:col-span-2">
            <select name="format" defaultValue={content.format} className="h-9 rounded-md border bg-background px-2 text-sm" aria-label="Format">
              <option value="long">Format long</option>
              <option value="short">Format court</option>
            </select>
            {(["youtube", "instagram", "tiktok"] as Platform[]).map((p) => (
              <label key={p} className="flex items-center gap-1 text-sm">
                <input type="checkbox" name="platforms" value={p} defaultChecked={content.target_platforms.includes(p)} /> {PLATFORM_LABELS[p]}
              </label>
            ))}
            <div className="flex items-center gap-1 text-sm">
              Durée cible
              <Input name="minSeconds" type="number" min={0} className="h-8 w-20" defaultValue={b.targetSeconds?.min ?? ""} placeholder="min" />
              à
              <Input name="maxSeconds" type="number" min={0} className="h-8 w-20" defaultValue={b.targetSeconds?.max ?? ""} placeholder="max" /> s
            </div>
          </div>
          {field("topic", "Sujet", b.topic)}
          {field("angle", "Angle", b.angle)}
          {field("promise", "Promesse", b.promise, 2, "Ce que le spectateur obtient. Le titre et l'accroche doivent la tenir.")}
          {field("audience", "Avatar et douleur", b.audience)}
          {field("points", "Points à couvrir (un par ligne)", b.points?.join("\n"), 5)}
          {field("proofs", "Preuves disponibles", b.proofs, 5, "Chiffres, résultats, démonstrations réels. Sans preuve, le script laisse un emplacement entre crochets.")}
          {field("cta", "Appel à l'action ou ressource", b.cta)}
          {field("notes", "Faits, sources et notes", b.notes, 3)}
          {b.opportunityEvidence && b.opportunityEvidence.length > 0 && (
            <div className="text-xs text-muted-foreground md:col-span-2">Preuves de l&apos;opportunité : {b.opportunityEvidence.join(" · ")}</div>
          )}
          <div className="md:col-span-2">
            <Button type="submit" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer le brief"}</Button>
          </div>
        </>
      )}
    </ActionForm>
  );
}
