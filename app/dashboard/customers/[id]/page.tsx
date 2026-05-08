import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { fetchCustomerHistory } from "@/app/dashboard/reports/actions";
import { PAYMENT_METHOD_LABELS, SALE_STATUS_LABELS } from "@/lib/reports";

type Props = { params: Promise<{ id: string }> };

export default async function CustomerProfilePage({ params }: Props) {
  const { id } = await params;
  const { customer, sales, credits, totalSpent, totalCredit } =
    await fetchCustomerHistory(id);

  if (!customer) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500 dark:text-gray-400">Cliente no encontrado.</p>
        <Link href="/dashboard/customers">
          <Button variant="outline" className="mt-4">← Volver a clientes</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold text-gray-900 dark:text-gray-100">
            👤 {customer.name}
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Perfil del cliente
          </p>
        </div>
        <Link href="/dashboard/customers">
          <Button variant="outline">← Volver</Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-500">Documento</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold">
              {customer.doc_type} {customer.doc_number}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-500">Teléfono</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold">{customer.phone ?? "—"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-500">Total gastado</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold text-green-600">
              $ {totalSpent.toLocaleString("es-CO")}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-500">Crédito pendiente</CardTitle>
          </CardHeader>
          <CardContent>
            <p className={`text-xl font-bold ${totalCredit > 0 ? "text-red-600" : "text-gray-400"}`}>
              $ {totalCredit.toLocaleString("es-CO")}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">🧾 Historial de Compras ({sales.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {sales.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-gray-500 uppercase">
                    <th className="pb-2 pr-4">Fecha</th>
                    <th className="pb-2 pr-4">Bodega</th>
                    <th className="pb-2 pr-4">Productos</th>
                    <th className="pb-2 pr-4">Método</th>
                    <th className="pb-2 pr-4 text-right">Total</th>
                    <th className="pb-2 text-center">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                  {sales.map((s: any) => {
                    const paymentLabels = s.payments
                      ? [
                          ...new Set(
                            s.payments.map(
                              (p: any) => PAYMENT_METHOD_LABELS[p.method] ?? p.method,
                            ),
                          ),
                        ]
                      : [];
                    const itemsText = s.sale_items
                      ?.map((si: any) => `${si.products?.name} x${si.quantity}`)
                      .join(", ");

                    return (
                      <tr key={s.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                        <td className="py-3 pr-4 text-gray-500 whitespace-nowrap">
                          {new Date(s.created_at).toLocaleDateString("es-CO")}
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          {s.warehouses?.name ?? "—"}
                        </td>
                        <td className="py-3 pr-4 max-w-[200px] truncate text-gray-500">
                          {itemsText ?? "—"}
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap text-gray-500">
                          {paymentLabels.length > 0 ? paymentLabels.join(" + ") : "—"}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                          $ {Number(s.total).toLocaleString("es-CO")}
                        </td>
                        <td className="py-3 text-center">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                              s.status === "paid"
                                ? "bg-green-100 text-green-700"
                                : s.status === "pending"
                                  ? "bg-yellow-100 text-yellow-700"
                                  : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {SALE_STATUS_LABELS[s.status] ?? s.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-center text-sm text-gray-500 py-8">
              Este cliente no tiene compras registradas.
            </p>
          )}
        </CardContent>
      </Card>

      {credits.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">💳 Créditos ({credits.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-gray-500 uppercase">
                    <th className="pb-2 pr-4">Fecha</th>
                    <th className="pb-2 pr-4">Total</th>
                    <th className="pb-2 pr-4">Restante</th>
                    <th className="pb-2 text-center">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                  {credits.map((c: any) => (
                    <tr key={c.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                      <td className="py-3 pr-4 text-gray-500 whitespace-nowrap">
                        {new Date(c.created_at).toLocaleDateString("es-CO")}
                      </td>
                      <td className="py-3 pr-4 font-mono">
                        $ {Number(c.total_amount).toLocaleString("es-CO")}
                      </td>
                      <td className="py-3 pr-4 font-mono">
                        $ {Number(c.remaining).toLocaleString("es-CO")}
                      </td>
                      <td className="py-3 text-center">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                            c.status === "active"
                              ? "bg-yellow-100 text-yellow-700"
                              : "bg-green-100 text-green-700"
                          }`}
                        >
                          {c.status === "active" ? "Activo" : "Pagado"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
