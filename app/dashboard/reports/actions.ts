"use server";

import { createClient } from "@/lib/supabase/server";
import {
  getDateRange,
  salesToCsv,
  generateCsvFilename,
  type Period,
} from "@/lib/reports";

// ---------------------------------------------------------------------------
// Aggregated sales data (for reports dashboard)
// ---------------------------------------------------------------------------

export async function fetchSalesSummary(period: Period) {
  const supabase = await createClient();
  const { start, end } = getDateRange(period);
  const { data: sales } = await supabase
    .from("sales")
    .select("total, status, created_at, payments(method, amount)")
    .gte("created_at", start.toISOString())
    .lte("created_at", end.toISOString())
    .order("created_at", { ascending: false });
  return sales ?? [];
}

// ---------------------------------------------------------------------------
// Daily/weekly/monthly sales series for charts
// ---------------------------------------------------------------------------

function getDayLabels(period: Period): string[] {
  const labels: string[] = [];
  const now = new Date();
  switch (period) {
    case "daily":
      for (let h = 8; h <= 20; h += 2) labels.push(`${h}:00`);
      break;
    case "weekly":
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        labels.push(d.toLocaleDateString("es-CO", { month: "short", day: "numeric" }));
      }
      break;
    case "monthly":
      for (let i = 29; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        labels.push(d.toLocaleDateString("es-CO", { month: "short", day: "numeric" }));
      }
      break;
  }
  return labels;
}

export async function fetchDailySalesSeries(period: Period) {
  const supabase = await createClient();
  const { start, end } = getDateRange(period);

  const { data: sales } = await supabase
    .from("sales")
    .select("total, created_at")
    .gte("created_at", start.toISOString())
    .lte("created_at", end.toISOString());

  const byDay: Record<string, number> = {};
  const days = getDayLabels(period);
  for (const d of days) byDay[d] = 0;

  for (const s of sales ?? []) {
    const day = new Date(s.created_at).toLocaleDateString("es-CO", {
      month: "short",
      day: "numeric",
    });
    if (byDay[day] !== undefined) {
      byDay[day] += Number(s.total);
    } else {
      byDay[day] = Number(s.total);
    }
  }

  return Object.entries(byDay).map(([date, total]) => ({ date, total }));
}

// ---------------------------------------------------------------------------
// Payment method breakdown
// ---------------------------------------------------------------------------

export async function fetchPaymentMethodBreakdown(
  period: Period,
): Promise<{ method: string; count: number; total: number }[]> {
  const supabase = await createClient();
  const { start, end } = getDateRange(period);

  const { data: payments } = await supabase
    .from("payments")
    .select("method, amount, sales!inner(created_at)")
    .gte("sales.created_at", start.toISOString())
    .lte("sales.created_at", end.toISOString());

  const breakdown: Record<string, { count: number; total: number }> = {};

  for (const p of payments ?? []) {
    const m = p.method;
    if (!breakdown[m]) breakdown[m] = { count: 0, total: 0 };
    breakdown[m].count += 1;
    breakdown[m].total += Number(p.amount);
  }

  return Object.entries(breakdown).map(([method, data]) => ({
    method,
    ...data,
  }));
}

// ---------------------------------------------------------------------------
// Customer purchase history
// ---------------------------------------------------------------------------

export async function fetchCustomerHistory(customerId: string) {
  const supabase = await createClient();

  const { data: customer } = await supabase
    .from("customers")
    .select("*")
    .eq("id", customerId)
    .single();

  const { data: sales } = await supabase
    .from("sales")
    .select(
      "*, warehouses(name, type), payments(method, amount), sale_items(quantity, unit_price, products(name, sku))",
    )
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false });

  const { data: credits } = await supabase
    .from("credits")
    .select("*")
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false });

  const totalSpent = sales?.reduce((sum, s) => sum + Number(s.total), 0) ?? 0;
  const totalCredit =
    credits
      ?.filter((c) => c.status === "active")
      .reduce((sum, c) => sum + Number(c.remaining), 0) ?? 0;

  return { customer, sales: sales ?? [], credits: credits ?? [], totalSpent, totalCredit };
}

// ---------------------------------------------------------------------------
// Fetch filtered sales for the sales history page
// ---------------------------------------------------------------------------

export async function fetchFilteredSales(params: {
  startDate?: string;
  endDate?: string;
  customerSearch?: string;
  paymentMethod?: string;
  limit?: number;
  offset?: number;
}) {
  const supabase = await createClient();

  let query = supabase
    .from("sales")
    .select(
      "*, customers!inner(name, doc_type, doc_number), warehouses(name, type), payments(method, amount)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false });

  if (params.startDate) {
    query = query.gte("created_at", params.startDate);
  }
  if (params.endDate) {
    query = query.lte("created_at", params.endDate);
  }
  if (params.customerSearch) {
    const term = `%${params.customerSearch}%`;
    query = query.ilike("customers.name", term);
  }

  query = query.range(
    params.offset ?? 0,
    (params.offset ?? 0) + (params.limit ?? 50) - 1,
  );

  const { data, count, error } = await query;

  // Post-filter by payment method (since it's a nested relation)
  let filtered = data ?? [];
  if (params.paymentMethod && params.paymentMethod !== "all") {
    if (params.paymentMethod === "mixed") {
      // mixed: sale has multiple distinct payment methods
      filtered = filtered.filter(
        (s: any) =>
          s.payments && new Set(s.payments.map((p: any) => p.method)).size > 1,
      );
    } else {
      filtered = filtered.filter((s: any) =>
        s.payments?.some((p: any) => p.method === params.paymentMethod),
      );
    }
  }

  return { data: filtered, count, error: error?.message ?? null };
}

// ---------------------------------------------------------------------------
// Export sales to CSV
// ---------------------------------------------------------------------------

export async function exportSalesCsv(params: {
  startDate?: string;
  endDate?: string;
  customerSearch?: string;
  paymentMethod?: string;
}) {
  const supabase = await createClient();

  let query = supabase
    .from("sales")
    .select(
      "*, customers(name, doc_type, doc_number), warehouses(name, type), payments(method, amount), sale_items(quantity, unit_price, products(name, sku))",
    )
    .order("created_at", { ascending: false });

  if (params.startDate) query = query.gte("created_at", params.startDate);
  if (params.endDate) query = query.lte("created_at", params.endDate);
  if (params.customerSearch) {
    query = query.ilike("customers.name", `%${params.customerSearch}%`);
  }

  const { data } = await query;

  let filtered = data ?? [];
  if (params.paymentMethod && params.paymentMethod !== "all") {
    if (params.paymentMethod === "mixed") {
      filtered = filtered.filter(
        (s: any) =>
          s.payments &&
          new Set(s.payments.map((p: any) => p.method)).size > 1,
      );
    } else {
      filtered = filtered.filter((s: any) =>
        s.payments?.some((p: any) => p.method === params.paymentMethod),
      );
    }
  }

  const csv = salesToCsv(filtered, true);
  const filename = generateCsvFilename("ventas");

  return { csv, filename };
}
