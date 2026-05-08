import { createClient } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const supabase = await createClient();

  // Get current user profile for warehouse context
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const profileResult = user
    ? await supabase
        .from("profiles")
        .select("role, warehouse_id, warehouses(name, type)")
        .eq("id", user.id)
        .single()
    : { data: null };

  const rawProfile = profileResult.data;
  const profile = rawProfile as typeof rawProfile & {
    warehouses?: { name: string; type: "main" | "satellite" } | null;
  } | null;

  const warehouses = await supabase
    .from("warehouses")
    .select("*")
    .order("type", { ascending: false })
    .order("name");

  // For satellite users, warehouse data is filtered by RLS already
  const { data: inventory } = await supabase.from("inventory").select("*");

  const { data: sales } = await supabase
    .from("sales")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(10);

  const { count: productCount } = await supabase
    .from("products")
    .select("*", { count: "exact", head: true });

  const { count: customerCount } = await supabase
    .from("customers")
    .select("*", { count: "exact", head: true });

  return (
    <div className="space-y-8">
      {/* Welcome section */}
      <section>
        <h2 className="text-2xl font-semibold text-gray-900 dark:text-gray-100">
          📊 Dashboard
        </h2>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          {profile
            ? `Bienvenido, ${user?.email}. ${
                profile.warehouses
                  ? `Estás viendo: ${profile.warehouses.name} (${profile.role === "admin" ? "Admin — acceso total" : "Operador — solo tu bodega"})`
                  : ""
              }`
            : "Bienvenido a StockPro. Monitoreá tu inventario en tiempo real."}
        </p>
      </section>

      {/* Stats cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
            Productos
          </p>
          <p className="mt-1 text-3xl font-bold text-gray-900 dark:text-gray-100">
            {productCount ?? 0}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
            Ítems en inventario
          </p>
          <p className="mt-1 text-3xl font-bold text-gray-900 dark:text-gray-100">
            {inventory?.length ?? 0}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
            Ventas recientes
          </p>
          <p className="mt-1 text-3xl font-bold text-gray-900 dark:text-gray-100">
            {sales?.length ?? 0}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
            Clientes
          </p>
          <p className="mt-1 text-3xl font-bold text-gray-900 dark:text-gray-100">
            {customerCount ?? 0}
          </p>
        </div>
      </div>

      {/* Warehouses list */}
      <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100">
          📍 Bodegas ({warehouses.data?.length ?? 0})
        </h3>
        {warehouses.data && warehouses.data.length > 0 ? (
          <ul className="mt-4 space-y-2">
            {warehouses.data.map((w) => (
              <li
                key={w.id}
                className="flex items-center justify-between rounded-lg border border-gray-100 px-4 py-2 dark:border-gray-800"
              >
                <div>
                  <span className="font-medium text-gray-900 dark:text-gray-100">
                    {w.name}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      w.type === "main"
                        ? "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300"
                        : "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300"
                    }`}
                  >
                    {w.type === "main" ? "Principal" : "Satélite"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">
            No hay bodegas aún. Agregá bodegas desde el panel de Supabase.
          </p>
        )}
      </section>
    </div>
  );
}
