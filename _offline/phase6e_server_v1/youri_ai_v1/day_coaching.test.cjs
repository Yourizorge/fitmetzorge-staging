'use strict';
// Youri AI day coaching (owner decisions OB-5 .. OB-10, 16 Dec 2026).
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const L=require('./little_time.cjs'),D=require('./day_rules.cjs'),X=require('./exercise_library.cjs'),F=require('./fixtures.cjs');
const R=require('./registration.cjs'),S=require('./day_sidecar.cjs'),G=require('./entitlement.cjs');
const M=require('../meal_moment_preview.cjs'),P=require('../product_extensions.cjs'),W=require('../workout12.cjs'),R12=require('../registration12.cjs'),Dom=require('../domain.cjs');
const DEMO=F.DEMO_WORKOUT;
const short=(minutes,equipment=null,extra={})=>L.shorten(DEMO,{minutes,equipment,supersets:true,substitutions:true,...extra},'nl');
const planned=id=>DEMO.exercises.find(e=>e.id===id);
const body=(m,name,operation,input={})=>{const v=m.view(name);return {workspace:v.workspace,version:v.version,operation,input};};
const day=(m,name,operation,input)=>P.read(m,name,body(m,name,operation,input));
const proposeShort=(m,name,extra={})=>day(m,name,'youri_day_propose',{kind:'short',session:'demo',language:'nl',minutes:20,equipment:null,supersets:true,substitutions:true,...extra}).proposal;
const confirm=(m,name,p,choice=null)=>day(m,name,'youri_day_decide',{proposal:p.id,decision:'confirm',requestId:crypto.randomUUID(),choice});
const setsFor=p=>p.result.exercises.flatMap(x=>Array.from({length:x.sets},(_,i)=>({exercise:x.id,index:i+1,reps:x.reps,load:x.load?x.load.value:null,rir:x.rir,rpe:x.rpe,completed:i<x.sets-1||x.sets===1})));
const workoutState=(m,name)=>m.views(name).find(v=>v.capabilities.journey12).state;

// ---------- OB-5 supersets ----------
test('OB-5 supersets: budget, no increase, compatible pairs, rest per exercise kept',()=>{
 for(const minutes of [10,15,20,30,45,60])for(const equipment of [null,['mat','band'],['dumbbell'],['mat','band','dumbbell'],[]])for(const lang of ['nl','en','de']){
  const r=L.shorten(DEMO,{minutes,equipment,supersets:true,substitutions:true},lang);
  assert.equal(L.checkNoIncrease(DEMO,r),true);
  if(r.status==='proposal'||r.status==='fits')assert.ok(r.proposed_seconds<=minutes*60);
  for(const s of r.supersets||[]){
   const a=r.exercises.find(x=>x.id===s.first),b=r.exercises.find(x=>x.id===s.second);
   const ma=X.info(a.substitute?.id||a.id).muscle,mb=X.info(b.substitute?.id||b.id).muscle;
   assert.notEqual(ma,mb,'never two exercises loading the same main muscle group');
   // own rest between two sets = other exercise's set work + pause >= rest in proposal >= rest_min
   assert.ok(b.reps*planned(b.id).timing.rep_seconds+s.pause>=a.rest&&a.rest>=planned(a.id).rest_min);
   assert.ok(a.reps*planned(a.id).timing.rep_seconds+s.pause>=b.rest&&b.rest>=planned(b.id).rest_min);
   assert.equal(a.superset_with,b.id);assert.equal(b.superset_with,a.id);
  }
  for(const x of r.exercises){const p=planned(x.id);assert.ok(x.sets<=p.sets);assert.equal(x.reps,p.reps);assert.equal(x.rir,p.rir);
   if(!x.substitute)assert.deepEqual(x.load,p.load);else assert.equal(x.load,null);}
 }
});

test('OB-5 supersets keep the ladder order and save volume; explained in the proposal',()=>{
 const volume=r=>r.exercises.reduce((n,x)=>n+x.sets,0);
 for(const m of [15,20,30]){const a=short(m),b=L.shorten(DEMO,{minutes:m,equipment:null},'nl');assert.ok(volume(a)>=volume(b),String(m));}
 const r=short(20);
 assert.deepEqual(r.supersets.map(s=>[s.first,s.second]),[['row','squat'],['press','bridge']]);
 assert.match(r.summary,/Met 2 superset\(s\)/);
 assert.match(r.exercises.find(x=>x.id==='row').explanation,/Superset met Goblet squat: doe om en om een set Dumbbell roeien en een set Goblet squat, daarna \d+ sec pauze/);
 assert.match(r.exercises.find(x=>x.id==='row').explanation,/minstens \d+ sec rust, en er komt niets zwaarders bij/);
 // Default (option absent) stays slice 1: no supersets.
 assert.equal(L.shorten(DEMO,{minutes:20,equipment:null},'nl').supersets.length,0);
 assert.equal(L.shorten(DEMO,{minutes:20,equipment:null,supersets:false,substitutions:false},'nl').supersets.length,0);
 assert.throws(()=>L.shorten(DEMO,{minutes:20,equipment:null,supersets:true},'nl'),/options/);
 assert.throws(()=>L.shorten(DEMO,{minutes:20,equipment:null,supersets:'yes',substitutions:true},'nl'),/options/);
});

test('OB-5 superset compatibility rules',()=>{
 assert.equal(X.compatible('squat','press'),true,'lower + upper');
 assert.equal(X.compatible('press','row'),true,'push + pull');
 assert.equal(X.compatible('press','overhead'),false,'two upper pushes');
 assert.equal(X.compatible('squat','bridge'),false,'same main muscle group (legs)');
 assert.equal(X.compatible('raise','bandpull'),false,'same main muscle group (shoulders)');
 assert.equal(X.compatible('row','raise'),false,'upper pull + upper isolation');
 assert.equal(X.compatible('row#0','squat'),true,'route B ids');
 assert.equal(X.compatible('unknown','squat'),false,'unknown exercise never paired');
});

test('OB-5 checkNoIncrease rejects tampered supersets',()=>{
 const r=structuredClone(short(20));
 const a=structuredClone(r);a.supersets[0].pause=0;assert.throws(()=>L.checkNoIncrease(DEMO,a),/invariant_superset_rest/);
 const b=structuredClone(r);b.supersets[1]={first:'squat',second:'bridge',pause:200};assert.throws(()=>L.checkNoIncrease(DEMO,b),/invariant_superset/);
 const c=structuredClone(r);c.proposed_seconds-=60;assert.throws(()=>L.checkNoIncrease(DEMO,c),/invariant_time/);
});

// ---------- OB-6 substitution ----------
test('OB-6 substitution list: marked for approval, same muscle, never heavier or more technical',()=>{
 assert.equal(X.STATUS.code,'ter_goedkeuring_door_youri');assert.equal(X.STATUS.synthetic_only,true);
 for(const [id,list] of Object.entries(X.SUBSTITUTIONS))for(const sub of list){
  const o=X.EXERCISES[id],s=X.EXERCISES[sub];
  assert.equal(s.muscle,o.muscle,id+'>'+sub);assert.ok(s.technical<=o.technical);assert.ok(s.load_class<=o.load_class);}
 assert.equal(X.passes('squat','overhead'),false);assert.equal(X.passes('bodyweight_squat','squat'),false,'never heavier');
 assert.deepEqual(X.approved('row#0').map(x=>x.id),['bandrow','superman_row']);
 assert.deepEqual(X.approved('not-in-list'),[]);
});

test('OB-6 shorten with substitutions only uses the list, never a load; otherwise skipped',()=>{
 const r=short(30,['mat','band']);
 assert.equal(r.status,'proposal');
 const sub=Object.fromEntries(r.exercises.filter(x=>x.substitute).map(x=>[x.id,x.substitute.id]));
 for(const [id,s] of Object.entries(sub))assert.ok(X.isApproved(id,s));
 assert.equal(sub.row,'bandrow');assert.equal(sub.press,'wallpress');
 for(const x of r.exercises.filter(x=>x.substitute)){assert.equal(x.load,null);assert.match(x.explanation,/ter goedkeuring door Youri/);}
 // Nothing available at all and no list entry -> skipped, not invented.
 const w=structuredClone(DEMO);w.exercises=w.exercises.map(e=>({...e,id:'x_'+e.id}));
 const n=L.shorten(w,{minutes:30,equipment:[],supersets:true,substitutions:true},'nl');
 assert.equal(n.status,'no_exercise');
 const t=structuredClone(r);t.exercises.find(x=>x.substitute).substitute.id='overhead';assert.throws(()=>L.checkNoIncrease(DEMO,t),/invariant_substitute/);
 const u=structuredClone(r);u.exercises.find(x=>x.substitute).load={value:20,unit:'kg'};assert.throws(()=>L.checkNoIncrease(DEMO,u),/invariant_substitute/);
});

test('OB-6 substitute() without time budget (also for Route A plans)',()=>{
 const r=D.substitute(DEMO,{equipment:['band']},'nl');
 assert.equal(r.status,'proposal');assert.equal(D.checkSubstitute(DEMO,r),true);
 assert.ok(r.exercises.every(x=>x.sets===planned(x.id).sets&&x.reps===planned(x.id).reps));
 assert.equal(D.substitute(DEMO,{equipment:['dumbbell','mat','band']},'nl').status,'fits');
 const t=structuredClone(r);t.exercises[0].sets++;assert.throws(()=>D.checkSubstitute(DEMO,t),/invariant_dose/);
 assert.throws(()=>D.substitute(DEMO,{equipment:null},'nl'),/equipment/);
});

// ---------- OB-8 low recovery ----------
test('OB-8 low recovery: score <= 3 gives a lighter version, never heavier',()=>{
 for(const k of ['sleep','energy','recovery']){
  const scores={sleep:null,energy:null,recovery:null,[k]:3};
  const r=D.lighter(DEMO,{scores,complaint:false},'nl');
  assert.equal(r.status,'proposal');assert.equal(D.checkLighter(DEMO,r),true);
  for(const x of r.exercises){const p=planned(x.id);
   assert.equal(x.sets,Math.max(1,p.sets-1));assert.equal(x.reps,p.reps);assert.deepEqual(x.load,p.load);
   if(p.rir!==null)assert.equal(x.rir,Math.min(10,p.rir+1));}
 }
 assert.equal(D.lighter(DEMO,{scores:{sleep:4,energy:7,recovery:10},complaint:false},'nl').status,'not_needed');
 assert.equal(D.lighter(DEMO,{scores:{sleep:null,energy:null,recovery:null},complaint:false},'nl').status,'no_scores');
 assert.match(D.lighter(DEMO,{scores:{sleep:2,energy:null,recovery:null},complaint:false},'en').summary,/sleep 2\/10/);
 const r=structuredClone(D.lighter(DEMO,{scores:{sleep:1,energy:1,recovery:1},complaint:false},'nl'));
 r.exercises[0].rir=r.exercises[0].rir_planned;assert.throws(()=>D.checkLighter(DEMO,r),/invariant_effort/);
 assert.throws(()=>D.lighter(DEMO,{scores:{sleep:0,energy:null,recovery:null},complaint:false},'nl'),/scores/);
 assert.throws(()=>D.lighter(DEMO,{scores:{sleep:11,energy:null,recovery:null},complaint:false},'nl'),/scores/);
});

test('OB-8 pain or complaint: no training advice, only the trainer/doctor message',()=>{
 for(const [lang,re] of [['nl',/Neem contact op met je trainer of arts/],['en',/Contact your trainer or doctor/],['de',/Wende dich an deinen Trainer oder Arzt/]]){
  const r=D.lighter(DEMO,{scores:{sleep:2,energy:null,recovery:null},complaint:true},lang);
  assert.equal(r.status,'safety');assert.deepEqual(r.exercises,[]);assert.equal(r.training_advice,false);assert.match(r.summary,re);
 }
 const U=require('./ui.js');assert.match(U.lockedText('safety',0),/Neem contact op met je trainer of arts/);
});

// ---------- OB-7 missed session ----------
const wk=[{key:'a',day:'mon',heavy:true},{key:'b',day:'wed',heavy:true},{key:'c',day:'fri',heavy:true}];
test('OB-7 missed: three choices; moving never creates two heavy days back to back',()=>{
 const r=D.missed({session:{key:'b',title:'B'},week:wk,today:'thu',done:['mon'],weeksWithout:0},'nl');
 assert.deepEqual(Object.keys(r.options).sort(),['motivate','move_week','next_free']);
 // thu: next to fri (heavy); sat: next to fri; sun: free -> only sunday.
 assert.deepEqual(r.options.move_week.days,['sun']);
 assert.equal(r.options.next_free.day,'thu');assert.equal(r.options.next_free.back_to_back,true);
 assert.match(r.options.next_free.text,/Let op/);
 assert.equal(r.restart,undefined);assert.equal(r.requires_member_confirmation,true);assert.equal(r.automatic_apply,false);
 for(const d of r.options.move_week.days){const i=D.DAYS.indexOf(d);for(const n of [i-1,i+1])assert.ok(!['fri'].includes(D.DAYS[n])&&!(n===0));}
 const none=D.missed({session:{key:'a',title:'A'},week:[...wk,{key:'d',day:'sun',heavy:true}],today:'sat',weeksWithout:0},'nl');
 assert.deepEqual(none.options.move_week.days,[]);assert.match(none.options.move_week.text,/geen dag meer/);
 assert.equal(none.options.next_free.day,'sat');assert.equal(none.options.next_free.back_to_back,true);
 const full=D.missed({session:{key:'a',title:'A'},week:[...wk,{key:'d',day:'sat',heavy:true},{key:'e',day:'sun',heavy:true}],today:'sat',weeksWithout:0},'nl');
 assert.equal(full.options.next_free.next_week,true);assert.equal(full.options.next_free.day,'tue');assert.match(full.options.next_free.text,/volgende week/);
 const ra=D.missed({session:{key:'p',title:'P'},week:[],today:'thu',weeksWithout:0,route:'A'},'nl');
 assert.deepEqual(Object.keys(ra.options),['motivate']);assert.match(ra.options.motivate.text,/via je trainer/);
 assert.equal(D.MOTIVATION.length>=3&&D.MOTIVATION.every(m=>m.length===3),true);
});

test('OB-7 restart after 2+ weeks: about 20% less volume, never heavier',()=>{
 const r=D.restart([DEMO],'nl');
 assert.equal(r.volume_planned,22);assert.equal(r.volume,18);assert.ok(r.percent>=15&&r.percent<=25);
 for(const x of r.sessions[0].rows){const p=planned(x.id);assert.ok(x.sets<=p.sets&&x.sets>=1);assert.equal(x.reps,p.reps);assert.deepEqual(x.load,p.load);}
 assert.match(r.explanation,/ongeveer 20% minder volume/);
});

// ---------- sidecar flow in the in-memory preview ----------
test('day read: gate, today from the server clock, sessions, missed candidates',()=>{
 const m=M.createModel('cohesion'),r=day(m,'member2','youri_day_read',{});
 assert.equal(r.gate.status,'available');assert.deepEqual(r.today,{date:'2026-10-01',weekday:'thu',zone:'Europe/Amsterdam'});
 assert.deepEqual(r.sessions.map(s=>s.key),['plan:0','plan:1','demo']);
 assert.deepEqual(r.missed.candidates.map(s=>s.key),['plan:0','plan:1']);
 assert.equal(r.substitution_list.code,'ter_goedkeuring_door_youri');
 for(const name of ['member','existing']){const x=day(m,name,'youri_day_read',{});assert.equal(x.gate.status,'locked');assert.deepEqual(x.sessions,[]);
  assert.throws(()=>proposeShort(m,name),/youri_locked/);}
 assert.throws(()=>day(m,'trainer','youri_day_read',{}),/not_member/);
});

test('OB-10 confirmed adapted workout is registered under that day, marked, plan unchanged',()=>{
 const m=M.createModel('cohesion'),before=JSON.stringify(m.view('member2'));
 const records=structuredClone(workoutState(m,'member2').registrations);
 const p=proposeShort(m,'member2',{equipment:['mat','band']});
 assert.equal(p.status,'pending');
 assert.throws(()=>day(m,'member2','youri_day_register',{proposal:p.id,requestId:crypto.randomUUID(),sets:setsFor(p)}),/fixture_request/,'not before confirmation');
 assert.equal(confirm(m,'member2',p).proposal.status,'confirmed');
 const bad=setsFor(p);bad.pop();
 assert.throws(()=>day(m,'member2','youri_day_register',{proposal:p.id,requestId:crypto.randomUUID(),sets:bad}),/youri_set/,'every adapted set exactly once');
 const extra=[...setsFor(p),{...setsFor(p)[0],index:9}];
 assert.throws(()=>day(m,'member2','youri_day_register',{proposal:p.id,requestId:crypto.randomUUID(),sets:extra}),/youri_set/,'no sets beyond the adapted ones');
 const id=crypto.randomUUID(),g=day(m,'member2','youri_day_register',{proposal:p.id,requestId:id,sets:setsFor(p)});
 assert.equal(g.registration.entry.marker,'aangepast_door_youri_ai');assert.equal(g.registration.entry.date,'2026-10-01');
 assert.equal(g.registration.entry.plan_unchanged,true);assert.equal(g.proposal.registered.date,'2026-10-01');
 const ws=workoutState(m,'member2');
 assert.equal(ws.youri_days.length,1);assert.equal(ws.youri_days[0].kind,'short');
 assert.deepEqual(ws.youri_days[0].exercises.map(x=>x.id),p.result.exercises.map(x=>x.id),'only the adapted exercises');
 assert.deepEqual(ws.youri_days[0].exercises.map(x=>x.sets.length),p.result.exercises.map(x=>x.sets),'only the adapted sets');
 assert.ok(ws.youri_days[0].exercises.some(x=>x.substitute));
 assert.deepEqual(ws.registrations,records,'frozen registratie12 records untouched');
 assert.equal(JSON.stringify(m.view('member2')),before,'original plan workspace unchanged');
 // Idempotent retry; second registration of the same proposal refused.
 assert.equal(day(m,'member2','youri_day_register',{proposal:p.id,requestId:id,sets:setsFor(p)}).idempotent,true);
 assert.throws(()=>day(m,'member2','youri_day_register',{proposal:p.id,requestId:crypto.randomUUID(),sets:setsFor(p)}),/youri_already_registered/);
 // Shows up in the next read as history.
 assert.equal(day(m,'member2','youri_day_read',{}).registrations[0].id,p.id);
});

test('OB-10 light and substitute days can be registered too; informational results cannot',()=>{
 const m=M.createModel('cohesion');
 const lt=day(m,'member2','youri_day_propose',{kind:'light',session:'demo',language:'en',scores:{sleep:null,energy:2,recovery:null},complaint:false}).proposal;
 confirm(m,'member2',lt);
 day(m,'member2','youri_day_register',{proposal:lt.id,requestId:crypto.randomUUID(),sets:setsFor(lt)});
 const sb=day(m,'member2','youri_day_propose',{kind:'substitute',session:'demo',language:'de',equipment:['mat']}).proposal;
 confirm(m,'member2',sb);
 day(m,'member2','youri_day_register',{proposal:sb.id,requestId:crypto.randomUUID(),sets:setsFor(sb)});
 assert.deepEqual(workoutState(m,'member2').youri_days.map(d=>[d.kind,d.language]),[['light','en'],['substitute','de']]);
 const safe=day(m,'member2','youri_day_propose',{kind:'light',session:'demo',language:'nl',scores:{sleep:2,energy:null,recovery:null},complaint:true}).proposal;
 assert.equal(safe.status,'informational');assert.equal(safe.result.status,'safety');
 assert.throws(()=>confirm(m,'member2',safe),/fixture_request/);
});

test('OB-10 workout12 domain validates the entry and keeps the frozen view shape',()=>{
 const s=W.transition(R12.initial(),{action:'start12',data:{}});
 assert.equal(Object.hasOwn(W.view(s),'youri_days'),false,'no new key until something is registered');
 const entry={id:'a'.repeat(64),marker:R.MARKER,kind:'short',date:'2026-10-01',weekday:'thu',language:'nl',session:{key:'demo',source:'synthetic_demo',title:'Demo'},plan_version:1,plan_unchanged:true,
  exercises:[{id:'squat',label:'Goblet squat',substitute:null,sets:[{index:1,reps:8,load:{value:16,unit:'kg'},rir:2,rpe:null,completed:true}]}]};
 const n=W.transition(s,{action:'youri_day_register',data:{entry}});
 assert.equal(n.revision,s.revision+1);assert.equal(W.view(n).youri_days[0].id,entry.id);assert.deepEqual(n.records,s.records);
 assert.throws(()=>W.transition(n,{action:'youri_day_register',data:{entry}}),/youri_already_registered/);
 for(const bad of [{...entry,marker:'x'},{...entry,plan_unchanged:false},{...entry,kind:'heavier'},{...entry,extra:1},
  {...entry,exercises:[{...entry.exercises[0],sets:[{...entry.exercises[0].sets[0],completed:false}]}]},
  {...entry,exercises:[{...entry.exercises[0],sets:[{...entry.exercises[0].sets[0],index:2}]}]},
  {...entry,exercises:[{...entry.exercises[0],sets:[{...entry.exercises[0].sets[0],reps:-1}]}]}])
  assert.throws(()=>W.transition(s,{action:'youri_day_register',data:{entry:bad}}));
 const revoked=W.transition(s,{action:'revoke',data:{}});
 assert.throws(()=>W.transition(revoked,{action:'youri_day_register',data:{entry}}),/consent/);
});

test('OB-7 missed-session proposals in the sidecar: choices, this-week move, restart',()=>{
 const m=M.createModel('cohesion'),before=JSON.stringify(m.view('member2'));
 assert.throws(()=>day(m,'member2','youri_day_propose',{kind:'missed',session:'demo',language:'nl',weeks_without_training:0}),/not_missed/);
 const p=day(m,'member2','youri_day_propose',{kind:'missed',session:'plan:1',language:'nl',weeks_without_training:2}).proposal;
 assert.equal(p.status,'pending');assert.ok(p.result.restart);assert.ok(p.result.restart.volume<p.result.restart.volume_planned);
 assert.throws(()=>confirm(m,'member2',p,{option:'move_week',day:'mon'}),/fixture_request/,'only offered days');
 assert.throws(()=>confirm(m,'member2',p,null),/fixture_request/,'a choice is required');
 const day0=p.result.options.move_week.days[0];
 const c=confirm(m,'member2',p,{option:'move_week',day:day0}).proposal;
 assert.equal(c.status,'confirmed');assert.deepEqual(c.choice,{option:'move_week',day:day0,next_week:false});
 assert.equal(JSON.stringify(m.view('member2')),before,'plan not edited');
 const r=day(m,'member2','youri_day_read',{});
 assert.deepEqual(r.missed.moved,[{session:'plan:1',day:day0}]);assert.deepEqual(r.missed.candidates.map(s=>s.key),['plan:0']);
 assert.throws(()=>day(m,'member2','youri_day_register',{proposal:p.id,requestId:crypto.randomUUID(),sets:[]}),/fixture_request/,'a missed choice is not a workout');
 // Motivation only.
 const q=day(m,'member2','youri_day_propose',{kind:'missed',session:'plan:0',language:'en',weeks_without_training:0}).proposal;
 assert.equal(q.result.restart,null);
 assert.equal(confirm(m,'member2',q,{option:'motivate',day:null}).proposal.choice.option,'motivate');
});

test('OB-9 PT client: one-day change confirmed by the member, short note for the trainer',()=>{
 const m=M.createModel('cohesion');
 // Slice-1 op keeps its Route A block; day coaching is available.
 assert.equal(P.read(m,'routea',body(m,'routea','youri_little_time_read')).gate.reason,'route_a_not_in_slice1');
 const r=day(m,'routea','youri_day_read',{});
 assert.equal(r.gate.status,'available');assert.equal(r.gate.route,'A');
 assert.deepEqual(r.sessions.map(s=>[s.key,s.can_short]),[['plan:A',false],['demo',true]]);
 assert.throws(()=>day(m,'routea','youri_day_propose',{kind:'short',session:'plan:A',language:'nl',minutes:20,equipment:null,supersets:true,substitutions:true}),/route_a_no_timing/);
 assert.deepEqual(day(m,'trainer','youri_trainer_notes',{}).notes,[]);
 const p=proposeShort(m,'routea');const c=confirm(m,'routea',p).proposal;
 assert.equal(c.trainer_note,true);
 const notes=day(m,'trainer','youri_trainer_notes',{});
 assert.equal(notes.notes.length,1);assert.equal(notes.private_chat,false);assert.equal(notes.health_details,false);
 assert.match(notes.notes[0].text[0],/^Sanne \(synthetisch\) doet vandaag een 20-minutenversie van .*Aangepast door Youri AI voor één dag; het schema is niet gewijzigd\.$/);
 // A light day on the trainer's own plan: no scores in the note.
 const lt=day(m,'routea','youri_day_propose',{kind:'light',session:'plan:A',language:'nl',scores:{sleep:2,energy:null,recovery:null},complaint:false}).proposal;
 assert.equal(lt.result.status,'proposal');confirm(m,'routea',lt);
 const n2=day(m,'trainer','youri_trainer_notes',{}).notes[0];
 assert.match(n2.text[0],/lichtere versie van Training van je trainer/);assert.doesNotMatch(n2.text[0],/slaap|2\/10/);
 day(m,'routea','youri_day_register',{proposal:lt.id,requestId:crypto.randomUUID(),sets:setsFor(lt)});
 assert.match(day(m,'trainer','youri_trainer_notes',{}).notes[0].text[0],/deed vandaag een aangepaste versie .* geregistreerd/);
 // Seen; route B member confirmations make no notes; members cannot read notes.
 assert.equal(day(m,'trainer','youri_trainer_note_seen',{id:n2.id}).status,'seen');
 confirm(m,'member2',proposeShort(m,'member2'));
 assert.equal(day(m,'trainer','youri_trainer_notes',{}).notes.length,2);
 assert.throws(()=>day(m,'routea','youri_trainer_notes',{}),/fixture_scope/);
 assert.deepEqual(day(m,'coach1','youri_trainer_notes',{}).notes,[],'other trainers see nothing');
 // Missed session for Route A: no own rescheduling, only the motivation message.
 const ms=day(m,'routea','youri_day_propose',{kind:'missed',session:'plan:A',language:'nl',weeks_without_training:0}).proposal;
 assert.deepEqual(Object.keys(ms.result.options),['motivate']);
 // Route A plan adapter copies the trainer's dose unchanged.
 const w=S.fromRouteAPlan(m.view('routea').state);
 assert.deepEqual(w.exercises.map(e=>[e.id,e.sets,e.reps,e.load?.value]),[['syn-squat',2,8,55],['syn-row',2,10,30],['syn-press',2,8,20]]);
});

test('consent revoked and health latch: no day proposals',()=>{
 const m=M.createModel('cohesion'),v=m.view('member2');
 m.execute('member2',{workspace:v.workspace,version:v.version,request_id:crypto.randomUUID(),request:{action:'revoke',data:{}}});
 assert.equal(day(m,'member2','youri_day_read',{}).gate.reason,'consent');
 assert.throws(()=>proposeShort(m,'member2'),/youri_locked/);
 const f=F.entitlementFor('member2',v);
 assert.equal(G.gate({view:{...v,state:{...v.state,healthLatch:true}},...f,allowRouteA:true}).reason,'safety');
});

test('cross-account and malformed day requests fail closed',()=>{
 const m=M.createModel('cohesion'),p=proposeShort(m,'member2');
 assert.throws(()=>day(m,'member','youri_day_decide',{proposal:p.id,decision:'confirm',requestId:crypto.randomUUID(),choice:null}),/youri_locked/);
 assert.throws(()=>P.read(m,'member2',{...body(m,'member2','youri_day_read'),version:99}),/version_conflict/);
 assert.throws(()=>day(m,'member2','youri_day_propose',{kind:'heavier',session:'demo',language:'nl'}),/fixture_request/);
 assert.throws(()=>day(m,'member2','youri_day_propose',{kind:'short',session:'demo',language:'nl',minutes:20,equipment:null,supersets:true}),/fixture_request/);
 assert.throws(()=>day(m,'member2','youri_day_decide',{proposal:p.id,decision:'confirm',requestId:'x',choice:null}),/fixture_request/);
 assert.throws(()=>day(m,'member2','youri_day_decide',{proposal:p.id,decision:'confirm',requestId:crypto.randomUUID(),choice:{option:'motivate',day:null}}),/fixture_request/);
 const id=crypto.randomUUID();day(m,'member2','youri_day_decide',{proposal:p.id,decision:'confirm',requestId:id,choice:null});
 assert.throws(()=>day(m,'member2','youri_day_decide',{proposal:p.id,decision:'decline',requestId:id,choice:null}),/duplicate_conflict/);
 // A direct browser action cannot bypass the sidecar validation of the entry.
 const w=m.views('member2').find(x=>x.capabilities.journey12);
 assert.throws(()=>m.execute('member2',{workspace:w.workspace,version:w.version,request_id:crypto.randomUUID(),request:{action:'youri_day_register',data:{entry:{}}}}),/youri_entry/);
});

test('real loopback preview server: day card assets, propose/confirm/register over HTTP, trainer notes',async()=>{
 const server=M.createServer('cohesion',{extensions:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  const post=(path,data,headers={})=>fetch(origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(data)});
  const login=async email=>{const r=await post('/api/login',{email,password:'fixture-only'});const cookie=r.headers.get('set-cookie').split(';')[0];
   const s=await(await fetch(origin+'/api/today',{headers:{cookie}})).json();return {cookie,s,v:s.views[0]};};
  const a=await login('routea@example.invalid');
  const call=async(who,operation,input)=>{const r=await post('/api/extensions',{workspace:who.v.workspace,version:who.v.version,operation,input},{cookie:who.cookie,'X-CSRF':who.s.csrf});return {status:r.status,json:await r.json()};};
  assert.equal((await call(a,'youri_day_read',{})).json.gate.status,'available');
  const p=(await call(a,'youri_day_propose',{kind:'short',session:'demo',language:'nl',minutes:15,equipment:['dumbbell','mat','band'],supersets:true,substitutions:true})).json.proposal;
  assert.equal(p.status,'pending');assert.ok(p.result.proposed_seconds<=900);
  assert.equal((await call(a,'youri_day_decide',{proposal:p.id,decision:'confirm',requestId:crypto.randomUUID(),choice:null})).json.proposal.status,'confirmed');
  const g=await call(a,'youri_day_register',{proposal:p.id,requestId:crypto.randomUUID(),sets:setsFor(p)});
  assert.equal(g.status,200);assert.equal(g.json.registration.entry.marker,'aangepast_door_youri_ai');
  const after=await(await fetch(origin+'/api/today',{headers:{cookie:a.cookie}})).json();
  assert.equal(after.views.find(v=>v.capabilities.journey12).state.youri_days.length,1);
  assert.deepEqual(after.views[0].state.active,a.v.state.active,'plan unchanged');
  const t=await login('trainer@example.invalid');
  const notes=(await call(t,'youri_trainer_notes',{})).json.notes;
  assert.equal(notes.length,1);assert.match(notes[0].text[0],/Sanne \(synthetisch\) deed vandaag/);
  const m=await login('member@example.invalid');
  assert.equal((await call(m,'youri_day_propose',{kind:'short',session:'demo',language:'nl',minutes:15,equipment:null,supersets:true,substitutions:true})).status,409);
 }finally{server.closeAllConnections();server.close();}
});

test('UI copy for the day modes exists in three languages',()=>{
 const U=require('./ui.js');
 for(const m of U.MODES){for(const l of [0,1,2]){assert.ok(U.words.modes[m][l].length>3);assert.ok(U.words.modeIntro[m][l].length>20);}}
 for(const key of ['register','registerIntro','saved','marker','trainerNote','confirmedMissed','trainerTitle','trainerIntro','supersets','substitutions','complaint'])
  for(const l of [0,1,2])assert.ok(U.words[key][l].length>3,key);
 assert.match(U.words.saved[0],/aangepast door Youri AI/);assert.match(U.words.registerIntro[0],/oorspronkelijke plan blijft/);
 assert.equal(typeof U.createTrainerNotes,'function');
 assert.equal(Dom.initial('B').route,'B');
});
