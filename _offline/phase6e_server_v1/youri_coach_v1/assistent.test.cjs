'use strict';
// PT-assistent: concepts for Youri about his PT clients; nothing reaches the client without his click.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),AS=require('./assistent.cjs'),AT=require('./assistent_text.cjs'),Svc=require('../member_v1/service.cjs');
const A='1a000000-0000-4000-8000-000000000001',B='1a000000-0000-4000-8000-000000000002',C='1a000000-0000-4000-8000-000000000003',OWNER='1a000000-0000-4000-8000-0000000000ff';
const ams=s=>Date.parse(s+'+01:00');
const MON=ams('2026-12-21T09:00:00'),TUE=ams('2026-12-22T12:30:00');
const CONSENT={version:'2026-12-20',at:ams('2026-12-01T10:00:00'),photos:false};
const TPLAN={id:'own-t1',name:'Drie dagen',days:['mon','wed','fri'].map(day=>({day,exercises:[{slug:'barbell-squat',sets:3,reps:{min:5,max:8},rest:90,load:null}]}))};
const CHECKIN={week:'2026-W51',energy:2,sleep:2,stress:4,hunger:3,training:3,adherence:3,note:'Zware week'};

async function seed(store,key,{consent=true,checkin=true,since=ams('2026-12-10T10:00:00')}={}){
 const muts=[...(consent?[{op:'ai_consent',consent:CONSENT}]:[]),{op:'plan_put',kind:'training',plan:TPLAN,source:'trainer',at:since},
  {op:'workout_done',day:'2026-12-15',workout:'own:own-t1:mon'},{op:'workout_done',day:'2026-12-17',workout:'own:own-t1:wed'},
  {op:'checkin_invite',record:{week:'2026-W51',kind:'week',end:'2026-12-20'}},...(checkin?[{op:'checkin_put',record:CHECKIN}]:[])];
 const d=await store.load(key);await store.apply(key,d.revision,muts);
}
function rig({t=MON,env={},writer,pts=[A,B],clientsList,practice=null}={}){
 const store=S.memory(),calls={drafts:[],usage:[],sent:[],notice:[]},clock={t};
 const w=writer===undefined?{draft:async x=>{calls.drafts.push(x);return {ok:true,summary:'Zware week, energie laag.',message:'Hoi! Rustig aan deze week.',usage:{input:1000,output:100}};}}:writer;
 const svc=AS.create({store,writer:w,ownerActor:OWNER,env,now:()=>clock.t,practice,
  isPt:async a=>{if(a===C)throw Error('billing down');return pts.includes(a);},
  clients:async()=>clientsList||pts.map(member=>({member,consent:true})),
  reply:async(m,text)=>{calls.sent.push({m,text});return {ok:true};},notice:async(m,n)=>{calls.notice.push({m,...n});},
  langFor:a=>a===B?'en':'nl',nameFor:a=>({[A]:'Anna',[B]:'Bram'})[a]||null,onUsage:async(a,u)=>{calls.usage.push({a,u});}});
 return {store,svc,calls,clock};
}
const own=(svc,op,input={})=>svc.handle(OWNER,{operation:op,input});

test('check-in of a PT client: one concept for Youri (summary + message), cost for Youri, never twice',async()=>{
 const {store,svc,calls}=rig();await seed(store,A);
 const r=await svc.onCheckin(A,{week:'2026-W51',end:'2026-12-20',kind:'week'});
 assert.equal(r.ok,true);
 assert.equal(calls.drafts.length,1);assert.equal(calls.drafts[0].kind,'checkin');assert.equal(calls.drafts[0].checkin.energy,2);assert.equal(calls.drafts[0].lang,'nl');
 assert.equal(calls.drafts[0].stats.workouts,2);
 const d=await store.load(A);
 assert.equal(d.assistent.drafts.length,1);const x=d.assistent.drafts[0];
 assert.deepEqual([x.key,x.kind,x.summary,x.message,x.msg],['checkin:2026-W51','checkin','Zware week, energie laag.','Hoi! Rustig aan deze week.','open']);
 assert.deepEqual(d.youriCost,{month:'2026-12',micro:1000*2+100*10});
 assert.deepEqual(calls.usage,[{a:A,u:{input:1000,output:100}}]);
 assert.equal((await svc.onCheckin(A,{week:'2026-W51',end:'2026-12-20',kind:'week'})).code,'already_done');
 assert.equal(calls.drafts.length,1,'no second AI call for the same check-in');
 assert.equal(d.ai.chat.length,0);assert.equal(d.messages.length,0,'nothing sent to the client');
});

test('no concept: not a PT client, unsure who it is, no AI consent, switched off, or no AI at all',async()=>{
 const {store,svc,calls}=rig();await seed(store,A,{consent:false});await seed(store,C);
 const D='1a000000-0000-4000-8000-000000000004';await seed(store,D);
 assert.equal((await svc.onCheckin(A,{week:'2026-W51',end:'2026-12-20'})).code,'consent_required');
 assert.equal((await svc.onCheckin(D,{week:'2026-W51',end:'2026-12-20'})).code,'not_pt');
 assert.equal((await svc.onCheckin(C,{week:'2026-W51',end:'2026-12-20'})).code,'not_pt','an error while checking is never treated as PT');
 assert.equal(calls.drafts.length,0);
 const ns=AS.create({store,writer:AT.sim(),ownerActor:OWNER,isPt:async()=>true,shares:async()=>false,now:()=>MON});
 const E='1a000000-0000-4000-8000-000000000005';await seed(store,E);
 assert.equal((await ns.onCheckin(E,{week:'2026-W51',end:'2026-12-20'})).code,'no_sharing','the client did not share data with Youri');
 const off=rig({env:{FMZ_PT_ASSISTENT:'off'}});await seed(off.store,A);
 assert.equal((await off.svc.onCheckin(A,{week:'2026-W51',end:'2026-12-20'})).code,'assistent_off');
 const r=await own(off.svc,'assistent_read');assert.equal(r.on,false);assert.equal(r.members[0].state,'uit');
 const none=rig({writer:null});await seed(none.store,A);assert.equal((await none.svc.onCheckin(A,{week:'2026-W51'})).code,'assistent_off');
});

test('month cap shared with the weekupdate: above it no AI call (no draft without text or adjustment)',async()=>{
 const {store,svc,calls}=rig({env:{FMZ_WEEKUPDATE_MAX_EUR:'0.001'}});await seed(store,A);await seed(store,B);
 await store.apply(B,(await store.load(B)).revision,[{op:'youri_cost',month:'2026-12',micro:1000}]); // e.g. a weekupdate elsewhere
 assert.equal((await svc.onCheckin(A,{week:'2026-W51',end:'2026-12-20'})).code,'no_draft');
 assert.equal(calls.drafts.length,0);
});

test('a chat question: concept with all open questions; a newer question closes the older concept',async()=>{
 const {store,svc,calls}=rig();await seed(store,A);
 const member=Svc.create({store,isClient:async()=>true,ownerActor:OWNER,now:()=>MON});
 await member.handle(A,{operation:'member_chat_send',text:'Mag ik morgen rusten?'});
 let d=await store.load(A);const m1=d.messages.at(-1).id;
 assert.equal((await svc.onChat(A,m1)).ok,true);
 assert.deepEqual(calls.drafts[0].questions,['Mag ik morgen rusten?']);assert.deepEqual(calls.drafts[0].adjust,[],'no schema change after a chat question');
 await member.handle(A,{operation:'member_chat_send',text:'En hoeveel eiwit?'});
 d=await store.load(A);await svc.onChat(A,d.messages.at(-1).id);
 assert.deepEqual(calls.drafts[1].questions,['Mag ik morgen rusten?','En hoeveel eiwit?']);
 d=await store.load(A);assert.deepEqual(d.assistent.drafts.map(x=>[x.kind,x.msg]),[['chat','closed'],['chat','open']]);
 assert.equal((await own(svc,'assistent_read')).waiting,1);
});

test('Tuesday 12:00: the weekly concept for PT clients without one (from the numbers), once',async()=>{
 const {store,svc,calls,clock}=rig({t:TUE});await seed(store,A,{checkin:false});await seed(store,B);
 await svc.onCheckin(B,{week:'2026-W51',end:'2026-12-20'});
 const r=await svc.tick();
 assert.equal(r.made,1);assert.deepEqual(calls.drafts.map(x=>x.kind),['checkin','week']);
 assert.equal((await store.load(A)).assistent.drafts[0].key,'week:2026-W51');
 clock.t+=3600e3;assert.equal((await svc.tick()).made,0);
 clock.t=ams('2026-12-23T13:00:00');assert.equal((await svc.tick()).made,0,'outside the slot'); // (12-24 would be 7 quiet days: a 'stil' concept)
});

test('owner only: a member can never read or act on concepts, not even their own; member reads never show them',async()=>{
 const {store,svc}=rig();await seed(store,A);await svc.onCheckin(A,{week:'2026-W51',end:'2026-12-20'});
 for(const op of AS.OPS)assert.equal((await svc.handle(A,{operation:op,input:{}})).code,'owner_only');
 const member=Svc.create({store,isClient:async()=>true,ownerActor:OWNER,now:()=>MON});
 for(const op of ['member_read','member_chat_read'])assert.doesNotMatch(JSON.stringify(await member.handle(A,{operation:op})),/Rustig aan deze week|assistent/);
 const Coach=require('./service.cjs').create({store,mode:'off',check:async()=>({ok:true}),spend:async()=>({ok:true}),slugs:new Set(),ownerActor:OWNER});
 assert.doesNotMatch(JSON.stringify(await Coach.handle(A,{operation:'coach_read',input:{}})),/Rustig aan deze week|assistent/);
 const WU=require('./weekupdate.cjs').create({store,ownerActor:OWNER,check:async()=>({ok:true}),isPt:async()=>true});
 assert.doesNotMatch(JSON.stringify(await WU.handle(A,{operation:'weekupdate_read',input:{}})),/Rustig aan deze week|assistent/);
});

test('owner read: waiting count, per client the concepts, "geen toestemming" without AI consent, nothing read without data sharing',async()=>{
 const D='1a000000-0000-4000-8000-000000000004';
 const {store,svc}=rig({pts:[A,B,D],clientsList:[{member:A,consent:true},{member:B,consent:true},{member:D,consent:false}]});
 await seed(store,A);await seed(store,B,{consent:false});await seed(store,D);
 await svc.onCheckin(A,{week:'2026-W51',end:'2026-12-20'});
 const r=await own(svc,'assistent_read');
 assert.equal(r.ok,true);assert.equal(r.waiting,1);assert.equal(r.practice,false);
 assert.deepEqual(r.members.map(m=>[m.name,m.state,m.drafts.length]),[['Anna','aan',1],['Bram','geen_toestemming',0],['Lid','geen_inzage',0]]);
 assert.equal(r.members[0].drafts[0].message,'Hoi! Rustig aan deze week.');
});

test('Versturen / Aanpassen: goes as Youri through the reply route, once; Weggooien',async()=>{
 const {store,svc,calls}=rig();await seed(store,A);await svc.onCheckin(A,{week:'2026-W51',end:'2026-12-20'});
 const id=(await store.load(A)).assistent.drafts[0].id;
 assert.equal((await own(svc,'assistent_send',{member:A,id,text:'  '})).code,'request_invalid');
 assert.equal((await own(svc,'assistent_send',{member:A,id,text:'x'.repeat(1001)})).code,'request_invalid');
 assert.equal((await own(svc,'assistent_send',{member:A,id,text:'Hoi! Aangepast door mij.'})).ok,true);
 assert.deepEqual(calls.sent,[{m:A,text:'Hoi! Aangepast door mij.'}]);
 assert.equal((await own(svc,'assistent_send',{member:A,id,text:'nog een keer'})).code,'not_found');assert.equal(calls.sent.length,1);
 assert.equal((await store.load(A)).assistent.drafts[0].msg,'sent');
 assert.equal((await own(svc,'assistent_read')).waiting,0);
 // throw away
 await svc.onChat(A,'m-x');await store.apply(A,(await store.load(A)).revision,[{op:'msg_put',record:{id:'m-q',from:'lid',text:'Vraag?',at:MON,seen:false}}]);
 assert.equal((await svc.onChat(A,'m-q')).ok,true);
 const id2=(await store.load(A)).assistent.drafts.at(-1).id;
 assert.equal((await own(svc,'assistent_discard',{member:A,id:id2,part:'msg',index:null})).ok,true);
 assert.equal((await own(svc,'assistent_discard',{member:A,id:id2,part:'msg',index:null})).code,'not_found');
 assert.equal(calls.sent.length,1);
 // the reply route refuses (no PT relation any more): stays open
 const r2=rig();r2.svc;await seed(r2.store,A);
 const s2=AS.create({store:r2.store,writer:AT.sim(),ownerActor:OWNER,isPt:async()=>true,now:()=>MON,reply:async()=>({ok:false,code:'no_relation'})});
 await s2.onCheckin(A,{week:'2026-W51',end:'2026-12-20'});const id3=(await r2.store.load(A)).assistent.drafts[0].id;
 assert.equal((await s2.handle(OWNER,{operation:'assistent_send',input:{member:A,id:id3,text:'Hoi'}})).code,'no_relation');
 assert.equal((await r2.store.load(A)).assistent.drafts[0].msg,'open');
});

test('an adjustment (bijsturen, aan youri): Accepteren makes an open proposal from Youri the client confirms; Weggooien',async()=>{
 // two check-ins in a row with low energy -> the lighter week (bijsturen 'licht')
 const {store,svc,calls}=rig({t:ams('2026-12-21T09:00:00')});await seed(store,A);
 await store.apply(A,(await store.load(A)).revision,[{op:'checkin_put',record:{...CHECKIN,week:'2026-W50'}}]);
 await svc.onCheckin(A,{week:'2026-W51',end:'2026-12-20'});
 assert.deepEqual(calls.drafts[0].adjust.length,1);assert.match(calls.drafts[0].adjust[0],/lichtere week/);
 let d=await store.load(A);const x=d.assistent.drafts[0];
 assert.equal(x.adjust[0].soort,'licht');assert.equal(x.adjust[0].kind,'adjust_training');assert.ok(d.ai.bijsturen.licht,'counted: not proposed again within a week');
 assert.equal(d.ai.proposals.length,0,'nothing for the client yet');
 const v=(await own(svc,'assistent_read')).members[0].drafts[0];
 assert.equal(v.adjust[0].state,'open');assert.match(v.adjust[0].text,/lichtere week/);
 assert.equal((await own(svc,'assistent_accept',{member:A,id:x.id,index:0})).ok,true);
 d=await store.load(A);
 assert.equal(d.ai.proposals.length,1);const p=d.ai.proposals[0];
 assert.deepEqual([p.kind,p.status,p.data.van,p.data.bijsturen],['adjust_training','open','youri','licht']);
 assert.equal(d.plans.training.id,'own-t1','the schema itself is not changed: the client confirms');
 assert.equal(calls.notice.length,1);assert.equal(calls.notice[0].m,A);assert.equal(calls.notice[0].title,'Youri heeft een voorstel voor je');
 assert.equal((await own(svc,'assistent_accept',{member:A,id:x.id,index:0})).code,'not_found');
 // the client says yes in the app: the schema is now "Van Youri"
 const Coach=require('./service.cjs').create({store,mode:'off',check:async()=>({ok:true}),spend:async()=>({ok:true}),slugs:new Set(['barbell-squat']),ownerActor:OWNER,isClient:async()=>true,now:()=>ams('2026-12-21T10:00:00')});
 const ans=await Coach.handle(A,{operation:'coach_answer',input:{id:p.id,yes:true}});assert.equal(ans.ok,true);
 d=await store.load(A);assert.equal(d.plans.training.source,'trainer');assert.match(d.plans.training.id,/^bs-licht-/);
});

test('adjustment: schema changed meanwhile -> refused and closed; throw away an adjustment',async()=>{
 const {store,svc}=rig();await seed(store,A);
 await store.apply(A,(await store.load(A)).revision,[{op:'checkin_put',record:{...CHECKIN,week:'2026-W50'}}]);
 await svc.onCheckin(A,{week:'2026-W51',end:'2026-12-20'});
 let x=(await store.load(A)).assistent.drafts[0];
 await store.apply(A,(await store.load(A)).revision,[{op:'plan_put',kind:'training',plan:{...TPLAN,id:'own-t2'},source:'zelf',at:MON}]);
 assert.equal((await own(svc,'assistent_accept',{member:A,id:x.id,index:0})).code,'plan_changed');
 assert.equal((await store.load(A)).assistent.drafts[0].adjust[0].state,'closed');
 assert.equal((await own(svc,'assistent_discard',{member:A,id:x.id,part:'adjust',index:0})).code,'not_found');
 assert.equal((await own(svc,'assistent_accept',{member:A,id:x.id,index:2})).code,'request_invalid');
});

test('practice (sim): "Oefen" makes Sanne Proef a concept; outside practice mode refused',async()=>{
 const {svc}=rig();assert.equal((await own(svc,'assistent_oefen')).code,'practice_only');
 const store=S.memory();let seeded=0;
 const practice={seed:async()=>{seeded++;const d=await store.load(A);if(!d.revision)await seed(store,A,{checkin:false});
  const w=S.isoWeek('2026-12-21');const doc=await store.load(A);if(!(doc.checkins||[]).some(c=>c.week===w))await store.apply(A,doc.revision,[{op:'checkin_put',record:{...CHECKIN,week:w}}]);return A;}};
 const p=AS.create({store,writer:AT.sim(),ownerActor:OWNER,practice,isPt:async()=>true,clients:async()=>[{member:A,consent:true}],nameFor:()=>'Sanne Proef',now:()=>MON});
 const r=await p.handle(OWNER,{operation:'assistent_oefen',input:{}});
 assert.equal(r.ok,true);assert.equal(r.practice,true);assert.equal(r.waiting,1);
 assert.match(r.members[0].drafts[0].summary,/Oefenmodus/);assert.equal(r.members[0].name,'Sanne Proef');
 assert.equal((await p.handle(OWNER,{operation:'assistent_oefen',input:{}})).waiting,2,'again: a new practice concept');
 assert.equal(seeded,2);
});

test('practice seed: Sanne Proef (synthetic) with AI consent, a schema, some logs and this week\'s check-in; again = no duplicates',async()=>{
 const store=S.memory(),t=ams('2026-12-23T10:00:00');
 const who=await AS.proefSeed({store,now:()=>t,catalog:[{slug:'barbell-squat'},{slug:'push-up'},{slug:'plank'}]});
 assert.equal(who,AS.PROEF_SANNE);
 let d=await store.load(who);
 assert.ok(d.ai.consent);assert.equal(d.plans.training.source,'trainer');assert.equal(d.checkins.at(-1).week,'2026-W52');
 assert.deepEqual(d.ai.invite,{week:'2026-W52',kind:'week',end:'2026-12-27'});
 const rev=d.revision;await AS.proefSeed({store,now:()=>t,catalog:[{slug:'barbell-squat'}]});
 d=await store.load(who);assert.equal(d.revision,rev,'nothing written twice');assert.equal(d.checkins.length,1);
 const p=AS.create({store,writer:AT.sim(),ownerActor:OWNER,isPt:async()=>true,now:()=>t,practice:{seed:()=>AS.proefSeed({store,now:()=>t,catalog:[]})},
  clients:async()=>[{member:who,consent:true}],nameFor:()=>'Sanne Proef'});
 const r=await p.handle(OWNER,{operation:'assistent_oefen',input:{}});
 assert.equal(r.waiting,1);assert.match(r.members[0].drafts[0].summary,/energie 2\/5/);
});

// Wie haakt af (wens-meldingen 2026-12-22): 7+ days nothing logged -> one short concept 'stil' for Youri, with the first name
// put in here (not sent to Claude); only with sharing + AI consent; at most one per 7 days; never sent without Youri.
test('stil: a PT client quiet for 7+ days gets one short concept "Hoi Anna, ..." for Youri',async()=>{
 const {store,svc,calls,clock}=rig({t:ams('2026-12-26T10:00:00')});await seed(store,A);await seed(store,B,{consent:false});
 const r=await svc.tick();assert.equal(r.made,1);
 const stil=calls.drafts.filter(x=>x.kind==='stil');assert.equal(stil.length,1);assert.equal(stil[0].stats.days_quiet,9);
 assert.doesNotMatch(JSON.stringify(stil[0]),/Anna/,'no name to Claude');
 const x=(await store.load(A)).assistent.drafts.find(y=>y.kind==='stil');
 assert.equal(x.key,'stil:2026-12-17');assert.equal(x.message,'Hoi Anna, Rustig aan deze week.');assert.deepEqual(x.adjust,[]);
 assert.equal(calls.sent.length,0,'nothing reaches the client without Youri');
 clock.t=ams('2026-12-27T10:00:00');assert.equal((await svc.tick()).made,0,'once');
 const read=await own(svc,'assistent_read');assert.equal(read.members.find(m=>m.member===A).drafts[0].kind,'stil');
});
test('stil: not without data sharing, not under 7 days',async()=>{
 const a=rig({t:ams('2026-12-26T10:00:00'),clientsList:[{member:A,consent:false}]});await seed(a.store,A);
 assert.equal((await a.svc.tick()).made,0);
 const b=rig({t:ams('2026-12-23T13:00:00')});await seed(b.store,A);
 assert.equal((await b.svc.tick()).made,0);
});
test('stil: practice text (no Claude) and the greeting with the first name',async()=>{
 const out=await AT.sim().draft({kind:'stil',lang:'nl',stats:{days_quiet:10}});
 assert.match(out.summary,/10 dagen/);assert.match(out.message,/^\(Oefenmodus, geen echte Claude\) Hoi, ik zag dat het even stil is/);
});
test('review r7: without the client\'s health consent the health lines of the intake message never go to Claude',async()=>{
 const G=require('../member_v1/gezondheid_toestemming.cjs');
 for(const consent of [false,true]){
  const {store,svc,calls}=rig();await seed(store,A);
  if(consent){const d0=await store.load(A);await store.apply(A,d0.revision,[{op:'health_consent',consent:true,version:G.VERSION,at:MON-1000}]);}
  const member=Svc.create({store,isClient:async()=>true,ownerActor:OWNER,now:()=>MON});
  await member.handle(A,{operation:'member_chat_send',text:'Mijn intake voor Youri\nDoel: Fitter worden\nGezondheid: hoge bloeddruk, diabetes\nWens: sterker'});
  const d=await store.load(A);assert.equal((await svc.onChat(A,d.messages.at(-1).id)).ok,true);
  const sent=JSON.stringify([calls.drafts[0].questions,calls.drafts[0].chat]);
  if(consent)assert.match(sent,/hoge bloeddruk/);
  else{assert.doesNotMatch(sent,/hoge bloeddruk|diabetes/);assert.match(sent,/Wens: sterker/);}
 }
});
