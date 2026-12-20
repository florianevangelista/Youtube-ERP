import "server-only";
import { RetryLaterError } from "@/core/jobs/types";

export class PlatformApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body: unknown,
  ) {
    super(message);
    this.name = "PlatformApiError";
  }
}

/** Expired or revoked token: the account must be reconnected. */
export class TokenInvalidError extends Error {
  constructor(message = "Jeton expiré ou révoqué : reconnectez le compte.") {
    super(message);
    this.name = "TokenInvalidError";
  }
}

function errorMessage(body: unknown): string {
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    const err = b.error as Record<string, unknown> | string | undefined;
    if (typeof err === "string") return [err, b.error_description].filter(Boolean).join(" : ");
    if (err && typeof err === "object" && typeof err.message === "string") return err.message;
    if (typeof b.message === "string") return b.message;
  }
  return typeof body === "string" ? body.slice(0, 300) : "réponse inattendue";
}

/**
 * fetch + JSON with platform error mapping: 401 → TokenInvalidError,
 * 429/5xx → RetryLaterError (the job is postponed, not failed).
 */
export async function fetchJson<T = unknown>(url: string, init: RequestInit & { label: string }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, cache: "no-store", signal: init.signal ?? AbortSignal.timeout(30_000) });
  } catch (error) {
    throw new RetryLaterError(`${init.label} : réseau indisponible (${String(error)})`, new Date(Date.now() + 5 * 60_000));
  }
  const text = await res.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // keep text
  }
  if (res.ok) return body as T;
  const msg = `${init.label} : ${res.status} ${errorMessage(body)}`;
  if (res.status === 401) throw new TokenInvalidError(msg);
  if (res.status === 429 || res.status >= 500) {
    const retryAfter = Number(res.headers.get("retry-after"));
    const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 15 * 60_000;
    throw new RetryLaterError(msg, new Date(Date.now() + delay));
  }
  throw new PlatformApiError(msg, res.status, body);
}

export function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
