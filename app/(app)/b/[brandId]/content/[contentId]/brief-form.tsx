import { PLATFORM_LABELS, type Platform } from "@/core/platforms/types";
import type { ContentItem } from "@/core/contents/service";
import { ActionForm, Field, FormSaveBar } from "@/components/app/action-form";
import { CheckboxField } from "@/components/app/checkbox-field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action";

export function BriefForm({ content, save }: { content: ContentItem; save: (fd: FormData) => Promise<ActionResult> }) {
  const b = content.brief;
  const field = (name: string, label: string, value: string | undefined, rows = 2, help?: string) => (
    <Field label={label} name={name} help={help}>
      <Textarea name={name} rows={rows} defaultValue={value ?? ""} />
    </Field>
  );
  return (
    <ActionForm action={save} guard className="grid gap-4 md:grid-cols-2">
      <Field label="Titre de travail" name="workingTitle" className="md:col-span-2">
        <Input name="workingTitle" defaultValue={content.working_title} required />
      </Field>
      <div className="grid grid-cols-2 gap-4 md:col-span-2 md:flex md:flex-wrap md:items-end">
        <Field label="Format" name="format" className="col-span-2">
          <NativeSelect name="format" defaultValue={content.format}>
            <option value="long">Format long</option>
            <option value="short">Format court</option>
          </NativeSelect>
        </Field>
        <Field label="Durée minimale (s)" name="minSeconds"><Input name="minSeconds" type="number" min={0} className="md:w-32" defaultValue={b.targetSeconds?.min ?? ""} /></Field>
        <Field label="Durée maximale (s)" name="maxSeconds"><Input name="maxSeconds" type="number" min={0} className="md:w-32" defaultValue={b.targetSeconds?.max ?? ""} /></Field>
        <fieldset className="col-span-2">
          <legend className="text-sm font-medium">Plateformes</legend>
          <div className="flex min-h-9 flex-wrap items-center gap-x-4">
        {(["youtube", "instagram", "tiktok"] as Platform[]).map((p) => (
              <CheckboxField key={p} name="platforms" value={p} defaultChecked={content.target_platforms.includes(p)}>{PLATFORM_LABELS[p]}</CheckboxField>
            ))}
          </div>
        </fieldset>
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
      <div className="sticky bottom-3 z-10 md:col-span-2">
        <FormSaveBar label="Enregistrer le brief" />
      </div>
    </ActionForm>
  );
}
