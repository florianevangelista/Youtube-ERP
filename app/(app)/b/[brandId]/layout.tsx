import { requireBrandAccess } from "@/core/auth/session";

export default async function BrandLayout({ children, params }: { children: React.ReactNode; params: Promise<{ brandId: string }> }) {
  const { brandId } = await params;
  await requireBrandAccess(brandId);
  return <>{children}</>;
}
