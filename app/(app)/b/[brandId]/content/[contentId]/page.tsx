import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBrandAccess } from "@/core/auth/session";
import { CONTENT_STATUSES, CONTENT_STATUS_LABELS, getContent } from "@/core/contents/service";
import { contentTabs } from "@/core/modules/registry";
import { PLATFORM_LABELS, type Platform } from "@/core/platforms/types";
import { ActionButton } from "@/components/app/action-button";
import { PageHeader } from "@/components/app/page-header";
import { cn } from "@/lib/utils";
import { deleteContentAction, moveContentAction, saveBriefAction } from "../../studio/actions";
import { StatusSelect } from "../../studio/status-select";
import { BriefForm } from "./brief-form";

export const maxDuration = 300;

export default async function ContentPage({
  params,
  searchParams,
}: {
  params: Promise<{ brandId: string; contentId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { brandId, contentId } = await params;
  const sp = await searchParams;
  await requireBrandAccess(brandId);
  const content = await getContent(brandId, contentId);
  if (!content) notFound();
  const tabs = [{ id: "brief", label: "Brief" }, ...contentTabs().map((t) => ({ id: t.id, label: t.label }))];
  const active = typeof sp.tab === "string" && tabs.some((t) => t.id === sp.tab) ? sp.tab : "brief";
  const moduleTab = contentTabs().find((t) => t.id === active);
  const TabComponent = moduleTab ? (await moduleTab.load()).default : null;
  const base = `/b/${brandId}/content/${contentId}`;

  return (
    <div className="space-y-4">
      <PageHeader
        title={content.working_title}
        description={
          <span>
            {content.format === "long" ? "Format long" : "Format court"} · {content.target_platforms.map((p) => PLATFORM_LABELS[p as Platform] ?? p).join(", ")} ·{" "}
            <Link href={`/b/${brandId}/studio`} className="underline">Studio</Link>
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <StatusSelect value={content.status} options={CONTENT_STATUSES.map((s) => [s, CONTENT_STATUS_LABELS[s]] as [string, string])} move={moveContentAction.bind(null, brandId, contentId)} />
            <ActionButton variant="ghost" size="sm" confirm="Supprimer ce contenu et tout ce qui y est rattaché ?" action={deleteContentAction.bind(null, brandId, contentId)} redirectTo={`/b/${brandId}/studio`}>
              Supprimer
            </ActionButton>
          </div>
        }
      />
      <nav className="flex gap-1 border-b">
        {tabs.map((t) => (
          <Link
            key={t.id}
            href={t.id === "brief" ? base : `${base}?tab=${t.id}`}
            className={cn("-mb-px border-b-2 px-3 py-2 text-sm", active === t.id ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {active === "brief" ? <BriefForm content={content} save={saveBriefAction.bind(null, brandId, contentId, content.brief)} /> : TabComponent ? <TabComponent brandId={brandId} contentId={contentId} /> : null}
    </div>
  );
}
