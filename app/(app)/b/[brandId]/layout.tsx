import type { Metadata } from "next";
import { getBrandAccess, requireBrandAccess } from "@/core/auth/session";

/** Browser tab: "Studio · Brand name". */
export async function generateMetadata({ params }: { params: Promise<{ brandId: string }> }): Promise<Metadata> {
  const access = await getBrandAccess((await params).brandId);
  return access ? { title: { default: access.brand.name, template: `%s · ${access.brand.name}` } } : {};
}

export default async function BrandLayout({ children, params }: { children: React.ReactNode; params: Promise<{ brandId: string }> }) {
  const { brandId } = await params;
  await requireBrandAccess(brandId);
  return <>{children}</>;
}
