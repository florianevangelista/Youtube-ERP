import "server-only";
import { headers } from "next/headers";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function isLocalUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * Credentials of the local account created by the one-click launcher
 * (scripts/launch.mjs), used to prefill the login form. Only returned when the
 * database is the local Supabase and the page is requested from the machine
 * itself, so they never leave the computer.
 */
export async function localLoginDefaults(): Promise<{ email: string; password: string } | null> {
  const email = process.env.LOCAL_LOGIN_EMAIL;
  const password = process.env.LOCAL_LOGIN_PASSWORD;
  if (!email || !password) return null;
  if (!isLocalUrl(process.env.NEXT_PUBLIC_SUPABASE_URL)) return null;
  const host = (await headers()).get("host") ?? "";
  const hostname = host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : host.split(":")[0];
  if (!LOCAL_HOSTS.has(hostname ?? "")) return null;
  return { email, password };
}
