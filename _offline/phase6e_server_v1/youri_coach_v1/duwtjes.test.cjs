'use strict';
// Duwtjes tussendoor + eerste 90 dagen (spec 2026-12-22 online coach, punt 3 en 4): pure rules and the hourly runner.
const test=require('node:test'),assert=require('node:assert/strict');
const D=require('./duwtjes.cjs'),S=require('../member_v1/store.cjs');
const A='17000000-0000-4000-8000-000000000002',B='17000000-0000-4000-8000-000000000003';
const DAY=864e5;
// Tue 22 Dec 2026, 12:00 Amsterdam (winter: UTC+1).
const NOW=Date.UTC(2026,11,22,11),TODAY='2026-12-22';
const ago=n=>new Date(Date.parse(TODAY+'T00:00:00Z')-n*DAY).toISOString().slice(0,10);
const plan={id:'p1',name:'Schema',days:[{day:'mon',exercises:[{slug:'push-ups',sets:3,reps:{min:8,max:12},rest:60,load:null}]},
 {day:'thu',exercises:[{slug:'push-ups',sets:3,reps:{min:8,max:12},rest:60,load:null}]}],source:'ai',since:NOW-60*DAY};
const food={id:'n1',name:'Voeding',kcal:2000,meals:[{name:'Ontbijt',moment:'08:00',items:[{name:'Kwark',grams:250,kcal:150,protein:25,carbs:10,fat:0},{name:'Kip',grams:200,kcal:300,protein:60,carbs:0,fat:5}]}],source:'ai',since:NOW-60*DAY};
// A member with consent 60 days ago (outside the first 90-day moments), active yesterday.
function doc(over={}){
 return {...S.empty(),ai:{...S.empty().ai,consent:{version:'2026-12-19',at:NOW-60*DAY,photos:false}},
  plans:{training:plan,nutrition:null,history:[]},log:{[ago(1)]:{sets:{},done:['own:p1:mon'],meals:{}}},...over};
}
const kinds=out=>out.map(x=>x.kind);

test('nothing without Youri AI consent, and nothing for an active member',()=>{
 assert.deepEqual(D.plan(doc(),NOW),[]);
 assert.deepEqual(D.plan(doc({ai:{...S.empty().ai,consent:null},log:{}}),NOW),[]);
});

test('2 planned trainings missed (schema days): kind, friendly small step',()=>{
 // Planned mon/thu; last planned: Mon 21 and Thu 17; last training 10 days ago.
 const d=doc({log:{[ago(10)]:{sets:{},done:['x'],meals:{}},[ago(2)]:{sets:{},done:[],meals:{},extra:[]}},water:{[ago(1)]:500}});
 const out=D.plan(d,NOW);
 assert.deepEqual(kinds(out),['gemist']);
 assert.match(out[0].body,/20 minuten/);assert.doesNotMatch(out[0].title+out[0].body,/schuld|helaas|jammer/i);
 assert.equal(out[0].key,'duw-gemist-'+TODAY);
 // One missed only (trained on Fri 18): nothing.
 assert.deepEqual(D.plan({...d,log:{...d.log,[ago(4)]:{sets:{a:{load:10,reps:5,rpe:null}},done:[],meals:{}}}},NOW),[]);
});

test('review 2026-12-22: the days of the current schema count (a schema may have moved days); the chosen weekdays only without a schema',()=>{
 // Chosen once: tue + sat, but the schema now is mon/thu (moved): Mon 21 and Thu 17 missed -> a nudge.
 const prefs={training:{goal:null,level:null,days:2,place:null,likes:null,dislikes:null,weekdays:['tue','sat']},nutrition:null};
 const base=doc({log:{[ago(6)]:{sets:{},done:['x'],meals:{}}},water:{[ago(1)]:500}});
 assert.deepEqual(kinds(D.plan({...base,ai:{...base.ai,prefs}},NOW)),['gemist']);
 assert.deepEqual(D.trainingDays({...base,ai:{...base.ai,prefs}}),['mon','thu']);
 assert.deepEqual(D.trainingDays(base),['mon','thu']);
 const noPlan={...base,plans:{...base.plans,training:null},ai:{...base.ai,prefs}};
 assert.deepEqual(D.trainingDays(noPlan),['tue','sat']);
});

test('new personal record: a compliment with the exercise name',()=>{
 const d=doc({progress:{lifts:{},prs:[{exercise:'push-ups',day:ago(1),key:'k',load:null,reps:15,prev:{load:null,reps:12,day:ago(20)}}],count:1}});
 const out=D.plan(d,NOW,{nameFor:s=>s==='push-ups'?'Push-Ups':null});
 assert.deepEqual(kinds(out),['record']);assert.match(out[0].title+out[0].body,/Push-Ups/);
 // An old record: nothing.
 const old=doc({progress:{lifts:{},prs:[{exercise:'push-ups',day:ago(5),key:'k',load:null,reps:15,prev:null}],count:1}});
 assert.deepEqual(D.plan(old,NOW),[]);
 // Without a name: the slug, readable.
 assert.match(D.plan(d,NOW)[0].body,/Push ups/i);
});

test('3 days in a row clearly too little protein (logged days, vs. the food schema): one tip',()=>{
 const low=g=>({sets:{},done:[],meals:{'own:n1:0:0':{state:'eaten',grams:g}}});
 // goal 85 g; 250 g kwark = 25 g. Trained yesterday too.
 const log={[ago(1)]:{...low(250),done:['x']},[ago(2)]:low(250),[ago(3)]:low(250)};
 const d=doc({plans:{training:plan,nutrition:food,history:[]},log});
 const out=D.plan(d,NOW);
 assert.deepEqual(kinds(out),['eiwit']);assert.match(out[0].body,/eiwit/i);
 assert.equal(D.proteinLow(d,TODAY),true);
 // Extra food brings day 2 up (100 g whey 80 g protein per 100 g): not 3 days in a row.
 const more={...log,[ago(2)]:{...low(250),extra:[{id:'w',name:'Whey',grams:100,kcal:400,protein:80,carbs:5,fat:5}]}};
 assert.equal(D.proteinLow({...d,log:more},TODAY),false);
 // A day without any food logged does not count as too little.
 const gap={...log};delete gap[ago(3)];
 assert.equal(D.proteinLow({...d,log:gap},TODAY),false);
 // No food schema: nothing.
 assert.equal(D.proteinLow({...d,plans:{training:plan,nutrition:null}},TODAY),false);
});

test('long nothing (7 days no training and no log): "Hoe gaat het?", at most once per 14 days',()=>{
 const d=doc({log:{[ago(8)]:{sets:{},done:['x'],meals:{}}}});
 const out=D.plan(d,NOW);
 assert.deepEqual(kinds(out),['stil'],'stil goes before gemist');
 assert.match(out[0].title+out[0].body,/Hoe gaat het\?/);assert.match(out[0].body,/klein opnieuw beginnen/);
 assert.deepEqual(D.plan({...d,nudges:[{kind:'stil',at:NOW-10*DAY}]},NOW),[],'stil only every 14 days, and no missed-training nudge on top of it');
 assert.deepEqual(kinds(D.plan({...d,nudges:[{kind:'stil',at:NOW-15*DAY}]},NOW)),['stil']);
 assert.deepEqual(kinds(D.plan(doc({log:{[ago(6)]:{sets:{},done:['x'],meals:{}}}}),NOW)),['gemist'],'6 days: not yet stil');
});

test('rules: max 1 per day, not 22:00-07:00 Amsterdam, each kind max once a week',()=>{
 const d=doc({log:{[ago(10)]:{sets:{},done:['x'],meals:{}}},water:{[ago(1)]:500}});
 assert.deepEqual(D.plan({...d,nudges:[{kind:'record',at:NOW-2*3600e3}]},NOW),[],'already one today');
 assert.deepEqual(kinds(D.plan({...d,nudges:[{kind:'record',at:NOW-DAY}]},NOW)),['gemist'],'yesterday is fine');
 assert.deepEqual(D.plan({...d,nudges:[{kind:'gemist',at:NOW-6*DAY}]},NOW),[],'gemist this week already');
 assert.deepEqual(kinds(D.plan({...d,nudges:[{kind:'gemist',at:NOW-7*DAY}]},NOW)),['gemist']);
 assert.deepEqual(D.plan(d,Date.UTC(2026,11,22,21,30)),[],'22:30 Amsterdam');
 assert.deepEqual(D.plan(d,Date.UTC(2026,11,22,5,30)),[],'06:30 Amsterdam');
 assert.deepEqual(kinds(D.plan(d,Date.UTC(2026,11,22,6,0))),['gemist'],'07:00 Amsterdam');
});

test('first 90 days: day 3, week 2, week 4 (once, not after the evaluation), week 12; before the other nudges',()=>{
 const start=NOW-3*DAY,first=doc({ai:{...S.empty().ai,consent:{version:'2026-12-19',at:start,photos:false}},plans:{training:{...plan,since:start},nutrition:null,history:[]}});
 const out=D.plan(first,NOW);
 assert.deepEqual(kinds(out),['w1']);assert.equal(out[0].title,'Hoe voelen de eerste trainingen?');
 assert.deepEqual(D.plan({...first,nudges:[{kind:'w1',at:NOW-DAY}]},NOW),[],'w1 only once');
 const s28=NOW-28*DAY,w4=doc({ai:{...S.empty().ai,consent:{version:'2026-12-19',at:s28,photos:false}},plans:{training:{...plan,since:s28},nutrition:null,history:[]}});
 assert.deepEqual(kinds(D.plan(w4,NOW)),['w4']);
 assert.deepEqual(D.plan({...w4,ai:{...w4.ai,checked:NOW-DAY}},NOW),[],'the 4-week evaluation is already done: not twice');
 const s84=NOW-84*DAY,w12=doc({ai:{...S.empty().ai,consent:{version:'2026-12-19',at:s84,photos:false}},plans:{training:{...plan,since:s84},nutrition:null,history:[]}});
 assert.deepEqual(kinds(D.plan(w12,NOW)),['w12']);
 assert.deepEqual(kinds(D.plan(w12,NOW,{lang:'en'})),['w12']);
 assert.notEqual(D.plan(w12,NOW,{lang:'en'})[0].title,D.plan(w12,NOW)[0].title);
});

test('texts: nl/en/de for every nudge, short, no emoji',()=>{
 for(const kind of ['gemist','record','eiwit','stil'])for(const lang of ['nl','en','de']){
  const n=D.text(kind,lang,{exercise:'Squat'});
  assert.ok(n.title.length<=120&&n.body.length<=400&&n.title&&n.body,kind+lang);
  assert.doesNotMatch(n.title+n.body,/\p{Extended_Pictographic}|\{/u);
 }
});

function setup({eligible=async()=>true,settingOn=async()=>true,placed=true}={}){
 const store=S.memory(),sent=[],pushes=[];
 const notice=async(actor,n)=>{sent.push({actor,...n});return {notifications:placed?[{key:'duwtjes-'+TODAY+'-'+n.key,category:'duwtjes'}]:[]};};
 const r=D.runner({store,notice,eligible,settingOn,now:()=>NOW,langFor:()=>'nl',push:async(a,p)=>{pushes.push({a,p});}});
 return {store,sent,pushes,r};
}
async function put(store,actor,d){const {revision,...rest}=d;const muts=[];
 // build the document through real mutations
 muts.push({op:'ai_consent',consent:d.ai.consent});
 muts.push({op:'plan_put',kind:'training',plan:{id:plan.id,name:plan.name,days:plan.days},source:'ai',at:plan.since});
 for(const [day,e] of Object.entries(d.log||{}))for(const w of e.done)muts.push({op:'workout_done',day,workout:w});
 await store.apply(actor,0,muts);
}

test('runner: places the nudge in the bell (category duwtjes), remembers it, push only {lang}',async()=>{
 const s=setup();await put(s.store,A,doc({log:{[ago(10)]:{sets:{},done:['x'],meals:{}}}}));
 await s.r.tick();
 assert.equal(s.sent.length,1);assert.equal(s.sent[0].category,'duwtjes');assert.equal(s.sent[0].actor,A);
 assert.deepEqual((await s.store.load(A)).nudges,[{kind:'stil',at:NOW}]);assert.equal(s.sent[0].key,'duw-stil-'+TODAY);
 assert.deepEqual(s.pushes,[{a:A,p:{lang:'nl'}}]);
 await s.r.tick();assert.equal(s.sent.length,1,'max 1 per day');
});

test('runner: only Youri AI package members, setting on, and only remembered when placed',async()=>{
 const pt=setup({eligible:async a=>a!==A});await put(pt.store,A,doc({log:{[ago(10)]:{sets:{},done:['x'],meals:{}}}}));
 await pt.r.tick();assert.equal(pt.sent.length,0,'PT client / no Youri AI package');
 const off=setup({settingOn:async()=>false});await put(off.store,A,doc({log:{[ago(10)]:{sets:{},done:['x'],meals:{}}}}));
 await off.r.tick();assert.equal(off.sent.length,0,'duwtjes switched off');
 const full=setup({placed:false});await put(full.store,B,doc({log:{[ago(10)]:{sets:{},done:['x'],meals:{}}}}));
 await full.r.tick();assert.equal(full.sent.length,1);assert.equal((await full.store.load(B)).nudges,undefined);assert.equal(full.pushes.length,0);
});
