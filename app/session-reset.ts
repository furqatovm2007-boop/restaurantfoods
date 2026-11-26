import { env } from 'cloudflare:workers';
import { cookies } from 'next/headers';

/*
 * 🔄 Stale sessions after the pre-launch reset (scripts/reset_to_production.sql) or a deleted account.
 * Sign-in lives in HttpOnly cookies only (never localStorage): '__Host-rf-tg' (Telegram / Mini App session →
 * telegram_sessions) and '__Host-rf-access' / '__Host-rf-refresh' (Supabase → persistent_sessions).
 * When identity() finds nobody but the browser still sends one of them, this checks the database:
 *  - a Telegram cookie whose session row (or its account) is gone;
 *  - a refresh cookie whose persistent session row is gone (the reset deletes every non-admin session).
 * Then /api/me clears the cookies and answers 401 { code: 'SESSION_RESET' }; the page wipes its stored user data
 * and goes to a fresh Telegram sign-in (ui/restaurant.js sessionReset). A normally expired access token whose
 * refresh session still exists is NOT stale: the page renews it as before.
 */
export const SESSION_RESET = 'SESSION_RESET';
const COOKIES = ['__Host-rf-tg', '__Host-rf-access', '__Host-rf-refresh'];
const sha256 = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), (v) => v.toString(16).padStart(2, '0')).join('');

export async function staleSession(): Promise<boolean> {
  const jar = await cookies();
  const tg = jar.get('__Host-rf-tg')?.value,
    refresh = jar.get('__Host-rf-refresh')?.value;
  if (tg && tg.length >= 32) {
    const row = await env.DB!.prepare('SELECT 1 FROM telegram_sessions s JOIN accounts a ON a.id=s.user_id WHERE s.token_hash=?').bind(await sha256(tg)).first();
    if (!row) return true;
  }
  if (refresh) {
    const row = await env.DB!.prepare('SELECT 1 FROM persistent_sessions WHERE token_hash=?').bind(await sha256(refresh)).first();
    if (!row) return true;
  }
  return false;
}
/** Removes every sign-in cookie (same attributes as when they were set: __Host-, Secure, path /). */
export async function clearSessionCookies() {
  const jar = await cookies();
  for (const name of COOKIES) jar.set(name, '', { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 0 });
}
