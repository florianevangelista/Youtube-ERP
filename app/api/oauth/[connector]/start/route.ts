import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { appUrl } from "@/core/config/env";
import { requireBrandAccess } from "@/core/auth/session";
import { getAdapter } from "@/platforms/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Starts the OAuth flow of a connector for a brand (editor role). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ connector: string }> }) {
  const { connector } = await params;
  const brandId = req.nextUrl.searchParams.get("brandId") ?? "";
  const adapter = getAdapter(connector);
  if (!adapter) return NextResponse.json({ error: "Connecteur inconnu" }, { status: 404 });
  await requireBrandAccess(brandId, "editor");
  const back = `${appUrl()}/b/${brandId}/settings`;
  if (!adapter.isConfigured()) {
    return NextResponse.redirect(`${back}?error=${encodeURIComponent(`Connecteur ${connector} non configuré : renseignez ses variables d'environnement.`)}`);
  }
  const nonce = randomBytes(24).toString("base64url");
  const redirectUri = `${appUrl()}/api/oauth/${connector}/callback`;
  const res = NextResponse.redirect(adapter.authorizationUrl(nonce, redirectUri));
  res.cookies.set("oauth_state", JSON.stringify({ nonce, brandId, connector }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/oauth",
    maxAge: 600,
  });
  return res;
}
