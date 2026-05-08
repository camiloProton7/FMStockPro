import type { Bot } from "grammy";
import { createAdminClient } from "./supabase";

/**
 * Check for low stock and send alerts to subscribed users.
 */
export async function checkLowStock(bot: Bot) {
  const supabase = createAdminClient();

  // Fetch all inventory and filter in JS for low stock
  const { data: allInventory } = await supabase
    .from("inventory")
    .select("quantity, min_stock, products(name, sku), warehouses(name)");

  const lowItems = (allInventory ?? []).filter(
    (item) => item.quantity <= item.min_stock,
  );

  if (lowItems.length === 0) return;

  // Get all subscribed telegram users with their chat_ids
  const { data: subscribers } = await supabase
    .from("telegram_users")
    .select("chat_id")
    .eq("is_linked", true)
    .eq("subscribed_alerts", true);

  if (!subscribers || subscribers.length === 0) return;

  const lines = [
    "🔴 *ALERTA: Stock Bajo* 🔴\n",
    "Los siguientes productos están por debajo del stock mínimo:\n",
  ];

  for (const item of lowItems.slice(0, 10)) {
    const p = item.products as any;
    const w = item.warehouses as any;
    lines.push(
      `📦 *${p?.name ?? "—"}* \\(${p?.sku ?? "—"}\\) — ${item.quantity}/${item.min_stock} uds \\(${w?.name ?? ""}\\)`,
    );
  }

  if (lowItems.length > 10) {
    lines.push(`\n_...y ${lowItems.length - 10} productos más._`);
  }

  const message = lines.join("\n");

  for (const sub of subscribers) {
    try {
      await bot.api.sendMessage(sub.chat_id, message, {
        parse_mode: "MarkdownV2",
      });
    } catch (err) {
      console.error(`Failed to send alert to chat ${sub.chat_id}:`, err);
    }
  }
}

/**
 * Check for credits older than 25 days and warn subscribers.
 */
export async function checkExpiringCredits(bot: Bot) {
  const supabase = createAdminClient();

  const twentyFiveDaysAgo = new Date();
  twentyFiveDaysAgo.setDate(twentyFiveDaysAgo.getDate() - 25);

  const { data: oldCredits } = await supabase
    .from("credits")
    .select(
      "total_amount, remaining, created_at, customers(name, phone)",
    )
    .eq("status", "active")
    .lte("created_at", twentyFiveDaysAgo.toISOString());

  if (!oldCredits || oldCredits.length === 0) return;

  const { data: subscribers } = await supabase
    .from("telegram_users")
    .select("chat_id")
    .eq("is_linked", true)
    .eq("subscribed_alerts", true);

  if (!subscribers || subscribers.length === 0) return;

  const totalPending = oldCredits.reduce(
    (sum, c) => sum + Number(c.remaining),
    0,
  );

  const lines = [
    "🟡 *ALERTA: Créditos Próximos a Vencer* 🟡\n",
    `Hay ${oldCredits.length} crédito(s) con más de 25 días:\n`,
    `💰 Total pendiente: $${totalPending.toLocaleString("es-CO")}\n`,
  ];

  for (const c of oldCredits.slice(0, 10)) {
    const customer = (c.customers as any)?.name ?? "—";
    const daysAgo = Math.floor(
      (Date.now() - new Date(c.created_at).getTime()) /
        (1000 * 60 * 60 * 24),
    );
    lines.push(
      `🧾 *${customer}* — $${Number(c.remaining).toLocaleString("es-CO")} \\(${daysAgo} días\\)`,
    );
  }

  const message = lines.join("\n");

  for (const sub of subscribers) {
    try {
      await bot.api.sendMessage(sub.chat_id, message, {
        parse_mode: "MarkdownV2",
      });
    } catch (err) {
      console.error(
        `Failed to send credit alert to chat ${sub.chat_id}:`,
        err,
      );
    }
  }
}
