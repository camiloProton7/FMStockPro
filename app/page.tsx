import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
  const supabase = await createClient();

  // Verificamos la conexión a Supabase consultando las bodegas (warehouses)
  const { data: warehouses, error } = await supabase
    .from("warehouses")
    .select("*")
    .limit(10);

  const connected = !error;

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-2xl font-semibold">📊 Dashboard</h2>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          Bienvenido a StockPro. Monitoreá tu inventario en tiempo real.
        </p>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-800 dark:bg-gray-950">
        <h3 className="text-lg font-medium">Conexión con Supabase</h3>
        <div className="mt-4 flex items-center gap-2">
          <span
            className={`inline-flex h-3 w-3 rounded-full ${
              connected ? "bg-green-500" : "bg-red-500"
            }`}
          />
          <span>
            {connected
              ? "Conectado — base de datos operativa"
              : "Sin conexión — verificá las variables de entorno"}
          </span>
        </div>
      </section>

      {connected && warehouses && (
        <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-800 dark:bg-gray-950">
          <h3 className="text-lg font-medium">
            📍 Bodegas ({warehouses.length})
          </h3>
          {warehouses.length > 0 ? (
            <ul className="mt-4 space-y-2">
              {warehouses.map(
                (w: {
                  id: string;
                  name: string;
                  type: "main" | "satellite";
                  created_at: string;
                }) => (
                  <li
                    key={w.id}
                    className="flex items-center justify-between rounded-lg border border-gray-100 px-4 py-2 dark:border-gray-800"
                  >
                    <div>
                      <span className="font-medium">{w.name}</span>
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
                ),
              )}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-gray-500">
              No hay bodegas aún. Agregá bodegas desde el panel de Supabase.
            </p>
          )}
        </section>
      )}
    </div>
  );
}

