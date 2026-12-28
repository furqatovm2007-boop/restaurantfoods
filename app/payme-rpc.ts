import { env } from 'cloudflare:workers';
import { sameSecret } from './http';
import { markPaymeVerified,paymeAccount } from './restaurant-pay';
import { active,payable,depositById,depositByPayme,markPaid,cancelDeposit,paymentTable,type DepositRow } from './deposits';

/*
 * Payme Merchant API (JSON-RPC 2.0). Payme authenticates with Basic "Paycom:<key>".
 * Amounts are in tiyin; account.deposit_id is our deposit id. Errors are returned with HTTP 200.
 * /api/payments/payme is the site's cash register (PAYME_KEY); /api/payments/payme/<restaurantId> is that restaurant's own
 * (app/restaurant-pay.ts): its key opens only its own payments. `scope` is that restaurant, '' for the site's register.
 */
const TIMEOUT=12*3600000;
const MESSAGES:Record<number,string>={[-32504]:'Ruxsat yo‘q',[-32600]:'Noto‘g‘ri so‘rov',[-32601]:'Metod topilmadi',[-31001]:'Noto‘g‘ri summa',[-31003]:'Tranzaksiya topilmadi',[-31008]:'Amalni bajarib bo‘lmaydi',[-31050]:'Depozit topilmadi',[-31051]:'Depozit to‘lovga yaroqsiz',[-31099]:'Depozit band'};
class RpcError extends Error{constructor(public code:number,public data?:string){super(String(code))}}
const fail=(code:number,data?:string):never=>{throw new RpcError(code,data)};

async function authorized(request:Request,scope:string){const key=scope?(await paymeAccount(scope))?.secret:env.PAYME_KEY?.trim();if(!key)return false;const header=request.headers.get('authorization')||'';const m=/^Basic\s+(.+)$/i.exec(header);if(!m)return false;let given='';try{given=atob(m[1])}catch{return false}return sameSecret(given,'Paycom:'+key)}

const state=(d:DepositRow)=>({create_time:d.payme_create_time??0,perform_time:d.payme_perform_time??0,cancel_time:d.payme_cancel_time??0,transaction:d.id,state:d.payme_state,reason:d.payme_reason??null});

const mine=(d:DepositRow|null,scope:string)=>d&&(!scope||d.restaurant_id===scope)?d:null;
const byTransaction=async(p:any,scope:string)=>typeof p?.id==='string'?mine(await depositByPayme(p.id),scope):null;
async function account(p:any,scope:string){const id=p?.account?.deposit_id;if(typeof id!=='string')fail(-31050,'deposit_id');const d=mine(await depositById(id),scope);if(!d)fail(-31050,'deposit_id');if(!Number.isSafeInteger(p.amount)||p.amount!==d!.amount*100)fail(-31001);if(!payable(d))fail(-31051,'deposit_id');return d!}

async function cancel(d:DepositRow,reason:unknown){
  const code=Number.isInteger(reason)?Number(reason):null,now=Date.now();
  if(d.payme_state===1){await env.DB!.prepare('UPDATE '+paymentTable(d.id)+' SET payme_state=-1,payme_cancel_time=?,payme_reason=? WHERE id=? AND payme_state=1').bind(now,code,d.id).run();await cancelDeposit(d.id)}
  else if(d.payme_state===2){await env.DB!.prepare('UPDATE '+paymentTable(d.id)+' SET payme_state=-2,payme_cancel_time=?,payme_reason=? WHERE id=? AND payme_state=2').bind(now,code,d.id).run();await cancelDeposit(d.id,true)}
  return (await depositById(d.id))!;
}

const methods:Record<string,(p:any,scope:string)=>Promise<unknown>>={
  async CheckPerformTransaction(p,scope){await account(p,scope);return {allow:true}},
  async CreateTransaction(p,scope){
    if(typeof p?.id!=='string')fail(-32600);
    const existing=await depositByPayme(p.id);
    if(existing&&!mine(existing,scope))fail(-31099,'deposit_id');
    if(existing){if(existing.payme_state!==1)fail(-31008);if(Date.now()-existing.payme_create_time!>TIMEOUT){await cancel(existing,4);fail(-31008)}return {create_time:existing.payme_create_time,transaction:existing.id,state:1}}
    const d=await account(p,scope);
    if(d.payme_transaction)fail(-31099,'deposit_id');
    const now=Date.now();
    const saved=await env.DB!.prepare('UPDATE '+paymentTable(d.id)+' SET payme_transaction=?,payme_state=1,payme_create_time=? WHERE id=? AND payme_transaction IS NULL').bind(p.id,now,d.id).run();
    if(!saved.meta.changes)fail(-31099,'deposit_id');
    return {create_time:now,transaction:d.id,state:1};
  },
  async PerformTransaction(p,scope){
    const d=await byTransaction(p,scope);if(!d)fail(-31003);
    if(d!.payme_state===2)return {transaction:d!.id,perform_time:d!.payme_perform_time,state:2};
    if(d!.payme_state!==1)fail(-31008);
    if(Date.now()-d!.payme_create_time!>TIMEOUT||!active(d)){await cancel(d!,4);fail(-31008)}
    // Mark the deposit paid first: if Click already paid it, Payme must not take the money too.
    if(!(await markPaid(d!.id,'payme'))){await cancel(d!,4);fail(-31008)}
    const now=Date.now();
    await env.DB!.prepare('UPDATE '+paymentTable(d!.id)+' SET payme_state=2,payme_perform_time=? WHERE id=? AND payme_state=1').bind(now,d!.id).run();
    if(scope)await markPaymeVerified(scope).catch(()=>null);
    return {transaction:d!.id,perform_time:now,state:2};
  },
  async CancelTransaction(p,scope){const d=await byTransaction(p,scope);if(!d)fail(-31003);const c=await cancel(d!,p.reason);return {transaction:c.id,cancel_time:c.payme_cancel_time,state:c.payme_state}},
  async CheckTransaction(p,scope){const d=await byTransaction(p,scope);if(!d)fail(-31003);return state(d!)},
  async GetStatement(p,scope){
    if(!Number.isSafeInteger(p?.from)||!Number.isSafeInteger(p?.to))fail(-32600);
    // A restaurant's register lists its own payments, the site's register the rest.
    const only=(t:string)=>scope?` AND ${t}restaurant_id=?3`:` AND ?3='' AND NOT EXISTS (SELECT 1 FROM app_settings k WHERE k.key='paymekeys:'||${t}restaurant_id)`;
    const rows=await env.DB!.prepare('SELECT d.*,b.status AS booking_status FROM deposits d JOIN bookings b ON b.id=d.booking_id WHERE d.payme_transaction IS NOT NULL AND d.payme_create_time BETWEEN ?1 AND ?2'+only('d.')+' ORDER BY d.payme_create_time LIMIT 1000').bind(p.from,p.to,scope).all<DepositRow>();
    // POS cash-desk sales paid through Payme are part of the same statement.
    const pos=(await env.DB!.prepare('SELECT id,total,status,payme_transaction,payme_state,payme_create_time,payme_perform_time,payme_cancel_time,payme_reason,created_at FROM pos_sales WHERE payme_transaction IS NOT NULL AND payme_create_time BETWEEN ?1 AND ?2'+only('pos_sales.')+' ORDER BY payme_create_time LIMIT 1000').bind(p.from,p.to,scope).all<any>()).results.map((s:any)=>({...s,amount:s.total}));
    return {transactions:[...rows.results,...pos].map((d:any)=>({id:d.payme_transaction,time:d.payme_create_time,amount:d.amount*100,account:{deposit_id:d.id},...state(d)}))};
  },
};

export async function paymeRpc(request:Request,scope=''){
  let id:unknown=null;
  const error=(code:number,data?:string)=>Response.json({jsonrpc:'2.0',id,error:{code,message:{uz:MESSAGES[code]??'Xato',ru:MESSAGES[code]??'Ошибка',en:MESSAGES[code]??'Error'},...(data?{data}:{})}});
  let rpc:any;
  try{rpc=await request.json()}catch{return error(-32700)}
  id=rpc?.id??null;
  if(!(await authorized(request,scope)))return error(-32504);
  const method=typeof rpc?.method==='string'&&Object.hasOwn(methods,rpc.method)?methods[rpc.method]:null;
  if(!method)return error(-32601);
  try{return Response.json({jsonrpc:'2.0',id,result:await method(rpc.params,scope)})}
  catch(e){if(e instanceof RpcError)return error(e.code,e.data);console.error(JSON.stringify({event:'payme_failed',method:rpc.method}));return error(-32400)}
}
