import { paymeRpc } from '../../../../payme-rpc';
export const dynamic = 'force-dynamic';

/** A restaurant's own Payme cash register: its key, its payments only (Merchant API, app/payme-rpc.ts). */
export async function POST(request: Request, ctx: { params: Promise<{ restaurantId: string }> }) {
  // An empty scope would mean the site's register: never from this address.
  return paymeRpc(request, (await ctx.params).restaurantId || '-');
}
