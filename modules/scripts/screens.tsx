import { notFound } from "next/navigation";
import { getContent, getCurrentScript, getSelectedTitle } from "@/core/contents/service";
import type { ModuleScreen } from "@/core/modules/types";
import { PrintButton } from "@/components/app/print-button";
import type { ScriptSections } from "./context";

/** Printable deliverable: title, blocks with spoken / visual / on-screen text. */
const PrintScreen: ModuleScreen = async ({ brandId, path }) => {
  const contentId = path[1] ?? "";
  const content = await getContent(brandId, contentId);
  if (!content) notFound();
  const [script, title] = await Promise.all([getCurrentScript(brandId, contentId), getSelectedTitle(brandId, contentId)]);
  const sections = (script?.sections ?? {}) as ScriptSections;
  return (
    <div className="mx-auto max-w-4xl space-y-4 bg-white">
      <div className="no-print"><PrintButton /></div>
      <h1 className="text-2xl font-semibold">{title ?? content.working_title}</h1>
      <p className="text-sm text-muted-foreground">
        {content.format === "long" ? "Format long" : "Format court"} · {content.target_platforms.join(", ")} · script v{script?.version ?? "—"}
        {sections.checks ? ` · ${sections.checks.wordCount} mots, ≈ ${sections.checks.estimatedSeconds} s` : ""}
      </p>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b text-left">
            <th className="w-40 py-2">Bloc</th>
            <th className="py-2">Texte parlé</th>
            <th className="w-56 py-2">Visuel / écran</th>
          </tr>
        </thead>
        <tbody>
          {(sections.blocks ?? []).map((b) => (
            <tr key={b.id} className="border-b align-top">
              <td className="py-2 pr-2 font-medium">{b.name}</td>
              <td className="whitespace-pre-line py-2 pr-2">{b.spoken}</td>
              <td className="py-2 text-xs">
                <div>{b.visual}</div>
                {b.onScreen && <div className="mt-1 font-medium">« {b.onScreen} »</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {(sections.checks?.placeholders.length ?? 0) > 0 && (
        <p className="text-sm">À compléter avant tournage : {sections.checks!.placeholders.join(" ")}</p>
      )}
    </div>
  );
};

const screens: Record<string, ModuleScreen> = { print: PrintScreen };
export default screens;
