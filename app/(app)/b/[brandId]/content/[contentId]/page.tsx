import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getBrandAccess, requireBrandAccess } from "@/core/auth/session";
import { CONTENT_STATUSES, CONTENT_STATUS_LABELS, getContent } from "@/core/contents/service";
import { contentTabs } from "@/core/modules/registry";
import { PLATFORM_LABELS, type Platform } from "@/core/platforms/types";
import { ActionMenu } from "@/components/app/action-menu";
import { LinkTabs } from "@/components/app/link-tabs";
import { PageHeader } from "@/components/app/page-header";
import { deleteContentAction, moveContentAction, saveBriefAction } from "../../studio/actions";
import { StatusSelect } from "../../studio/status-select";
import { BriefForm } from "./brief-form";

export const maxDuration = 300;

export async function generateMetadata({ params }: { params: Promise<{ brandId: string; contentId: string }> }): Promise<Metadata> {
  const { brandId, contentId } = await params;
  const content = (await getBrandAccess(brandId)) ? await getContent(brandId, contentId) : null;
  return content ? { title: content.working_title } : {};
}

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
            <Link href={`/b/${brandId}/studio`} className="underline pointer-coarse:inline-block pointer-coarse:py-3">Retour au studio</Link>
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <StatusSelect label="Étape" value={content.status} options={CONTENT_STATUSES.map((s) => [s, CONTENT_STATUS_LABELS[s]] as [string, string])} move={moveContentAction.bind(null, brandId, contentId)} />
            <ActionMenu
              label="Autres actions"
              items={[
                {
                  label: "Supprimer le contenu",
                  destructive: true,
                  confirm: {
                    title: `Supprimer « ${content.working_title} » ?`,
                    description: "Le brief, les scripts, les titres, les miniatures et les visuels de ce contenu seront supprimés définitivement.",
                    confirmLabel: "Supprimer le contenu", cancelLabel: "Garder",
                  },
                  action: deleteContentAction.bind(null, brandId, contentId),
                  redirectTo: `/b/${brandId}/studio`,
                },
              ]}
            />
          </div>
        }
      />
      <LinkTabs label="Étapes du contenu" tabs={tabs.map((t) => ({ href: t.id === "brief" ? base : `${base}?tab=${t.id}`, label: t.label, active: active === t.id }))} />
      {active === "brief" ? <BriefForm content={content} save={saveBriefAction.bind(null, brandId, contentId, content.brief)} /> : TabComponent ? <TabComponent brandId={brandId} contentId={contentId} /> : null}
    </div>
  );
}
