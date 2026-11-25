/*
 * 💤 The customer AI assistant / concierge (chat and voice) is switched off for the launch, to keep the AI bill at
 * zero. Nothing is deleted: set CLIENT_AI_ENABLED = true here AND window.ENABLE_CLIENT_AI = true in
 * public/mvp-mode.js (tests/client-ai-off.test.cjs keeps the two equal) and everything comes back as it was.
 *
 * While it is false, every customer AI endpoint — POST /api/ai, /api/ai/stream, /api/ai-voice and /api/ai/tts —
 * answers 503 { disabled: true } as its very first step: before reading the body, before sign-in, quotas, the
 * catalogue, Supabase, OpenAI or Workers AI, so no request from outside can spend a single token.
 * Not affected: the owner / admin tools (AI menu photo importer /api/manage/menu-import, Admin AI, admin voice
 * /api/manage/voice, Smart Vision) and Call AI.
 */
export const CLIENT_AI_ENABLED = false;
export const CLIENT_AI_OFF_MESSAGE = 'AI yordamchi vaqtincha o‘chirilgan';

/** A ready 503 when the customer AI is off; null when it is on. Call it first in the route. */
export function clientAiDisabled(): Response | null {
  if (CLIENT_AI_ENABLED) return null;
  return new Response(JSON.stringify({ disabled: true, error: 'CLIENT_AI_DISABLED', message: CLIENT_AI_OFF_MESSAGE }), {
    status: 503,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '86400', 'x-content-type-options': 'nosniff' },
  });
}
