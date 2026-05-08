import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/supabase/database.types";

/**
 * Admin Supabase client for the Telegram bot.
 * Uses the service_role key to bypass RLS and query data
 * on behalf of any linked user.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables",
    );
  }

  return createClient<Database>(url, key, {
    auth: { persistSession: false },
  });
}
