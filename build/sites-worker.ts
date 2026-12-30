import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";
import { runCallAi } from "../app/call-ai";
import { runBirthdays } from "../app/birthday";
import { securityTxt } from "../app/security-txt";
import { recordServerError, runHealthCheck } from "../app/health";
import { runBotSync } from "../app/telegram-menu";
import { runHourPing } from "../app/hour-ping";
import { runReviewPing } from "../app/review-ping";
import { runDailyReports, REPORT_CRON } from "../app/daily-report";
import { expireUnpaid } from "../app/payment-window";
import { syncAllStock } from "../app/dish-stock";
import { cleanupOldReceipts } from "../app/media-store";
import { ensureDemoAmanda } from "../app/mvp";
import { advanceOffers } from "../app/courier-dispatch";
import { runWithContext } from "../lib/after-response";
import { csrfDenied, csrfOk } from "../app/csrf";

export default {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    const path = new URL(request.url).pathname;
    if ((path === "/.well-known/security.txt" || path === "/security.txt") && (request.method === "GET" || request.method === "HEAD")) return securityTxt();
    // Every write needs the page's CSRF token (app/csrf.ts), whatever route it goes to.
    if (!csrfOk(request)) return csrfDenied();
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    // ctx is kept for the request (lib/after-response.ts): the courier offer's 10-second timer runs after the answer.
    const response = await runWithContext(ctx, () => runWithConnectorBinding(binding, () => handler.fetch(request, env, ctx)));
    // Courier offers whose 10 seconds ran out move on to the next courier (checked at most every 5 s per isolate).
    if (path.startsWith("/api/")) ctx.waitUntil(runWithContext(ctx, () => advanceOffers()).catch(() => {}));
    // Health watch: 5xx API responses are counted after the response (see app/health.ts).
    if (response.status >= 500 && path.startsWith("/api/")) ctx.waitUntil(recordServerError().catch(() => {}));
    // Live data is never cached: an /api/* answer without its own Cache-Control (webhooks, plain-text errors)
    // gets no-store; content-addressed media (/api/media) keeps its own immutable header.
    if (path.startsWith("/api/") && !response.headers.has("Cache-Control")) {
      const out = new Response(response.body, response);
      out.headers.set("Cache-Control", "private, no-store");
      return out;
    }
    return response;
  },
  // Cron trigger (vite.config.ts): Call AI confirmation calls 2 hours before bookings, the daily
  // birthday promos (10:00 Tashkent) and the health watch.
  scheduled(controller: ScheduledController, _env: Cloudflare.Env, ctx: ExecutionContext) {
    // 23:30 Tashkent ("30 18 * * *"): only the owners' daily report; every other job runs on the 5-minute cron.
    if (controller?.cron === REPORT_CRON) {
      ctx.waitUntil(runDailyReports().catch(() => console.error(JSON.stringify({ event: "daily_report_failed" }))));
      // P2P receipt screenshots older than 60 days: deleted from R2 / Supabase Storage (app/media-store.ts).
      ctx.waitUntil(cleanupOldReceipts().catch(() => console.error(JSON.stringify({ event: "receipt_cleanup_failed" }))));
      return;
    }
    ctx.waitUntil(runCallAi().catch(() => console.error(JSON.stringify({ event: "call_ai_failed" }))));
    // 1 hour before every booking: "Kelasizmi?" in the guest's Telegram, the answer to the restaurant.
    // Unpaid bookings past their payment deadline (card transfer and Click / Payme): cancelled, table freed, guest told.
    ctx.waitUntil(expireUnpaid().catch(() => console.error(JSON.stringify({ event: "payment_expiry_failed" }))));
    // Dish portions of cancelled / expired orders go back on sale (app/dish-stock.ts).
    ctx.waitUntil(syncAllStock().catch(() => console.error(JSON.stringify({ event: "stock_sync_failed" }))));
    ctx.waitUntil(runHourPing().catch(() => console.error(JSON.stringify({ event: "hour_ping_failed" }))));
    // 2 hours after the QR check-in: "Tashrifingiz qanday o'tdi?" with 1–5 stars in the guest's Telegram.
    ctx.waitUntil(runReviewPing().catch(() => console.error(JSON.stringify({ event: "review_ping_failed" }))));
    ctx.waitUntil(runBirthdays().catch(() => console.error(JSON.stringify({ event: "birthday_failed" }))));
    // Health watch: Telegram webhook and API error bursts → a Telegram message to the administrator.
    ctx.waitUntil(runHealthCheck().catch(() => console.error(JSON.stringify({ event: "health_check_failed" }))));
    // Bot menu: commands + menu button once per release, and the one-time announcement with the new keyboard.
    ctx.waitUntil(runBotSync().catch(() => console.error(JSON.stringify({ event: "bot_sync_failed" }))));
    // SIMPLE_MVP_MODE: the featured demo restaurant (app/mvp.ts), created once.
    // Courier offers: expired ones move on, orders still without a courier are offered again.
    ctx.waitUntil(runWithContext(ctx, () => advanceOffers(true)).catch(() => console.error(JSON.stringify({ event: "dispatch_sweep_failed" }))));
    ctx.waitUntil(ensureDemoAmanda().catch(() => console.error(JSON.stringify({ event: "demo_seed_failed" }))));
  },
};
