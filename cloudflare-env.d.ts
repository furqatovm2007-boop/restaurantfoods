declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    /** Server-side only: table occupancy vision (gpt-4o-mini). */
    OPENAI_API_KEY?: string;
    OPENAI_VISION_MODEL?: string;
    GEMINI_API_KEY?: string;
    GEMINI_MODEL?: string;
    OPENAI_CHAT_MODEL?: string;
    /** Telegram booking notifications. */
    TELEGRAM_BOT_TOKEN?: string;
    TELEGRAM_WEBHOOK_SECRET?: string;
    TELEGRAM_BOT_USERNAME?: string;
    SITE_URL?: string;
    ADMIN_TELEGRAM_CHAT_ID?: string;
    /** SIMPLE_MVP_MODE prepayment to one central card (app/p2p.ts); defaults in app/mvp.ts. */
    CENTRAL_PAYMENT_CARD?: string;
    CARD_PAYMENTS?: string;
    CENTRAL_PAYMENT_HOLDER?: string;
    SUPER_ADMIN_TG_ID?: string;
    VAPI_API_KEY?: string;
    VAPI_ASSISTANT_ID?: string;
    VAPI_PHONE_NUMBER_ID?: string;
    VAPI_WEBHOOK_SECRET?: string;
    CALL_AI_WEBHOOK_URL?: string;
    CALL_AI_WEBHOOK_SECRET?: string;
    /** Click SHOP-API deposits. */
    CLICK_SERVICE_ID?: string;
    CLICK_MERCHANT_ID?: string;
    CLICK_SECRET_KEY?: string;
    /** Payme Merchant API deposits. */
    PAYME_MERCHANT_ID?: string;
    PAYME_KEY?: string;
    PAYME_SUBSCRIBE?: string;
    PAYME_TEST?: string;
    /** Eskiz.uz SMS for booking phone OTP; BOOKING_PHONE_OTP='true' makes it mandatory. */
    ESKIZ_EMAIL?: string;
    ESKIZ_PASSWORD?: string;
    ESKIZ_SECRET_KEY?: string;
    ESKIZ_FROM?: string;
    BOOKING_PHONE_OTP?: string;
    /** Shared with the Supabase Edge Function so only this Worker may call it. */
    RF_PROXY_SECRET?: string;
    /** Workers AI (reserve engine when OpenAI is unavailable). */
    AI?: { run(model: string, input: unknown): Promise<unknown> };
  }
}
