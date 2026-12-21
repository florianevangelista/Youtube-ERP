import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./types";
import { requireEnv } from "@/core/config/env";

export type AdminClient = SupabaseClient<Database>;

let client: AdminClient | null = null;

/**
 * Service-role client. Bypasses RLS: only used by server code that has already
 * checked the caller's brand membership, and by background jobs. Every query
 * must still filter by brand_id explicitly.
 */
export function createAdminClient(): AdminClient {
  if (!client) {
    client = createClient<Database>(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}
