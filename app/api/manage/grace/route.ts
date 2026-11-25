import { identity } from '../../../access';
import { ApiError, json, failure, body, text, throttle } from '../../../http';
import { restaurantAccess } from '../../../staff';
import { releaseBooking, coffeeBonus } from '../../../grace';
import { lateBookings, NO_SHOW_MIN } from '../../../no-show';
export const dynamic = 'force-dynamic';

/*
 * Late guests (app/no-show.ts, app/grace.ts) — the restaurant's owner, manager, hostess and waiter.
 *  GET  ?restaurantId=…                       today's confirmed bookings 20+ minutes late (no QR check-in)
 *  POST { action: 'release', bookingId, force? }   "Kelmadi — Stolni bo‘shatish"
 *  POST { action: 'coffee', bookingId }            the hostess's coffee bonus
 */
export async function GET(request: Request) {
  try {
    const restaurantId = text(new URL(request.url).searchParams.get('restaurantId'));
    await restaurantAccess(restaurantId, await identity(), 'waiter');
    return json({ minutes: NO_SHOW_MIN, late: await lateBookings(restaurantId) });
  } catch (e) {
    return failure(e);
  }
}

export async function POST(request: Request) {
  try {
    const b = await body(request),
      u = await identity();
    const restaurantId = text(b.restaurantId),
      bookingId = text(b.bookingId);
    await restaurantAccess(restaurantId, u, b.action === 'coffee' ? 'hostess' : 'waiter');
    await throttle('grace:' + u!.userId, 60);
    if (b.action === 'release') return json(await releaseBooking(restaurantId, bookingId, b.force === true));
    if (b.action === 'coffee') return json(await coffeeBonus(restaurantId, bookingId, u!.userId));
    throw new ApiError(400, 'Noma’lum amal.');
  } catch (e) {
    return failure(e);
  }
}
