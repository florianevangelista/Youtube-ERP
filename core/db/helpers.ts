import type { Database, Json } from "./types";

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
export type TablesInsert<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Update"];

export type { Json };

/** Casts a typed value to the Json column type. */
export function asJson<T>(value: T): NonNullable<Json> {
  return value as unknown as NonNullable<Json>;
}

/** Throws on a Supabase error and returns the data. */
export function unwrap<T>(result: { data: T; error: { message: string } | null }, context?: string): T {
  if (result.error) {
    throw new Error(context ? `${context} : ${result.error.message}` : result.error.message);
  }
  return result.data;
}

/** pgvector literal for RPC arguments and inserts. */
export function toVectorLiteral(vector: number[]): string {
  return `[${vector.join(",")}]`;
}

/** Parses a pgvector value returned by PostgREST (string "[...]" or array). */
export function parseVector(value: unknown): number[] | null {
  if (value == null) return null;
  if (Array.isArray(value)) return value.map(Number);
  if (typeof value === "string") {
    const trimmed = value.trim().replace(/^\[/, "").replace(/\]$/, "");
    if (!trimmed) return [];
    return trimmed.split(",").map(Number);
  }
  return null;
}
