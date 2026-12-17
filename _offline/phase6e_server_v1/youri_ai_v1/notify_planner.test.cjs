'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const N=require('./notify_planner.cjs'),C=require('./notify_copy.cjs'),S=require('./notify_store.cjs');
const M=require('../meal_moment_preview.cjs'),F=require('./fixtures.cjs');

const ZONE='Europe/Amsterdam',scope={actor:'syn-actor'};
const AVAILABLE=Object.freeze({status:'available',reason:'entitlement_ai'});
const at=(iso)=>Date.parse(iso); // ISO with explicit offset
const on=(over={})=>({version:1,enabled:{training:true,checkin:true,mijlpaal:true,motivatie:true,...over},push:false});
// Wednesday 16 Dec 2026, 07:00 local (UTC+1). The synthetic Route B plan trains mon+wed.
const WED_0700=at('2026-12-16T07:00:00+01:00');
function view(){return M.createModel('cohesion').view('member2');}
function facts(now,{v=view(),badges=[],workouts=[],zone=ZONE}={}){return N.facts({view:v,workouts,badges,zone,now});}
// Run reconcile -> plan -> deliver like the service and return the new ledger.
function run(state,{now,settings=on(),zone=ZONE,gate=AVAILABLE,f,quiet,pushReady=false,language='nl',extra}){
 let s=state;const step=ms=>{if(ms.length)s=S.apply(s,ms);};
 const ff=f===undefined?(zone?facts(now,{zone}):null):f;
 step(N.reconcile({now,zone,gate,settings,facts:ff,ledger:s.notifications}));
 if(gate.status==='available'&&zone){
  step(N.plan({scope,now,zone,language,gate,settings,facts:ff,ledger:s.notifications,...(quiet!==undefined?{quiet}:{}),...(extra!==undefined?{extra}:{})}).mutations);
  step(N.deliver({now,zone,settings,pushReady,ledger:s.notifications,...(quiet!==undefined?{quiet}:{})}));
 }
 return s;
}
const by=(s,c)=>s.notifications.find(r=>r.category===c);
const counted=(s,date)=>s.notifications.filter(r=>r.local_date===date&&['planned','delivered','seen'].includes(r.status)).length;

test('everything is off by default: nothing is planned',()=>{
 const d=N.defaults();assert.deepEqual(d.enabled,{training:false,checkin:false,mijlpaal:false,motivatie:false});assert.equal(d.push,false);
 const s=run(S.empty(),{now:WED_0700,settings:d});assert.equal(s.notifications.length,0);
});

test('daily cap: max 3 Youri AI notifications per local day across categories, by fixed priority',()=>{
 const badge={id:'workouts:1',category:'workouts',threshold:1,earned:true,earnedAt:WED_0700-60000};
 const f=facts(WED_0700,{badges:[badge]});
 assert.equal(f.training.source,'weekly_plan');assert.equal(f.checkin,'unknown');assert.equal(f.milestones.length,1);
 const s=run(S.empty(),{now:WED_0700,f});
 assert.equal(counted(s,'2026-12-16'),3);
 assert.deepEqual(['training','checkin','mijlpaal'].map(c=>by(s,c).status),['planned','planned','planned']);
 assert.equal(by(s,'motivatie').status,'skipped');assert.equal(by(s,'motivatie').reason,'daily_cap');
 // Re-running the same day never duplicates a category (max one per category per day).
 const again=run(s,{now:WED_0700+60000,f:facts(WED_0700+60000,{badges:[badge]})});
 assert.equal(again.notifications.length,4);assert.equal(counted(again,'2026-12-16'),3);
 // A later new milestone the same day cannot exceed the cap.
 const keys=new Set(again.notifications.map(r=>r.key));assert.equal(keys.size,4);
});

test('one per category per local day and a new local day plans fresh',()=>{
 const s=run(S.empty(),{now:WED_0700});
 const thu=at('2026-12-17T07:00:00+01:00');const t=run(s,{now:thu});
 const thursday=t.notifications.filter(r=>r.local_date==='2026-12-17');
 assert.equal(thursday.filter(r=>r.category==='training').length,0); // no training on Thursday
 assert.equal(thursday.find(r=>r.category==='motivatie').message.template,'motivatie_rest');
 for(const c of N.CATEGORIES)assert.ok(t.notifications.filter(r=>r.category===c&&r.local_date==='2026-12-16').length<=1);
});

test('quiet hours 22:00-07:00 cross midnight; nothing is delivered or caught up in them',()=>{
 for(const [time,q] of [['21:59',false],['22:00',true],['23:59',true],['00:00',true],['06:59',true],['07:00',false],['12:00',false]])assert.equal(N.isQuiet(time),q,time);
 // A training at 06:30 local gives a 05:30 reminder: skipped, never moved.
 const v=view();v.state.recovery.agenda.nextTraining={id:'t',date:'2026-12-16',at:'05:30',day:'wed'}; // 05:30 UTC = 06:30 local
 const f=facts(at('2026-12-16T00:30:00+01:00'),{v});assert.equal(f.training.time,'06:30');
 const s=run(S.empty(),{now:at('2026-12-16T00:30:00+01:00'),f,settings:on({checkin:false,motivatie:false,mijlpaal:false})});
 assert.equal(by(s,'training').status,'skipped');assert.equal(by(s,'training').reason,'quiet_hours');
 // Check-in at 20:00; the server first runs again at 22:30 (quiet): it waits, never delivers.
 const s1=run(S.empty(),{now:WED_0700,settings:on({training:false,motivatie:false,mijlpaal:false})});
 assert.equal(by(s1,'checkin').status,'planned');
 const s2=run(s1,{now:at('2026-12-16T22:30:00+01:00')});assert.equal(by(s2,'checkin').status,'missed'); // never in quiet hours
 // A milestone found at 21:40 is planned at 21:45; at 22:10 (quiet) it waits, after midnight it is missed.
 const badge={id:'checkins:3',category:'checkins',threshold:3,earned:true,earnedAt:at('2026-12-16T21:39:00+01:00')};
 const only=on({training:false,checkin:false,motivatie:false});
 const m1=run(S.empty(),{now:at('2026-12-16T21:40:00+01:00'),settings:only,f:facts(at('2026-12-16T21:40:00+01:00'),{badges:[badge]})});
 assert.equal(by(m1,'mijlpaal').local_time,'21:45');assert.equal(by(m1,'mijlpaal').status,'planned');
 const m2=run(m1,{now:at('2026-12-16T22:10:00+01:00'),settings:only});assert.equal(by(m2,'mijlpaal').status,'planned');
 const s3=run(m2,{now:at('2026-12-17T00:10:00+01:00'),settings:only});
 assert.equal(by(s3,'mijlpaal').status,'missed');assert.equal(by(s3,'mijlpaal').reason,'not_caught_up');
 // The same milestone at 22:30 would land in quiet hours: skipped, not moved to the morning.
 const late=run(S.empty(),{now:at('2026-12-16T22:30:00+01:00'),settings:only,f:facts(at('2026-12-16T22:30:00+01:00'),{badges:[badge]})});
 assert.equal(by(late,'mijlpaal').reason,'quiet_hours');
 // Delivered inside the window and outside quiet hours.
 const s4=run(s1,{now:at('2026-12-16T20:05:00+01:00')});assert.equal(by(s4,'checkin').status,'delivered');assert.deepEqual(by(s4,'checkin').channels,['in_app']);
 // Beyond the 2h grace window: missed.
 const s5=run(s1,{now:at('2026-12-16T21:59:00+01:00')+3*3600000});assert.equal(by(s5,'checkin').status,'missed');
});

test('times already passed when the day is planned are skipped, not caught up',()=>{
 const s=run(S.empty(),{now:at('2026-12-16T18:00:00+01:00')});
 assert.equal(by(s,'motivatie').reason,'time_passed');assert.equal(by(s,'training').reason,'time_passed');assert.equal(by(s,'checkin').status,'planned');
});

test('DST: wall-clock slots keep their local time; gaps and ambiguity are skipped, never shifted',()=>{
 // Spring forward (29 Mar 2026) and fall back (25 Oct 2026) in Europe/Amsterdam.
 const spring=run(S.empty(),{now:at('2026-03-29T00:30:00+01:00'),settings:on({training:false,checkin:false,mijlpaal:false})});
 assert.equal(by(spring,'motivatie').scheduled_at,at('2026-03-29T08:30:00+02:00'));
 const fall=run(S.empty(),{now:at('2026-10-25T00:30:00+02:00'),settings:on({training:false,checkin:false,mijlpaal:false})});
 assert.equal(by(fall,'motivatie').scheduled_at,at('2026-10-25T08:30:00+01:00'));
 // Quiet hours disabled (test only) to reach the DST hour itself with a training at 03:30.
 const gapView=view();gapView.state.recovery.agenda.nextTraining={id:'g',date:'2026-03-29',at:'01:30',day:'sun'}; // 03:30 CEST
 const gf=N.facts({view:gapView,zone:ZONE,now:at('2026-03-29T00:10:00+01:00')});assert.equal(gf.training.time,'03:30');
 const gap=run(S.empty(),{now:at('2026-03-29T00:10:00+01:00'),f:gf,quiet:null,settings:on({checkin:false,mijlpaal:false,motivatie:false})});
 assert.equal(by(gap,'training').local_time,'02:30');assert.equal(by(gap,'training').status,'skipped');assert.equal(by(gap,'training').reason,'dst_nonexistent_local_time');
 const ambView=view();ambView.state.recovery.agenda.nextTraining={id:'a',date:'2026-10-25',at:'02:30',day:'sun'}; // 03:30 CET
 const af=N.facts({view:ambView,zone:ZONE,now:at('2026-10-25T00:10:00+02:00')});assert.equal(af.training.time,'03:30');
 const amb=run(S.empty(),{now:at('2026-10-25T00:10:00+02:00'),f:af,quiet:null,settings:on({checkin:false,mijlpaal:false,motivatie:false})});
 assert.equal(by(amb,'training').status,'skipped');assert.equal(by(amb,'training').reason,'dst_ambiguous_local_time');
});

test('no explicit zone: nothing is scheduled; a zone change cancels planned items',()=>{
 assert.equal(N.plan({scope,now:WED_0700,zone:null,language:'nl',gate:AVAILABLE,settings:on(),facts:null,ledger:[]}).reason,'zone_missing');
 const s=run(S.empty(),{now:WED_0700});
 const z=run(s,{now:WED_0700+1000,zone:null,f:null});
 assert.ok(z.notifications.filter(r=>r.reason!=='daily_cap').every(r=>r.status==='cancelled'&&r.reason==='zone_changed'));
});

test('per-category opt-out cancels future items; re-enabling the same day restores them',()=>{
 const s=run(S.empty(),{now:WED_0700});
 const off=run(s,{now:WED_0700+1000,settings:on({checkin:false})});
 assert.equal(by(off,'checkin').status,'cancelled');assert.equal(by(off,'checkin').reason,'category_disabled');
 assert.equal(by(off,'training').status,'planned');
 const back=run(off,{now:WED_0700+2000});assert.equal(by(back,'checkin').status,'planned');
});

test('entitlement, consent and safety: no personal notifications; planned items are cancelled',()=>{
 const m=M.createModel('cohesion'),v=m.view('member2'),f=F.entitlementFor('member2',v);
 assert.equal(N.gate({view:v,...f}).status,'available');
 assert.equal(N.gate({view:m.view('member'),envelope:null,expected:null,now:v.state.clock}).reason,'entitlement_unknown');
 const rv=m.view('routea'),rf=F.entitlementFor('routea',rv);assert.equal(N.gate({view:rv,...rf}).status,'available'); // PT client
 assert.equal(N.gate({view:{...v,state:{...v.state,consent:false}},...f}).reason,'consent');
 assert.equal(N.gate({view:{...v,state:{...v.state,healthLatch:true}},...f}).reason,'safety');
 assert.equal(N.gate({view:{...v,role:'trainer'},...f}).reason,'not_member');
 const s=run(S.empty(),{now:WED_0700});
 for(const g of [{status:'locked',reason:'entitlement_unknown'},{status:'blocked',reason:'safety'}]){
  const x=run(s,{now:WED_0700+1000,gate:g});
  assert.ok(x.notifications.filter(r=>r.status!=='skipped').every(r=>r.status==='cancelled'&&r.reason===g.reason));
  assert.equal(N.plan({scope,now:WED_0700,zone:ZONE,language:'nl',gate:g,settings:on(),facts:facts(WED_0700),ledger:[]}).mutations.length,0);
 }
});

test('missing data is unknown, never "did not train"; completion or check-in cancels the reminder',()=>{
 const f=facts(WED_0700);assert.equal(f.completed,null);assert.equal(f.checkin,'unknown');
 const s=run(S.empty(),{now:WED_0700});
 const done={...facts(WED_0700+1000),completed:true,checkin:'done'};
 const x=run(s,{now:WED_0700+1000,f:done});
 assert.equal(by(x,'training').reason,'already_done');assert.equal(by(x,'checkin').reason,'already_done');
});

test('copy: NL/EN/DE, Youri tone, no shaming, no medical claims, push-sized',()=>{
 const banned=/\b(gemist|lui|faal|schaam|moet je|missed|lazy|fail|shame|you must|verpasst|faul|versagt|diagnos|genees|genez|cure|heal|heilt|medic|ziekte|disease|krankheit|blessure voorkomen|prevent injur)/i;
 for(const [k,t] of Object.entries(C.TEXT))for(const l of C.LANGS){assert.ok(t[l]&&t[l].length<=240,k+l);assert.doesNotMatch(t[l],banned,k+l);}
 for(const t of C.TIPS)for(const l of C.LANGS){assert.ok(t[l].length<=240);assert.doesNotMatch(t[l],banned);assert.doesNotMatch(t[l],/\{/);}
 assert.match(C.message('training_time','de',{time:'18:00'}).body,/18:00/);
 assert.equal(C.message('checkin','xx').lang,'nl');
});

test('help offers: in-app only, at most one at a time, each dismissable with "Niet nu"',()=>{
 const now=at('2026-12-16T13:00:00+01:00'),f={...facts(now),checkin:'open'};
 const o1=N.helpOffer({now,zone:ZONE,gate:AVAILABLE,facts:f,dismissals:[],language:'nl',route:'B'});
 assert.equal(o1.type,'training');assert.equal(o1.action,'little_time');
 const o2=N.helpOffer({now,zone:ZONE,gate:AVAILABLE,facts:f,dismissals:[{id:o1.id,kind:'offer',local_date:f.date,at:now}],language:'nl',route:'B'});
 assert.equal(o2.type,'checkin');
 assert.equal(N.helpOffer({now,zone:ZONE,gate:AVAILABLE,facts:f,dismissals:[{id:o1.id,kind:'offer'},{id:o2.id,kind:'offer'}],language:'nl',route:'B'}),null);
 assert.equal(N.helpOffer({now,zone:ZONE,gate:{status:'locked',reason:'entitlement_unknown'},facts:f,dismissals:[],language:'nl'}),null);
 assert.equal(N.helpOffer({now:WED_0700,zone:ZONE,gate:AVAILABLE,facts:facts(WED_0700),dismissals:[],language:'nl',route:'A'}),null); // unknown check-in, morning
});

test('free tip: one per local day, dismissable, a week of rest after 3 dismissals, never push',()=>{
 const day=d=>at(d+'T09:00:00+01:00');let dismissals=[];
 const tip=d=>N.freeTip({now:day(d),zone:ZONE,dismissals,language:'en'});
 const dismiss=d=>{const t=tip(d);assert.equal(t.visible,true,d);assert.equal(t.push,false);assert.equal(t.trial.functional,false);assert.equal(t.trial.grants_access,false);dismissals.push({id:t.id,kind:'tip',local_date:t.date,at:day(d)});};
 const t1=tip('2026-12-16');assert.equal(t1.id,'tip:2026-12-16');assert.equal(tip('2026-12-16').tip.id,t1.tip.id); // same tip all day
 dismiss('2026-12-16');assert.equal(tip('2026-12-16').reason,'dismissed_today');
 dismiss('2026-12-17');dismiss('2026-12-19');
 for(const d of ['2026-12-20','2026-12-23','2026-12-26'])assert.equal(tip(d).reason,'resting',d);
 assert.equal(tip('2026-12-27').visible,true);assert.equal(tip('2026-12-27').dismissals_before_rest,3);
 assert.equal(N.freeTip({now:day('2026-12-27'),zone:null,dismissals:[],language:'nl'}).day_basis,'utc_no_zone');
});

test('push channel only with push opt-in and a registered device; outbox payload is message-only',()=>{
 const s1=run(S.empty(),{now:WED_0700,settings:{...on({training:false,motivatie:false,mijlpaal:false}),push:true},pushReady:true});
 const s2=run(s1,{now:at('2026-12-16T20:01:00+01:00'),settings:{...on({training:false,motivatie:false,mijlpaal:false}),push:true},pushReady:true});
 assert.deepEqual(by(s2,'checkin').channels,['in_app','push']);
 assert.equal(s2.outbox.length,1);assert.deepEqual(Object.keys(s2.outbox[0].payload).sort(),['body','lang','tag','title','url']);
 assert.equal(s2.outbox[0].payload.tag,'youri-checkin');
 const s3=run(s1,{now:at('2026-12-16T20:01:00+01:00'),settings:{...on({training:false,motivatie:false,mijlpaal:false}),push:false},pushReady:true});
 assert.deepEqual(by(s3,'checkin').channels,['in_app']);assert.equal(s3.outbox.length,0);
});

// The member's day (plan weekday, check-in, registrations) comes from the same app
// clock as day coaching; only the delivery schedule uses the server wall clock.
test('facts: member day from the app clock; a registered Youri day counts as trained that day',()=>{
 const base=view(),thu='2026-10-01';
 const v={...base,state:{...base.state,active:{...base.state.active,training:{...base.state.active.training,sessions:[{day:'mon'},{day:'thu'}]}}}};
 const f0=N.facts({view:v,workouts:[],badges:[],zone:ZONE,now:WED_0700,day:thu});
 assert.equal(f0.date,'2026-12-16','ledger/schedule date stays the wall-clock date');
 assert.equal(f0.day,thu);assert.equal(f0.weekday,'thu');
 assert.deepEqual(f0.training,{source:'weekly_plan',time:null,ref:'session:1'});assert.equal(f0.completed,null);
 const reg={date:thu,weekday:'thu',kind:'short',exercises:[{id:'squat',sets:[{index:1,completed:true}]}]};
 const f1=N.facts({view:v,workouts:[{state:{youri_days:[reg]}}],badges:[],zone:ZONE,now:WED_0700,day:thu});
 assert.equal(f1.completed,true);
 assert.equal(N.helpOffer({now:at('2026-12-16T13:00:00+01:00'),zone:ZONE,gate:AVAILABLE,facts:{...f1,date:'2026-12-16'},dismissals:[],language:'nl',route:'B'}),null,'no "training still open" after registering');
 // A registration of another day, or with no completed set, is not evidence for today.
 assert.equal(N.facts({view:v,workouts:[{state:{youri_days:[{...reg,date:'2026-09-30'}]}}],badges:[],zone:ZONE,now:WED_0700,day:thu}).completed,null);
 assert.equal(N.facts({view:v,workouts:[{state:{youri_days:[{...reg,exercises:[{id:'squat',sets:[{index:1,completed:false}]}]}]}}],badges:[],zone:ZONE,now:WED_0700,day:thu}).completed,null);
 // Check-in rows are dated in app days too.
 const rows=[{metric:'recovery',day:Date.parse(thu+'T00:00:00Z'),value:6}];
 assert.equal(N.facts({view:{...v,state:{...v.state,recovery:{...v.state.recovery,rows}}},zone:ZONE,now:WED_0700,day:thu}).checkin,'done');
 // Without an app day the wall-clock day is used (production: both clocks are the same).
 assert.equal(N.facts({view:v,zone:ZONE,now:WED_0700}).day,'2026-12-16');
});

test('shared cap: notifications of other app parts (achieve_v1) count toward the 3 per day',()=>{
 const badge={id:'workouts:1',category:'workouts',threshold:1,earned:true,earnedAt:WED_0700-60000};
 const s=run(S.empty(),{now:WED_0700,f:facts(WED_0700,{badges:[badge]}),extra:2});
 assert.equal(counted(s,'2026-12-16'),1);assert.equal(by(s,'training').status,'planned');
 assert.equal(by(s,'checkin').reason,'daily_cap');
 const full=run(S.empty(),{now:WED_0700,f:facts(WED_0700,{badges:[badge]}),extra:3});
 assert.equal(counted(full,'2026-12-16'),0);
});
