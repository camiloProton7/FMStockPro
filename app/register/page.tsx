import { createClient } from "@/lib/supabase/server";
import { RegisterForm } from "./register-form";

export default async function RegisterPage() {
  const supabase = await createClient();

  // Fetch available warehouses for the registration dropdown
  const { data: warehouses } = await supabase
    .from("warehouses")
    .select("id, name, type")
    .order("type", { ascending: false })
    .order("name");

  return (
    <div className="mx-auto mt-20 max-w-md space-y-8 px-4">
      <div className="text-center">
        <h1 className="text-3xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
          📦 StockPro
        </h1>
        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
          Creá tu cuenta para empezar
        </p>
      </div>

      <RegisterForm warehouses={warehouses ?? []} />
    </div>
  );
}

