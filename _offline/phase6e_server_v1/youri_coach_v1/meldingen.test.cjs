'use strict';
// Herinneringen (wens-meldingen 2026-12-22): eten around 19:30, trainingsdag in the morning, PT appointment 24 h and 2 h before.
// Quiet 21:30-08:00, max 1 a day (appointments excepted), per kind on/off, bell always, push only with the opt-in.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),M=require('./meldingen.cjs'),Push=require('../pwa_v1/push_hook.cjs');
const A='17000000-0000-4000-8000-0000000000b1',B='17000000-0000-4000-8000-0000000000b2',OWNER='17000000-0000-4000-8000-0000000000ff';
// 2026-12-22 is a Tuesday; Amsterdam is UTC+1 in December.
const at=(day,hhmm)=>Date.parse(day+'T'+hhmm+':00+01:00');
const plan={id:'t1',name:'Schema',days:[{day:'tue',exercises:[{slug:'push-up',sets:3,reps:{min:8,max:12},rest:90,load:null}]}]};
const sub={endpoint:'https://fcm.googleapis.com/fcm/send/1',keys:{p256dh:'B'+'A'.repeat(86),auth:'A'.repeat(22)}};

async function setup({t,docs={},rows=[],pushOn=false}){
 const store=S.memory(),notices=[],clock={t};
 for(const [actor,muts] of Object.entries(docs))await store.apply(actor,0,muts);
 const push=Push.create({now:()=>clock.t});push.subscribe(A,sub);push.subscribe(B,{...sub,endpoint:'https://fcm.googleapis.com/fcm/send/2'});
 const svc=M.create({store,push,pushOn:async()=>pushOn,ownerActor:OWNER,now:()=>clock.t,appointments:async()=>rows,
  notice:async(a,n)=>{notices.push({actor:a,...n});return {notifications:[{key:n.category+'-x-'+n.key}]};},langFor:()=>'nl'});
 return {store,svc,notices,push,clock};
}
const foodYesterday=[{op:'food_add',day:'2026-12-21',record:{id:'f1',name:'Kwark',grams:200,kcal:60,protein:10,carbs:4,fat:0}}];

test('eten: around 19:30 for a member who logs food but has nothing today; not before 19:30, not for someone who never logs',async()=>{
 const {svc,notices}=await setup({t:at('2026-12-22','19:00'),docs:{[A]:foodYesterday,[B]:[{op:'water',day:'2026-12-21',ml:500}]}});
 assert.deepEqual(await svc.tick(),[]);
 const s2=await setup({t:at('2026-12-22','19:35'),docs:{[A]:foodYesterday,[B]:[{op:'water',day:'2026-12-21',ml:500}]}});
 const out=await s2.svc.tick();
 assert.deepEqual(out.map(x=>[x.actor,x.kind]),[[A,'eten']]);
 assert.equal(s2.notices[0].title,'Nog niets gegeten gelogd vandaag');assert.equal(s2.notices[0].category,'herinnering');
 assert.doesNotMatch(s2.notices[0].body,/moet|vergeten|weer niet/i); // no guilt
 assert.equal(notices.length,0);
 assert.deepEqual(await s2.svc.tick(),[],'once a day');
});
test('eten: nothing when today already has food',async()=>{
 const {svc}=await setup({t:at('2026-12-22','19:40'),docs:{[A]:[...foodYesterday,{op:'food_add',day:'2026-12-22',record:{id:'f2',name:'Ei',grams:60,kcal:140,protein:12,carbs:1,fat:10}}]}});
 assert.deepEqual(await svc.tick(),[]);
});
test('training: on a planned training day from the chosen time (default 08:30), not when already trained, max 1 a day',async()=>{
 const docs={[A]:[{op:'plan_put',kind:'training',plan,source:'zelf'},...foodYesterday]};
 assert.deepEqual(await (await setup({t:at('2026-12-22','08:15'),docs})).svc.tick(),[]);
 const s=await setup({t:at('2026-12-22','08:30'),docs});
 const out=await s.svc.tick();assert.deepEqual(out.map(x=>x.kind),['training']);assert.equal(s.notices[0].title,'Vandaag is je trainingsdag');
 s.clock.t=at('2026-12-22','19:45');assert.deepEqual(await s.svc.tick(),[],'the eten reminder waits: max 1 a day');
 const late=await setup({t:at('2026-12-22','12:00'),docs:{[A]:[{op:'plan_put',kind:'training',plan,source:'zelf'},{op:'melding_prefs',prefs:{eten:true,training:true,afspraak:true,tijd:'11:00'}}]}});
 assert.deepEqual((await late.svc.tick()).map(x=>x.kind),['training'],'own time 11:00');
 const done=await setup({t:at('2026-12-22','09:00'),docs:{[A]:[{op:'plan_put',kind:'training',plan,source:'zelf'},{op:'workout_done',day:'2026-12-22',workout:'own:t1:tue'}]}});
 assert.deepEqual(await done.svc.tick(),[]);
 const wed=await setup({t:at('2026-12-23','09:00'),docs});assert.deepEqual(await wed.svc.tick(),[],'not a training day');
});
test('switched off per kind; quiet between 21:30 and 08:00',async()=>{
 const off=await setup({t:at('2026-12-22','19:35'),docs:{[A]:[...foodYesterday,{op:'melding_prefs',prefs:{eten:false,training:true,afspraak:true,tijd:'08:30'}}]}});
 assert.deepEqual(await off.svc.tick(),[]);
 assert.deepEqual(await (await setup({t:at('2026-12-22','21:31'),docs:{[A]:foodYesterday}})).svc.tick(),[]);
 assert.equal(M.daily({log:{'2026-12-21':{extra:[{}]}}},at('2026-12-22','07:59')),null);
});
test('push only with the member\'s opt-in, and then with only {lang,topic}',async()=>{
 const s=await setup({t:at('2026-12-22','19:35'),docs:{[A]:foodYesterday},pushOn:true});
 const [x]=await s.svc.tick();assert.equal(x.pushed,true);
 assert.deepEqual(s.push.outbox().map(m=>m.payload),[{lang:'nl',topic:'eten'}]);
 const n=await setup({t:at('2026-12-22','19:35'),docs:{[A]:foodYesterday},pushOn:false});
 const [y]=await n.svc.tick();assert.equal(y.pushed,false);assert.equal(n.push.outbox().length,0);assert.equal(n.notices.length,1,'still in the app');
});
const appt=(x={})=>({id:'ap1',member:A,date:'2026-12-23',time:'10:00',type:'Personal training',location:'Hoogerheide',status:'planned',reminder:0,created_at:at('2026-12-01','12:00'),...x});
test('afspraak: 24 hours and 2 hours before, each once, outside the daily cap',async()=>{
 const s=await setup({t:at('2026-12-22','10:05'),docs:{[A]:[...foodYesterday]},rows:[appt()],pushOn:true});
 let out=await s.svc.tick();
 assert.deepEqual(out.map(x=>x.key),['afspraak-24-ap1-2026-12-23-10:00']);
 assert.equal(s.notices[0].title,'Herinnering: Personal training met Youri');assert.equal(s.notices[0].body,'Morgen om 10:00 · Hoogerheide. Tot dan!');
 assert.equal(s.notices[0].category,'afspraak');
 assert.deepEqual(await s.svc.tick(),[]);
 s.clock.t=at('2026-12-23','08:10');out=await s.svc.tick();
 assert.deepEqual(out.map(x=>x.key),['afspraak-2-ap1-2026-12-23-10:00']);assert.match(s.notices.at(-1).body,/^Vandaag om 10:00/);
 assert.deepEqual(s.push.outbox().map(m=>m.payload.topic),['afspraak','afspraak']);
});
test('afspraak: no 2-hour reminder at 07:30 (quiet) but at 08:00; none when made inside the window, cancelled or switched off',async()=>{
 const s=await setup({t:at('2026-12-23','07:30'),rows:[appt({time:'09:00'})]});
 assert.deepEqual(await s.svc.tick(),[]);s.clock.t=at('2026-12-23','08:00');assert.equal((await s.svc.tick()).length,1);
 assert.equal(M.afspraakDue(appt({created_at:at('2026-12-22','11:00')}),at('2026-12-22','12:00')),null);
 assert.equal(M.afspraakDue(appt({status:'cancelled'}),at('2026-12-22','12:00')),null);
 assert.equal(M.afspraakDue(appt(),at('2026-12-23','10:00')),null);
 const off=await setup({t:at('2026-12-22','12:00'),docs:{[A]:[{op:'melding_prefs',prefs:{eten:true,training:true,afspraak:false,tijd:'08:30'}}]},rows:[appt()]});
 assert.deepEqual(await off.svc.tick(),[]);
});
test('afspraak: Youri\'s own 1-day reminder is already in the bell, so the 24-hour one is only a push',async()=>{
 const s=await setup({t:at('2026-12-22','12:00'),rows:[appt({reminder:1440})],pushOn:true});
 const out=await s.svc.tick();assert.equal(out.length,1);assert.equal(s.notices.length,0);assert.equal(s.push.outbox().length,1);
});
test('meldingen_read / meldingen_set: defaults on, 08:30; only the offered times',async()=>{
 const {svc}=await setup({t:at('2026-12-22','12:00')});
 const r=await svc.handle(A,{operation:'meldingen_read',input:{}});
 assert.deepEqual(r.prefs,{eten:true,training:true,afspraak:true,tijd:'08:30'});assert.equal(r.push.key,null,'no VAPID: no key');assert.deepEqual(r.quiet,{from:'21:30',to:'08:00'});
 const w=await svc.handle(A,{operation:'meldingen_set',input:{eten:false,training:true,afspraak:true,tijd:'09:30'}});
 assert.deepEqual(w.prefs,{eten:false,training:true,afspraak:true,tijd:'09:30'});
 assert.equal((await svc.handle(A,{operation:'meldingen_set',input:{eten:false,training:true,afspraak:true,tijd:'07:00'}})).code,'request_invalid');
 assert.equal((await svc.handle(A,{operation:'meldingen_set',input:{eten:false,training:true,tijd:'09:00'}})).code,'request_invalid');
});
test('texts exist in nl, en and de',()=>{
 for(const k of ['eten','training','afspraak'])for(const f of ['title','body'])assert.equal(M.T[k][f].length,3);
 assert.equal(M.afspraakText(appt(),'de',at('2026-12-22','12:00')).body,'Morgen um 10:00 · Hoogerheide. Bis dann!');
});

// R6 push (2026-12-23): "aan" only when this member really has a device on the server. The setting alone (switched on
// while the subscription never arrived) showed "Je krijgt ze ook als pushbericht" while nothing could reach the phone.
test('meldingen_read: push.on needs the setting AND a stored device',async()=>{
 const C='17000000-0000-4000-8000-0000000000c1';
 const s=await setup({t:at('2026-12-22','12:00'),pushOn:true});
 assert.equal((await s.svc.handle(A,{operation:'meldingen_read',input:{}})).push.on,true,'A has a device');
 const r=await s.svc.handle(C,{operation:'meldingen_read',input:{}});
 assert.equal(r.push.on,false,'setting on, no device: not "aan"');assert.equal(r.push.devices,0);
});
