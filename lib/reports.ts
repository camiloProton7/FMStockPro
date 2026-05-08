// =============================================================================
// Report Utilities — pure client-safe helpers (no server imports)
// =============================================================================

// ---------------------------------------------------------------------------
// Labels & Types
// ---------------------------------------------------------------------------

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
  nequi: "Nequi",
  mixed: "Mixto",
};

export const SALE_STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  paid: "Pagada",
  credit: "Crédito",
};

export type Period = "daily" | "weekly" | "monthly";

// ---------------------------------------------------------------------------
// Period helpers
// ---------------------------------------------------------------------------

export function getDateRange(period: Period): { start: Date; end: Date } {
  const now = new Date();
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  const start = new Date(now);
  switch (period) {
    case "daily": start.setHours(0, 0, 0, 0); break;
    case "weekly": start.setDate(start.getDate() - 7); start.setHours(0, 0, 0, 0); break;
    case "monthly": start.setMonth(start.getMonth() - 1); start.setHours(0, 0, 0, 0); break;
  }
  return { start, end };
}

export function formatPeriodLabel(period: Period): string {
  switch (period) {
    case "daily": return "Hoy";
    case "weekly": return "Últimos 7 días";
    case "monthly": return "Últimos 30 días";
  }
}

// ---------------------------------------------------------------------------
// CSV export (pure, no server dependencies)
// ---------------------------------------------------------------------------

export function salesToCsv(sales: any[], includeItems = false): string {
  const headers = [
    "ID", "Fecha", "Cliente", "Bodega", "Total", "Estado", "Método de Pago",
  ];
  if (includeItems) headers.push("Productos");

  const rows = sales.map((s) => {
    const pm = s.payments
      ? [...new Set(s.payments.map((p: any) => PAYMENT_METHOD_LABELS[p.method] ?? p.method))].join(" + ")
      : "—";

    const base = [
      s.id,
      new Date(s.created_at).toLocaleString("es-CO"),
      s.customers?.name ?? "Cliente ocasional",
      s.warehouses?.name ?? "—",
      `$${Number(s.total).toLocaleString("es-CO")}`,
      SALE_STATUS_LABELS[s.status] ?? s.status,
      pm,
    ];

    if (includeItems) {
      const items = s.sale_items
        ?.map((si: any) => `${si.products?.name ?? "?"} x${si.quantity} @ $${Number(si.unit_price).toLocaleString("es-CO")}`)
        .join("; ");
      base.push(items ?? "—");
    }

    return base.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",");
  });

  return [headers.join(","), ...rows].join("\n");
}

export function generateCsvFilename(prefix: string): string {
  const date = new Date().toISOString().slice(0, 10);
  return `${prefix}_${date}.csv`;
}
