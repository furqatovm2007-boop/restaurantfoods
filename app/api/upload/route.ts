/** POST /api/upload — the same image upload as POST /api/media (R2 first, Supabase Storage fallback). */
export { POST } from '../media/route';
export const dynamic = 'force-dynamic';
