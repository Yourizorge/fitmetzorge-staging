'use strict';
// coach_v1 service over real billing_v1, growth_v1, achieve_v1, geld_v1 fronts (memory stores, simulated clock).
const test=require('node:test'),assert=require('node:assert/strict');
const BF=require('../billing_v1/front.cjs'),C=require('../billing_v1/copy.cjs'),GF=require('../growth_v1/front.cjs'),
 AF=require('../achieve_v1/front.cjs'),GeldF=require('../geld_v1/front.cjs'),CF=require('./front.cjs'),S=require('./store.cjs');
const OWNER=BF.OWNER_ACTOR,DAY=86400000;
const A='16000000-0000-4000-8000-000000000001',B='16000000-0000-4000-8000-000000000002',
 P='16000000-0000-4000-8000-000000000003',Q='16000000-0000-4000-8000-000000000004',TB='16000000-0000-4000-8000-0000000000b2';
const names={[A]:'anna@example.invalid',[B]:'bas@example.invalid',[P]:'piet@example.invalid',[Q]:'quinn@example.invalid',[OWNER]:'youri@example.invalid'};
const consent={immediateStart:true,textVersion:C.CONSENT_VERSION};
const VIEW={health:false,recovery:{reported:'good',health:'none'},workouts:[{at:1,sets:4}],intakes:1,plan_version:2,review:'ready'};

function setup({lang=()=>'nl'}={}){
 const billing=BF.create({nameFor:a=>names[a]||null,knownActors:()=>[A,B,P,Q]});
 const now=()=>billing.stripe.sim.now();
 const growth=GF.create({billing,ownerActor:OWNER,phaseFor:()=>null,nameFor:a=>names[a]||null});
 const achieve=AF.create({billing,growth,ownerActor:OWNER,nameFor:a=>names[a]||null,isMember:a=>a!==OWNER,youriCount:async()=>0});
 const geld=GeldF.create({ownerActor:OWNER,nameFor:a=>names[a]||null,now});geld.useBilling(billing);
 const store=S.memory(),views={},asked=[];
 const memberView=async(t,m)=>{asked.push([t,m]);return views[m]?{ok:true,view:views[m]}:{ok:false,code:'no_consent'};};
 const make=owner=>CF.create({store,billing,growth,achieve,geld,memberView,ownerActor:owner,nameFor:a=>names[a]||null,now,langFor:lang});
 const coach=make(OWNER);
 return {billing,growth,achieve,geld,coach,store,views,asked,make,now,days:d=>billing.stripe.sim.advance(d*DAY),
  call:(actor,operation,input={})=>coach.handle(actor,{operation,input}),
  bill:(actor,operation,input={})=>billing.handle(actor,{operation,...input})};
}
async function subscribe(t,actor,plan='ai'){
 const r=await t.billing.handle(actor,{operation:'billing_checkout_start',plan,interval:'month',consent});
 await t.billing.route({method:'POST',url:'/billing/sim/complete',headers:{}},JSON.stringify({session:r.url.split('/').pop(),method:'card',outcome:'paid'}));
}
const pt=t=>t.bill(OWNER,'owner_pt_add',{actor:P,end:null,migration:true});

// Old open PT request (before PT-codes, task 8): only still stored, members can no longer send one.
async function oldRequest(store,actor,goal='Fit'){
 const st=await store.load(actor),record={id:'pt-old-'+actor,kind:'pt',goal,days:['ma'],note:'',status:'open',at:Date.UTC(2026,11,1)};
 await store.apply(actor,st.revision,[{op:'request_put',record}]);return {ok:true,requestId:record.id};
}
test('trainer only',async()=>{
 const t=setup();
 assert.equal((await t.call(A,'coach_dashboard')).code,'owner_only');
 assert.equal((await t.call(OWNER,'coach_consent_set',{on:true})).code,'members_only');
 assert.equal((await t.call(OWNER,'nope')).code,'request_invalid');
});
test('dashboard tasks and counts',async()=>{
 const t=setup();
 await subscribe(t,A,'ai');await t.billing.handle(B,{operation:'billing_trial_start'});await pt(t);
 await oldRequest(t.billing.store,Q,'Sterker worden');
 const d=await t.call(OWNER,'coach_dashboard');
 assert.equal(d.ok,true);
 assert.deepEqual(d.tasks.map(x=>[x.kind,x.text]),[['pt_request','PT-aanvraag beoordelen: quinn@example.invalid'],['consent_wait','Wacht op toestemming: piet@example.invalid']]);
 assert.deepEqual(d.counts,{total:4,free:1,pro:0,ai:3,pt:1,trial:1,new_month:3,cancelled_month:0});
 assert.equal(typeof d.money.month,'number');assert.equal(d.today.text,'Geen afspraken vandaag');
});
test('attention rules order',async()=>{
 const t=setup();await pt(t);await t.call(P,'coach_consent_set',{on:true});
 t.views[P]={...VIEW,health:true};
 await t.growth.record(P,{sets:4});await t.days(10);
 const d=await t.call(OWNER,'coach_dashboard');
 assert.deepEqual(d.attention.map(a=>[a.name,a.text]),[['piet@example.invalid','blessure gemeld'],['piet@example.invalid','10 dagen niet getraind']]);
});
test('revoke hides data on next read',async()=>{
 const t=setup();await pt(t);t.views[P]=VIEW;
 await t.call(P,'coach_consent_set',{on:true});
 const open=await t.call(OWNER,'coach_dossier',{member:P});
 assert.equal(open.consent,true);assert.deepEqual(open.training.workouts,[{at:1,sets:4}]);assert.equal(open.nutrition,null);
 await t.call(P,'coach_consent_set',{on:false});
 const closed=await t.call(OWNER,'coach_dossier',{member:P});
 assert.equal(closed.consent,false);assert.equal(closed.training,undefined);assert.equal(closed.progress,undefined);
 assert.deepEqual(closed.events.map(e=>e.kind),['pt_start','consent_on','consent_off']);
});
test('pt ended hides data',async()=>{
 const t=setup();await pt(t);t.views[P]=VIEW;await t.call(P,'coach_consent_set',{on:true});
 const g=(await t.billing.store.load(P)).grants.find(x=>x.kind==='personal_coaching');
 await t.bill(OWNER,'owner_revoke',{actor:P,grantId:g.id});
 t.asked.length=0;
 const d=await t.call(OWNER,'coach_dossier',{member:P});
 assert.equal(d.active,false);assert.equal(d.training,undefined);assert.deepEqual(t.asked,[]);
 assert.equal((await t.call(OWNER,'coach_pt_list')).clients.length,0);
});
test('trainer b cannot read a',async()=>{
 const t=setup();await pt(t);await t.call(P,'coach_consent_set',{on:true});
 await t.call(OWNER,'coach_note_add',{member:P,text:'Alleen voor Youri'});
 const b=t.make(TB);
 assert.equal((await b.handle(TB,{operation:'coach_dossier',input:{member:P}})).code,'not_found');
 assert.equal((await b.handle(TB,{operation:'coach_note_add',input:{member:P,text:'x'}})).code,'not_found');
 assert.deepEqual((await b.handle(TB,{operation:'coach_pt_list',input:{}})).clients,[]);
});
test('notes never in member reads',async()=>{
 const t=setup();await pt(t);
 const n=await t.call(OWNER,'coach_note_add',{member:P,text:'Knie <b>ontzien</b>'});assert.equal(n.ok,true);
 const r=await t.call(P,'coach_consent_read');
 assert.deepEqual(r,{ok:true,trainer:'Youri',active:true,consent:false});
 assert.equal((await t.call(OWNER,'coach_note_add',{member:P,text:'x'.repeat(4001)})).code,'request_invalid');
 const d=await t.call(OWNER,'coach_dossier',{member:P});assert.equal(d.notes[0].text,'Knie <b>ontzien</b>');
 const id=d.notes[0].id;
 assert.equal((await t.call(OWNER,'coach_note_edit',{member:P,id,text:'Knie ontzien'})).ok,true);
 assert.equal((await t.call(OWNER,'coach_note_delete',{member:P,id})).ok,true);
 assert.deepEqual((await t.call(OWNER,'coach_dossier',{member:P})).notes,[]);
});
test('consent notice once',async()=>{
 const t=setup();await t.call(P,'coach_consent_read');await pt(t);
 await t.coach.tick();await t.coach.tick();
 const notes=(await t.achieve.store.load(P)).notifications.filter(x=>x.title==='Youri is je trainer');
 assert.equal(notes.length,1);assert.equal(notes[0].body,'Wil je je gegevens met hem delen? Dat kan bij Profiel → Privacy en toestemming.');
});
test('review 2026-12-22: coach notices name the right place (Profiel, Training, Voortgang) and follow the member\'s language',async()=>{
 for(const [lang,title,re] of [['en','Youri is your trainer',/Profile → Privacy and consent/],['de','Youri ist dein Trainer',/Profil → Datenschutz und Einwilligung/]]){
  const t=setup({lang:()=>lang});await t.call(P,'coach_consent_read');await pt(t);await t.coach.tick();
  const n=(await t.achieve.store.load(P)).notifications.find(x=>x.title===title);assert.ok(n,lang);assert.match(n.body,re);
 }
 const S2=require('./service.cjs');
 assert.doesNotMatch(JSON.stringify(S2.TEXT),/Van je coach|bij Instellingen/);
 assert.match(S2.TEXT.plan.body[0],/Training/);assert.match(S2.TEXT.photo.body[0],/Voortgang/);
 for(const k of ['consent','plan','photo'])for(const part of ['title','body'])assert.equal(S2.TEXT[k][part].length,3,k+part);
});
test('snooze hides task 24h',async()=>{
 const t=setup();await oldRequest(t.billing.store,Q);
 const key=(await t.call(OWNER,'coach_dashboard')).tasks[0].key;
 assert.equal((await t.call(OWNER,'coach_snooze',{key})).ok,true);
 assert.deepEqual((await t.call(OWNER,'coach_dashboard')).tasks,[]);
 await t.days(1.05);
 assert.equal((await t.call(OWNER,'coach_dashboard')).tasks.length,1);
});
test('sim shift moves snoozes',async()=>{
 const t=setup();await t.call(OWNER,'coach_snooze',{key:'pt_request-x'});
 const before=(await t.store.load(OWNER)).snoozed['pt_request-x'];
 await t.coach.simShift(DAY);
 assert.equal((await t.store.load(OWNER)).snoozed['pt_request-x'],before-DAY);
});
test('members list has no health fields',async()=>{
 const t=setup();await subscribe(t,A,'pro');await pt(t);t.views[P]=VIEW;await t.call(P,'coach_consent_set',{on:true});
 const r=await t.call(OWNER,'coach_members');
 assert.deepEqual(Object.keys(r.members[0]).sort(),['achievements','cancel_at','last_active','member','name','plan','rewards','since','streak','trial_end']);
 assert.deepEqual(r.members.map(m=>[m.name,m.plan]).sort(),[['anna@example.invalid','Pro'],['bas@example.invalid','Free'],['piet@example.invalid','Personal Coaching'],['quinn@example.invalid','Free']]);
});
test('money: credit notes are not counted as open or late',()=>{
 const R=require('./rules.cjs');
 const inv=[{state:'open',total:{gross:6050}},{state:'open',creditOf:'i1',total:{gross:-24200}},{state:'te_laat',total:{gross:1000}},{state:'te_laat',credit_of:'i2',total:{gross:-500}},{state:'betaald',total:{gross:9}}];
 assert.deepEqual(R.moneyDue(inv),{open:6050,late:1000});
});
test('review C1: PT restart needs new consent',async()=>{
 const t=setup();await pt(t);t.views[P]=VIEW;await t.call(P,'coach_consent_set',{on:true});
 const g=(await t.billing.store.load(P)).grants.find(x=>x.kind==='personal_coaching');
 await t.bill(OWNER,'owner_revoke',{actor:P,grantId:g.id});await t.call(OWNER,'coach_pt_list');
 await t.days(1);await pt(t);
 const d=await t.call(OWNER,'coach_dossier',{member:P});
 assert.equal(d.active,true);assert.equal(d.consent,false);assert.equal(d.training,undefined);
 assert.deepEqual(await t.call(P,'coach_consent_read'),{ok:true,trainer:'Youri',active:true,consent:false});
});
test('review I1: trainer B gets no owner member list or dashboard data',async()=>{
 const t=setup();await pt(t);await oldRequest(t.billing.store,Q);
 const b=t.make(TB),h=(op)=>b.handle(TB,{operation:op,input:{}});
 assert.deepEqual((await h('coach_members')).members,[]);
 const d=await h('coach_dashboard');assert.deepEqual(d.tasks,[]);assert.equal(d.counts.total,0);assert.equal(d.money,null);
});
test('review I2: time shift retries on a store conflict',async()=>{
 const t=setup();const base=S.memory();let fails=1;
 const store={...base,load:k=>base.load(k),list:()=>base.list(),apply:async(k,r,m)=>{if(m[0]?.op==='sim_shift'&&fails-->0)throw Error('store_conflict');return base.apply(k,r,m);}};
 const c=CF.create({store,billing:t.billing,growth:t.growth,achieve:t.achieve,geld:t.geld,memberView:async()=>({ok:false}),ownerActor:OWNER,nameFor:()=>null,now:t.now});
 await c.handle(OWNER,{operation:'coach_snooze',input:{key:'k1'}});const before=(await base.load(OWNER)).snoozed.k1;
 await c.simShift(DAY);
 assert.equal((await base.load(OWNER)).snoozed.k1,before-DAY);
});
test('review M3: no attention texts for a client without consent',async()=>{
 const t=setup();await pt(t);await t.growth.record(P,{sets:4});await t.days(10);
 const c=(await t.call(OWNER,'coach_pt_list')).clients[0];assert.equal(c.status,'wait');assert.deepEqual(c.attention,[]);
});
const PLAN9=()=>({training:{days:[{name:'Dag A',exercises:[{name:'Squat',sets:3,reps:'8-10',rest:90,load:'',note:''}]}]},
 nutrition:{kcal:2200,protein:150,meals:[]},note:''});
const PNG9=Buffer.from('89504e470d0a1a0a00000000','hex').toString('base64');
test('9B plan: draft stays private until published, member sees only the published plan',async()=>{
 const t=setup();await pt(t);await t.call(OWNER,'coach_pt_list');
 assert.equal((await t.call(OWNER,'coach_plan_save',{member:P,plan:{...PLAN9(),x:1}})).code,'plan_invalid');
 assert.equal((await t.call(OWNER,'coach_plan_save',{member:P,plan:PLAN9()})).ok,true);
 let mine=await t.call(P,'coach_plan_mine');assert.deepEqual(mine,{ok:true,active:true,plan:null});
 const pub=await t.call(OWNER,'coach_plan_publish',{member:P});assert.equal(pub.published.version,1);
 const p2=PLAN9();p2.note='geheim concept';await t.call(OWNER,'coach_plan_save',{member:P,plan:p2});
 mine=await t.call(P,'coach_plan_mine');assert.equal(mine.plan.version,1);assert.equal(mine.plan.plan.note,'');
 assert.ok(!JSON.stringify(mine).includes('geheim'));
 const read=await t.call(OWNER,'coach_plan_read',{member:P});assert.equal(read.draft.plan.note,'geheim concept');assert.equal(read.published.version,1);
 assert.equal((await t.call(P,'coach_plan_read',{member:P})).code,'owner_only');
 assert.equal((await t.call(A,'coach_plan_mine')).plan,null);
});
test('9B spar: private, answers from the dossier, can attach a draft',async()=>{
 const t=setup();await pt(t);await t.call(OWNER,'coach_pt_list');t.views[P]={...VIEW,sleep:[{day:1,minutes:330},{day:2,minutes:350}],scores:[],nutrition:null};
 await t.call(P,'coach_consent_set',{on:true});
 let r=await t.call(OWNER,'coach_spar_send',{member:P,text:'Hoe slaapt hij?'});
 assert.equal(r.ok,true);const last=r.messages.at(-1);assert.equal(last.role,'youri');assert.match(last.text,/5,7 uur/);
 r=await t.call(OWNER,'coach_spar_send',{member:P,text:'Maak een schema van 3 dagen'});
 const d=r.messages.at(-1).draft;assert.equal(d.training.days.length,3);
 assert.equal((await t.call(OWNER,'coach_spar_send',{member:P,text:''})).code,'request_invalid');
 r=await t.call(OWNER,'coach_spar_send',{member:P,text:'Hij heeft pijn in zijn knie'});assert.match(r.messages.at(-1).text,/fysio|huisarts/);
 assert.equal((await t.call(P,'coach_spar_read',{member:P})).code,'owner_only');
 for(const op of ['coach_plan_mine','coach_consent_read','coach_photo_mine'])assert.ok(!JSON.stringify(await t.call(P,op)).includes('slaap'),op);
});
test('9B spar without consent uses no member data',async()=>{
 const t=setup();await pt(t);await t.call(OWNER,'coach_pt_list');t.views[P]={...VIEW,sleep:[{day:1,minutes:300}]};
 const r=await t.call(OWNER,'coach_spar_send',{member:P,text:'Hoe slaapt hij?'});
 assert.match(r.messages.at(-1).text,/geen toestemming/);assert.equal(t.asked.length,0);
});
test('9B photos: member sends, owner reviews, dashboard task, consent gate',async()=>{
 const t=setup();await pt(t);await t.call(OWNER,'coach_pt_list');
 assert.equal((await t.call(P,'coach_photo_put',{mime:'image/png',data:PNG9,note:''})).code,'no_consent');
 await t.call(P,'coach_consent_set',{on:true});t.views[P]=VIEW;
 assert.equal((await t.call(P,'coach_photo_put',{mime:'image/png',data:'xx',note:''})).code,'photo_invalid');
 const put=await t.call(P,'coach_photo_put',{mime:'image/png',data:PNG9,note:'week 4'});assert.equal(put.ok,true);
 const dash=await t.call(OWNER,'coach_dashboard');assert.ok(dash.tasks.some(x=>x.kind==='photo'&&x.target.member===P&&x.target.tab==='fotos'));
 const list=await t.call(OWNER,'coach_photo_list',{member:P});assert.equal(list.photos[0].note,'week 4');
 assert.equal((await t.call(OWNER,'coach_photo_get',{member:P,id:list.photos[0].id})).data,PNG9);
 assert.equal((await t.call(OWNER,'coach_photo_review',{member:P,id:list.photos[0].id,comment:'Top, rug recht.'})).ok,true);
 const mine=await t.call(P,'coach_photo_mine');assert.equal(mine.photos[0].comment,'Top, rug recht.');
 assert.equal((await t.call(P,'coach_photo_mine_get',{id:list.photos[0].id})).data,PNG9);
 assert.ok(!(await t.call(OWNER,'coach_dashboard')).tasks.some(x=>x.kind==='photo'));
 await t.call(P,'coach_consent_set',{on:false});
 assert.equal((await t.call(OWNER,'coach_photo_get',{member:P,id:list.photos[0].id})).code,'no_consent');
 assert.equal((await t.call(A,'coach_photo_put',{mime:'image/png',data:PNG9,note:''})).code,'no_relation');
});
test('9B every Youri AI draft is a valid plan',()=>{
 const Sp=require('./spar.cjs'),R9=require('./rules.cjs'),base={training:{days:[]},nutrition:{kcal:null,protein:null,meals:[]},note:''};
 for(const n of [2,3,4])assert.equal(R9.planOk(Sp.trainingDraft(n,base)),true);
 for(const tg of [null,{kcal:2400,protein:160}])assert.equal(R9.planOk(Sp.nutritionDraft(tg,base)),true);
});
test('9B nutrition draft splits the day goal over the meals',()=>{
 const Sp=require('./spar.cjs'),base={training:{days:[]},nutrition:{kcal:null,protein:null,meals:[]},note:''};
 const d=Sp.nutritionDraft({kcal:2000,protein:150},base).nutrition;let k=0,p=0;
 for(const m of d.meals)for(const i of m.items){assert.ok(Number.isInteger(i.kcal)&&Number.isInteger(i.protein));k+=i.kcal;p+=i.protein;}
 assert.ok(Math.abs(k-2000)<=20,'kcal '+k);assert.ok(Math.abs(p-150)<=10,'protein '+p);
 for(const m of Sp.nutritionDraft(null,base).nutrition.meals)for(const i of m.items)assert.deepEqual([i.kcal,i.protein],[null,null]);
 const R9=require('./rules.cjs'),bad=structuredClone(base);bad.nutrition.kcal=12.5;assert.equal(R9.planOk(bad),false);
});
test('9B nutrition proposal follows the goal Youri asks for, then the builder goal',()=>{
 const Sp=require('./spar.cjs'),ctx={name:'piet',consent:false,dossier:null,plan:null};
 let d=Sp.reply('Maak een voedingsvoorstel voor 2200 kcal en 140 g eiwit',ctx).draft.nutrition;assert.deepEqual([d.kcal,d.protein],[2200,140]);
 d=Sp.reply('voedingsvoorstel',{...ctx,plan:{training:{days:[]},nutrition:{kcal:1900,protein:120,meals:[]},note:''}}).draft.nutrition;assert.deepEqual([d.kcal,d.protein],[1900,120]);
});
test('9B review: photos encode as JPEG when the browser cannot make WebP (iPhone)',async()=>{
 const U=require('./ui.js');const asked=[];
 const canvas=type=>({toBlob(cb,t){asked.push(t);cb({type:t==='image/webp'?type:t,size:10});}});
 assert.equal((await U.encode(canvas('image/png'),0.8)).type,'image/jpeg');
 assert.equal((await U.encode(canvas('image/webp'),0.8)).type,'image/webp');
 const none={toBlob(cb,t){cb(t==='image/webp'?null:{type:t,size:1});}};assert.equal((await U.encode(none,0.8)).type,'image/jpeg');
});

// ---- 9C agenda ----
const G=require('./agenda.cjs');
const APPT=(t,x={})=>({member:A,date:G.addDays(G.dayOf(t.now()),2),time:'10:00',duration:60,type:'Personal training',location:'Hoogerheide',
 note:'Neem water mee',private_note:'knie in de gaten houden',reminder:1440,repeat:'',...x});
const notices=async(t,m)=>((await t.achieve.store.load(m))?.notifications||[]).map(n=>n.title);
test('9C create, list, repeat, overlap and member view without the private note',async()=>{
 const t=setup();await subscribe(t,A,'ai');const today=G.dayOf(t.now());
 assert.deepEqual((await t.call(OWNER,'agenda_types')).types.map(x=>x.name).slice(0,2),['Intake','Personal training']);
 assert.ok((await t.call(OWNER,'agenda_people')).people.some(p=>p.member===A&&p.name==='anna@example.invalid'));
 const c=await t.call(OWNER,'agenda_create',APPT(t,{repeat:'weekly'}));
 assert.deepEqual([c.ok,c.created,c.overlaps],[true,12,0]);
 const c2=await t.call(OWNER,'agenda_create',APPT(t,{time:'10:30',type:'Check-in',duration:30,repeat:''}));assert.equal(c2.overlaps,1);
 const l=await t.call(OWNER,'agenda_list',{from:today,to:G.addDays(today,20)});
 assert.deepEqual(l.rows.map(r=>[r.time,r.type,r.name]).slice(0,2),[['10:00','Personal training','anna@example.invalid'],['10:30','Check-in','anna@example.invalid']]);
 assert.equal(l.rows[0].private_note,'knie in de gaten houden');assert.equal(l.rows[0].pt,false,'anna is an app member, not PT');assert.equal(l.rows[0].end,'11:00');assert.equal(l.rows[0].color,'#30566A');
 const mine=await t.call(A,'agenda_mine');
 assert.equal(mine.rows.length,9,'next 8 weeks: 8 weekly + 1 check-in');assert.equal(JSON.stringify(mine).includes('knie'),false);
 assert.deepEqual(await notices(t,A),['Nieuwe afspraak met Youri','Nieuwe afspraak met Youri']);
 for(const bad of [{time:'25:00'},{duration:7},{repeat:'daily'},{member:'16000000-0000-4000-8000-0000000000ff'},{date:'2026-02-30'}])
  assert.equal((await t.call(OWNER,'agenda_create',APPT(t,bad))).ok,false,JSON.stringify(bad));
 assert.equal((await t.call(OWNER,'agenda_list',{from:today,to:G.addDays(today,90)})).code,'request_invalid');
 assert.equal((await t.call(A,'agenda_list',{from:today,to:today})).code,'owner_only');
});
test('9C move, stale revision, cancel following, attendance, dashboard, PT list and dossier',async()=>{
 const t=setup();await subscribe(t,A,'ai');await pt(t);const today=G.dayOf(t.now());
 await t.call(OWNER,'agenda_create',APPT(t,{repeat:'weekly'}));
 let rows=(await t.call(OWNER,'agenda_list',{from:today,to:G.addDays(today,30)})).rows;
 const first=rows[0];
 const mv=await t.call(OWNER,'agenda_update',{id:first.id,revision:first.revision,time:'09:00'});assert.equal(mv.row.time,'09:00');
 assert.equal((await t.call(OWNER,'agenda_update',{id:first.id,revision:first.revision,time:'08:00'})).code,'store_conflict');
 assert.equal((await t.call(OWNER,'agenda_update',{id:first.id,revision:mv.row.revision,member:B})).code,'request_invalid');
 assert.ok((await notices(t,A)).includes('Afspraak verzet'));
 const third=rows[2],cx=await t.call(OWNER,'agenda_cancel',{id:third.id,revision:third.revision,following:true});
 assert.equal(cx.cancelled,10);assert.ok((await notices(t,A)).includes('Afspraken geannuleerd'));
 rows=(await t.call(OWNER,'agenda_list',{from:today,to:G.addDays(today,30)})).rows;
 assert.deepEqual(rows.map(r=>r.status),['planned','planned','cancelled','cancelled','cancelled']);
 // A PT client with a planned appointment shows it as next; the dossier counts this month.
 await t.call(OWNER,'agenda_create',APPT(t,{member:P,date:today,time:'00:00',duration:15,reminder:0}));
 assert.equal((await t.call(OWNER,'coach_pt_list')).clients.find(c=>c.member===P).next,null,'started already: not next');
 const d=await t.call(OWNER,'coach_dashboard');
 assert.equal(d.today.rows.length,1);assert.equal(d.today.rows[0].name,'piet@example.invalid');
 assert.ok(d.tasks.some(x=>x.kind==='attendance'),'past appointment without attendance');
 const pr=(await t.call(OWNER,'agenda_list',{from:today,to:today,member:P})).rows[0];
 assert.equal((await t.call(OWNER,'agenda_attendance',{id:pr.id,revision:pr.revision,attendance:'attended'})).row.attendance,'attended');
 assert.equal((await t.call(OWNER,'coach_dashboard')).tasks.some(x=>x.kind==='attendance'),false);
 await t.call(OWNER,'agenda_create',APPT(t,{member:P,date:G.addDays(today,3)}));
 assert.equal((await t.call(OWNER,'coach_pt_list')).clients.find(c=>c.member===P).next.date,G.addDays(today,3));
 const ag=(await t.call(OWNER,'coach_dossier',{member:P})).agenda;
 assert.equal(ag.upcoming.length,1);assert.equal(ag.month.attended,1);
});
test('9C reminders: once, inside the window, never for cancelled',async()=>{
 const t=setup();
 // Fixed time of day (10:00 Amsterdam): the result must not depend on when the suite runs.
 {const d=G.dayOf(t.now());let at=G.startMs(d,'10:00');if(at<=t.now())at=G.startMs(G.addDays(d,1),'10:00');await t.billing.stripe.sim.advance(at-t.now());}
 await subscribe(t,A,'ai');const today=G.dayOf(t.now());
 await t.call(OWNER,'agenda_create',APPT(t,{date:G.addDays(today,1),time:'23:00',reminder:1440}));
 await t.call(OWNER,'agenda_create',APPT(t,{date:G.addDays(today,1),time:'22:00',reminder:1440}));
 const c=(await t.call(OWNER,'agenda_list',{from:today,to:G.addDays(today,2)})).rows.find(r=>r.time==='22:00');
 await t.call(OWNER,'agenda_cancel',{id:c.id,revision:c.revision,following:false});
 await t.coach.agendaTick();await t.coach.agendaTick();
 const r=(await notices(t,A)).filter(x=>x.startsWith('Herinnering'));
 assert.equal(r.length,0); // created 13 hours before its reminder window opens
 t.days(1);await t.coach.agendaTick();await t.coach.agendaTick();
 assert.deepEqual((await notices(t,A)).filter(x=>x.startsWith('Herinnering')),['Herinnering: Personal training']);
});
test('9C review: attendance only for planned appointments that started; no instant reminder when created inside its window; partial series cancel still notifies',async()=>{
 const t=setup();await subscribe(t,A,'ai');const today=G.dayOf(t.now());
 await t.call(OWNER,'agenda_create',APPT(t,{date:G.addDays(today,3),repeat:'weekly'}));
 const rows=(await t.call(OWNER,'agenda_list',{from:today,to:G.addDays(today,30)})).rows;
 assert.equal((await t.call(OWNER,'agenda_attendance',{id:rows[0].id,revision:rows[0].revision,attendance:'attended'})).code,'request_invalid','future');
 await t.call(OWNER,'agenda_cancel',{id:rows[1].id,revision:rows[1].revision,following:false});
 const c=(await t.call(OWNER,'agenda_list',{from:today,to:G.addDays(today,30)})).rows[1];
 t.days(12);
 assert.equal((await t.call(OWNER,'agenda_attendance',{id:c.id,revision:c.revision,attendance:'attended'})).code,'request_invalid','cancelled');
 // Created 3 hours ahead with a 1-day reminder: only "Nieuwe afspraak", no reminder.
 const later=t.now()+3*3600000;
 await t.call(OWNER,'agenda_create',APPT(t,{date:G.dayOf(later),time:G.clockOf(later).slice(0,4)+'0',reminder:1440}));
 await t.coach.agendaTick();
 assert.equal((await notices(t,A)).filter(x=>x.startsWith('Herinnering')).length,0);
});

// ---- fase 10: Youri AI-inbox ----
const inbox=async t=>(await t.call(OWNER,'coach_inbox')).items;
const notesOf=async(t,m)=>(await t.achieve.store.load(m)).notifications;
test('fase 10: inbox is trainer-only and needs consent',async()=>{
 const t=setup();await pt(t);t.views[P]={...VIEW,health:true};
 assert.equal((await t.call(P,'coach_inbox')).code,'owner_only');
 assert.equal((await t.call(P,'coach_inbox_act',{key:'x',action:'approve'})).code,'owner_only');
 assert.deepEqual(await inbox(t),[],'no consent: nothing');
 assert.equal((await t.call(OWNER,'coach_inbox_act',{key:'health-'+P+'-x',action:'approve'})).code,'not_found');
 await t.call(P,'coach_consent_set',{on:true});
 const items=await inbox(t);
 assert.deepEqual(items.map(x=>x.kind),['health','plan']);
 assert.equal(items[0].name,'piet@example.invalid');assert.match(items[0].proposal.text,/^Hoi Piet,/);
 const r=await t.call(OWNER,'coach_inbox');assert.deepEqual(r.clients,[{member:P,name:'piet@example.invalid'}]);
 // A member operation never carries inbox data.
 for(const op of ['coach_consent_read','coach_plan_mine'])assert.ok(!JSON.stringify(await t.call(P,op)).includes('inbox'));
});
test('fase 10: approve a message sends Youri’s edited text once',async()=>{
 const t=setup();await pt(t);t.views[P]={...VIEW,health:true};await t.call(P,'coach_consent_set',{on:true});
 const key=(await inbox(t))[0].key;
 assert.equal((await t.call(OWNER,'coach_inbox_act',{key,action:'approve',text:''})).code,'request_invalid');
 assert.equal((await t.call(OWNER,'coach_inbox_act',{key,action:'approve',text:'x'.repeat(401)})).code,'request_invalid');
 assert.equal((await notesOf(t,P)).filter(n=>n.title==='Bericht van Youri').length,0,'nothing sent on a bad text');
 const r=await t.call(OWNER,'coach_inbox_act',{key,action:'approve',text:'Hoi Piet, hoe is de knie?'});
 assert.equal(r.ok,true);assert.equal(r.done,'message');
 const sent=(await notesOf(t,P)).filter(n=>n.title==='Bericht van Youri');
 assert.deepEqual(sent.map(n=>n.body),['Hoi Piet, hoe is de knie?']);
 assert.ok(!(await inbox(t)).some(x=>x.key===key));
 assert.equal((await t.call(OWNER,'coach_inbox_act',{key,action:'approve'})).code,'not_found','twice: refused');
 assert.equal((await notesOf(t,P)).filter(n=>n.title==='Bericht van Youri').length,1);
});
test('fase 10: approve a plan only saves a draft; a note is saved privately',async()=>{
 const t=setup();await pt(t);t.views[P]=VIEW;await t.call(P,'coach_consent_set',{on:true});
 const plan=(await inbox(t)).find(x=>x.kind==='plan');
 assert.equal((await t.call(OWNER,'coach_inbox_act',{key:plan.key,action:'approve',plan:{bad:1}})).code,'plan_invalid');
 assert.equal((await t.call(OWNER,'coach_inbox_act',{key:plan.key,action:'approve'})).done,'plan');
 const p=await t.call(OWNER,'coach_plan_read',{member:P});
 assert.equal(p.published,null);assert.ok(p.draft.plan.training.days.length>=2);
 assert.equal((await t.call(P,'coach_plan_mine')).plan,null,'client sees nothing');
 await t.days(15);
 const c=(await inbox(t)).find(x=>x.kind==='checkin');assert.ok(c,'check-in after 14 days');
 assert.equal((await t.call(OWNER,'coach_inbox_act',{key:c.key,action:'approve',text:'Check-in: knie beter.'})).done,'note');
 assert.deepEqual((await t.call(OWNER,'coach_dossier',{member:P})).notes.map(n=>n.text),['Check-in: knie beter.']);
 assert.ok(!(await inbox(t)).some(x=>x.kind==='checkin'),'a new note ends the check-in');
});
test('fase 10: later hides 24 hours, not needed hides for good; dashboard counts the inbox',async()=>{
 const t=setup();await pt(t);t.views[P]={...VIEW,health:true};await t.call(P,'coach_consent_set',{on:true});
 const [h,p]=await inbox(t);
 const task=(await t.call(OWNER,'coach_dashboard')).tasks.find(x=>x.kind==='inbox');
 assert.deepEqual([task.text,task.target],['Youri AI heeft 2 meldingen voor je',{page:'inbox'}]);
 assert.equal((await t.call(OWNER,'coach_inbox_act',{key:h.key,action:'later'})).ok,true);
 assert.equal((await t.call(OWNER,'coach_inbox_act',{key:p.key,action:'dismiss'})).ok,true);
 assert.deepEqual(await inbox(t),[]);
 assert.equal((await t.call(OWNER,'coach_dashboard')).tasks.some(x=>x.kind==='inbox'),false);
 await t.days(1.1);
 assert.deepEqual((await inbox(t)).map(x=>x.kind),['health'],'back after 24 hours');
 assert.equal((await t.call(OWNER,'coach_inbox_act',{key:h.key,action:'nope'})).code,'request_invalid');
 assert.equal((await t.call(OWNER,'coach_inbox_act',{key:'bad key',action:'later'})).code,'request_invalid');
});
test('fase 10: an appointment proposal returns the form values; no-shows count',async()=>{
 const t=setup();await t.bill(OWNER,'owner_pt_add',{actor:P,end:t.now()+10*DAY,migration:true});t.views[P]=VIEW;await t.call(P,'coach_consent_set',{on:true});
 const e=(await inbox(t)).find(x=>x.kind==='ending');
 assert.equal(e.proposal.type,'agenda');assert.equal(e.proposal.agenda.type,'Evaluatiegesprek');
 const r=await t.call(OWNER,'coach_inbox_act',{key:e.key,action:'approve'});
 assert.deepEqual([r.done,r.agenda],['agenda',e.proposal.agenda]);
});
test('fase 10: the dashboard reads each member once, also with the inbox count',async()=>{
 const t=setup();await pt(t);t.views[P]={...VIEW,health:true};await t.call(P,'coach_consent_set',{on:true});
 t.asked.length=0;const d=await t.call(OWNER,'coach_dashboard');
 assert.ok(d.tasks.some(x=>x.kind==='inbox'));assert.equal(t.asked.length,1,'one member view for P');
});
test('fase 10 review: a plan proposal never overwrites Youri\'s own newer draft',async()=>{
 const t=setup();await pt(t);t.views[P]={...VIEW,sleep:[1,2,3].map(i=>({day:'2026-12-1'+i,minutes:360}))};await t.call(P,'coach_consent_set',{on:true});
 await t.call(OWNER,'coach_plan_save',{member:P,plan:PLAN9()});await t.call(OWNER,'coach_plan_publish',{member:P});
 const mine=PLAN9();mine.note='mijn eigen werk';await t.call(OWNER,'coach_plan_save',{member:P,plan:mine});
 const r=(await inbox(t)).find(x=>x.kind==='recovery');assert.equal(r.proposal.type,'plan');
 assert.equal((await t.call(OWNER,'coach_inbox_act',{key:r.key,action:'approve'})).code,'draft_exists');
 assert.equal((await t.coach.store.load(OWNER)).relations[P].plan.draft.plan.note,'mijn eigen werk');
});
test('fase 10 review: opening the agenda does not close the item; a planned evaluation does',async()=>{
 const t=setup();await t.bill(OWNER,'owner_pt_add',{actor:P,end:t.now()+10*DAY,migration:true});t.views[P]=VIEW;await t.call(P,'coach_consent_set',{on:true});
 const e=(await inbox(t)).find(x=>x.kind==='ending');
 await t.call(OWNER,'coach_inbox_act',{key:e.key,action:'approve'});
 assert.ok((await inbox(t)).some(x=>x.kind==='ending'),'still there until the appointment exists');
 assert.equal((await t.call(OWNER,'agenda_create',{...APPT(t,{member:P,type:'Evaluatiegesprek'}),date:e.proposal.agenda.date})).ok,true);
 assert.ok(!(await inbox(t)).some(x=>x.kind==='ending'),'gone once the evaluation is planned');
});
test('fase 10 review: two approves at once save one note',async()=>{
 const t=setup();await pt(t);t.views[P]=VIEW;await t.call(P,'coach_consent_set',{on:true});await t.days(15);
 const c=(await inbox(t)).find(x=>x.kind==='checkin');
 const rs=await Promise.all([1,2].map(()=>t.call(OWNER,'coach_inbox_act',{key:c.key,action:'approve',text:'Check-in: goed.'})));
 assert.equal(rs.filter(r=>r.ok).length,1);
 assert.equal((await t.coach.store.load(OWNER)).relations[P].notes.length,1);
});
test('nieuwe ledenapp: isClient follows the active relation; dashboard shows waiting chats',async()=>{
 const t=setup();
 assert.equal(await t.coach.isClient(P),false);
 await pt(t);
 assert.equal(await t.coach.isClient(P),true);
 assert.equal(await t.coach.isClient('nope'),false);
 let n=0;
 const c=t.make(OWNER);c.useChat(async()=>n);
 assert.ok(!(await c.handle(OWNER,{operation:'coach_dashboard',input:{}})).tasks.some(x=>x.kind==='chat'));
 n=2;
 const task=(await c.handle(OWNER,{operation:'coach_dashboard',input:{}})).tasks.find(x=>x.kind==='chat');
 assert.deepEqual([task.text,task.target],['2 leden wachten op je antwoord',{page:'berichten'}]);
});

test('consent import: only for an active PT client who never chose',async()=>{
 const t=setup();
 assert.equal((await t.call(OWNER,'coach_consent_import',{member:P})).code,'no_relation');
 await pt(t);
 assert.equal((await t.call(P,'coach_consent_import',{member:P})).code,'owner_only');
 const r=await t.call(OWNER,'coach_consent_import',{member:P});
 assert.equal(r.ok,true);assert.equal(r.consent,true);
 assert.equal((await t.call(P,'coach_consent_read')).consent,true);
 const doc=await t.store.load(OWNER);
 assert.deepEqual(doc.relations[P].events.map(e=>e.kind).filter(k=>k.startsWith('consent')),['consent_on']);
 assert.equal((await t.call(OWNER,'coach_consent_import',{member:P})).code,'consent_chosen');
 // a member who turned it off keeps it off
 await t.call(P,'coach_consent_set',{on:false});
 assert.equal((await t.call(OWNER,'coach_consent_import',{member:P})).code,'consent_chosen');
 assert.equal((await t.call(P,'coach_consent_read')).consent,false);
});
