import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/lib/auth/actions";
import Link from "next/link";

async function getPOSProfile() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("full_name, role, warehouse_id, warehouses(name, type)")
    .eq("id", user.id)
    .single();

  const profile = data as typeof data & {
    warehouses?: { name: string; type: "main" | "satellite" } | null;
  } | null;

  return profile;
}

export default async function POSLayout({ children }: { children: React.ReactNode }) {
  const profile = await getPOSProfile();

  return (
    <div className="flex h-screen flex-col bg-gray-50 dark:bg-gray-950">
      {/* Top bar — minimal, focused on POS actions */}
      <header className="flex shrink-0 items-center justify-between border-b bg-white px-4 py-2 dark:border-gray-800 dark:bg-gray-900">
        <div className="flex items-center gap-4">
          <Link href="/pos" className="text-lg font-bold tracking-tight">
            📦 StockPro POS
          </Link>
          {profile?.warehouses && (
            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-900 dark:text-blue-300">
              {profile.warehouses.name}
              {profile.warehouses.type === "satellite" ? " · Satélite" : ""}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {profile && (
            <span className="text-sm text-gray-600 dark:text-gray-400">
              {profile.full_name}
            </span>
          )}
          <Link
            href="/dashboard"
            className="rounded-lg border px-3 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800"
          >
            Dashboard
          </Link>
          <form action={signOut}>
            <button
              type="submit"
              className="rounded-lg border border-red-200 px-3 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950"
            >
              Salir
            </button>
          </form>
        </div>
      </header>

      {/* Full-height content area */}
      <main className="flex-1 overflow-hidden">{children}</main>
    </div>
  );
}
