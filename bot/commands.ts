import type { Context, NextFunction } from "grammy";
import { createAdminClient } from "./supabase";

// ──────────────────────────────────────────────────────────────────────────────
// Middleware: ensure user is linked before running any command
// ──────────────────────────────────────────────────────────────────────────────

export async function requireLink(ctx: Context, next: NextFunction) {
  if (!ctx.from) return;

  const supabase = createAdminClient();
  const { data: linked } = await supabase
    .from("telegram_users")
    .select("is_linked, user_id")
    .eq("telegram_id", ctx.from.id)
    .single();

  if (!linked || !linked.is_linked) {
    await ctx.reply(
      "🔒 *No estás vinculado a StockPro.*\n\n" +
        "Usá `/vincular` para conectar tu cuenta de Telegram con StockPro.",
      { parse_mode: "Markdown" },
    );
    return;
  }

  // Attach linked user_id to context for downstream handlers
  (ctx as any).stockproUserId = linked.user_id;
  await next();
}

// Helper to check if user is admin
async function isAdmin(userId: string): Promise<boolean> {
  const supabase = createAdminClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .single();

  return profile?.role === "admin";
}

// ──────────────────────────────────────────────────────────────────────────────
// /start — welcome and instructions
// ──────────────────────────────────────────────────────────────────────────────

export async function startCommand(ctx: Context) {
  return ctx.reply(
    "🏪 *StockPro Bot* — Gestión de inventario remoto\n\n" +
      "Comandos disponibles:\n" +
      "📦 /inventario — Consultar stock actual\n" +
      "💰 /ventas — Resumen de ventas del día\n" +
      "🧾 /creditos — Clientes con crédito pendiente\n" +
      "⚠️ /novedades — Productos con novedad\n" +
      "🔄 /traslados — Traslados pendientes\n" +
      "📊 /reporte — Enlace al dashboard web\n\n" +
      "*Vinculación:*\n" +
      "🔗 /vincular — Vincular tu cuenta de Telegram con StockPro\n\n" +
      "*Admin:*\n" +
      "➕ /agregar \\<sku\\> \\<cantidad\\> — Agregar stock",
    { parse_mode: "Markdown", link_preview_options: { is_disabled: true } },
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// /vincular — generate verification code
// ──────────────────────────────────────────────────────────────────────────────

export async function vincularCommand(ctx: Context) {
  if (!ctx.from) return;

  const supabase = createAdminClient();

  const { data: existing } = await supabase
    .from("telegram_users")
    .select("is_linked")
    .eq("telegram_id", ctx.from.id)
    .single();

  if (existing?.is_linked) {
    return ctx.reply("✅ Ya estás vinculado a StockPro.");
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));

  const { error } = await supabase.from("telegram_users").upsert(
    {
      telegram_id: ctx.from.id,
      chat_id: ctx.chat?.id ?? ctx.from.id,
      verification_code: code,
      is_linked: false,
    },
    { onConflict: "telegram_id" },
  );

  if (error) {
    console.error("Error upserting telegram user:", error);
    return ctx.reply("❌ Error al generar el código. Intentá de nuevo.");
  }

  const appUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  return ctx.reply(
    "🔐 *Vinculación StockPro*\n\n" +
      `Tu código de verificación es: \`${code}\`\n\n` +
      "Para completar la vinculación:\n" +
      `1️⃣ Ingresá a [StockPro](${appUrl}/dashboard)\n` +
      "2️⃣ Andá a *Configuración* → *Vincular Telegram*\n" +
      `3️⃣ Ingresá el código: \`${code}\`\n\n` +
      "El código expira en 15 minutos.",
    { parse_mode: "Markdown" },
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// /inventario — current stock
// ──────────────────────────────────────────────────────────────────────────────

export async function inventarioCommand(ctx: Context) {
  const userId = (ctx as any).stockproUserId as string;
  if (!userId) return;

  const supabase = createAdminClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("warehouse_id, role")
    .eq("id", userId)
    .single();

  if (!profile) {
    return ctx.reply("❌ No se encontró tu perfil.");
  }

  let query = supabase
    .from("inventory")
    .select("quantity, min_stock, products(sku, name), warehouses(name)");

  if (profile.role !== "admin" && profile.warehouse_id) {
    query = query.eq("warehouse_id", profile.warehouse_id);
  }

  const { data: inventory, error } = await query.order("quantity", {
    ascending: true,
  });

  if (error) {
    console.error("Inventory query error:", error);
    return ctx.reply("❌ Error al consultar el inventario.");
  }

  if (!inventory || inventory.length === 0) {
    return ctx.reply("📦 *Inventario vacío*\nNo hay productos registrados.", {
      parse_mode: "Markdown",
    });
  }

  const lines: string[] = ["📦 *Inventario Actual*\n"];

  for (const item of inventory) {
    const p = item.products as any;
    const w = item.warehouses as any;
    const lowStock = item.quantity <= item.min_stock;
    const icon = lowStock ? "🔴" : "🟢";
    const sku = p?.sku ?? "—";
    const name = p?.name ?? "—";
    const wh = w?.name ?? "";

    lines.push(
      `${icon} *${name}* \\(${sku}\\) — ${item.quantity} uds ${wh ? `\\(${wh}\\)` : ""}`,
    );
  }

  return ctx.reply(lines.join("\n"), { parse_mode: "MarkdownV2" });
}

// ──────────────────────────────────────────────────────────────────────────────
// /creditos — clients with outstanding credit
// ──────────────────────────────────────────────────────────────────────────────

export async function creditosCommand(ctx: Context) {
  const userId = (ctx as any).stockproUserId as string;
  if (!userId) return;

  const supabase = createAdminClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("warehouse_id, role")
    .eq("id", userId)
    .single();

  if (!profile) return ctx.reply("❌ No se encontró tu perfil.");

  let query = supabase.from("credits").select(
    "id, total_amount, remaining, status, created_at, customers(name, phone), sales(pos_warehouse_id)",
  ).eq("status", "active").order("created_at", { ascending: true });

  if (profile.role !== "admin" && profile.warehouse_id) {
    query = query.eq("sales.pos_warehouse_id", profile.warehouse_id);
  }

  const { data: credits, error } = await query;

  if (error) {
    console.error("Credits query error:", error);
    return ctx.reply("❌ Error al consultar créditos.");
  }

  if (!credits || credits.length === 0) {
    return ctx.reply(
      "🧾 *Créditos Pendientes*\n\nNo hay créditos activos. ✅",
      { parse_mode: "Markdown" },
    );
  }

  const totalRemaining = credits.reduce(
    (sum, c) => sum + Number(c.remaining),
    0,
  );

  const lines: string[] = [
    "🧾 *Créditos Pendientes*\n",
    `📊 *Total pendiente:* ${totalRemaining.toLocaleString("es-CO")}`,
    `👥 *Clientes con crédito:* ${credits.length}`,
    "",
    "*Detalle:*",
  ];

  for (const c of credits) {
    const customer = (c.customers as any)?.name ?? "—";
    const phone = (c.customers as any)?.phone ?? "";
    const daysAgo = Math.floor(
      (Date.now() - new Date(c.created_at).getTime()) / (1000 * 60 * 60 * 24),
    );
    const urgency = daysAgo > 30 ? "🔴" : daysAgo > 15 ? "🟡" : "🟢";

    lines.push(
      `${urgency} *${customer}* ${phone ? `\\(${phone}\\)` : ""}`,
      `   Total: ${Number(c.total_amount).toLocaleString("es-CO")} | Pendiente: ${Number(c.remaining).toLocaleString("es-CO")}`,
      `   Hace ${daysAgo} días`,
    );
  }

  return ctx.reply(lines.join("\n"), { parse_mode: "MarkdownV2" });
}

// ──────────────────────────────────────────────────────────────────────────────
// /novedades — pending defect products
// ──────────────────────────────────────────────────────────────────────────────

export async function novedadesCommand(ctx: Context) {
  const userId = (ctx as any).stockproUserId as string;
  if (!userId) return;

  const supabase = createAdminClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("warehouse_id, role")
    .eq("id", userId)
    .single();

  if (!profile) return ctx.reply("❌ No se encontró tu perfil.");

  let query = supabase
    .from("defect_products")
    .select(
      "id, reason, status, created_at, products(sku, name), warehouses(name)",
    )
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  if (profile.role !== "admin" && profile.warehouse_id) {
    query = query.eq("warehouse_id", profile.warehouse_id);
  }

  const { data: defects, error } = await query;

  if (error) {
    console.error("Defects query error:", error);
    return ctx.reply("❌ Error al consultar novedades.");
  }

  if (!defects || defects.length === 0) {
    return ctx.reply(
      "⚠️ *Novedades*\n\nNo hay productos con novedades pendientes. ✅",
      { parse_mode: "Markdown" },
    );
  }

  const lines: string[] = [
    "⚠️ *Productos con Novedad Pendiente*\n",
    `📋 Total: ${defects.length} producto(s)\n`,
  ];

  for (const d of defects) {
    const p = d.products as any;
    const w = d.warehouses as any;
    const date = new Date(d.created_at).toLocaleDateString("es-CO");

    lines.push(
      `🔸 *${p?.name ?? "—"}* \\(${p?.sku ?? "—"}\\)`,
      `   Motivo: ${d.reason}`,
      `   Bodega: ${w?.name ?? "—"} | ${date}`,
    );
  }

  return ctx.reply(lines.join("\n"), { parse_mode: "MarkdownV2" });
}

// ──────────────────────────────────────────────────────────────────────────────
// /ventas — today's sales summary
// ──────────────────────────────────────────────────────────────────────────────

export async function ventasCommand(ctx: Context) {
  const userId = (ctx as any).stockproUserId as string;
  if (!userId) return;

  const supabase = createAdminClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("warehouse_id, role")
    .eq("id", userId)
    .single();

  if (!profile) return ctx.reply("❌ No se encontró tu perfil.");

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let query = supabase
    .from("sales")
    .select("id, total, status, created_at, customers(name), warehouses(name)")
    .gte("created_at", today.toISOString())
    .order("created_at", { ascending: false });

  if (profile.role !== "admin" && profile.warehouse_id) {
    query = query.eq("pos_warehouse_id", profile.warehouse_id);
  }

  const { data: sales, error } = await query;

  if (error) {
    console.error("Sales query error:", error);
    return ctx.reply("❌ Error al consultar las ventas.");
  }

  if (!sales || sales.length === 0) {
    return ctx.reply("💰 *Ventas del día*\n\nNo hay ventas registradas hoy.", {
      parse_mode: "Markdown",
    });
  }

  const totalDay = sales.reduce((sum, s) => sum + Number(s.total), 0);
  const paidSales = sales.filter((s) => s.status === "paid");
  const creditSales = sales.filter((s) => s.status === "credit");
  const pendingSales = sales.filter((s) => s.status === "pending");

  const lines: string[] = [
    "💰 *Resumen de Ventas del Día*\n",
    `📊 *Total facturado:* ${totalDay.toLocaleString("es-CO")}`,
    `✅ Pagadas: ${paidSales.length} — ${paidSales.reduce((sum, s) => sum + Number(s.total), 0).toLocaleString("es-CO")}`,
    `🧾 Créditos: ${creditSales.length} — ${creditSales.reduce((sum, s) => sum + Number(s.total), 0).toLocaleString("es-CO")}`,
    `⏳ Pendientes: ${pendingSales.length}`,
    "",
    "*Últimas ventas:*",
  ];

  const recent = sales.slice(0, 5);
  for (const s of recent) {
    const statusEmoji =
      s.status === "paid" ? "✅" : s.status === "credit" ? "🧾" : "⏳";
    const customer = (s.customers as any)?.name ?? "Ocasional";
    const wh = (s.warehouses as any)?.name ?? "";
    const time = new Date(s.created_at).toLocaleTimeString("es-CO", {
      hour: "2-digit",
      minute: "2-digit",
    });

    lines.push(
      `${statusEmoji} ${Number(s.total).toLocaleString("es-CO")} — ${customer} ${wh ? `\\(${wh}\\)` : ""} _${time}_`,
    );
  }

  return ctx.reply(lines.join("\n"), { parse_mode: "MarkdownV2" });
}

// ──────────────────────────────────────────────────────────────────────────────
// /agregar <sku> <cantidad> — add stock (admin only)
// ──────────────────────────────────────────────────────────────────────────────

export async function agregarCommand(ctx: Context) {
  const userId = (ctx as any).stockproUserId as string;
  if (!userId) return;

  const admin = await isAdmin(userId);
  if (!admin) {
    return ctx.reply("🚫 Este comando es solo para administradores.");
  }

  const text = ctx.message?.text ?? "";
  const parts = text.split(/\s+/);

  if (parts.length < 3) {
    return ctx.reply(
      "⚠️ Uso: `/agregar <sku> <cantidad>`\nEjemplo: `/agregar PRD001 10`",
      { parse_mode: "Markdown" },
    );
  }

  const sku = parts[1].toUpperCase();
  const cantidad = parseInt(parts[2], 10);

  if (isNaN(cantidad) || cantidad <= 0) {
    return ctx.reply("⚠️ La cantidad debe ser un número positivo.");
  }

  const supabase = createAdminClient();

  const { data: product } = await supabase
    .from("products")
    .select("id, name")
    .eq("sku", sku)
    .single();

  if (!product) {
    return ctx.reply(`❌ Producto con SKU \`${sku}\` no encontrado.`, {
      parse_mode: "Markdown",
    });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("warehouse_id")
    .eq("id", userId)
    .single();

  if (!profile?.warehouse_id) {
    return ctx.reply(
      "❌ No tenés una bodega asignada. Contactá al administrador.",
    );
  }

  const { data: existingInv } = await supabase
    .from("inventory")
    .select("id, quantity")
    .eq("product_id", product.id)
    .eq("warehouse_id", profile.warehouse_id)
    .single();

  if (existingInv) {
    const newQty = existingInv.quantity + cantidad;
    const { error: updateErr } = await supabase
      .from("inventory")
      .update({ quantity: newQty })
      .eq("id", existingInv.id);

    if (updateErr) {
      console.error("Update inventory error:", updateErr);
      return ctx.reply("❌ Error al actualizar el inventario.");
    }

    return ctx.reply(
      `✅ *Stock actualizado*\n\n📦 *${product.name}* \\(${sku}\\)\n➕ Agregados: ${cantidad} uds\n📊 Total: ${newQty} uds`,
      { parse_mode: "MarkdownV2" },
    );
  }

  const { error: insertErr } = await supabase.from("inventory").insert({
    product_id: product.id,
    warehouse_id: profile.warehouse_id,
    quantity: cantidad,
    min_stock: 5,
  });

  if (insertErr) {
    console.error("Insert inventory error:", insertErr);
    return ctx.reply("❌ Error al crear el registro de inventario.");
  }

  return ctx.reply(
    `✅ *Stock creado*\n\n📦 *${product.name}* \\(${sku}\\)\n📊 Total: ${cantidad} uds`,
    { parse_mode: "MarkdownV2" },
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// /reporte — link to web dashboard
// ──────────────────────────────────────────────────────────────────────────────

export async function reporteCommand(ctx: Context) {
  const appUrl =
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  return ctx.reply(
    "📊 *StockPro Dashboard*\n\n" +
      `Accedé al panel web: [Ir al Dashboard](${appUrl}/dashboard)\n\n` +
      "Secciones disponibles:\n" +
      "• 📦 Inventario\n" +
      "• 💰 Ventas\n" +
      "• 👥 Clientes\n" +
      "• 🔄 Transferencias",
    { parse_mode: "Markdown", link_preview_options: { is_disabled: true } },
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// /traslados — pending incoming transfers for the linked user's warehouse
// ──────────────────────────────────────────────────────────────────────────────

export async function trasladosCommand(ctx: Context) {
  const userId = (ctx as any).stockproUserId as string;
  if (!userId) return;

  const supabase = createAdminClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("warehouse_id, role")
    .eq("id", userId)
    .single();

  if (!profile?.warehouse_id) {
    return ctx.reply("❌ No tenés una bodega asignada.");
  }

  // For satellite users: show incoming transfers to their warehouse
  // For admin/main users: show all active transfers
  let query = supabase
    .from("inventory_transfers")
    .select(
      "id, quantity, status, created_at, products(name, sku), from_wh:warehouses!inventory_transfers_from_warehouse_id_fkey(name), to_wh:warehouses!inventory_transfers_to_warehouse_id_fkey(name)",
    )
    .in("status", ["pending", "in_transit"])
    .order("created_at", { ascending: false })
    .limit(10);

  // Satellite users only see transfers TO their warehouse
  if (profile.role !== "admin") {
    // Check if user is in main warehouse
    const { data: wh } = await supabase
      .from("warehouses")
      .select("type")
      .eq("id", profile.warehouse_id)
      .single();

    if (wh?.type !== "main") {
      query = query.eq("to_warehouse_id", profile.warehouse_id);
    }
  }

  const { data: transfers, error } = await query;

  if (error) {
    console.error("Transfers query error:", error);
    return ctx.reply("❌ Error al consultar traslados.");
  }

  if (!transfers || transfers.length === 0) {
    return ctx.reply(
      "🔄 *Traslados Pendientes*\n\nNo hay traslados pendientes o en tránsito para tu bodega. ✅",
      { parse_mode: "Markdown" },
    );
  }

  const statusMap: Record<string, string> = {
    pending: "⏳ Pendiente",
    in_transit: "🚚 En tránsito",
  };

  const lines: string[] = ["🔄 *Traslados Activos*\n"];

  for (const t of transfers) {
    const p = t.products as any;
    const from = (t.from_wh as any)?.name ?? "—";
    const to = (t.to_wh as any)?.name ?? "—";
    const status = statusMap[t.status] ?? t.status;
    const date = new Date(t.created_at).toLocaleDateString("es-CO", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

    lines.push(
      `📦 *${p?.name ?? "—"}* \\(${p?.sku ?? "—"}\\) — ${t.quantity} uds`,
      `   ${from} → ${to}  |  ${status}`,
      `   _${date}_`,
      "",
    );
  }

  return ctx.reply(lines.join("\n"), { parse_mode: "MarkdownV2" });
}

// ──────────────────────────────────────────────────────────────────────────────
// /alertas — toggle proactive alert subscriptions
// ──────────────────────────────────────────────────────────────────────────────

export async function alertasCommand(ctx: Context) {
  if (!ctx.from) return;

  const supabase = createAdminClient();
  const { data: tu } = await supabase
    .from("telegram_users")
    .select("subscribed_alerts")
    .eq("telegram_id", ctx.from.id)
    .single();

  if (!tu) {
    return ctx.reply("Primero vinculá tu cuenta con /vincular");
  }

  const newValue = !tu.subscribed_alerts;
  await supabase
    .from("telegram_users")
    .update({ subscribed_alerts: newValue })
    .eq("telegram_id", ctx.from.id);

  return ctx.reply(
    newValue
      ? "🔔 *Alertas activadas.* Recibirás notificaciones de stock bajo y créditos próximos a vencer."
      : "🔕 *Alertas desactivadas.* No recibirás notificaciones automáticas.",
    { parse_mode: "Markdown" },
  );
}
