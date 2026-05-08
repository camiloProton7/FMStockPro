import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/lib/auth/actions";
import Link from "next/link";

async function getDashboardProfile() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("full_name, role, warehouse_id, warehouses(name, type)")
    .eq("id", user.id)
    .single();

  // Type assertion: Supabase FK join returns single object, not array
  const profile = data as typeof data & {
    warehouses?: { name: string; type: "main" | "satellite" } | null;
  } | null;

  return profile;
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getDashboardProfile();

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      {/* Top navigation bar */}
      <header className="border-b border-gray-200 bg-white px-6 py-3 dark:border-gray-800 dark:bg-gray-900">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="text-xl font-bold tracking-tight">
              📦 StockPro
            </Link>

            <nav className="hidden gap-4 sm:flex">
              <Link
                href="/dashboard"
                className="text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
              >
                Dashboard
              </Link>
              <Link
                href="/dashboard/inventory"
                className="text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
              >
                Inventario
              </Link>
              <Link
                href="/dashboard/sales"
                className="text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
              >
                Ventas
              </Link>
              <Link
                href="/dashboard/customers"
                className="text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
              >
                Clientes
              </Link>
              <Link
                href="/pos"
                className="text-sm font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
              >
                💰 POS
              </Link>
              <Link
                href="/dashboard/defects"
                className="text-sm font-medium text-amber-600 hover:text-amber-500 dark:text-amber-400"
              >
                ⚠️ Novedades
              </Link>
              <Link
                href="/dashboard/transfers"
                className="text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
              >
                Traslados
              </Link>
              <Link
                href="/dashboard/reports"
                className="text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
              >
                Reportes
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-4">
            {profile && (
              <div className="hidden items-center gap-3 sm:flex">
                <div className="text-right">
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                    {profile.full_name}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {profile.role === "admin" ? "Admin" : "Operador"} ·{" "}
                    {profile.warehouses?.name ?? "Sin bodega"}
                    {profile.warehouses?.type === "main" && (
                      <span className="ml-1 rounded-full bg-purple-100 px-1.5 py-0.5 text-[10px] font-medium text-purple-700 dark:bg-purple-900 dark:text-purple-300">
                        Principal
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700 dark:bg-indigo-900 dark:text-indigo-300">
                  {profile.full_name.charAt(0).toUpperCase()}
                </div>
              </div>
            )}

            <form action={signOut}>
              <button
                type="submit"
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 transition"
              >
                Cerrar sesión
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Page content */}
      <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>

      <footer className="border-t border-gray-200 px-6 py-4 text-center text-sm text-gray-400 dark:border-gray-800 dark:text-gray-500">
        StockPro &copy; {new Date().getFullYear()}
      </footer>
    </div>
  );
}
