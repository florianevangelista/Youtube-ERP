"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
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
        toast.success(res.message ?? "OK");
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
          <Textarea value={b.spoken} onChange={(e) => update(i, "spoken", e.target.value)} rows={Math.min(14, Math.max(2, Math.ceil(b.spoken.length / 90)))} disabled={readOnly || pending} />
          <div className="mt-2 grid gap-2 md:grid-cols-2">
            <Input value={b.visual} onChange={(e) => update(i, "visual", e.target.value)} placeholder="Visuel" disabled={readOnly || pending} />
            <Input value={b.onScreen} onChange={(e) => update(i, "onScreen", e.target.value)} placeholder="Texte à l'écran" disabled={readOnly || pending} />
          </div>
          {!readOnly && (
            <div className="mt-2 flex gap-2">
              <Input value={instr[b.id] ?? ""} onChange={(e) => setInstr((s) => ({ ...s, [b.id]: e.target.value }))} placeholder="Consigne pour régénérer ce bloc (optionnel)" className="h-8 text-xs" />
              <Button size="sm" variant="secondary" disabled={pending || dirty} title={dirty ? "Enregistrez d'abord vos modifications" : ""} onClick={() => run(() => regenerate(b.id, instr[b.id] ?? ""))}>
                Régénérer
              </Button>
            </div>
          )}
        </div>
      ))}
      {!readOnly && (
        <Button disabled={!dirty || pending} onClick={() => run(() => save(blocks))}>
          {pending ? "…" : "Enregistrer mes modifications"}
        </Button>
      )}
    </div>
  );
}

export function PrepNotes({ initial, save }: { initial: string; save: (notes: string) => Promise<ActionResult> }) {
  const [notes, setNotes] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} placeholder="Vos réponses aux questions, corrections des hypothèses, preuves réelles disponibles…" />
      <Button
        size="sm"
        variant="secondary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await save(notes);
            if (res.ok) toast.success(res.message ?? "OK");
            else toast.error(res.error);
          })
        }
      >
        Enregistrer les réponses
      </Button>
    </div>
  );
}

export function TransformControls({ action }: { action: (mode: "shorten" | "adapt", platform: string, format: "short" | "long") => Promise<ActionResult<string>> }) {
  const [platform, setPlatform] = useState("instagram");
  const [format, setFormat] = useState<"short" | "long">("short");
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (mode: "shorten" | "adapt") =>
    start(async () => {
      const res = await action(mode, platform, format);
      if (res.ok) {
        toast.success(res.message ?? "OK");
        if (mode === "adapt" && res.data) router.push(`../content/${res.data}`);
        else router.refresh();
      } else toast.error(res.error);
    });
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <Button size="sm" variant="secondary" disabled={pending} onClick={() => run("shorten")}>Raccourcir</Button>
      <span className="text-muted-foreground">ou adapter pour</span>
      <select value={platform} onChange={(e) => setPlatform(e.target.value)} className="rounded-md border bg-background px-2 py-1">
        <option value="youtube">YouTube</option>
        <option value="instagram">Instagram</option>
        <option value="tiktok">TikTok</option>
      </select>
      <select value={format} onChange={(e) => setFormat(e.target.value as "short" | "long")} className="rounded-md border bg-background px-2 py-1">
        <option value="short">court</option>
        <option value="long">long</option>
      </select>
      <Button size="sm" variant="secondary" disabled={pending} onClick={() => run("adapt")}>{pending ? "…" : "Adapter"}</Button>
    </div>
  );
}
