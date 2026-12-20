import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createUserClient } from "@/core/db/server";
import type { Tables } from "@/core/db/helpers";

export type BrandRole = "owner" | "editor" | "viewer";

export type SessionUser = { id: string; email: string | null };

/** Current user, verified against the Auth server. Cached per request. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? null };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

const ROLE_RANK: Record<BrandRole, number> = { viewer: 0, editor: 1, owner: 2 };

export type BrandAccess = {
  user: SessionUser;
  brand: Tables<"brands">;
  role: BrandRole;
};

/** Loads the brand if the current user is a member with at least minRole. */
export const getBrandAccess = cache(async (brandId: string): Promise<BrandAccess | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  if (!/^[0-9a-f-]{36}$/i.test(brandId)) return null;
  const supabase = await createUserClient();
  const [{ data: member }, { data: brand }] = await Promise.all([
    supabase.from("brand_members").select("role").eq("brand_id", brandId).eq("user_id", user.id).maybeSingle(),
    supabase.from("brands").select("*").eq("id", brandId).maybeSingle(),
  ]);
  if (!member || !brand) return null;
  return { user, brand, role: member.role as BrandRole };
});

/**
 * Guards a page or a server action. Redirects to /login without a session,
 * 404 when the user is not a member, throws when the role is insufficient.
 */
export async function requireBrandAccess(brandId: string, minRole: BrandRole = "viewer"): Promise<BrandAccess> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const access = await getBrandAccess(brandId);
  if (!access) notFound();
  if (ROLE_RANK[access.role] < ROLE_RANK[minRole]) {
    throw new Error("Vous n'avez pas les droits nécessaires sur cette marque.");
  }
  return access;
}

export const isAppAdmin = cache(async (): Promise<boolean> => {
  const user = await getCurrentUser();
  if (!user) return false;
  const supabase = await createUserClient();
  const { data } = await supabase.rpc("is_app_admin");
  return data === true;
});

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!(await isAppAdmin())) notFound();
  return user;
}

/** Brands the current user belongs to, for the brand switcher. */
export const listMyBrands = cache(async (): Promise<Pick<Tables<"brands">, "id" | "name" | "language">[]> => {
  const user = await getCurrentUser();
  if (!user) return [];
  const supabase = await createUserClient();
  const { data } = await supabase.from("brands").select("id, name, language").order("name");
  return data ?? [];
});
