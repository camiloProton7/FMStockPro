"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

/**
 * Create a new inventory transfer from one warehouse to another.
 * Stock is NOT deducted at creation — deduction happens on receipt confirmation.
 */
export async function createTransfer(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Debes iniciar sesión para crear un traslado." };
  }

  const from_warehouse_id = formData.get("from_warehouse_id") as string;
  const to_warehouse_id = formData.get("to_warehouse_id") as string;
  const product_id = formData.get("product_id") as string;
  const quantityStr = formData.get("quantity") as string;

  if (!from_warehouse_id || !to_warehouse_id || !product_id || !quantityStr) {
    return { error: "Todos los campos son obligatorios." };
  }

  const quantity = parseInt(quantityStr, 10);
  if (isNaN(quantity) || quantity <= 0) {
    return { error: "La cantidad debe ser un número positivo." };
  }

  if (from_warehouse_id === to_warehouse_id) {
    return { error: "La bodega origen y destino no pueden ser la misma." };
  }

  // Validate that source warehouse has enough stock
  const { data: sourceInventory } = await supabase
    .from("inventory")
    .select("quantity")
    .eq("product_id", product_id)
    .eq("warehouse_id", from_warehouse_id)
    .single();

  if (!sourceInventory) {
    return { error: "El producto no tiene inventario en la bodega origen." };
  }

  if (sourceInventory.quantity < quantity) {
    return {
      error: `Stock insuficiente en origen. Disponible: ${sourceInventory.quantity}, solicitado: ${quantity}.`,
    };
  }

  const { data: transfer, error } = await supabase
    .from("inventory_transfers")
    .insert({
      from_warehouse_id,
      to_warehouse_id,
      product_id,
      quantity,
      status: "pending",
      created_by: user.id,
    })
    .select("id")
    .single();

  if (error) {
    console.error("Error creating transfer:", error);
    return { error: "Error al crear el traslado: " + error.message };
  }

  revalidatePath("/dashboard/transfers");
  return { success: true, transferId: transfer.id };
}

/**
 * Mark a transfer as "in_transit" (only source warehouse or admin can do this).
 */
export async function markInTransit(transferId: string) {
  const supabase = await createClient();

  const { data: transfer, error: fetchError } = await supabase
    .from("inventory_transfers")
    .select("status")
    .eq("id", transferId)
    .single();

  if (fetchError || !transfer) {
    return { error: "Traslado no encontrado." };
  }

  if (transfer.status !== "pending") {
    return {
      error: `No se puede marcar como en tránsito. Estado actual: ${transfer.status}.`,
    };
  }

  const { error } = await supabase
    .from("inventory_transfers")
    .update({ status: "in_transit" })
    .eq("id", transferId);

  if (error) {
    console.error("Error updating transfer:", error);
    return { error: "Error al actualizar el traslado: " + error.message };
  }

  revalidatePath("/dashboard/transfers");
  return { success: true };
}

/**
 * Confirm receipt at the destination warehouse.
 * Calls the database function that atomically adjusts inventory and marks as completed.
 */
export async function confirmReceipt(transferId: string) {
  const supabase = await createClient();

  const { data: transfer, error: fetchError } = await supabase
    .from("inventory_transfers")
    .select("status")
    .eq("id", transferId)
    .single();

  if (fetchError || !transfer) {
    return { error: "Traslado no encontrado." };
  }

  if (transfer.status !== "pending" && transfer.status !== "in_transit") {
    return {
      error: `No se puede confirmar recepción. Estado actual: ${transfer.status}.`,
    };
  }

  // Call the atomic database function
  const { error } = await supabase.rpc("process_transfer_receipt", {
    p_transfer_id: transferId,
  });

  if (error) {
    console.error("Error confirming receipt:", error);
    return { error: "Error al confirmar recepción: " + error.message };
  }

  revalidatePath("/dashboard/transfers");
  revalidatePath("/dashboard/inventory");
  return { success: true };
}

/**
 * Cancel a transfer (only if pending or in_transit).
 */
export async function cancelTransfer(transferId: string) {
  const supabase = await createClient();

  const { data: transfer, error: fetchError } = await supabase
    .from("inventory_transfers")
    .select("status")
    .eq("id", transferId)
    .single();

  if (fetchError || !transfer) {
    return { error: "Traslado no encontrado." };
  }

  if (transfer.status === "completed") {
    return { error: "No se puede cancelar un traslado ya completado." };
  }

  if (transfer.status === "cancelled") {
    return { error: "El traslado ya está cancelado." };
  }

  const { error } = await supabase
    .from("inventory_transfers")
    .update({ status: "cancelled" })
    .eq("id", transferId);

  if (error) {
    console.error("Error cancelling transfer:", error);
    return { error: "Error al cancelar el traslado: " + error.message };
  }

  revalidatePath("/dashboard/transfers");
  return { success: true };
}
