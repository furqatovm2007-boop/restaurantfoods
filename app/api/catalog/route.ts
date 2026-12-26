import {withDishPhoto} from '../../demo-dishes';
import { env } from 'cloudflare:workers';
import {authConfig} from '../../auth-service';
import {withDemoDrinks} from '../../demo-drinks';
import { failure } from '../../http';
import { planState } from '../../plans';
import { countedReview } from '../../review-rules';
import { liveTables } from '../../live-tables';
import { hall3dEnabled } from '../../hall-layout';
import { isDemoRestaurant } from '../../restaurant-purge';
import { PUBLIC_DEMO,NOT_HIDDEN_SQL,LISTED_SQL,ensureShowcase,SHOWCASE_ENABLED,SHOWCASE_ID } from '../../mvp';
import { allQuiet, quietAt } from '../../promos';
import { allAmenities } from '../../amenities';
export const dynamic='force-dynamic';
// The demo switch lives in Supabase; ask at most once a minute per isolate.
let demoFlag:{value:boolean,at:number}|null=null;
async function demoEnabled(){if(demoFlag&&Date.now()-demoFlag.at<60000)return demoFlag.value;const value=await demoEnabledNow();demoFlag={value,at:Date.now()};return value}
async function demoEnabledNow(){try{const c=authConfig();const res=await fetch(c.url+'/rest/v1/rpc/rf_demo_room',{method:'POST',headers:{apikey:c.key,Authorization:'Bearer '+c.key,'Content-Type':'application/json'},body:JSON.stringify({p:{action:'config'}}),signal:AbortSignal.timeout(4000)});return res.ok&&(await res.json() as any).enabled===true}catch{return false}}

/*
 * The catalog (restaurants + menus, also the 3D menu book's source) is read straight from D1 on
 * every request and never cached by the edge or the browser, so a new restaurant, a changed
 * price or a new dish is visible to every visitor at once.
 */
const CACHE_HEADERS={'Content-Type':'application/json','Cache-Control':'no-store, no-cache, must-revalidate, max-age=0','Pragma':'no-cache'};
// "Hit" badges on the menu: each restaurant's 3 most ordered dishes of the last 30 days (delivery orders and table
// pre-orders that went ahead). Best effort: no data or an error means no badges.
async function topDishes():Promise<Set<string>>{try{const since=new Date(Date.now()-30*86400000).toISOString();const rows=(await env.DB!.prepare("SELECT rid,id,SUM(q) AS q FROM (SELECT o.restaurant_id AS rid,json_extract(j.value,'$.id') AS id,CAST(json_extract(j.value,'$.quantity') AS INTEGER) AS q FROM orders o,json_each(o.items) j WHERE o.status IN ('confirmed','completed') AND o.created_at>?1 UNION ALL SELECT b.restaurant_id,json_extract(j.value,'$.id'),CAST(json_extract(j.value,'$.quantity') AS INTEGER) FROM bookings b,json_each(b.preorder_items) j WHERE b.status IN ('confirmed','completed') AND b.created_at>?1 AND b.preorder_items LIKE '[%') WHERE id IS NOT NULL GROUP BY rid,id ORDER BY rid,q DESC").bind(since).all<any>()).results||[];const out=new Set<string>(),count=new Map<string,number>();for(const r of rows){const n=count.get(r.rid)||0;if(n<3&&Number(r.q)>0){out.add(String(r.id));count.set(r.rid,n+1)}}return out}catch{return new Set()}}
export async function GET(_request?:Request){return catalog()}
async function catalog(){try{await ensureShowcase().catch(()=>false);// No demo seeding here any more (app/mvp.ts DEMO_SEED_ENABLED) and no demo / test venue in the list (PUBLIC_DEMO).
const [restaurants,menu,demo_enabled]=await Promise.all([env.DB!.prepare("SELECT r.is_demo,r.gallery,r.id,r.name,r.address,r.phone,r.description,r.cuisine,r.tables,r.floors,r.booking_open,r.booking_close,r.latitude,r.longitude,r.image_url,r.hours,r.delivery_enabled,r.delivery_fee,r.delivery_minutes,r.plan,r.trial_ends_at,r.paid_until,r.city,(SELECT value FROM app_settings WHERE key='theme:'||r.id) AS visual_theme,r.booking_open AS open_from,r.booking_close AS open_to,r.birthday_enabled,r.birthday_kind,r.birthday_percent,(SELECT AVG(stars) FROM reviews WHERE restaurant_id=r.id AND "+countedReview('reviews','r')+") AS rating,(SELECT COUNT(*) FROM reviews WHERE restaurant_id=r.id AND "+countedReview('reviews','r')+") AS review_count FROM restaurants r WHERE r.status='active'"+' AND '+(PUBLIC_DEMO?NOT_HIDDEN_SQL('r'):LISTED_SQL('r'))+" ORDER BY (COALESCE(r.is_demo,0)=1 OR r.id LIKE 'rf-demo-%'),r.id<>'"+SHOWCASE_ID+"',r.name").all(),env.DB!.prepare("SELECT m.*,(SELECT value FROM app_settings WHERE key='dish3d:'||m.id) AS model_3d_url FROM menu m JOIN restaurants r ON r.id=m.restaurant_id WHERE r.status='active'"+' AND '+(PUBLIC_DEMO?NOT_HIDDEN_SQL('r'):LISTED_SQL('r'))+" ORDER BY m.name").all(),PUBLIC_DEMO?demoEnabled():Promise.resolve(false)]);const [live,with3d,quiet,amen]=await Promise.all([liveTables(),hall3dEnabled(),allQuiet().catch(()=>({} as Record<string,any>)),allAmenities().catch(()=>({} as Record<string,string[]>))]);const listed=restaurants.results.map(({plan,trial_ends_at,paid_until,birthday_enabled,birthday_kind,birthday_percent,open_from,open_to,...r}:any)=>{const p=planState({plan,trial_ends_at,paid_until});const t=live.tables.get(r.id),busy=live.busy.get(r.id)?.size||0;const open=!open_from||(live.hhmm>=String(open_from).slice(0,5)&&live.hhmm<String(open_to||'24:00').slice(0,5));
 // Quick-filter facts: free tables right now (live marks + bookings covering now), a birthday offer, family/cabin seating.
 // Sokin soatlar (app/promos.ts): the window, days and percent; the card shows "-15% Sokin soatlar" while it is on.
// showcase: a DEMO row that LISTED_SQL let through; the DEMO tag says it, so the name goes without "[DEMO]".
const demo=isDemoRestaurant(r);return {...r,name:demo?String(r.name).replace(/^\s*\[DEMO\]\s*/i,''):r.name,is_demo:demo?1:0,showcase:SHOWCASE_ENABLED&&demo,amenities:amen[r.id]||[],quiet_hours:quiet[r.id]?{start:quiet[r.id].start,end:quiet[r.id].end,percent:quiet[r.id].percent,days:quiet[r.id].days,now:quietAt(quiet[r.id],Date.now())}:null,has_3d_hall:with3d.has(r.id),city:r.city||'Samarqand',features:p.features,tier:p.status==='active'?p.effective:null,tables_total:t?.n||0,free_now:t?.n&&open?Math.max(0,t.n-busy):null,birthday_promo:!!birthday_enabled&&!!p.features.birthdayCrm?(birthday_kind==='percent'||!birthday_kind?Number(birthday_percent)||15:true):false,family:!!(t?.big)||/kabina|oilaviy|family|семей|кабин/i.test(String(r.description||'')+' '+String(r.name||''))}});const hits=await topDishes();return new Response(JSON.stringify({restaurants:listed,menu:(PUBLIC_DEMO?withDemoDrinks(listed,menu.results):menu.results).map((m:any)=>withDishPhoto(hits.has(m.id)?{...m,hit:1}:m)),demo_enabled}),{headers:CACHE_HEADERS})}catch(e){return failure(e)}}
