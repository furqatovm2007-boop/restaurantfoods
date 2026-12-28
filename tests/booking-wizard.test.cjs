const assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib'),{DatabaseSync}=require('node:sqlite'),{load}=require('./harness.cjs');
// 4-step booking wizard + 20-minute card-transfer window + receipt / QR + Telegram confirmation:
//  - "To‘lov qildim" without a picture → p2p_review; money sent to the RESTAURANT's card reaches the restaurant's
//    chats with "To‘lovni tasdiqlash / Rad etish" (no ban), the platform owner keeps all buttons;
//  - the restaurant's approve confirms (paid / remaining saved, the guest's "Broningiz tasdiqlandi" sent), reject cancels;
//    a stranger's chat is refused; Zakazlar has the same two actions (manage 'p2p_decide');
//  - the confirmation message: header, code #RF-…, dishes, decorations, Jami / To‘landi / Qoldiq, Mini App button;
//  - the page: the same wizard for every theme (Oddiy included), the Oddiy page has no inline hall any more.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));
 const DB={prepare(sql){let args=[];return{bind(...v){args=v;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 const stored={};const BUCKET={put:async(k,v)=>{stored[k]=v},get:async k=>stored[k]?{body:stored[k],httpMetadata:{contentType:'image/png'}}:null};
 const env={DB,BUCKET,TELEGRAM_BOT_TOKEN:'1:x',SITE_URL:'https://restaurantfoods.online'},cw={'cloudflare:workers':{env}};
 const sent=[];const fetch=async(url,init)=>{const method=String(url).split('/').pop();if(init.body instanceof FormData){sent.push({method,chat:init.body.get('chat_id'),caption:init.body.get('caption'),markup:JSON.parse(init.body.get('reply_markup')||'{}')});return Response.json({ok:true,result:{}})}const body=JSON.parse(init.body);sent.push({method,chat:String(body.chat_id||''),text:body.text,markup:body.reply_markup});return Response.json({ok:true,result:method==='sendMessage'?{message_id:sent.length}:true})};
 const http=load('app/http.ts',cw),i18n=load('app/bot-i18n.ts',cw),rules=load('app/booking-rules.ts',{'./http':http}),pass=load('app/booking-pass.ts',cw);
 const tg=load('app/telegram.ts',{...cw,'./otp-store':load('app/otp-store.ts',cw),'./telegram-login':{createMagicLink:async()=>'',saveTelegramUsername:async()=>{}},'./bot-i18n':i18n},{fetch});
 const policy=load('app/guest-policy.ts',{...cw,'./telegram':tg,'./booking-rules':rules});
 const money=load('app/booking-money.ts',{...cw,'./booking-pass':pass});
 const menu=load('app/telegram-menu.ts',{...cw,'qrcode-generator':{default:require('qrcode-generator')},'./telegram':tg,'./booking-pass':pass,'./booking-money':money,'./mvp':{SIMPLE_MVP_MODE:true},'./guest-policy':policy,'./bot-i18n':i18n},{fetch,FormData,Blob,CompressionStream,Response});
 const pw=load('app/payment-window.ts',{...cw,'./booking-rules':rules});
 const p2p=load('app/p2p.ts',{...cw,'./http':http,'./telegram':tg,'./health':{adminChats:async()=>['1000']},'./mvp':{CENTRAL_PAYMENT_CARD:'8600 1234 5678 9012',CENTRAL_PAYMENT_HOLDER:'M',SUPER_ADMIN_TG_ID:'4242'},'./image-content':load('app/image-content.ts',{}),'./guest-policy':policy,'./restaurant-pay':load('app/restaurant-pay.ts',{...cw,'./http':http}),'./payment-window':pw,'./booking-rules':rules,'./telegram-menu':menu},{fetch,FormData,Blob});

 db.exec("INSERT INTO accounts(id,email,name,created_at,role,telegram_chat_id) VALUES ('owner','o@x','O','now','restaurant_owner','900'),('tg:7','','Aziz','now','customer','7')");
 db.exec("INSERT INTO restaurants(id,name,owner_id,status,tables,floors,booking_open,booking_close,phone,deposit_amount) VALUES ('r','Osh Markazi','owner','active',9,1,'08:00','23:00','+998 66 233 44 55',100000)");
 db.prepare("INSERT INTO app_settings(key,value,updated_at,updated_by) VALUES ('pay:r',?,'now','t')").run(JSON.stringify({clickPayUrl:'',card:'5614 6812 3456 7890',holder:'OSH MARKAZI'}));
 const items=JSON.stringify([{id:'m1',name:'Osh',price:65000,quantity:2},{id:'decor:d1',name:'Sharlar',price:80000,quantity:1}]);
 const day=new Date(Date.now()+5*3600000+86400000).toISOString().slice(0,10);
 let tableN=0;const book=id=>db.prepare("INSERT INTO bookings(id,restaurant_id,user_id,date,slot,end_slot,table_number,guests,phone,status,created_at,deposit_status,preorder_items,preorder_total) VALUES (?,'r','tg:7',?,'19:00','21:00',?,2,'+998901112233','pending',?,'p2p_wait',?,210000)").run(id,day,++tableN,new Date().toISOString(),items);
 const req=(body='')=>new Request('https://rf.test/api/bookings/p2p',{method:'POST',body:body||'',headers:{'Content-Type':'application/octet-stream'}});
 const cb=(chat,data)=>({callback_query:{id:'q',data,message:{chat:{id:chat},message_id:5,text:'…'}}});

 // 20-minute window from the booking itself.
 const now=Date.now();book('b1');const info=await p2p.startP2P('b1',210000,100000,now,'r');
 assert.equal(Date.parse(info.until)-now,20*60000,'a 20-minute payment window');assert.equal(info.payee,'restaurant');assert.equal(info.card,'5614 6812 3456 7890');
 // "To‘lov qildim" with no picture: allowed, both the owner and the restaurant are told.
 sent.length=0;let r=await p2p.submitReceipt('b1','tg:7',req(),now+60000,100000);
 assert.deepEqual([r.status,r.receipt,r.remaining],['p2p_review',false,110000]);
 assert.equal(db.prepare("SELECT deposit_status FROM bookings WHERE id='b1'").get().deposit_status,'p2p_review');
 const toOwner=sent.find(s=>s.chat==='4242'),toRest=sent.find(s=>s.chat==='900');
 assert.ok(toOwner&&/Chek rasmi yuklanmadi/.test(toOwner.text),'owner told (no picture)');
 assert.deepEqual(toRest.markup.inline_keyboard[0].map(b=>b.callback_data),['pp:ok:b1','pp:no:b1'],'restaurant: approve / reject, no ban');
 assert.equal(pw.paymentExpiresAt({status:'pending',deposit_status:'p2p_review',created_at:new Date(now).toISOString(),date:day,slot:'19:00'}),'','a submitted payment is never expired by the timer');
 // A stranger's chat is refused; the restaurant cannot ban.
 assert.equal(await p2p.handleP2P(cb(555,'pp:ok:b1')),'p2p_denied');assert.equal(await p2p.handleP2P(cb(900,'pp:ban:b1')),'p2p_denied');
 // The restaurant's: confirmed + paid / remaining + the guest's confirmation (QR photo with the money lines).
 sent.length=0;assert.equal(await p2p.handleP2P(cb(900,'pp:ok:b1')),'p2p_confirmed');
 assert.deepEqual({...db.prepare("SELECT status,deposit_status FROM bookings WHERE id='b1'").get()},{status:'confirmed',deposit_status:'p2p_paid'});
 const st=await p2p.p2pState('b1');assert.deepEqual([st.paid,st.remaining,st.paymentStatus],[100000,110000,'partially_paid']);
 const guest=sent.find(s=>s.chat==='7');assert.ok(guest,'the guest got the confirmation');const gt=guest.caption||guest.text;
 assert.match(gt,/^<b>Broningiz tasdiqlandi<\/b>\nRestoran: Osh Markazi\nSana va vaqt: /);assert.doesNotMatch(gt,/\p{Extended_Pictographic}/u,'text only');assert.match(gt,/#RF-\d{6}-B1/);assert.match(gt,/Osh × 2/);assert.match(gt,/Sharlar × 1/);
 for(const line of ['Jami summa: <b>210 000 so‘m</b>','To‘landi: <b>100 000 so‘m</b>','Qoldiq (kassada): <b>110 000 so‘m</b>'])assert.ok(gt.includes(line),line);
 const btn=guest.markup.inline_keyboard[0][0];assert.equal(btn.text,'QR-kod va chekni ochish');assert.match(btn.web_app.url,/go=%2Fbookings%3Freceipt%3Db1/);
 assert.equal(guest.method,'sendPhoto','the QR pass as the photo');
 // The receipt's money (paid from the approved transfer).
 const m=await money.bookingMoney(db.prepare("SELECT * FROM bookings WHERE id='b1'").get());assert.deepEqual([m.total,m.paid,m.remaining],[210000,100000,110000]);
 assert.equal(await p2p.handleP2P(cb(900,'pp:ok:b1')),'p2p_stale','pressed once');
 // Arrival confirmed at the door: the guest's own chat gets the welcome with the table and what is left to pay.
 sent.length=0;assert.equal(await menu.sendGuestArrived('b1'),'sent');assert.equal(sent.length,1);assert.equal(sent[0].chat,'7');
 for(const line of ['<b>Xush kelibsiz!</b>','Osh Markazi restoraniga kelganingiz tasdiqlandi','Stol: <b>#1</b>','Qoldiq (kassada): <b>110 000 so‘m</b>'])assert.ok(sent[0].text.includes(line),line);
 assert.doesNotMatch(sent[0].text,/\p{Extended_Pictographic}/u);assert.match(sent[0].markup.inline_keyboard[0][0].web_app.url,/receipt%3Db1/);
 // The restaurant's: cancelled, table freed, the guest told.
 book('b2');await p2p.startP2P('b2',210000,100000,Date.now(),'r');
 const png=seed=>{const chunk=(t,data)=>{const b=Buffer.alloc(12+data.length);b.writeUInt32BE(data.length,0);b.write(t,4,'ascii');data.copy(b,8);b.writeUInt32BE(zlib.crc32(Buffer.concat([Buffer.from(t,'ascii'),data]))>>>0,8+data.length);return b};const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(1,0);ihdr.writeUInt32BE(1,4);ihdr[8]=8;ihdr[9]=0;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(Buffer.from([0,seed]))),chunk('IEND',Buffer.alloc(0))])};
 r=await p2p.submitReceipt('b2','tg:7',req(png(3)),Date.now(),210000);assert.equal(r.receipt,true);assert.ok(Object.keys(stored).some(k=>k.startsWith('receipts/b2-')),'the picture kept privately in R2');
 sent.length=0;assert.equal(await p2p.handleP2P({callback_query:{id:'q',data:'pp:no:b2',message:{chat:{id:900},message_id:6,caption:'',photo:[{}]}}}),'p2p_rejected');
 assert.deepEqual({...db.prepare("SELECT status,deposit_status FROM bookings WHERE id='b2'").get()},{status:'cancelled',deposit_status:'p2p_fake'});
 assert.ok(sent.some(s=>s.chat==='7'&&/to‘lovni topmadi/.test(s.text)));assert.ok(sent.some(s=>s.method==='editMessageCaption'),'a photo keeps its caption edited');
 // Expiry: an unpaid hold past 20 minutes is cancelled (cron / lazy).
 book('b3');await p2p.startP2P('b3',210000,100000,Date.now()-21*60000,'r');const sw=await p2p.sweepP2P(Date.now());assert.ok(sw.released>=1);
 assert.equal(db.prepare("SELECT deposit_status FROM bookings WHERE id='b3'").get().deposit_status,'expired');

 // Server wiring (source checks).
 const quick=fs.readFileSync('app/api/bookings/quick/route.ts','utf8');
 assert.match(quick,/amount \? 'pending' : 'confirmed', new Date\(\)\.toISOString\(\)/,'no prepayment: confirmed at once');assert.match(quick,/const delivery = await sendBookingConfirmed\(id\);/);assert.match(quick,/'bnote:' \+ id/);
 const mg=fs.readFileSync('app/api/manage/route.ts','utf8');assert.match(mg,/if\(b\.action==='p2p_decide'\)\{[^\n]*await allowed\(old\.restaurant_id,u,'hostess'\)/);
 assert.match(fs.readFileSync('app/telegram.ts','utf8'),/if \(kind === 'confirmed'\) \{\n\s+const r = await import\('\.\/telegram-menu'\)\.then\(\(m\) => m\.sendBookingConfirmed\(bookingId\)\)/);
 const rc=fs.readFileSync('app/api/bookings/receipt/route.ts','utf8');assert.match(rc,/bookingCode: money\.bookingCode,\n\s+grandTotal: money\.total,\n\s+paid: money\.paid,\n\s+remaining: money\.remaining,/);
 // Page wiring.
 const ui=fs.readFileSync('public/mvp.js','utf8');
 assert.match(ui,/if \(BOOKING_WIZARD && \(subView\(\) === 'booking' \|\| subView\(\) === 'hall'\)\) return bookingWizard\(/,'every theme (Oddiy too) → the wizard');
 assert.ok(ui.indexOf("return bookingWizard(")<ui.indexOf('if (showTheme(r)) return restaurantHub('),'before the themed hub');
 assert.match(ui,/steps: \['Menyu', 'Vaqt va stol', 'Tasdiqlash', 'To‘lov'\]/);assert.match(ui,/next1: 'Keyingi: Vaqt va stol', skip: 'Taomsiz davom etish', next2: 'Keyingi: Tasdiqlash'/);assert.match(ui,/confirm: 'Bronni tasdiqlash'/);
 assert.match(ui,/total: 'Jami summa', prepay: 'Oldindan to‘lov \(zaklad\)', rest: 'Qolgan summa \(kassada to‘lanadi\)'/);
 assert.match(ui,/paySend: 'To‘lov qildim'/);assert.match(ui,/body: file \|\| ''/,'the receipt picture is optional');
 assert.match(ui,/rfw-entry-go" href="\$\{hubHref\(r, 'booking'\)\}"/,'Oddiy: "Bron qilish" opens the wizard, no inline hall');
 const rj=fs.readFileSync('public/receipt.js','utf8');assert.match(rj,/<div class="rf-qr-card">/);assert.match(rj,/window\.RFReceipt = \{ open, mount,/);assert.match(rj,/sumTotal: 'Jami summa', sumPaid: 'To‘landi', sumRest: 'Qoldiq \(kassada\)'/);
 assert.match(fs.readFileSync('public/theme.css','utf8'),/\.rf-qr-card\{background:#fff;padding:16px;border-radius:16px/,'QR on pure white in both themes');
 console.log('PASS booking wizard: 20-min window, "To‘lov qildim" with or without a picture (R2), restaurant approve / reject from its own chats (no ban) and Zakazlar, stranger refused, guest "Broningiz tasdiqlandi!" with QR, #RF code, dishes, decorations, Jami / To‘landi / Qoldiq and the Mini App receipt button, expiry, 0-deposit confirmed at once, the same 4-step wizard for every theme, receipt QR on white');
})().catch(e=>{console.error(e);process.exitCode=1});
