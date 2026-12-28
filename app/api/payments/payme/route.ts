import { paymeRpc } from '../../../payme-rpc';
export const dynamic = 'force-dynamic';

/** The site's own Payme cash register (Merchant API, app/payme-rpc.ts). */
export const POST = (request: Request) => paymeRpc(request);
