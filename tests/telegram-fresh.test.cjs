const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),{load}=require('./harness.cjs');
// Fresh start after the pre-launch reset (app/telegram-fresh.ts + app/telegram.ts): an unknown Telegram user's
// old inline button is answered and its message deleted (a refused delete is fine), any text or plain /start gets
// "Tizim yangilandi…" with the request_contact keyboard and the chat's cached bot state cleared; the shared contact
// signs them up (verified +998 number) and opens the Mini App; known users, /start payloads and groups untouched.
(async()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));
 const DB={prepare(sql){let args=[];return{bind(...v){args=v;return this},first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}};
 const env={DB,TELEGRAM_BOT_TOKEN:'bot:t',TELEGRAM_WEBHOOK_SECRET:'s',TELEGRAM_BOT_USERNAME:'@restaurantfoods_bot'};
 const cookies=async()=>({get:()=>undefined,set:()=>{}});
 const sent=[];let deleteFails=false;
 const fetch=async(url,init)=>{const method=String(url).split('/').pop(),body=JSON.parse(init.body);sent.push({method,body});if(method==='deleteMessage'&&deleteFails)return Response.json({ok:false,description:'Bad Request: message can\'t be deleted'},{status:400});if(method==='getChat')return Response.json({ok:true,result:{id:body.chat_id}});return Response.json({ok:true,result:{}})};
 const cf={'cloudflare:workers':{env}},http=load('app/http.ts',cf);
 const login=load('app/telegram-login.ts',{...cf,'next/headers':{cookies},'./http':http});
 const telegram=load('app/telegram.ts',{...cf,'./otp-store':load('app/otp-store.ts',cf),'./telegram-login':login},{fetch});
 const i18n=load('app/bot-i18n.ts',cf);
 const fresh=load('app/telegram-fresh.ts',{...cf,'./telegram':telegram,'./bot-i18n':i18n});
 const set=(k,v)=>db.prepare("INSERT OR REPLACE INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,'now','t')").run(k,v);
 const has=k=>!!db.prepare('SELECT 1 FROM app_settings WHERE key=?').get(k);
 const methods=()=>sent.map(x=>x.method);
 const lastText=()=>sent.filter(x=>x.method==='sendMessage').at(-1)?.body;
 // A known customer (with a phone) is never touched.
 db.prepare("INSERT INTO accounts(id,email,name,created_at,role,telegram_chat_id,contact_phone,contact_phone_verified) VALUES ('tg:500','','Ali','now','customer','500','+998901112233',1)").run();
 assert.equal(await fresh.handleFreshStart({message:{chat:{id:500,type:'private'},from:{id:500},text:'/start'}}),null,'known user');
 assert.equal(await fresh.handleFreshStart({callback_query:{id:'q0',from:{id:500},data:'m:b',message:{message_id:9,chat:{id:500,type:'private'}}}}),null,'known user’s old buttons keep working');
 assert.equal(sent.length,0);
 // Groups, /start payloads, contacts: not for the fresh start.
 assert.equal(await fresh.handleFreshStart({message:{chat:{id:-100,type:'group'},from:{id:7},text:'salom'}}),null);
 assert.equal(await fresh.handleFreshStart({message:{chat:{id:700,type:'private'},from:{id:700},text:'/start l_abcdefghijklmnopqrstuvwx'}}),null,'login link keeps its flow');
 assert.equal(await fresh.handleFreshStart({message:{chat:{id:700,type:'private'},from:{id:700},contact:{user_id:700,phone_number:'998901234567'}}}),null);
 assert.equal(sent.length,0);
 // A wiped user's old inline button: answered, its message deleted, the contact asked for; cached state cleared.
 set('tgkbd-gone:700','1');set('tgcontact:700','+998900000000');set('tglang:700','ru');
 let r=await fresh.handleFreshStart({callback_query:{id:'q1',from:{id:700,language_code:'uz'},data:'m:b',message:{message_id:42,chat:{id:700,type:'private'}}}});
 assert.equal(r,'fresh_start_callback');
 assert.deepEqual(methods(),['answerCallbackQuery','deleteMessage','sendMessage']);
 assert.deepEqual(sent[1].body,{chat_id:'700',message_id:42});
 let m=lastText();assert.match(m.text,/Система обновлена/,'the chat’s chosen language');assert.equal(m.reply_markup.keyboard[0][0].request_contact,true);assert.equal(m.reply_markup.keyboard[0][0].text,'Отправить контакт');
 assert.ok(!has('tgkbd-gone:700')&&!has('tgcontact:700'),'stale bot state cleared');assert.ok(has('tglang:700'),'language kept');
 // The configured administrator (receipt buttons) and a restaurant's own chat need no account: nothing is deleted.
 sent.length=0;env.SUPER_ADMIN_TG_ID='990099';db.prepare("INSERT INTO accounts(id,email,name,created_at,role) VALUES ('o1','o@x','O','now','owner')").run();
 db.prepare("INSERT INTO restaurants(id,owner_id,name,telegram_chat_id) VALUES ('rw','o1','W','880088')").run();
 for(const id of [990099,880088])assert.equal(await fresh.handleFreshStart({callback_query:{id:'q',from:{id},data:'pp:ok:b1',message:{message_id:2,chat:{id,type:'private'}}}}),null,'work chat '+id);
 assert.equal(sent.length,0);
 // A button older than 48 h: the delete fails, the flow still goes on.
 sent.length=0;deleteFails=true;
 r=await fresh.handleFreshStart({callback_query:{id:'q2',from:{id:701},data:'my_bookings',message:{message_id:1,chat:{id:701,type:'private'}}}});
 assert.equal(r,'fresh_start_callback');assert.deepEqual(methods(),['answerCallbackQuery','deleteMessage','sendMessage']);deleteFails=false;
 assert.match(lastText().text,/^Tizim yangilandi\. Davom etish uchun/,'Uzbek by default');assert.equal(lastText().reply_markup.keyboard[0][0].text,'Kontaktni yuborish');
 // Plain /start and any text from an unknown user: the fresh start.
 for(const text of ['/start','salom','/mybookings']){sent.length=0;assert.equal(await fresh.handleFreshStart({message:{chat:{id:702,type:'private'},from:{id:702,language_code:'en'},text}}),'fresh_start',text);assert.match(lastText().text,/The system was updated/)}
 // The shared contact (the webhook's normal path) signs the user up and opens the Mini App.
 sent.length=0;r=await telegram.handleUpdate({message:{chat:{id:702,type:'private'},from:{id:702,first_name:'John'},contact:{user_id:702,phone_number:'998935554433'}}});
 assert.equal(r,'fresh_registered');
 const acc=db.prepare("SELECT id,role,contact_phone,contact_phone_verified,telegram_chat_id FROM accounts WHERE telegram_chat_id='702'").get();
 assert.deepEqual({...acc},{id:'tg:702',role:'customer',contact_phone:'+998935554433',contact_phone_verified:1,telegram_chat_id:'702'});
 const texts=sent.filter(x=>x.method==='sendMessage').map(x=>x.body);
 assert.equal(texts[0].reply_markup.remove_keyboard,true,'the contact keyboard goes away');assert.match(texts[1].reply_markup.inline_keyboard[0][0].web_app.url,/source=tg_miniapp/);
 assert.equal(await fresh.handleFreshStart({message:{chat:{id:702,type:'private'},from:{id:702},text:'/start'}}),null,'now a known user');
 // A foreign contact or a non-Uzbek number does not sign anyone up.
 sent.length=0;r=await telegram.handleUpdate({message:{chat:{id:703,type:'private'},from:{id:703},contact:{user_id:999,phone_number:'998901112244'}}});assert.equal(r,'contact_not_own');
 r=await telegram.handleUpdate({message:{chat:{id:703,type:'private'},from:{id:703},contact:{user_id:703,phone_number:'79001234567'}}});assert.equal(r,'contact_not_uz');assert.equal(lastText().reply_markup.keyboard[0][0].request_contact,true);
 assert.ok(!db.prepare("SELECT 1 FROM accounts WHERE telegram_chat_id='703'").get());
 // The webhook runs the fresh start first.
 assert.match(fs.readFileSync('app/api/telegram/webhook/route.ts','utf8'),/if\(!\(await handleFreshStart\(update\)\)&&!\(await handleTelegramInvite\(update\)\)/);
 console.log('PASS telegram fresh start: unknown user’s old button answered + deleted (48 h refusal tolerated), cached state cleared (language kept), localized “Tizim yangilandi” with request_contact, contact signs up with a verified number + Mini App, known users / payload starts / groups untouched');
})().catch(e=>{console.error(e);process.exitCode=1});
