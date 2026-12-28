/** Result shape of server actions used by client forms. */
export type ActionResult<T = unknown> = { ok: true; data?: T; message?: string } | { ok: false; error: string; field?: string };

/** Error tied to one form field, shown under that field by <Field>. */
export class FieldError extends Error {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
  }
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) {
    // Next.js redirects / notFound must propagate.
    if ("digest" in e && typeof (e as { digest?: unknown }).digest === "string" && (e as { digest: string }).digest.startsWith("NEXT_")) throw e;
    return e.message;
  }
  return String(e);
}

export async function safeAction<T>(fn: () => Promise<T>, message?: string): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data, message };
  } catch (e) {
    return { ok: false, error: errorMessage(e), ...(e instanceof FieldError ? { field: e.field } : {}) };
  }
}
