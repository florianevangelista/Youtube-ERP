import { notFound } from "next/navigation";
import { getContent, getSelectedTitle } from "@/core/contents/service";
import type { ModuleScreen } from "@/core/modules/types";
import { PrintButton } from "@/components/app/print-button";
import { deliverables, latestPlan, SHOT_LABELS } from "./plan";

/** Printable visual plan (save as PDF from the browser). */
const PrintScreen: ModuleScreen = async ({ brandId, path }) => {
  const contentId = path[1] ?? "";
  const content = await getContent(brandId, contentId);
  if (!content) notFound();
  const [plan, title] = await Promise.all([latestPlan(brandId, contentId), getSelectedTitle(brandId, contentId)]);
  if (!plan) notFound();
  const d = deliverables(plan.segments);
  return (
    <div className="mx-auto max-w-5xl space-y-4 bg-white text-sm">
      <div className="no-print"><PrintButton /></div>
      <h1 className="text-2xl font-semibold">Plan visuel — {title ?? content.working_title}</h1>
      <p className="text-muted-foreground">v{plan.version} · {plan.segments.length} séquences · {plan.checks?.totalSeconds ?? "—"} s</p>
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="border-b text-left">
            <th className="py-1">#</th><th className="py-1">Texte parlé</th><th className="py-1">Visuel</th><th className="py-1">Texte à l&apos;écran</th><th className="py-1">Son</th><th className="py-1">Durée</th>
          </tr>
        </thead>
        <tbody>
          {plan.segments.map((s, i) => (
            <tr key={i} className="break-inside-avoid border-b align-top">
              <td className="py-1 pr-1">{i + 1}</td>
              <td className="w-1/3 py-1 pr-2">{s.spoken}</td>
              <td className="py-1 pr-2"><strong>{SHOT_LABELS[s.shotType]}</strong> — {s.description} <span className="text-muted-foreground">({s.framing}{s.cameraMovement ? `, ${s.cameraMovement}` : ""})</span></td>
              <td className="py-1 pr-2">{s.onScreenText}</td>
              <td className="py-1 pr-2">{[s.transition, s.music, s.sfx].filter(Boolean).join(" · ")}</td>
              <td className="py-1">{s.durationSeconds} s</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2 className="pt-4 text-lg font-semibold">Plans à tourner</h2>
      {d.byLocation.map(([loc, items]) => (
        <div key={loc}>
          <p className="font-medium">{loc}</p>
          <ul className="list-inside list-disc">{items.map(({ index, s }) => <li key={index}>#{index + 1} {s.description} ({s.framing})</li>)}</ul>
        </div>
      ))}
      <h2 className="pt-4 text-lg font-semibold">Visuels à trouver ou à créer</h2>
      <ul className="list-inside list-disc">{d.toCreate.map(({ index, s }) => <li key={index}>#{index + 1} {SHOT_LABELS[s.shotType]} — {s.description}</li>)}</ul>
    </div>
  );
};

const screens: Record<string, ModuleScreen> = { print: PrintScreen };
export default screens;
