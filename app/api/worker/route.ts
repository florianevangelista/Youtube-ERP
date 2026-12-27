import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/core/config/env";
import { runWorker } from "@/core/jobs/queue";
import { getCurrentUser, isAppAdmin } from "@/core/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Jobs are claimed for 50 s; one long job (video analysis) may run past that.
export const maxDuration = 300;

function bearerOk(req: NextRequest): boolean {
  const secret = serverEnv().CRON_SECRET;
  const header = req.headers.get("authorization") ?? "";
  if (!secret || !header.startsWith("Bearer ")) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Background worker: called every minute by pg_cron (Bearer CRON_SECRET),
 * by Vercel Cron, or by the "run now" button (admin session).
 */
async function handle(req: NextRequest) {
  let allowed = bearerOk(req);
  if (!allowed) {
    const user = await getCurrentUser();
    allowed = Boolean(user) && (await isAppAdmin());
  }
  if (!allowed) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const result = await runWorker(50_000);
  return NextResponse.json(result);
}

export const POST = handle;
export const GET = handle;
