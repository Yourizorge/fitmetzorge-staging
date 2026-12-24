'use strict';
// Weekupdate van Youri AI (2026-12-22): every Sunday 19:00 (Amsterdam) a short update, the first Sunday
// of the month a bigger review. Numbers counted here, a short text from Youri AI; free for the member.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),WU=require('./weekupdate.cjs'),WU_TEXT=require('./weekupdate_text.cjs');
const A='16000000-0000-4000-8000-000000000001',B='16000000-0000-4000-8000-000000000002',OWNER='16000000-0000-4000-8000-000000000009';
const ams=(s)=>Date.parse(s+'+01:00'); // December/January: Amsterdam is UTC+1
const SUN=ams('2026-12-20T19:05:00'),TUE=ams('2026-12-22T12:30:00');
const CONSENT={version:'2026-12-20',at:ams('2026-12-01T10:00:00'),photos:false};
const NPLAN={id:'own-n1',name:'Eten',kcal:2000,meals:[{name:'Ontbijt',moment:'08:00',items:[{name:'Kwark',grams:200,kcal:120,protein:20,carbs:8,fat:0}]},
 {name:'Diner',moment:'18:00',items:[{name:'Kip',grams:150,kcal:250,protein:40,carbs:0,fat:5},{name:'Rijst',grams:200,kcal:260,protein:5,carbs:56,fat:1}]}]};
const TPLAN={id:'own-t1',name:'Drie dagen',days:['mon','wed','fri','sat'].map(day=>({day,exercises:[{slug:'barbell-squat',sets:3,reps:{min:5,max:8},rest:90,load:null}]}))};

async function seed(store,key,{consent=true,days=['2026-12-15','2026-12-17','2026-12-19']}={}){
 const muts=[];
 if(consent)muts.push({op:'ai_consent',consent:CONSENT});
 muts.push({op:'plan_put',kind:'training',plan:TPLAN,source:'zelf'},{op:'plan_put',kind:'nutrition',plan:NPLAN,source:'zelf'},
  {op:'profile_put',record:{sex:'m',age:40,height:180,excluded:[],target:78}},
  {op:'body_put',record:{day:'2026-12-01',weight:83,waist:null,chest:null,hips:null}},
  {op:'lift',day:'2026-12-08',key:'k0',exercise:'barbell-squat',load:77.5,reps:5});
 for(const d of days)muts.push({op:'workout_done',day:d,workout:'own:own-t1:mon'});
 if(days.length){
  muts.push({op:'body_put',record:{day:days.at(-1),weight:82.4,waist:null,chest:null,hips:null}},{op:'lift',day:days[0],key:'k1',exercise:'barbell-squat',load:80,reps:5},
   {op:'meal_put',day:days[0],key:'own:own-n1:0:0',state:'eaten',grams:200},{op:'meal_put',day:days[0],key:'own:own-n1:1:0',state:'eaten',grams:150},
   {op:'food_add',day:days[1],record:{id:'f1',name:'Ei',grams:100,kcal:140,protein:12,carbs:1,fat:10}},
   {op:'water',day:days[0],ml:1500},{op:'water',day:days[1],ml:2100});
 }
 const d=await store.load(key);await store.apply(key,d.revision,muts);
}
function rig({t=TUE,env={},access='ok',setting=true,writer,pushOn=true}={}){
 const store=S.memory(),calls={notice:[],push:[],usage:[],texts:[],checks:[]};
 const clock={t};
 const w=writer===undefined?{weekText:async x=>{calls.texts.push(x);return {ok:true,text:'Sterk: squat 80 kg. Volgende week: plan je 4e training in.',usage:{input:1200,output:150}};}}:writer;
 const svc=WU.create({store,writer:w,ownerActor:OWNER,env,practice:false,now:()=>clock.t,
  check:async(a,op)=>{calls.checks.push(op);return access==='ok'?{ok:true,cost:1}:{ok:false,code:access};},
  notice:async(a,n)=>{calls.notice.push({a,...n});},settingOn:async()=>setting,pushOn:async()=>pushOn,
  push:{deliver:(a,p)=>{calls.push.push({a,p});return {ok:true};},subscribe:(a,s)=>({ok:true,devices:1,a,s}),unsubscribe:()=>({ok:true,devices:0}),publicKey:null},
  onUsage:async(a,u)=>{calls.usage.push({a,u});}});
 return {store,svc,calls,clock};
}

test('slot: check-in from Sunday 19:00 until Tuesday 12:00, then the update without check-in until Wednesday 12:00; first Sunday = month',()=>{
 assert.equal(WU.slotOf(ams('2026-12-20T18:59:00')),null);
 assert.deepEqual(WU.slotOf(ams('2026-12-20T19:00:00')),{week:'2026-W51',end:'2026-12-20',kind:'week',phase:'invite'});
 assert.equal(WU.slotOf(ams('2026-12-21T21:00:00')).phase,'invite');
 assert.deepEqual(WU.slotOf(ams('2026-12-22T11:59:00')),{week:'2026-W51',end:'2026-12-20',kind:'week',phase:'invite'});
 assert.deepEqual(WU.slotOf(ams('2026-12-22T12:00:00')),{week:'2026-W51',end:'2026-12-20',kind:'week',phase:'fallback'});
 assert.equal(WU.slotOf(ams('2026-12-23T11:00:00')).phase,'fallback');
 assert.equal(WU.slotOf(ams('2026-12-23T12:00:00')),null);
 assert.equal(WU.slotOf(ams('2026-12-25T12:00:00')),null);
 assert.deepEqual(WU.slotOf(ams('2027-01-03T20:00:00')),{week:'2026-W53',end:'2027-01-03',kind:'month',phase:'invite'});
 assert.equal(WU.slotOf(Date.parse('2026-06-07T17:00:00Z')).kind,'month'); // summer time: 19:00 Amsterdam = 17:00 UTC
 assert.equal(WU.slotOf(Date.parse('2026-06-07T16:59:00Z')),null);
});

test('numbers are counted here, without AI: trainings vs plan, records, weight vs target, food days, protein, water',async()=>{
 const {store}=rig();await seed(store,A);
 const st=WU.statsFor(await store.load(A),{kind:'week',end:'2026-12-20'});
 assert.deepEqual({from:st.from,to:st.to,logged:st.logged,workouts:st.workouts,planned:st.planned},{from:'2026-12-14',to:'2026-12-20',logged:true,workouts:3,planned:4});
 assert.deepEqual(st.prs,{count:1,top:[{exercise:'barbell-squat',load:80,reps:5,prev:{load:77.5,reps:5}}]});
 assert.deepEqual(st.weight,{now:82.4,delta:-0.6,target:78,toGo:4.4});
 assert.deepEqual(st.food,{days:2,protein:36,proteinGoal:65}); // (20+40) g and 12 g over 2 days
 assert.deepEqual(st.water,{days:2,avg:1800,goal:2000});assert.equal(st.steps,null);
 const m=WU.statsFor(await store.load(A),{kind:'month',end:'2026-12-20'});
 assert.equal(m.from,'2026-11-23');assert.deepEqual(m.weeks,[0,0,0,3]);assert.equal(m.planned,16);
});

test('Tuesday 12:00 without check-in: one update per member: record, chat message, bell notice, push {lang,topic}; tokens counted, credit untouched',async()=>{
 const {store,svc,calls}=rig();await seed(store,A);
 await svc.tick();await svc.tick();
 const d=await store.load(A);
 assert.equal(d.ai.updated,'2026-W51');assert.equal(d.ai.update.kind,'week');assert.match(d.ai.update.text,/squat 80 kg/);
 assert.equal(d.ai.update.cost.micro,1200*2+150*10);assert.equal(d.ai.update.cost.month,'2026-12');
 assert.equal(d.ai.chat.length,1);assert.equal(d.ai.chat[0].from,'ai');assert.match(d.ai.chat[0].text,/^Je weekupdate/);assert.match(d.ai.chat[0].text,/3 van 4 trainingen/);
 assert.equal(calls.texts.length,1,'idempotent: the second tick does nothing');
 assert.equal(calls.notice.length,1);assert.equal(calls.notice[0].category,'weekupdate');assert.equal(calls.notice[0].key,'weekupdate-2026-W51');
 assert.deepEqual(calls.push,[{a:A,p:{lang:'nl',topic:'weekupdate'}}]);
 assert.deepEqual(calls.usage,[{a:A,u:{input:1200,output:150}}]);
 assert.ok(calls.checks.every(op=>op==='coach_chat'),'only the read-only access check; nothing is spent');
});

test('only with Youri AI consent and Youri AI access (empty credit is fine: the update is free); off in settings = nothing',async()=>{
 for(const [opt,expect] of [[{access:'ai_no_access'},0],[{access:'ai_credit_empty'},1],[{setting:false},0]]){
  const {store,svc,calls}=rig(opt);await seed(store,A);await svc.tick();
  assert.equal((await store.load(A)).ai.chat.length,expect,JSON.stringify(opt));if(!expect)assert.equal(calls.notice.length,0);
 }
 const {store,svc,calls}=rig();await seed(store,A,{consent:false});await svc.tick();
 assert.equal(calls.texts.length,0);assert.equal((await store.load(A)).ai.update,undefined);
 const o=rig();await seed(o.store,OWNER);await o.svc.tick();assert.equal(o.calls.texts.length,0,'never for the owner');
});

test('nothing logged this week: one friendly restart notice without AI, once; nothing after 14 days without activity',async()=>{
 const {store,svc,calls,clock}=rig();await seed(store,A,{days:[]});
 await store.apply(A,(await store.load(A)).revision,[{op:'water',day:'2026-12-11',ml:1000}]);
 await svc.tick();
 assert.equal(calls.texts.length,0);assert.equal(calls.notice.length,1);assert.equal(calls.notice[0].category,'weekupdate');assert.match(calls.notice[0].title,/opnieuw beginnen/);
 const d=await store.load(A);assert.equal(d.ai.chat.length,0);assert.equal(d.ai.update.kind,'restart');assert.equal(d.ai.update.text,null);
 assert.equal(calls.push.length,0,'no push for the restart notice');
 clock.t=TUE+7*864e5;await svc.tick(); // still nothing logged (and 16 days inactive)
 assert.equal(calls.notice.length,1,'at most once');
 const r=rig();await seed(r.store,B,{days:[]});await r.store.apply(B,(await r.store.load(B)).revision,[{op:'water',day:'2026-12-05',ml:1000}]);
 await r.svc.tick();assert.equal(r.calls.notice.length,0,'more than 14 days inactive: nothing');
});

test('Youri\'s monthly cap (FMZ_WEEKUPDATE_MAX_EUR) or a failing Claude: numbers only, still delivered; FMZ_WEEKUPDATE=off stops it all',async()=>{
 const capped=rig({env:{FMZ_WEEKUPDATE_MAX_EUR:'0.001'}});await seed(capped.store,A);await seed(capped.store,B);
 await capped.svc.tick();
 assert.equal(capped.calls.texts.length,1,'the first one used the whole budget (0.0039 > 0.001)');
 const b=await capped.store.load(B);assert.equal(b.ai.update.text,null);assert.match(b.ai.chat[0].text,/3 van 4 trainingen/);
 const down=rig({writer:{weekText:async()=>({ok:false,reason:'claude_unavailable',usage:{input:0,output:0}})}});await seed(down.store,A);await down.svc.tick();
 assert.equal((await down.store.load(A)).ai.update.text,null);assert.equal(down.calls.notice.length,1);
 const none=rig({writer:null});await seed(none.store,A);await none.svc.tick();assert.equal((await none.store.load(A)).ai.update.text,null);
 const off=rig({env:{FMZ_WEEKUPDATE:'off'}});await seed(off.store,A);await off.svc.tick();
 assert.equal((await off.store.load(A)).ai.update,undefined);
 assert.equal(WU.capMicro({}),25000000);assert.equal(WU.capMicro({FMZ_WEEKUPDATE_MAX_EUR:'x'}),25000000);assert.equal(WU.capMicro({FMZ_WEEKUPDATE_MAX_EUR:'3.5'}),3500000);
});

test('first Sunday of the month: the month review over 4 weeks, pointing to an open 4-week evaluation',async()=>{
 const t=ams('2027-01-05T13:30:00');
 const {store,svc,calls}=rig({t});await seed(store,A,{days:['2026-12-29','2026-12-31']});
 await store.apply(A,(await store.load(A)).revision,[{op:'plan_put',kind:'training',plan:{...TPLAN,id:'ai-t2'},source:'ai',at:ams('2026-11-20T10:00:00')}]);
 await svc.tick();
 assert.equal(calls.texts[0].kind,'month');assert.equal(calls.texts[0].evaluation,true);assert.equal(calls.texts[0].stats.weeks.length,4);
 const d=await store.load(A);assert.equal(d.ai.update.kind,'month');assert.match(d.ai.chat[0].text,/^Je maandterugblik/);
 assert.match(calls.notice[0].title,/maandterugblik/);
});

test('member operations: read the update (not the restart), practice button only in practice mode, push device',async()=>{
 const {store,svc}=rig();await seed(store,A);
 assert.deepEqual(await svc.handle(A,{operation:'weekupdate_read',input:{}}),{ok:true,update:null,checkin:null,practice:false,push:{key:null}});
 await svc.tick();
 const r=await svc.handle(A,{operation:'weekupdate_read',input:{language:'en'}});
 assert.equal(r.update.kind,'week');assert.equal(r.update.week,'2026-W51');assert.equal(r.update.cost,undefined,'Youri\'s cost is not shown to the member');
 assert.equal((await svc.handle(A,{operation:'weekupdate_now',input:{kind:'week'}})).code,'practice_only');
 const sub={endpoint:'https://fcm.googleapis.com/fcm/send/x',keys:{p256dh:'B'.repeat(87),auth:'a'.repeat(22)}};
 assert.equal((await svc.handle(A,{operation:'weekupdate_push',input:{subscription:sub}})).ok,true);
 assert.equal((await svc.handle(A,{operation:'weekupdate_push',input:{subscription:sub,x:1}})).code,'request_invalid');
 assert.equal((await svc.handle('nope',{operation:'weekupdate_read',input:{}})).code,'request_invalid');
});

test('practice mode: "Maak nu" makes an update right away (any day), also again, in the member\'s language',async()=>{
 const store=S.memory(),texts=[];await seed(store,A);
 const svc=WU.create({store,writer:{weekText:async x=>{texts.push(x);return {ok:true,text:'(Practice mode) Good.',usage:{input:0,output:0}};}},ownerActor:OWNER,env:{},practice:true,
  now:()=>ams('2026-12-23T11:00:00'),check:async()=>({ok:true}),notice:async()=>{},settingOn:async()=>true,pushOn:async()=>false,push:null,onUsage:async()=>{}});
 await svc.handle(A,{operation:'weekupdate_read',input:{language:'en'}});
 const r=await svc.handle(A,{operation:'weekupdate_now',input:{kind:'month'}});
 assert.equal(r.ok,true);assert.equal(r.update.kind,'month');assert.equal(texts[0].lang,'en');
 assert.equal((await svc.handle(A,{operation:'weekupdate_now',input:{kind:'week'}})).update.kind,'week');
 const d=await store.load(A);assert.equal(d.ai.chat.length,2);assert.match(d.ai.chat[0].text,/^Your monthly review/);
 assert.equal((await svc.handle(A,{operation:'weekupdate_now',input:{kind:'year'}})).code,'request_invalid');
});

const ANSWERS={energy:4,sleep:3,stress:2,hunger:3,training:5,adherence:4,weight:82.1,waist:91,note:'Drukke week op het werk.'};
test('Sunday 19:00: "Je check-in staat klaar" (bell + push {lang,topic}), once; not for members inactive for 14 days',async()=>{
 const {store,svc,calls,clock}=rig({t:SUN});await seed(store,A);await seed(store,B,{days:[]});
 await svc.tick();clock.t+=3600e3;await svc.tick();
 assert.deepEqual((await store.load(A)).ai.invite,{week:'2026-W51',kind:'week',end:'2026-12-20'});
 assert.equal((await store.load(B)).ai.invite,undefined,'B has not logged anything for 19 days');
 assert.equal(calls.notice.length,1);assert.equal(calls.notice[0].category,'weekupdate');assert.match(calls.notice[0].title,/check-in staat klaar/);
 assert.deepEqual(calls.push,[{a:A,p:{lang:'nl',topic:'checkin'}}]);assert.equal(calls.texts.length,0,'no AI before the answers');
 const r=await svc.handle(A,{operation:'weekupdate_read',input:{}});
 assert.deepEqual(r.checkin,{week:'2026-W51',kind:'week',evaluation:false});
});
test('the member sends the check-in: answers stored (format for other modules), weight/waist in body, Youri AI answers in the fixed format in the chat',async()=>{
 const {store,svc,calls,clock}=rig({t:SUN});await seed(store,A);await svc.tick();
 clock.t=ams('2026-12-21T08:00:00');
 const r=await svc.handle(A,{operation:'checkin_send',input:ANSWERS});
 assert.equal(r.ok,true);assert.equal(r.checkin,null);assert.equal(r.update.kind,'week');
 const d=await store.load(A);
 assert.deepEqual(d.checkins,[{week:'2026-W51',energy:4,sleep:3,stress:2,hunger:3,training:5,adherence:4,note:'Drukke week op het werk.'}]);
 assert.deepEqual(d.body.find(b=>b.day==='2026-12-21'),{day:'2026-12-21',weight:82.1,waist:91,chest:null,hips:null});
 assert.equal(calls.texts.length,1);assert.deepEqual(calls.texts[0].checkin,{energy:4,sleep:3,stress:2,hunger:3,training:5,adherence:4,weight:82.1,waist:91,note:'Drukke week op het werk.'});
 assert.deepEqual(d.ai.chat.map(m=>m.from),['lid','ai']);assert.match(d.ai.chat[0].text,/^Mijn check-in: energie 4\/5/);assert.match(d.ai.chat[1].text,/^Je weekupdate/);
 assert.equal(d.ai.updated,'2026-W51');assert.equal(calls.usage.length,1);assert.ok(calls.checks.every(op=>op==='coach_chat'));
 assert.equal((await svc.handle(A,{operation:'checkin_send',input:ANSWERS})).code,'no_checkin_open','one check-in per week');
 clock.t=TUE;await svc.tick();assert.equal(calls.texts.length,1,'no extra update on Tuesday');
 for(const bad of [{...ANSWERS,energy:6},{...ANSWERS,note:'x'.repeat(401)},{...ANSWERS,weight:'80'},{...ANSWERS,extra:1}])
  assert.equal((await svc.handle(A,{operation:'checkin_send',input:bad})).code,'request_invalid');
});
test('not filled in before Tuesday 12:00: the update from the numbers alone; a late check-in is still stored (review 2026-12-22)',async()=>{
 const {store,svc,calls,clock}=rig({t:SUN});await seed(store,A);await svc.tick();
 clock.t=TUE;await svc.tick();
 assert.equal(calls.texts.length,1);assert.equal(calls.texts[0].checkin,null);
 assert.equal((await svc.handle(A,{operation:'weekupdate_read',input:{}})).checkin.week,'2026-W51');
 assert.equal((await svc.handle(A,{operation:'checkin_send',input:ANSWERS})).received,'stored');assert.equal(calls.texts.length,1);
});
test('month check-in with an open 4-week evaluation: combined, the evaluation counts as done (not asked twice)',async()=>{
 const {store,svc,calls,clock}=rig({t:ams('2027-01-03T19:10:00')});await seed(store,A,{days:['2026-12-29','2026-12-31']});
 await store.apply(A,(await store.load(A)).revision,[{op:'plan_put',kind:'training',plan:{...TPLAN,id:'ai-t2'},source:'ai',at:ams('2026-11-20T10:00:00')}]);
 await svc.tick();
 assert.deepEqual((await svc.handle(A,{operation:'weekupdate_read',input:{}})).checkin,{week:'2026-W53',kind:'month',evaluation:true});
 assert.match(calls.notice[0].title,/maandcheck-in/);
 clock.t=ams('2027-01-04T09:00:00');await svc.handle(A,{operation:'checkin_send',input:{...ANSWERS,weight:null,waist:null}});
 assert.equal(calls.texts[0].kind,'month');assert.equal(calls.texts[0].evaluation,true);
 const d=await store.load(A);assert.equal(d.ai.checked,ams('2027-01-04T09:00:00'));assert.equal(d.ai.update.kind,'month');
});
test('practice: open a check-in now; outside practice mode refused',async()=>{
 const p=rig({t:ams('2026-12-23T15:00:00')});await seed(p.store,A);
 assert.equal((await p.svc.handle(A,{operation:'checkin_now',input:{kind:'week'}})).code,'practice_only');
 const store=S.memory();await seed(store,A);
 const svc=WU.create({store,writer:WU_TEXT.sim(),ownerActor:OWNER,env:{},practice:true,now:()=>ams('2026-12-23T15:00:00'),check:async()=>({ok:true}),notice:async()=>{},onUsage:async()=>{}});
 const r=await svc.handle(A,{operation:'checkin_now',input:{kind:'month'}});
 assert.deepEqual(r.checkin,{week:'2026-W52',kind:'month',evaluation:false});
 const s=await svc.handle(A,{operation:'checkin_send',input:ANSWERS});
 assert.equal(s.ok,true);assert.match(s.update.text,/Wat ging goed:/);assert.match(s.update.text,/Focus volgende week:/);
});
test('PT client (Youri is the coach): the same check-in, answers only stored for Youri; no AI answer, no AI update, no Youri AI consent needed',async()=>{
 const store=S.memory(),texts=[],notices=[];await seed(store,A,{consent:false});
 const clock={t:SUN};
 const svc=WU.create({store,writer:{weekText:async x=>{texts.push(x);return {ok:true,text:'x',usage:{input:1,output:1}};}},ownerActor:OWNER,env:{},now:()=>clock.t,
  isPt:async a=>a===A,check:async()=>({ok:true}),notice:async(a,n)=>{notices.push(n);},onUsage:async()=>{}});
 await svc.tick();
 assert.match(notices[0].body,/Youri je check-in bekijken/);
 const r=await svc.handle(A,{operation:'weekupdate_read',input:{}});assert.deepEqual([r.checkin,r.pt],[{week:'2026-W51',kind:'week',evaluation:false},true]);
 const s=await svc.handle(A,{operation:'checkin_send',input:ANSWERS});
 assert.equal(s.received,'youri');assert.equal(s.checkin,null);assert.equal(s.update,null);
 const d=await store.load(A);assert.equal(d.checkins.length,1);assert.equal(d.ai.chat.length,0);assert.equal(d.ai.update,undefined);
 clock.t=TUE;await svc.tick();assert.equal(texts.length,0,'never an AI text for a PT client');
 // a PT client who did not fill it in: no AI update on Tuesday either
 const s2=S.memory();await seed(s2,B);const t2=[];
 const v2=WU.create({store:s2,writer:{weekText:async x=>{t2.push(x);return {ok:true,text:'x',usage:{input:1,output:1}};}},ownerActor:OWNER,env:{},now:()=>TUE,isPt:async()=>true,check:async()=>({ok:true}),notice:async()=>{},onUsage:async()=>{}});
 await v2.tick();assert.equal(t2.length,0);assert.equal((await s2.load(B)).ai.update,undefined);
});
test('review 2026-12-22: a day with logged sets but no "klaar" tap counts as a training (week and month)',()=>{
 const WU2=require('./weekupdate.cjs');
 const d={log:{'2026-12-14':{done:['own:p:mon'],sets:{}},'2026-12-16':{done:[],sets:{'own:p:wed:0:1':{load:20,reps:8,rpe:null}}},'2026-12-18':{done:[],sets:{},meals:{}}}};
 assert.equal(WU2.statsFor(d,{kind:'week',end:'2026-12-20'}).workouts,2);
 const m=WU2.statsFor(d,{kind:'month',end:'2026-12-20'});assert.equal(m.workouts,2);assert.equal(m.weeks.reduce((a,b)=>a+b,0),2);
});
test('review 2026-12-22: German texts say "Klicks", not "Tipps" (taps)',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'weekupdate.cjs'),'utf8')+require('node:fs').readFileSync(require('node:path').join(__dirname,'..','member_v1','weekupdate.js'),'utf8');
 assert.doesNotMatch(src,/paar Tipps/);assert.match(src,/paar Klicks/);
});
test('testronde 3: on the proef server the practice buttons are only for whom the server allows (Youri testing), never for a regular member',async()=>{
 const store=S.memory();await seed(store,A);await seed(store,B);
 const svc=WU.create({store,writer:WU_TEXT.sim(),ownerActor:OWNER,env:{},practice:true,practiceFor:async a=>a===B,now:()=>ams('2026-12-23T15:00:00'),check:async()=>({ok:true}),notice:async()=>{},onUsage:async()=>{}});
 const member=await svc.handle(A,{operation:'weekupdate_read',input:{}});
 assert.equal(member.practice,false,'a regular member sees no Oefenmodus text or buttons');
 assert.equal((await svc.handle(A,{operation:'weekupdate_now',input:{kind:'week'}})).code,'practice_only');
 assert.equal((await svc.handle(A,{operation:'checkin_now',input:{kind:'month'}})).code,'practice_only');
 assert.equal((await svc.handle(B,{operation:'weekupdate_read',input:{}})).practice,true);
 assert.equal((await svc.handle(B,{operation:'checkin_now',input:{kind:'week'}})).ok,true);
});
test('testronde 3: the practice text never says "Claude" to a member',async()=>{
 const text=require('node:fs').readFileSync(require('node:path').join(__dirname,'sim.cjs'),'utf8')+require('node:fs').readFileSync(require('node:path').join(__dirname,'weekupdate_text.cjs'),'utf8');
 const shown=[...text.matchAll(/'\((?:Oefenmodus|Practice mode|Übungsmodus)[^']*'/g)].map(m=>m[0]);
 assert.ok(shown.length>0);for(const s of shown)assert.doesNotMatch(s,/Claude/,s);
});
