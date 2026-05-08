"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  LineChart,
  Line,
} from "recharts";
import {
  fetchSalesSummary,
  fetchDailySalesSeries,
  fetchPaymentMethodBreakdown,
} from "@/app/dashboard/reports/actions";
import {
  formatPeriodLabel,
  PAYMENT_METHOD_LABELS,
  type Period,
} from "@/lib/reports";

const PIE_COLORS = ["#10b981", "#6366f1", "#f59e0b", "#ef4444", "#8b5cf6"];

export default function ReportsDashboardPage() {
  const [period, setPeriod] = useState<Period>("daily");
  const [salesSummary, setSalesSummary] = useState<any[]>([]);
  const [salesSeries, setSalesSeries] = useState<{ date: string; total: number }[]>([]);
  const [paymentBreakdown, setPaymentBreakdown] = useState<
    { method: string; count: number; total: number }[]
  >([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [summary, series, breakdown] = await Promise.all([
      fetchSalesSummary(period),
      fetchDailySalesSeries(period),
      fetchPaymentMethodBreakdown(period),
    ]);
    setSalesSummary(summary);
    setSalesSeries(series);
    setPaymentBreakdown(breakdown);
    setLoading(false);
  }, [period]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalRevenue = salesSummary.reduce((s, r) => s + Number(r.total), 0);
  const totalCount = salesSummary.length;
  const avgTicket = totalCount > 0 ? totalRevenue / totalCount : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold text-gray-900 dark:text-gray-100">
            📊 Reportes y Dashboard
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Datos consolidados{period !== "daily" ? " · " + formatPeriodLabel(period) : ""}
          </p>
        </div>
        <Select
          value={period}
          onValueChange={(v) => setPeriod((v ?? "daily") as Period)}
        >
          <SelectTrigger className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="daily">Hoy</SelectItem>
            <SelectItem value="weekly">Últimos 7 días</SelectItem>
            <SelectItem value="monthly">Últimos 30 días</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-500">Cargando datos...</div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-gray-500">
                  Ventas totales
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{totalCount}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-gray-500">
                  Facturación total
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-green-600">
                  $ {totalRevenue.toLocaleString("es-CO")}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-gray-500">
                  Ticket promedio
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-blue-600">
                  $ {Math.round(avgTicket).toLocaleString("es-CO")}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Charts row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Sales Trend */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  📈 Ventas — {formatPeriodLabel(period)}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {salesSeries.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    {period === "daily" ? (
                      <BarChart data={salesSeries}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="date" fontSize={12} />
                        <YAxis fontSize={12} />
                        <Tooltip
                          formatter={(v: number) => [`$ ${v.toLocaleString("es-CO")}`, "Total"]}
                        />
                        <Bar dataKey="total" fill="#6366f1" radius={[4, 4, 0, 0]} name="Ventas" />
                      </BarChart>
                    ) : (
                      <LineChart data={salesSeries}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="date" fontSize={12} />
                        <YAxis fontSize={12} />
                        <Tooltip
                          formatter={(v: number) => [`$ ${v.toLocaleString("es-CO")}`, "Total"]}
                        />
                        <Line
                          type="monotone"
                          dataKey="total"
                          stroke="#6366f1"
                          strokeWidth={2}
                          dot={{ r: 3 }}
                          name="Ventas"
                        />
                      </LineChart>
                    )}
                  </ResponsiveContainer>
                ) : (
                  <p className="text-center text-sm text-gray-400 py-8">
                    Sin datos para este período
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Payment Methods Pie */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  💳 Métodos de Pago — {formatPeriodLabel(period)}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {paymentBreakdown.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={paymentBreakdown}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={100}
                        dataKey="total"
                        nameKey="method"
                        label={({ method, total }) =>
                          `${PAYMENT_METHOD_LABELS[method] ?? method}: $${Math.round(total).toLocaleString("es-CO")}`
                        }
                        labelLine={false}
                      >
                        {paymentBreakdown.map((_, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(v: number) => [`$ ${v.toLocaleString("es-CO")}`, ""]}
                      />
                      <Legend
                        formatter={(value) => PAYMENT_METHOD_LABELS[value] ?? value}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-center text-sm text-gray-400 py-8">
                    Sin datos para este período
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Payment Methods Table */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                📋 Detalle de Métodos de Pago
              </CardTitle>
            </CardHeader>
            <CardContent>
              {paymentBreakdown.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-gray-500 uppercase">
                        <th className="pb-2 pr-4">Método</th>
                        <th className="pb-2 pr-4 text-right">Cantidad</th>
                        <th className="pb-2 pr-4 text-right">Total</th>
                        <th className="pb-2 text-right">% del total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                      {paymentBreakdown.map((p) => (
                        <tr key={p.method}>
                          <td className="py-2 pr-4 font-medium">
                            {PAYMENT_METHOD_LABELS[p.method] ?? p.method}
                          </td>
                          <td className="py-2 pr-4 text-right">{p.count}</td>
                          <td className="py-2 pr-4 text-right font-mono">
                            $ {p.total.toLocaleString("es-CO")}
                          </td>
                          <td className="py-2 text-right font-mono">
                            {totalRevenue > 0
                              ? ((p.total / totalRevenue) * 100).toFixed(1)
                              : 0}
                            %
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-center text-sm text-gray-400 py-4">Sin datos</p>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
