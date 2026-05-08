"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// ---------- Types ----------
export type CartItem = {
  productId: string;
  sku: string;
  name: string;
  price: number;
  quantity: number;
};

export type CustomerData = {
  name: string;
  docType: string;
  docNumber: string;
  phone: string;
  email: string;
};

export type PaymentSplit = {
  method: "cash" | "card" | "transfer" | "nequi";
  amount: number;
};

export type SaleResult = {
  success: boolean;
  error?: string;
  saleId?: string;
};

export type DefectResult = {
  success: boolean;
  error?: string;
};

// ---------- Helpers ----------
async function getProfileWarehouse(): Promise<{ warehouseId: string; userId: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const { data: profile } = await supabase
    .from("profiles")
    .select("warehouse_id")
    .eq("id", user.id)
    .single();

  if (!profile?.warehouse_id) throw new Error("No tenés bodega asignada");
  return { warehouseId: profile.warehouse_id, userId: user.id };
}

// ---------- Finalize Sale ----------
export async function finalizeSale(
  items: CartItem[],
  customer: CustomerData,
  paymentMethod: "cash" | "card" | "transfer" | "nequi" | "mixed",
  splits?: PaymentSplit[],
): Promise<SaleResult> {
  const supabase = await createClient();
  try {
    const { warehouseId } = await getProfileWarehouse();

    const { data: existingCustomer } = await supabase
      .from("customers")
      .select("id")
      .eq("doc_number", customer.docNumber)
      .maybeSingle();

    let customerId = existingCustomer?.id;
    if (!customerId) {
      const { data: newCustomer, error: customerError } = await supabase
        .from("customers")
        .insert({
          name: customer.name,
          doc_type: customer.docType,
          doc_number: customer.docNumber,
          phone: customer.phone || null,
          email: customer.email || null,
        })
        .select("id")
        .single();
      if (customerError || !newCustomer) {
        return { success: false, error: "Error al registrar cliente: " + (customerError?.message ?? "desconocido") };
      }
      customerId = newCustomer.id;
    }

    const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

    const { data: sale, error: saleError } = await supabase
      .from("sales")
      .insert({ pos_warehouse_id: warehouseId, customer_id: customerId, total, status: "paid" })
      .select("id").single();

    if (saleError || !sale) {
      return { success: false, error: "Error al crear la venta: " + (saleError?.message ?? "desconocido") };
    }

    const saleItems = items.map((item) => ({
      sale_id: sale.id, product_id: item.productId, quantity: item.quantity, unit_price: item.price,
    }));
    const { error: itemsError } = await supabase.from("sale_items").insert(saleItems);
    if (itemsError) return { success: false, error: "Error al registrar ítems: " + itemsError.message };

    if (paymentMethod === "mixed" && splits && splits.length > 0) {
      for (const split of splits) {
        const { error: payErr } = await supabase.from("payments").insert({
          sale_id: sale.id, method: split.method, amount: split.amount,
        });
        if (payErr) return { success: false, error: "Error en pago mixto: " + payErr.message };
      }
    } else {
      const { error: payErr } = await supabase.from("payments").insert({
        sale_id: sale.id, method: paymentMethod, amount: total,
      });
      if (payErr) return { success: false, error: "Error en pago: " + payErr.message };
    }

    for (const item of items) {
      const { data: inv } = await supabase
        .from("inventory")
        .select("id, quantity")
        .eq("product_id", item.productId)
        .eq("warehouse_id", warehouseId)
        .maybeSingle();
      if (inv) {
        await supabase.from("inventory")
          .update({ quantity: Math.max(0, inv.quantity - item.quantity) })
          .eq("id", inv.id);
      }
    }

    revalidatePath("/pos", "layout");
    revalidatePath("/dashboard", "layout");
    return { success: true, saleId: sale.id };
  } catch (err: any) {
    return { success: false, error: err.message ?? "Error inesperado" };
  }
}

// ---------- Register Defect Product ----------
export async function registerDefect(
  productId: string,
  reason: string,
): Promise<DefectResult> {
  const supabase = await createClient();
  try {
    const { warehouseId } = await getProfileWarehouse();

    const { error } = await supabase.from("defect_products").insert({
      product_id: productId,
      warehouse_id: warehouseId,
      reason,
      status: "pending",
    });
    if (error) {
      return { success: false, error: "Error al registrar novedad: " + error.message };
    }

    const { data: inv } = await supabase
      .from("inventory")
      .select("id, quantity")
      .eq("product_id", productId)
      .eq("warehouse_id", warehouseId)
      .maybeSingle();
    if (inv && inv.quantity > 0) {
      await supabase.from("inventory")
        .update({ quantity: inv.quantity - 1 })
        .eq("id", inv.id);
    }

    revalidatePath("/pos", "layout");
    revalidatePath("/dashboard", "layout");
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message ?? "Error inesperado" };
  }
}

// ---------- Get Warehouse Products (for search) ----------
export async function getWarehouseProducts(query?: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  const { data: profile } = await supabase
    .from("profiles")
    .select("warehouse_id")
    .eq("id", user.id)
    .single();
  const warehouseId = profile?.warehouse_id;
  if (!warehouseId) return [];

  let q = supabase
    .from("inventory")
    .select("id, quantity, products!inner(id, sku, name, price)")
    .eq("warehouse_id", warehouseId)
    .gt("quantity", 0);

  if (query && query.trim()) {
    const term = `%${query.trim()}%`;
    q = q.or(`products.sku.ilike.${term},products.name.ilike.${term}`);
  }

  const { data } = await q.order("updated_at", { ascending: false }).limit(50);
  return (data ?? []).map((row: any) => ({
    inventoryId: row.id,
    productId: row.products.id,
    sku: row.products.sku,
    name: row.products.name,
    price: row.products.price,
    stock: row.quantity,
  }));
}

// ---------- Repair Defect ----------
export async function repairDefect(defectId: string): Promise<DefectResult> {
  const supabase = await createClient();
  try {
    const { warehouseId } = await getProfileWarehouse();

    // Fetch the defect to get product_id and verify warehouse access
    const { data: defect, error: fetchErr } = await supabase
      .from("defect_products")
      .select("id, product_id, warehouse_id, status")
      .eq("id", defectId)
      .eq("warehouse_id", warehouseId)
      .single();

    if (fetchErr || !defect) {
      return { success: false, error: "Novedad no encontrada o no tenés acceso." };
    }

    if (defect.status !== "pending") {
      return { success: false, error: "Solo se pueden reparar novedades pendientes." };
    }

    // Mark as repaired
    const { error: updateErr } = await supabase
      .from("defect_products")
      .update({ status: "repaired", repaired_at: new Date().toISOString() })
      .eq("id", defectId);

    if (updateErr) {
      return { success: false, error: "Error al reparar: " + updateErr.message };
    }

    // Return product to stock (+1)
    const { data: inv } = await supabase
      .from("inventory")
      .select("id, quantity")
      .eq("product_id", defect.product_id)
      .eq("warehouse_id", warehouseId)
      .maybeSingle();

    if (inv) {
      await supabase
        .from("inventory")
        .update({ quantity: inv.quantity + 1 })
        .eq("id", inv.id);
    } else {
      // Create inventory row if it doesn't exist
      await supabase.from("inventory").insert({
        product_id: defect.product_id,
        warehouse_id: warehouseId,
        quantity: 1,
      });
    }

    revalidatePath("/dashboard/defects", "layout");
    revalidatePath("/pos", "layout");
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message ?? "Error inesperado" };
  }
}

// ---------- Discard Defect ----------
export async function discardDefect(defectId: string): Promise<DefectResult> {
  const supabase = await createClient();
  try {
    const { warehouseId } = await getProfileWarehouse();

    const { data: defect, error: fetchErr } = await supabase
      .from("defect_products")
      .select("id, warehouse_id, status")
      .eq("id", defectId)
      .eq("warehouse_id", warehouseId)
      .single();

    if (fetchErr || !defect) {
      return { success: false, error: "Novedad no encontrada o no tenés acceso." };
    }

    if (defect.status !== "pending") {
      return { success: false, error: "Solo se pueden descartar novedades pendientes." };
    }

    const { error: updateErr } = await supabase
      .from("defect_products")
      .update({ status: "discarded", discarded_at: new Date().toISOString() })
      .eq("id", defectId);

    if (updateErr) {
      return { success: false, error: "Error al descartar: " + updateErr.message };
    }

    revalidatePath("/dashboard/defects", "layout");
    revalidatePath("/pos", "layout");
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message ?? "Error inesperado" };
  }
}

// ---------- Get Defects (with product & warehouse info) ----------
export type DefectRow = {
  id: string;
  product_id: string;
  warehouse_id: string;
  reason: string;
  status: "pending" | "repaired" | "discarded";
  repaired_at: string | null;
  discarded_at: string | null;
  created_at: string;
  product_sku: string;
  product_name: string;
  warehouse_name: string;
  warehouse_type: "main" | "satellite";
};

export async function getDefects(status?: "pending" | "repaired" | "discarded"): Promise<DefectRow[]> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  let q = supabase
    .from("defect_products")
    .select("id, product_id, warehouse_id, reason, status, repaired_at, discarded_at, created_at, products!inner(sku, name), warehouses!inner(name, type)")
    .order("created_at", { ascending: false });

  if (status) {
    q = q.eq("status", status);
  }

  const { data } = await q.limit(100);
  return (data ?? []).map((row: any) => ({
    id: row.id,
    product_id: row.product_id,
    warehouse_id: row.warehouse_id,
    reason: row.reason,
    status: row.status,
    repaired_at: row.repaired_at,
    discarded_at: row.discarded_at,
    created_at: row.created_at,
    product_sku: row.products?.sku ?? "—",
    product_name: row.products?.name ?? "—",
    warehouse_name: row.warehouses?.name ?? "—",
    warehouse_type: row.warehouses?.type ?? "satellite",
  }));
}

// ---------- Get Today's Sales ----------
export async function getTodaysSales() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  const { data: profile } = await supabase
    .from("profiles")
    .select("warehouse_id")
    .eq("id", user.id)
    .single();
  if (!profile?.warehouse_id) return [];

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const { data } = await supabase
    .from("sales")
    .select("id, total, status, created_at, customers(name, doc_type, doc_number), sale_items(quantity, unit_price, products(name, sku))")
    .eq("pos_warehouse_id", profile.warehouse_id)
    .gte("created_at", today.toISOString())
    .order("created_at", { ascending: false });
  return data ?? [];
}
