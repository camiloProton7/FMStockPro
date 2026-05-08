import { Bot } from "grammy";
import {
  requireLink,
  startCommand,
  vincularCommand,
  inventarioCommand,
  ventasCommand,
  creditosCommand,
  novedadesCommand,
  agregarCommand,
  reporteCommand,
  trasladosCommand,
  alertasCommand,
} from "./commands";

/**
 * Creates and configures the StockPro Telegram bot.
 * Uses webhook mode — call setWebhook() separately to configure.
 */
export function createBot(): Bot {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    throw new Error("Missing TELEGRAM_BOT_TOKEN environment variable");
  }

  const bot = new Bot(token);

  // ── Public commands (no auth required) ──
  bot.command("start", startCommand);
  bot.command("vincular", vincularCommand);

  // ── Protected commands with requireLink middleware ──
  bot.command("inventario", requireLink, inventarioCommand);
  bot.command("ventas", requireLink, ventasCommand);
  bot.command("creditos", requireLink, creditosCommand);
  bot.command("novedades", requireLink, novedadesCommand);
  bot.command("agregar", requireLink, agregarCommand);
  bot.command("reporte", requireLink, reporteCommand);
  bot.command("traslados", requireLink, trasladosCommand);
  bot.command("alertas", requireLink, alertasCommand);

  // ── Fallback for unknown commands ──
  bot.on("message:text", async (ctx) => {
    const text = ctx.message.text;
    if (text.startsWith("/")) {
      return ctx.reply(
        "❓ Comando no reconocido.\n\nUsá /start para ver los comandos disponibles.",
      );
    }
    // Ignore non-command messages
  });

  return bot;
}
