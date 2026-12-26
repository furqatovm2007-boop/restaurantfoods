import { env } from 'cloudflare:workers';
import { identity } from '../../../access';
import { ApiError, json, failure, body, throttle } from '../../../http';
import { adminId, audit } from '../../../account-admin';
import { demoShown, setDemoShown } from '../../../mvp';
import { resetPreview, resetPlatform } from '../../../platform-reset';
export const dynamic = 'force-dynamic';

/*
 * Admin -> Sozlamalar: the public DEMO restaurant on / off, and "Tozalash" (app/platform-reset.ts).
 *   GET                          { demo, main, preview? } — the counts only for the main administrator
 *   POST { action:'demo', on }   shows or hides the DEMO restaurant for everyone (nothing is deleted)
 *   POST { action:'reset', confirm, users, restaurants }
 */
async function admin() {
  const u = await identity();
  if (u?.role !== 'admin') throw new ApiError(403, 'Ruxsat yo‘q.');
  return u;
}
export async function GET() {
  try {
    const u = await admin(),
      main = u.userId === adminId;
    return json({ demo: await demoShown(env.DB!), main, ...(main ? { preview: await resetPreview() } : {}) });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(request: Request) {
  try {
    const b = await body(request),
      u = await admin();
    await throttle('admin-platform:' + u.userId, 20);
    if (b.action === 'demo') {
      if (typeof b.on !== 'boolean') throw new ApiError(400, 'Holat noto‘g‘ri.');
      await setDemoShown(b.on, u.userId);
      await audit(u.userId, 'platform', 'demo-visibility', { on: b.on }).run();
      return json({ ok: true, demo: b.on });
    }
    if (b.action === 'reset') return json(await resetPlatform(u.userId, b.confirm, { users: b.users, restaurants: b.restaurants }));
    throw new ApiError(400, 'Noma’lum amal.');
  } catch (e) {
    return failure(e);
  }
}
