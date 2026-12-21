"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toCsv } from "@/core/analytics/visual-checks";
import type { ActionResult } from "@/lib/action";
import type { VisualSegment } from "@/prompts/schemas";

const SHOTS: Record<string, string> = {
  face_camera: "Face caméra",
  illustration: "Illustration",
  motion_design: "Motion design",
  screen_capture: "Capture d'écran",
  stock_archive: "Archive / banque",
  full_screen_text: "Texte plein écran",
};

export function PlanEditor({ initial, flagged, save, fileName }: { initial: VisualSegment[]; flagged: number[]; save: (s: VisualSegment[]) => Promise<ActionResult>; fileName: string }) {
  const [segments, setSegments] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const update = (i: number, patch: Partial<VisualSegment>) => {
    setSegments((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    setDirty(true);
  };

  const exportCsv = () => {
    const rows = [
      ["#", "Bloc", "Texte parlé", "Type de plan", "Visuel", "Cadrage", "Mouvement", "Texte à l'écran", "Transition", "Musique", "Bruitages", "Durée (s)", "Lieu", "À préparer"],
      ...segments.map((s, i) => [i + 1, s.blockId, s.spoken, SHOTS[s.shotType] ?? s.shotType, s.description, s.framing, s.cameraMovement, s.onScreenText, s.transition, s.music, s.sfx, s.durationSeconds, s.location, s.assetsNeeded.join(", ")]),
    ];
    const blob = new Blob(["\ufeff" + toCsv(rows)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${fileName}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!dirty || pending}
          onClick={() =>
            start(async () => {
              const res = await save(segments);
              if (res.ok) {
                toast.success(res.message ?? "Enregistré");
                setDirty(false);
                router.refresh();
              } else toast.error(res.error);
            })
          }
        >
          {pending ? "Enregistrement…" : "Enregistrer les modifications"}
        </Button>
        <Button variant="outline" onClick={exportCsv}>Exporter en CSV</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px] border-collapse text-xs">
          <thead>
            <tr className="border-b text-left">
              <th className="w-8 p-1">#</th>
              <th className="w-[26%] p-1">Texte parlé</th>
              <th className="w-36 p-1">Plan</th>
              <th className="p-1">Visuel</th>
              <th className="w-44 p-1">Texte à l&apos;écran</th>
              <th className="w-40 p-1">Son</th>
              <th className="w-16 p-1">Durée</th>
            </tr>
          </thead>
          <tbody>
            {segments.map((s, i) => (
              <tr key={i} className={`border-b align-top ${flagged.includes(i) ? "bg-amber-50" : ""}`}>
                <td className="p-1 text-muted-foreground">{i + 1}<div className="text-[10px]">{s.blockId}</div></td>
                <td className="whitespace-pre-line p-1">{s.spoken}</td>
                <td className="p-1">
                  <select className="w-full rounded border bg-background p-1" value={s.shotType} onChange={(e) => update(i, { shotType: e.target.value as VisualSegment["shotType"] })}>
                    {Object.entries(SHOTS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                  <div className="mt-1 text-[10px] text-muted-foreground">{s.framing}{s.cameraMovement ? ` · ${s.cameraMovement}` : ""}</div>
                </td>
                <td className="p-1">
                  <Textarea className="min-h-16 text-xs" value={s.description} onChange={(e) => update(i, { description: e.target.value })} />
                  {s.location && <div className="mt-1 text-[10px] text-muted-foreground">Lieu : {s.location}</div>}
                </td>
                <td className="p-1"><Textarea className="min-h-16 text-xs" value={s.onScreenText} onChange={(e) => update(i, { onScreenText: e.target.value })} /></td>
                <td className="p-1 text-[11px]">
                  {s.transition && <div>Transition : {s.transition}</div>}
                  {s.music && <div>Musique : {s.music}</div>}
                  {s.sfx && <div>Bruitage : {s.sfx}</div>}
                </td>
                <td className="p-1">
                  <Input type="number" step="0.5" min="0" className="h-7 text-xs" value={s.durationSeconds} onChange={(e) => update(i, { durationSeconds: Number(e.target.value) })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
