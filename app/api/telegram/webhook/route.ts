import { NextResponse } from "next/server";
import { createBot } from "@/bot";

let botInstance: ReturnType<typeof createBot> | null = null;

function getBot() {
  if (!botInstance) {
    botInstance = createBot();
  }
  return botInstance;
}

/**
 * POST /api/telegram/webhook
 *
 * Receives incoming updates from Telegram Bot API.
 * The middleware skips /api/* routes, so this bypasses Supabase auth.
 */
export async function POST(request: Request) {
  try {
    const bot = getBot();
    const body = await request.json();
    await bot.handleUpdate(body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Telegram webhook error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

/**
 * GET /api/telegram/webhook
 *
 * Health check / info endpoint.
 */
export async function GET() {
  return NextResponse.json({
    service: "StockPro Telegram Bot",
    status: "active",
    endpoints: {
      webhook: "POST /api/telegram/webhook",
      health: "GET /api/telegram/webhook",
    },
  });
}
