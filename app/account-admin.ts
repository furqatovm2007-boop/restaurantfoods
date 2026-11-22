import { env } from 'cloudflare:workers';
import { ApiError } from './http';
export const adminId='sb:4fcd0d25-6ec1-4e10-a15f-8005d683edfe';
export function audit(actor:string,target:string,action:string,details:unknown){return env.DB!.prepare('INSERT INTO admin_audit (id,actor_id,target_id,action,details,created_at) VALUES (?,?,?,?,?,?)').bind(crypto.randomUUID(),actor,target,action,JSON.stringify(details),new Date().toISOString())}
export async function hashInvite(token:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),v=>v.toString(16).padStart(2,'0')).join('')}
export async function editableAccount(id:string){const a=await env.DB!.prepare('SELECT * FROM accounts WHERE id=?').bind(id).first<any>();if(!a)throw new ApiError(404,'Akkaunt topilmadi.');if(id===adminId||a.role==='admin')throw new ApiError(403,'Administrator huquqlarini bu yerda o‘zgartirib bo‘lmaydi.');return a}
export async function assignRole(actor:string,id:string,role:string,request=false){const a=await editableAccount(id);if(!['customer','restaurant_owner','courier','florist'].includes(role))throw new ApiError(400,'Profil turi noto‘g‘ri.');if(role!=='restaurant_owner'&&await env.DB!.prepare('SELECT id FROM restaurants WHERE owner_id=? AND status<>\'deleted\' LIMIT 1').bind(id).first())throw new ApiError(409,'Avval restoranlarni boshqa egaga biriktiring.');if(role!=='courier'&&await env.DB!.prepare("SELECT id FROM orders WHERE courier_id=? AND status='confirmed' LIMIT 1").bind(id).first())throw new ApiError(409,'Avval faol yetkazib berishni yakunlang.');const ops=[env.DB!.prepare('UPDATE accounts SET role=?,role_selected=1,courier_approved=? WHERE id=?').bind(role,role==='courier'?1:0,id),audit(actor,id,'role-change',{from:a.role,to:role})];if(request)ops.push(env.DB!.prepare("UPDATE access_requests SET status='approved' WHERE user_id=?").bind(id));await env.DB!.batch(ops);}

/*
 * Administrator rights (super admin): only the main administrator (adminId) may give them or take them back,
 * and only after typing "ADMIN" to confirm. Not for guest records, suspended accounts, restaurant owners
 * with restaurants (they would stay owners) or a courier on an active delivery; the main administrator can
 * never be changed. Taking the rights back makes the account a client and signs out its sessions.
 * Both are written to admin_audit.
 */
export const ADMIN_CONFIRM='ADMIN';
export async function setAdmin(actor:string,id:string,on:boolean,confirm:unknown){
 if(actor!==adminId)throw new ApiError(403,'Administrator huquqini faqat asosiy administrator bera oladi.');
 if(confirm!==ADMIN_CONFIRM)throw new ApiError(400,'Tasdiqlash uchun ADMIN deb yozing.');
 if(id===adminId)throw new ApiError(403,'Asosiy administratorni o‘zgartirib bo‘lmaydi.');
 const a=await env.DB!.prepare('SELECT id,role,status FROM accounts WHERE id=?').bind(id).first<any>();if(!a)throw new ApiError(404,'Akkaunt topilmadi.');
 if(on){
  if(a.role==='admin')return;
  if(id.startsWith('guest:'))throw new ApiError(400,'Mehmon yozuviga administrator huquqi berilmaydi.');
  if(a.status!=='active')throw new ApiError(409,'Avval akkauntni blokdan chiqaring.');
  if(await env.DB!.prepare("SELECT id FROM restaurants WHERE owner_id=? AND status<>'deleted' LIMIT 1").bind(id).first())throw new ApiError(409,'Avval restoranlarni boshqa egaga biriktiring.');
  if(await env.DB!.prepare("SELECT id FROM orders WHERE courier_id=? AND status='confirmed' LIMIT 1").bind(id).first())throw new ApiError(409,'Avval faol yetkazib berishni yakunlang.');
  await env.DB!.batch([env.DB!.prepare("UPDATE accounts SET role='admin',role_selected=1,courier_approved=0 WHERE id=?").bind(id),env.DB!.prepare('DELETE FROM app_settings WHERE key=?').bind('courier_online:'+id),audit(actor,id,'admin-granted',{from:a.role})]);
  return;
 }
 if(a.role!=='admin')return;
 await env.DB!.batch([env.DB!.prepare("UPDATE accounts SET role='customer',role_selected=1 WHERE id=?").bind(id),env.DB!.prepare('INSERT INTO account_session_cutoffs (user_id,revoked_before) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET revoked_before=MAX(revoked_before,excluded.revoked_before)').bind(id.replace(/^sb:/,''),Math.floor(Date.now()/1000)),audit(actor,id,'admin-revoked',{})]);
}
