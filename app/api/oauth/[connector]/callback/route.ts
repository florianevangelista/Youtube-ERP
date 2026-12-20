import { NextResponse, type NextRequest } from "next/server";
import { appUrl } from "@/core/config/env";
import { requireBrandAccess } from "@/core/auth/session";
import { getAdapter } from "@/platforms/registry";
import { saveConnection } from "@/core/platforms/accounts";
import { enqueueJob } from "@/core/jobs/queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SYNC: Record<string, string> = { youtube: "youtube.sync_account", instagram: "instagram.sync_account", tiktok: "tiktok.sync_account" };

/** OAuth callback: checks the state, exchanges the code, stores encrypted tokens. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ connector: string }> }) {
  const { connector } = await params;
  const adapter = getAdapter(connector);
  const raw = req.cookies.get("oauth_state")?.value;
  let state: { nonce: string; brandId: string; connector: string } | null = null;
  try {
    state = raw ? JSON.parse(raw) : null;
  } catch {
    state = null;
  }
  const fail = (brandId: string | undefined, msg: string) => {
    const res = NextResponse.redirect(`${appUrl()}${brandId ? `/b/${brandId}/settings` : "/"}?error=${encodeURIComponent(msg)}`);
    res.cookies.delete({ name: "oauth_state", path: "/api/oauth" });
    return res;
  };
  if (!adapter || !state || state.connector !== connector || state.nonce !== req.nextUrl.searchParams.get("state")) {
    return fail(state?.brandId, "Connexion refusée : état OAuth invalide ou expiré. Recommencez.");
  }
  const error = req.nextUrl.searchParams.get("error_description") ?? req.nextUrl.searchParams.get("error");
  if (error) return fail(state.brandId, `Connexion annulée : ${error}`);
  const code = req.nextUrl.searchParams.get("code") ?? req.nextUrl.searchParams.get("auth_code");
  if (!code) return fail(state.brandId, "Code d'autorisation absent.");
  await requireBrandAccess(state.brandId, "editor");
  try {
    const result = await adapter.connect(code, `${appUrl()}/api/oauth/${connector}/callback`);
    if (result.accounts.length === 0) return fail(state.brandId, "Aucun compte trouvé (Instagram : compte professionnel relié à une page Facebook requis).");
    const { saved, refused } = await saveConnection(state.brandId, adapter, result);
    const syncType = SYNC[adapter.platform];
    for (const acc of saved) {
      if (syncType) await enqueueJob(syncType, { platformAccountId: acc.id }, { brandId: state.brandId, dedupeKey: `${syncType}:${acc.id}` });
    }
    const msg = refused.length ? `Comptes déjà reliés à une autre marque, ignorés : ${refused.join(", ")}` : null;
    const res = NextResponse.redirect(
      `${appUrl()}/b/${state.brandId}/settings?connected=${saved.length}${msg ? `&error=${encodeURIComponent(msg)}` : ""}`,
    );
    res.cookies.delete({ name: "oauth_state", path: "/api/oauth" });
    return res;
  } catch (e) {
    return fail(state.brandId, `Échec de la connexion : ${e instanceof Error ? e.message : String(e)}`);
  }
}
