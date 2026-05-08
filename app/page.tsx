import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";

export default async function HomePage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Authenticated users go to dashboard
  if (user) {
    redirect("/dashboard");
  }

  // Landing page for unauthenticated visitors
  return (
    <div className="flex min-h-[80vh] flex-col items-center justify-center text-center px-4">
      <h1 className="text-5xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
        📦 StockPro
      </h1>
      <p className="mt-4 max-w-lg text-lg text-gray-600 dark:text-gray-400">
        Sistema de gestión de inventario para bodega principal y satélites.
        Controlá tu stock, ventas, clientes y traslados en tiempo real.
      </p>
      <div className="mt-8 flex gap-4">
        <Link
          href="/login"
          className="rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 transition"
        >
          Iniciar sesión
        </Link>
        <Link
          href="/register"
          className="rounded-lg border border-gray-300 bg-white px-6 py-2.5 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800 transition"
        >
          Crear cuenta
        </Link>
      </div>
    </div>
  );
}

