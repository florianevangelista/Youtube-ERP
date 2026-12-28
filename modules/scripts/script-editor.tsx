"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { SaveBar, useUnsavedChanges, useUnsavedGuard } from "@/components/app/unsaved-guard";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { ActionResult } from "@/lib/action";
import type { ScriptBlock } from "@/prompts/schemas";

/** Block editor: edit spoken / visual / on-screen text, regenerate one block. */
export function ScriptEditor({
  blocks: initial,
  save,
  regenerate,
  readOnly,
}: {
  blocks: ScriptBlock[];
  save: (blocks: ScriptBlock[]) => Promise<ActionResult>;
  regenerate: (blockId: string, instruction: string) => Promise<ActionResult>;
  readOnly?: boolean;
}) {
  const [blocks, setBlocks] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [busyBlock, setBusyBlock] = useState<string | null>(null);
  useUnsavedChanges(dirty);
  const [instr, setInstr] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const router = useRouter();
  const update = (i: number, key: keyof ScriptBlock, value: string) => {
    setBlocks((bs) => bs.map((b, j) => (j === i ? { ...b, [key]: value } : b)));
    setDirty(true);
  };
  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(res.message ?? "C'est fait");
        setDirty(false);
        router.refresh();
      } else toast.error(res.error);
    });
  return (
    <div className="space-y-3">
      {blocks.map((b, i) => (
        <div key={b.id} className="rounded-md border p-3">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="font-medium">{b.name}</span>
            {b.technique && <span className="text-xs text-muted-foreground">{b.technique}</span>}
            <span className="ml-auto text-xs text-muted-foreground">{b.spoken.split(/\s+/).filter(Boolean).length} mots</span>
          </div>
          <label className="grid gap-1.5 text-sm">
            <span className="text-muted-foreground">Texte parlé</span>
            <Textarea value={b.spoken} onChange={(e) => update(i, "spoken", e.target.value)} rows={Math.min(14, Math.max(2, Math.ceil(b.spoken.length / 90)))} disabled={readOnly || pending} />
          </label>
          <div className="mt-2 grid gap-2 md:grid-cols-2">
            <label className="grid gap-1.5 text-sm">
              <span className="text-muted-foreground">Visuel</span>
              <Input value={b.visual} onChange={(e) => update(i, "visual", e.target.value)} disabled={readOnly || pending} />
            </label>
            <label className="grid gap-1.5 text-sm">
              <span className="text-muted-foreground">Texte à l&apos;écran</span>
              <Input value={b.onScreen} onChange={(e) => update(i, "onScreen", e.target.value)} disabled={readOnly || pending} />
            </label>
          </div>
          {!readOnly && (
            <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
              <Input aria-label={`Consigne pour régénérer le bloc « ${b.name} »`} value={instr[b.id] ?? ""} onChange={(e) => setInstr((s) => ({ ...s, [b.id]: e.target.value }))} placeholder="Consigne pour régénérer ce bloc (optionnel)" className="h-8 min-w-40 flex-1" />
              <Button size="sm" variant="secondary" disabled={pending || dirty} title={dirty ? "Enregistrez d'abord vos modifications" : ""} onClick={() => {
                setBusyBlock(b.id);
                run(() => regenerate(b.id, instr[b.id] ?? ""));
              }}>
                {pending && busyBlock === b.id && <LoaderCircle className="animate-spin" aria-hidden="true" />}
                {pending && busyBlock === b.id ? "Régénération…" : "Régénérer"}
              </Button>
            </div>
          )}
        </div>
      ))}
      {dirty && !readOnly && (
        <SaveBar>
          <Button
            variant="outline"
            className="text-foreground"
            disabled={pending}
            onClick={() => {
              setBlocks(initial);
              setDirty(false);
            }}
          >
            Annuler
          </Button>
          <Button disabled={pending} aria-busy={pending} onClick={() => run(() => save(blocks))}>
            {pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}
            {pending ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </SaveBar>
      )}
    </div>
  );
}

export function PrepNotes({ initial, save }: { initial: string; save: (notes: string) => Promise<ActionResult> }) {
  const [notes, setNotes] = useState(initial);
  const [saved, setSaved] = useState(initial);
  useUnsavedChanges(notes !== saved);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <Textarea aria-label="Vos réponses" disabled={pending} value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} placeholder="Vos réponses aux questions, corrections des hypothèses, preuves réelles disponibles…" />
      <Button
        size="sm"
        variant="secondary"
        disabled={pending || notes === saved}
        aria-busy={pending}
        onClick={() =>
          start(async () => {
            const res = await save(notes);
            if (res.ok) {
              setSaved(notes);
              toast.success(res.message ?? "Enregistré");
            } else toast.error(res.error);
          })
        }
      >
        {pending ? "Enregistrement…" : "Enregistrer les réponses"}
      </Button>
    </div>
  );
}

export function TransformControls({ action }: { action: (mode: "shorten" | "adapt", platform: string, format: "short" | "long") => Promise<ActionResult<string>> }) {
  const [platform, setPlatform] = useState("instagram");
  const [format, setFormat] = useState<"short" | "long">("short");
  const [pending, start] = useTransition();
  const router = useRouter();
  const { confirmLeave } = useUnsavedGuard();
  const [mode, setMode] = useState<"shorten" | "adapt" | null>(null);
  const run = (mode: "shorten" | "adapt") =>
    start(async () => {
      const res = await action(mode, platform, format);
      if (res.ok) {
        toast.success(res.message ?? "C'est fait");
        if (mode === "adapt" && res.data) router.push(`../content/${res.data}`);
        else router.refresh();
      } else toast.error(res.error);
    });
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <Button size="sm" variant="secondary" disabled={pending} onClick={() => confirmLeave(() => { setMode("shorten"); run("shorten"); })}>{pending && mode === "shorten" ? "Raccourcissement…" : "Raccourcir"}</Button>
      <span className="text-muted-foreground">ou adapter pour</span>
      <NativeSelect size="sm" aria-label="Plateforme cible" value={platform} onChange={(e) => setPlatform(e.target.value)}>
        <option value="youtube">YouTube</option>
        <option value="instagram">Instagram</option>
        <option value="tiktok">TikTok</option>
      </NativeSelect>
      <NativeSelect size="sm" aria-label="Format cible" value={format} onChange={(e) => setFormat(e.target.value as "short" | "long")}>
        <option value="short">court</option>
        <option value="long">long</option>
      </NativeSelect>
      <Button size="sm" variant="secondary" disabled={pending} onClick={() => confirmLeave(() => { setMode("adapt"); run("adapt"); })}>{pending && mode === "adapt" ? "Adaptation…" : "Adapter"}</Button>
    </div>
  );
}
