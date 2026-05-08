/**
 * Script to configure the Telegram Bot webhook.
 *
 * Usage:
 *   npx tsx bot/set-webhook.ts
 *
 * Environment variables required:
 *   TELEGRAM_BOT_TOKEN    — your bot token from @BotFather
 *   NEXT_PUBLIC_SITE_URL  — the public URL where the app is deployed
 *                           (e.g., https://stockpro.vercel.app)
 */

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL;

if (!TOKEN) {
  console.error("❌ Missing TELEGRAM_BOT_TOKEN environment variable");
  process.exit(1);
}

if (!BASE_URL) {
  console.error("❌ Missing NEXT_PUBLIC_SITE_URL environment variable");
  console.error("   Set it to your deployed URL (e.g., https://stockpro.vercel.app)");
  process.exit(1);
}

const WEBHOOK_URL = `${BASE_URL}/api/telegram/webhook`;

async function main() {
  const method = process.argv.includes("--delete") ? "deleteWebhook" : "setWebhook";

  const url = `https://api.telegram.org/bot${TOKEN}/${method}`;

  const body: Record<string, unknown> = {};
  if (method === "setWebhook") {
    body.url = WEBHOOK_URL;
    body.allowed_updates = ["message"];
    body.drop_pending_updates = true;
  } else {
    body.drop_pending_updates = true;
  }

  console.log(`🔧 ${method === "setWebhook" ? "Setting" : "Deleting"} webhook...`);
  console.log(`   URL: ${method === "setWebhook" ? WEBHOOK_URL : "(none)"}`);

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await res.json();

  if (data.ok) {
    console.log(`✅ ${method === "setWebhook" ? "Webhook configured" : "Webhook deleted"} successfully!`);
    console.log(JSON.stringify(data, null, 2));
  } else {
    console.error(`❌ Failed to ${method === "setWebhook" ? "set" : "delete"} webhook:`);
    console.error(JSON.stringify(data, null, 2));
  }
}

main().catch(console.error);
