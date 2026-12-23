'use strict';
// Review r4 (2026-12-22): an adjustment ("voeg een plank toe", "doe er sit-ups bij") never skips the health rules, and the
// exercise lists of the health rules cover the whole catalog (oefeningen_v1/catalog.json, 898 slugs).
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('./rules.cjs'),C=require('./claude_chat.cjs'),Sim=require('./sim.cjs');
const S=require('../member_v1/store.cjs'),Svc=require('./service.cjs');
const CATALOG=require('../oefeningen_v1/catalog.json');
const ALL=CATALOG.map(c=>c.slug);
const BP={health:{bp:true,heart:false,diabetes:false,meds:false,pregnant:false}};
const MOTHER={health:{bp:false,heart:false,diabetes:false,meds:false,pregnant:true},postpartum:{state:'bevallen',weeks:8,diastase:null,pelvic:null}};
const codes=(s,c)=>R.slugProblems(s,c).map(x=>x.split(':')[0]);

// ---- Lists: the whole catalog --------------------------------------------------------------------------------
test('reviewer gaps: after a birth these are blocked',()=>{
 for(const s of ['ab-roller','air-bike','hanging-leg-raise','leg-raise','flat-bench-lying-leg-raise','russian-twist','flutter-kicks','scissor-kick','cocoons','seated-leg-tucks','mountain-climbers'])
  assert.ok(codes(s,MOTHER).includes('postnatal'),s);
});
test('reviewer gaps: with high blood pressure these are blocked',()=>{
 for(const s of ['isometric-wipers','isometric-chest-squeezes','isometric-neck-exercise-front-and-back','isometric-neck-exercise-sides','superman'])
  assert.ok(codes(s,BP).includes('strain'),s);
});
// Keywords that mean "crunch / sit-up / legs up / twist under load / plank or support hold / on the belly". A new slug
// with such a word that is not blocked fails here, so a gap is seen at once. ALLOW: checked by hand, not that movement.
const MOTHER_WORDS=/crunch|sit-up|(^|-)leg-raise(-|$)|twist|rollout|ab-roller|fallout|plank|side-bridge|flutter|scissor-kick|climber|jackknife|v-up|pull-in|leg-tuck|windmill(-|$)|wood-chop|side-bend|prone|superman|toe-touchers|heel-touchers|hanging-pike|cocoons|air-bike|hyperextension|lying-face-down|renegade|turkish-get-up|locust|crawl|inchworm/;
const MOTHER_ALLOW=new Set(['incline-dumbbell-flyes-with-a-twist']); // a chest fly with a turn of the wrists, no trunk rotation
const STRAIN_WORDS=/isometric|decline|handstand|feet-elevated|feet-on-an-exercise-ball|(^|-)dips?(-|$)|hyperextension|superman|locust|plank|side-bridge|wall-sit|vacuum|neck-resistance|atlas-stone|keg-load|yoke|tire-flip|log-lift|car-deadlift|conan|circus-bell|with-chains|reverse-band|rack-pull|board-press|pin-presses|partials|jump|(^|-)hops?(-|$)|plyo/;
test('the whole catalog: every slug with a postnatal keyword is blocked after a birth and when pregnant',()=>{
 const gaps=ALL.filter(s=>MOTHER_WORDS.test(s)&&!MOTHER_ALLOW.has(s)&&!codes(s,MOTHER).includes('postnatal'));
 assert.deepEqual(gaps,[],'not blocked after a birth');
 const preg={health:MOTHER.health};
 assert.deepEqual(ALL.filter(s=>MOTHER_WORDS.test(s)&&!MOTHER_ALLOW.has(s)&&!codes(s,preg).includes('postnatal')),[],'not blocked when pregnant');
});
test('the whole catalog: every slug with a blood-pressure keyword is blocked with high blood pressure, heart or beta-blockers',()=>{
 for(const h of ['bp','heart','meds']){const c={health:{bp:false,heart:false,diabetes:false,meds:false,pregnant:false,[h]:true}};
  assert.deepEqual(ALL.filter(s=>STRAIN_WORDS.test(s)&&!codes(s,c).includes('strain')),[],h);}
});
test('the explicit lists only hold real catalog slugs, and safe basics stay allowed',()=>{
 const known=new Set(ALL);
 for(const list of [R.POSTNATAL_NO,R.STRAIN_NO,R.JUMP_NO])for(const s of list)assert.ok(known.has(s),'not in the catalog: '+s);
 for(const s of ['dead-bug','pelvic-tilt-into-bridge','standing-pelvic-tilt','butt-lift-bridge','incline-push-up','bodyweight-squat','standing-calf-raises','pallof-press','front-leg-raises','side-leg-raises'])
  assert.deepEqual(codes(s,MOTHER).filter(x=>x==='postnatal'),[],s);
 for(const s of ['dead-bug','leg-press','goblet-squat','seated-cable-rows','barbell-squat','dumbbell-bench-press','standing-calf-raises','incline-push-up'])
  assert.deepEqual(codes(s,BP).filter(x=>x==='strain'),[],s);
 assert.deepEqual(codes('plank',{}),[],'no health answers: no block');
});

// ---- Adjustments: rules.adjustProblems ------------------------------------------------------------------------
const ex=(slug,reps)=>({slug,sets:3,reps:reps||(R.isTimed(slug)?{min:20,max:30}:{min:8,max:12}),rest:60,load:null});
const CUR={id:'ai-cur',name:'Thuis',source:'ai',days:[{day:'mon',exercises:[ex('push-up'),ex('bodyweight-squat')]},{day:'thu',exercises:[ex('bodyweight-squat')]}]};
const plus=(slug,reps)=>({name:'Thuis',days:[{...CUR.days[0],exercises:[...CUR.days[0].exercises,ex(slug,reps)]},CUR.days[1]]});
test('adjustProblems: a new plank with high blood pressure, sit-ups after a birth, lunges for a 65+ beginner: refused',()=>{
 assert.deepEqual(R.adjustProblems(plus('plank'),CUR,BP),['strain:plank']);
 assert.deepEqual(R.adjustProblems(plus('sit-up'),CUR,MOTHER),['postnatal:sit-up']);
 assert.deepEqual(R.adjustProblems(plus('dumbbell-lunges'),CUR,{age:67,level:'beginner'}),['gentle:dumbbell-lunges']);
 assert.deepEqual(R.adjustProblems(plus('freehand-jump-squat'),CUR,{injury:{area:'knie'}}),['jump:freehand-jump-squat']);
 assert.deepEqual(R.adjustProblems(plus('plank',{min:8,max:12}),CUR,{}),['timed:plank']);
});
test('adjustProblems: a safe extra exercise, other weekdays or exercises already in the schema are fine',()=>{
 assert.deepEqual(R.adjustProblems(plus('dead-bug'),CUR,MOTHER),[]);
 assert.deepEqual(R.adjustProblems({...CUR,days:[CUR.days[0],{...CUR.days[1],day:'fri'}]},CUR,{...BP,prefs:{training:{weekdays:['mon','thu'],minutes:20}}}),[],'no weekday or minutes check');
 const own={...CUR,days:[{day:'sat',exercises:[ex('push-up'),ex('plank')]}]};
 assert.deepEqual(R.adjustProblems({...own,days:[{day:'sat',exercises:[ex('plank')]}]},own,BP),[],'Youri\'s or the member\'s own plank stays');
});

// ---- Adjustments: claude_chat propose -------------------------------------------------------------------------
const MINI=['push-up','bodyweight-squat','plank','sit-up','dead-bug','crunches'].map(slug=>CATALOG.find(c=>c.slug===slug)||{slug,name_en:slug,primary:'core',secondary:[],equipment:'Body Only'});
const text=t=>({stop_reason:'end_turn',content:[{type:'text',text:t}],usage:{input_tokens:100,output_tokens:20}});
const tool=(name,input)=>({stop_reason:'tool_use',content:[{type:'tool_use',id:'t'+Math.random(),name,input}],usage:{input_tokens:100,output_tokens:50}});
function fake(script){const calls=[];return {calls,beta:{messages:{create:async req=>{calls.push(structuredClone(req));const n=script.shift();if(!n)throw Error('script_empty');return n;}}}};}
const ADJ={form:null,advised:{training:false,nutrition:false},retryForm:false,history:[{from:'lid',text:'Voeg een plank toe'}],summary:'{}',language:'nl',limits:{training:0,nutrition:0},
 person:{sex:'v',age:40,height:160,weight:60,excluded:[]},now:Date.UTC(2026,11,22,12),prefs:{training:{weekdays:['mon','thu'],minutes:45},nutrition:null},current:{training:CUR,nutrition:null}};
test('propose: training_aanpassen with a plank for high blood pressure is refused with the reason and a safe alternative',async()=>{
 const client=fake([tool('training_aanpassen',plus('plank')),text('Een plank past nu niet bij je bloeddruk; dead bug kan wel.')]);
 const r=await C.create({client,model:'m',catalog:MINI}).talk({...ADJ,health:BP.health});
 assert.equal(r.proposals.length,0);
 const err=client.calls[1].messages.at(-1).content[0];
 assert.equal(err.is_error,true);assert.match(err.content,/unsafe adjustment.*strain:plank/);assert.match(err.content,/safe alternative/);
});
test('propose: sit-ups after a birth refused; dead bug after a birth and a plank without health answers become an adjustment',async()=>{
 const mom={...ADJ,health:MOTHER.health,intake:{postpartum:MOTHER.postpartum}};
 const c1=fake([tool('training_aanpassen',plus('sit-up')),text('Liever niet.')]);
 assert.equal((await C.create({client:c1,model:'m',catalog:MINI}).talk(mom)).proposals.length,0);
 assert.match(c1.calls[1].messages.at(-1).content[0].content,/postnatal:sit-up/);
 const ok=await C.create({client:fake([tool('training_aanpassen',plus('dead-bug')),text('Erbij.')]),model:'m',catalog:MINI}).talk(mom);
 assert.equal(ok.proposals.length,1);assert.equal(ok.proposals[0].kind,'adjust_training');
 const free=await C.create({client:fake([tool('training_aanpassen',plus('plank')),text('Erbij.')]),model:'m',catalog:MINI}).talk(ADJ);
 assert.equal(free.proposals.length,1);
});
test('propose: Youri himself (trainer sparring) may still adjust freely',async()=>{
 const r=await C.create({client:fake([tool('training_aanpassen',plus('plank')),text('x')]),model:'m',catalog:MINI}).talk({...ADJ,audience:'trainer',health:BP.health});
 assert.equal(r.proposals.length,1);
});

// ---- Adjustments: the service (fits after the coach, and carryOut on the yes) --------------------------------
const A='16000000-0000-4000-8000-000000000003',OWNER='16000000-0000-4000-8000-0000000000ff',T=Date.UTC(2026,11,22,12);
function setup(talk){
 const store=S.memory(),spent=[];
 const svc=Svc.create({store,coach:{talk:async()=>talk()},mode:'sim',slugs:new Set(ALL),ownerActor:OWNER,now:()=>T,
  check:async()=>({ok:true}),spend:async(a,op)=>{spent.push(op);return {ok:true,cost:1,left:100};},personFor:async()=>({age:40,height:160,weight:60})});
 return {svc,store,spent};
}
const op=(svc,operation,input={})=>svc.handle(A,{operation,input});
const H0={bp:false,heart:false,diabetes:false,meds:false,pregnant:false};
async function prepare(store,health,extra={}){const d=await store.load(A);
 await store.apply(A,d.revision,[{op:'intake_put',record:{goal:'gezond',level:'beginner',days:2,weekdays:['mon','thu'],place:'thuis_niets',minutes:30,food:'alles',meals:4,wish:'',at:T,health,...extra}},{op:'health_consent',consent:true,version:require('../member_v1/gezondheid_toestemming.cjs').VERSION,at:1766491200000}, // R7: with the health consent
  {op:'plan_put',kind:'training',plan:(({source,...p})=>p)(CUR),source:'ai'}]);}
test('service: an unsafe adjustment from the coach is dropped before the member sees it (and is not charged)',async()=>{
 const s=setup(()=>({ok:true,text:'Plank erbij.',proposals:[{kind:'adjust_training',data:{plan:{...plus('plank'),id:'ai-adj'},explanation:''}}],usage:{input:1,output:1}}));
 await op(s.svc,'coach_consent',{consent:true,photos:false});await prepare(s.store,{...H0,bp:true});
 const r=await op(s.svc,'coach_send',{text:'Voeg een plank toe',language:'nl'});
 assert.equal(r.proposals.length,0);assert.ok(!s.spent.includes('coach_adjust'));assert.match(r.chat.at(-1).text,/paste niet/);
});
test('service: the yes on an older open unsafe adjustment is refused; a safe one is carried out',async()=>{
 const s=setup(()=>({ok:true,text:'x',proposals:[],usage:{input:1,output:1}}));
 await op(s.svc,'coach_consent',{consent:true,photos:false});
 await prepare(s.store,{...H0,pregnant:true},{postpartum:MOTHER.postpartum});
 const d=await s.store.load(A);
 await s.store.apply(A,d.revision,[{op:'ai_proposal',record:{id:'p-bad',kind:'adjust_training',data:{plan:{...plus('crunches'),id:'ai-a1'},explanation:''},at:T,status:'open'}},
  {op:'ai_proposal',record:{id:'p-ok',kind:'adjust_training',data:{plan:{...plus('dead-bug'),id:'ai-a2'},explanation:''},at:T,status:'open'}}]);
 const bad=await op(s.svc,'coach_answer',{id:'p-bad',yes:true});
 assert.equal(bad.ok,false);assert.equal(bad.code,'plan_invalid');assert.deepEqual(bad.problems,['postnatal:crunches']);
 const ok=await op(s.svc,'coach_answer',{id:'p-ok',yes:true});
 assert.equal(ok.ok,true);assert.equal(ok.plans.training.id,'ai-a2');
});

// ---- The practice coach (sim) ---------------------------------------------------------------------------------
const md=(health,extra={})=>JSON.stringify({health_screening:health,intake:{goal:'gezond',level:'beginner',...extra},person:{sex:'v',age:40,height_cm:165,weight_kg:65},
 member_prefs:{training:null,nutrition:null},own_training:{name:'Thuis',source:'ai',days:CUR.days},own_nutrition:null});
const simAsk=(say,summary)=>C.create({client:Sim.create({catalog:CATALOG}),model:'sim',catalog:CATALOG})
 .talk({...ADJ,history:[{from:'lid',text:say}],summary,health:JSON.parse(summary).health_screening,intake:JSON.parse(summary).intake});
test('sim: "voeg een plank toe" with high blood pressure is a kind no with a safe alternative, no proposal',async()=>{
 const r=await simAsk('Voeg een plank toe',md({...H0,bp:true}));
 assert.equal(r.proposals.length,0);assert.match(r.text,/past nu niet/);assert.match(r.text,/veilig alternatief/i);assert.doesNotMatch(r.text,/strain|postnatal/);
});
test('sim: "doe er sit-ups bij" after a birth is refused too; English and German get their own language',async()=>{
 const mom=md({...H0,pregnant:true},{postpartum:MOTHER.postpartum});
 const r=await simAsk('Doe er sit-ups bij',mom);
 assert.equal(r.proposals.length,0);assert.match(r.text,/zwangerschap of bevalling/);
 const en=await C.create({client:Sim.create({catalog:CATALOG}),model:'sim',catalog:CATALOG}).talk({...ADJ,language:'en',history:[{from:'lid',text:'Please add crunches to my plan'}],summary:mom,health:{...H0,pregnant:true},intake:{postpartum:MOTHER.postpartum}});
 assert.equal(en.proposals.length,0);assert.match(en.text,/safe alternative/);
});
test('sim: a safe exercise (or a plank without health answers) becomes an adjustment',async()=>{
 const r=await simAsk('Voeg dead bug toe',md({...H0,pregnant:true},{postpartum:MOTHER.postpartum}));
 assert.equal(r.proposals.length,1);assert.equal(r.proposals[0].kind,'adjust_training');
 assert.ok(r.proposals[0].data.plan.days[0].exercises.some(e=>e.slug==='dead-bug'));
 const p=await simAsk('Voeg een plank toe',md(H0));
 assert.equal(p.proposals.length,1);const pl=p.proposals[0].data.plan.days[0].exercises.find(e=>e.slug==='plank');
 assert.ok(pl&&pl.reps.min>=10,'a plank in seconds');
});
