'use strict';
// Youri AI-coach operations with a memory store, fake credit and a scripted coach (no Claude).
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),Svc=require('./service.cjs');
const A='16000000-0000-4000-8000-000000000003',OWNER='16000000-0000-4000-8000-0000000000ff',T=Date.UTC(2026,11,19,12);
// A plank is held: its numbers are seconds (testronde 3).
const ex=slug=>({slug,sets:3,reps:slug==='plank'?{min:20,max:30}:{min:8,max:12},rest:60,load:null});
const PLAN={id:'ai-1',name:'Thuis',days:[{day:'mon',exercises:[ex('push-ups')]},{day:'thu',exercises:[ex('plank')]}]};
const FOOD={id:'ai-2',name:'Eten',kcal:1800,meals:[{name:'Ontbijt',moment:'08:00',items:[{name:'Havermout',grams:60,kcal:1800,protein:8,carbs:36,fat:4}]}]};
function setup({credit=300,client=false,access=true,talk}={}){
 const store=S.memory(),spent=[],notes=[],clock={t:T};let left=credit;
 const COST={coach_chat:1,coach_adjust:1,coach_training:5,coach_nutrition:5};
 const answers=[];
 const coach={talk:async input=>{answers.push(input);return talk?talk(input):{ok:true,text:'Antwoord.',proposals:[],usage:{input:10,output:5}};}};
 const svc=Svc.create({store,coach,mode:'sim',slugs:new Set(['push-ups','plank']),ownerActor:OWNER,now:()=>clock.t,
  check:async(a,op)=>!access?{ok:false,code:'ai_no_access'}:left>=COST[op]?{ok:true}:{ok:false,code:'ai_credit_empty'},
  spend:async(a,op)=>{if(left<COST[op])return {ok:false,code:'ai_credit_empty'};left-=COST[op];spent.push(op);return {ok:true,cost:COST[op],left};},
  isClient:async()=>client,personFor:async()=>({age:40,height:160,weight:50}),notifyOwner:async(a,text)=>{notes.push(text);}});
 return {svc,store,spent,notes,answers,clock,left:()=>left};
}
const op=(svc,operation,input={},actor=A)=>svc.handle(actor,{operation,input});
const consent=svc=>op(svc,'coach_consent',{consent:true,photos:false});
// A proposal from before (PT clients no longer get Youri AI chat answers since 2026-12-22): put in the store directly.
async function seedProposal(store,id,kind='training',plan=PLAN){const d=await store.load(A);await store.apply(A,d.revision,[{op:'ai_proposal',record:{id,kind,data:{plan,explanation:''},at:T,status:'open'}}]);return id;}

test('reading without consent shows that consent is needed; sending refuses',async()=>{
 const {svc}=setup();
 const r=await op(svc,'coach_read');
 assert.equal(r.ok,true);assert.equal(r.available,true);assert.equal(r.consent,null);assert.deepEqual(r.left,{training:3,nutrition:3});
 assert.deepEqual(await op(svc,'coach_send',{text:'Hoi',language:'nl'}),{ok:false,code:'consent_required'});
});
test('without Youri AI access the coach is not available',async()=>{
 const {svc}=setup({access:false});
 assert.equal((await op(svc,'coach_read')).available,false);
});
test('a question costs 1 action and both messages are kept',async()=>{
 const s=setup();await consent(s.svc);
 const r=await op(s.svc,'coach_send',{text:'Hoe vaak trainen?',language:'nl'});
 assert.equal(r.ok,true);assert.deepEqual(s.spent,['coach_chat']);
 assert.deepEqual(r.chat.map(m=>[m.from,m.text]),[['lid','Hoe vaak trainen?'],['ai','Antwoord.']]);
 assert.equal(s.answers[0].limits.training,3);assert.match(s.answers[0].summary,/kcal_floor/);
});
test('a new schema costs 5; confirming counts it and makes it the active plan',async()=>{
 const s=setup({talk:()=>({ok:true,text:'Hier.',proposals:[{kind:'training',data:{plan:PLAN,explanation:'Fijn.'}}],usage:{input:1,output:1}})});
 await consent(s.svc);
 const r=await op(s.svc,'coach_send',{text:'Maak een schema',language:'nl'});
 assert.deepEqual(s.spent,['coach_training']);assert.equal(r.proposals.length,1);
 const id=r.proposals[0].id;
 const a=await op(s.svc,'coach_answer',{id,yes:true});
 assert.equal(a.ok,true);assert.equal(a.plans.training.id,'ai-1');assert.equal(a.plans.training.source,'ai');assert.deepEqual(a.left,{training:2,nutrition:3});
 assert.deepEqual(await op(s.svc,'coach_answer',{id,yes:true}),{ok:false,code:'already_answered'});
 const d=await s.store.load(A);assert.equal(d.ai.used.training,1);
});
test('not enough credit for a schema: the proposal is dropped and nothing goes negative',async()=>{
 const s=setup({credit:3,talk:()=>({ok:true,text:'Hier.',proposals:[{kind:'training',data:{plan:PLAN,explanation:''}}],usage:{input:1,output:1}})});
 await consent(s.svc);
 const r=await op(s.svc,'coach_send',{text:'Maak een schema',language:'nl'});
 assert.equal(r.proposals.length,0);assert.deepEqual(s.spent,['coach_chat']);assert.equal(s.left(),2);
 assert.match(r.chat.at(-1).text,/tegoed/i);
});
test('credit empty: no Claude call at all',async()=>{
 const s=setup({credit:0});await consent(s.svc);
 const r=await op(s.svc,'coach_send',{text:'Hoi',language:'nl'});
 assert.deepEqual(r,{ok:false,code:'ai_credit_empty'});assert.equal(s.answers.length,0);
});
test('Claude fails: nothing is used and the member gets a calm message',async()=>{
 const s=setup({talk:()=>({ok:false,reason:'claude_unavailable'})});await consent(s.svc);
 const r=await op(s.svc,'coach_send',{text:'Hoi',language:'nl'});
 assert.equal(r.ok,true);assert.deepEqual(s.spent,[]);assert.match(r.chat.at(-1).text,/even niet/);
});
test('the monthly limit is checked again when the member says yes',async()=>{
 const s=setup({talk:()=>({ok:true,text:'x',proposals:[{kind:'training',data:{plan:PLAN,explanation:''}},{kind:'training',data:{plan:{...PLAN,id:'ai-9'},explanation:''}},
  {kind:'training',data:{plan:{...PLAN,id:'ai-8'},explanation:''}},{kind:'training',data:{plan:{...PLAN,id:'ai-7'},explanation:''}}],usage:{input:1,output:1}})});
 await consent(s.svc);
 const r=await op(s.svc,'coach_send',{text:'drie schema',language:'nl'});
 const ids=r.proposals.map(p=>p.id);
 assert.equal((await op(s.svc,'coach_answer',{id:ids[0],yes:true})).ok,true);
 assert.equal((await op(s.svc,'coach_answer',{id:ids[1],yes:true})).ok,true);
 assert.equal((await op(s.svc,'coach_answer',{id:ids[2],yes:true})).ok,true);
 assert.deepEqual(await op(s.svc,'coach_answer',{id:ids[3],yes:true}),{ok:false,code:'limit_reached'});
});
test('PT client: a new schema waits for Youri, who can approve it',async()=>{
 const s=setup({client:true,talk:()=>({ok:true,text:'x',proposals:[{kind:'training',data:{plan:PLAN,explanation:''}}],usage:{input:1,output:1}})});
 await consent(s.svc);
 const id=await seedProposal(s.store,'p-pt');
 const a=await op(s.svc,'coach_answer',{id,yes:true});
 assert.equal(a.ok,true);assert.equal(a.plans.training,null);assert.equal(a.proposals[0].status,'waiting');assert.equal(s.notes.length,1);
 const list=await op(s.svc,'owner_coach_waiting',{},OWNER);
 assert.equal(list.items.length,1);assert.equal(list.items[0].member,A);
 assert.deepEqual(await op(s.svc,'owner_coach_waiting',{},A),{ok:false,code:'owner_only'});
 const ok=await op(s.svc,'owner_coach_decide',{member:A,id,yes:true},OWNER);
 assert.equal(ok.ok,true);
 const d=await s.store.load(A);assert.equal(d.plans.training.id,'ai-1');assert.equal(d.ai.used.training,1);
});
test('tracker proposals: water adds up, steps set, weight logs',async()=>{
 const s=setup({talk:()=>({ok:true,text:'x',proposals:[{kind:'tracker',data:{kind:'water',day:'2026-12-19',value:500}},
  {kind:'tracker',data:{kind:'steps',day:'2026-12-19',value:8000}},{kind:'tracker',data:{kind:'weight',day:'2026-12-19',value:71.5}}],usage:{input:1,output:1}})});
 await consent(s.svc);
 await s.store.apply(A,(await s.store.load(A)).revision,[{op:'water',day:'2026-12-19',ml:750}]);
 const r=await op(s.svc,'coach_send',{text:'water',language:'nl'});
 assert.deepEqual(s.spent,['coach_chat']);
 for(const p of r.proposals)assert.equal((await op(s.svc,'coach_answer',{id:p.id,yes:true})).ok,true);
 const d=await s.store.load(A);
 assert.equal(d.water['2026-12-19'],1250);assert.equal(d.steps['2026-12-19'],8000);assert.equal(d.body.at(-1).weight,71.5);
});
test('declining, withdrawing consent and clearing',async()=>{
 const s=setup({talk:()=>({ok:true,text:'x',proposals:[{kind:'adjust_training',data:{plan:PLAN,explanation:''}}],usage:{input:1,output:1}})});
 await consent(s.svc);
 await s.store.apply(A,(await s.store.load(A)).revision,[{op:'plan_put',kind:'training',plan:PLAN,source:'zelf'}]);
 const r=await op(s.svc,'coach_send',{text:'korter',language:'nl'});
 assert.deepEqual(s.spent,['coach_adjust']);
 assert.equal((await op(s.svc,'coach_answer',{id:r.proposals[0].id,yes:false})).ok,true);
 await op(s.svc,'coach_send',{text:'korter',language:'nl'});
 const w=await op(s.svc,'coach_consent',{consent:false,photos:false});
 assert.equal(w.consent,null);assert.equal(w.proposals.length,0);
 assert.deepEqual((await op(s.svc,'coach_clear')).chat,[]);
});
test('own schema: saved for free, checked, and can be stopped',async()=>{
 const s=setup();
 const own={id:'x',name:'Mijn schema',days:[{day:'tue',exercises:[ex('push-ups')]}]};
 const r=await op(s.svc,'coach_own_save',{kind:'training',plan:own});
 assert.equal(r.ok,true);assert.equal(r.plans.training.source,'zelf');assert.deepEqual(s.spent,[]);
 assert.deepEqual(await op(s.svc,'coach_own_save',{kind:'training',plan:{...own,days:[{day:'tue',exercises:[ex('magic')]}]}}),{ok:false,code:'plan_invalid',problems:['unknown_exercise:magic']});
 assert.equal((await op(s.svc,'coach_own_stop',{kind:'training'})).plans.training,null);
 const p=await op(s.svc,'coach_profile',{sex:'v',age:40,height:160,excluded:['vis']});
 assert.deepEqual(p.profile,{sex:'v',age:40,height:160,excluded:['vis']});
});
test('bad requests',async()=>{
 const {svc}=setup();
 for(const [o,i] of [['coach_send',{text:'',language:'nl'}],['coach_send',{text:'x'.repeat(2001),language:'nl'}],['coach_answer',{id:'x'}],['nope',{}]])
  assert.equal((await op(svc,o,i)).ok,false,o);
});

test('coach operation names never clash with another service (they would be routed elsewhere)', () => {
  const fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..');
  const { OPS, OWNER_OPS } = require('./service.cjs');
  for (const dir of fs.readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory() && d.name !== 'youri_coach_v1')) {
    const f = path.join(root, dir.name, 'service.cjs'); if (!fs.existsSync(f)) continue;
    const text = fs.readFileSync(f, 'utf8');
    for (const op of [...OPS, ...OWNER_OPS]) assert.ok(!text.includes(`'${op}'`), `${op} is also used in ${dir.name}`);
  }
});

test('review fix: consent withdrawn while Claude answers → no proposal appears afterwards',async()=>{
 let s;
 s=setup({talk:async()=>{await op(s.svc,'coach_consent',{consent:false,photos:false});return {ok:true,text:'Hier.',proposals:[{kind:'training',data:{plan:PLAN,explanation:'x'}}],usage:{input:1,output:1}};}});
 await consent(s.svc);
 await op(s.svc,'coach_send',{text:'Schema',language:'nl'});
 const doc=await s.store.load(A);
 assert.equal(doc.ai.proposals.filter(p=>p.status==='open').length,0);
 assert.deepEqual(s.spent,[]);
});
test('review fix: a proposal waiting for Youri expires when consent is withdrawn, and Youri cannot apply it',async()=>{
 const s=setup({client:true,talk:async()=>({ok:true,text:'Hier.',proposals:[{kind:'training',data:{plan:PLAN,explanation:'x'}}],usage:{input:1,output:1}})});
 await consent(s.svc);
 const id=await seedProposal(s.store,'p-pt2');
 assert.equal((await op(s.svc,'coach_answer',{id,yes:true})).ok,true);
 await op(s.svc,'coach_consent',{consent:false,photos:false});
 assert.deepEqual((await op(s.svc,'owner_coach_waiting',{},OWNER)).items,[]);
 assert.equal((await op(s.svc,'owner_coach_decide',{member:A,id,yes:true},OWNER)).code,'not_found');
 assert.equal((await s.store.load(A)).plans.training,null);
});
test('review fix: allergies from the intake (personFor.excluded) block a nutrition proposal',async()=>{
 const s=setup();
 const svc=Svc.create({store:s.store,coach:{talk:async input=>{s.answers.push(input);return {ok:true,text:'x',proposals:[],usage:{input:0,output:0}};}},mode:'sim',slugs:new Set(),ownerActor:OWNER,now:()=>T,
  check:async()=>({ok:true}),spend:async()=>({ok:true}),isClient:async()=>false,personFor:async()=>({age:40,height:160,weight:50,excluded:['pinda']})});
 await op(svc,'coach_consent',{consent:true,photos:false});
 await op(svc,'coach_send',{text:'Hoi',language:'nl'});
 assert.deepEqual(s.answers[0].person.excluded,['pinda']);
});

// ---- Round 2 (Youri 19 dec): 30-day chat, intake allergies, owner edits and sparring ----
test('chat messages older than 30 days are removed when the chat is read',async()=>{
 const s=setup();await consent(s.svc);
 await s.store.apply(A,(await s.store.load(A)).revision,[{op:'ai_msg',record:{id:'old1',from:'lid',text:'oud',at:T-31*864e5}},{op:'ai_msg',record:{id:'new1',from:'lid',text:'nieuw',at:T-864e5}}]);
 const r=await op(s.svc,'coach_read');
 assert.deepEqual(r.chat.map(m=>m.text),['nieuw']);
 assert.deepEqual((await s.store.load(A)).ai.chat.map(m=>m.id),['new1']);
});
test('coach_allergies stores allergy codes as food words in the profile, keeping other words',async()=>{
 const s=setup();
 await op(s.svc,'coach_profile',{sex:'v',age:30,height:170,excluded:['spruitjes']});
 const r=await op(s.svc,'coach_allergies',{codes:['peanut','milk'],other:'koriander'});
 assert.equal(r.ok,true);
 const ex=(await s.store.load(A)).profile.excluded;
 for(const w of ['spruitjes','pinda','melk','koriander'])assert.ok(ex.includes(w),w);
 assert.equal((await op(s.svc,'coach_allergies',{codes:['x'.repeat(50)],other:''})).ok,false);
});
test('owner can read and change the app schema of a PT client, not of an app member; member sees a note',async()=>{
 const s=setup({client:true});await consent(s.svc);
 assert.equal((await op(s.svc,'owner_coach_plans',{member:A})).code,'owner_only');
 const r=await op(s.svc,'owner_coach_plans',{member:A},OWNER);
 assert.equal(r.ok,true);assert.equal(r.plans.training,null);
 const plan={name:'Van Youri',days:[{day:'tue',exercises:[ex('plank')]}]};
 const w=await op(s.svc,'owner_coach_plan_save',{member:A,kind:'training',plan},OWNER);
 assert.equal(w.ok,true);assert.equal(w.plans.training.source,'trainer');
 const doc=await s.store.load(A);
 assert.equal(doc.plans.training.name,'Van Youri');
 assert.equal(doc.ai.chat.length,0,'a notice from Youri, not a Youri AI chat line (service_pt.test.cjs)');
 assert.equal((await op(s.svc,'owner_coach_plan_save',{member:A,kind:'training',plan:{name:'x',days:[{day:'tue',exercises:[ex('magic')]}]}},OWNER)).code,'plan_invalid');
 const n=setup({client:false});
 assert.equal((await op(n.svc,'owner_coach_plans',{member:A},OWNER)).code,'not_client');
});
test('owner sparring with Youri AI: proposals come back to Youri only, nothing stored or charged',async()=>{
 const s=setup({client:true,talk:async()=>({ok:true,text:'Zo dan?',proposals:[{kind:'training',data:{plan:PLAN,explanation:'x'}}],usage:{input:1,output:1}})});
 const r=await op(s.svc,'owner_coach_spar',{member:A,text:'Maak 2 dagen met push-ups en plank',history:[]},OWNER);
 assert.equal(r.ok,true);assert.equal(r.text,'Zo dan?');assert.equal(r.proposals.length,1);
 assert.equal(s.answers[0].audience,'trainer');assert.equal(s.answers[0].limits.training,9);
 assert.deepEqual(s.spent,[]);
 const doc=await s.store.load(A);assert.equal(doc.ai.chat.length,0);assert.equal(doc.ai.proposals.length,0);
 assert.equal((await op(s.svc,'owner_coach_spar',{member:A,text:'x',history:[]})).code,'owner_only');
});
test('owner sparring without the client\'s AI consent sends no client data to Claude',async()=>{
 const s=setup({client:true,talk:async()=>({ok:true,text:'ok',proposals:[],usage:{input:1,output:1}})});
 await op(s.svc,'coach_profile',{sex:'v',age:30,height:170,excluded:['pinda']});
 const r=await op(s.svc,'owner_coach_spar',{member:A,text:'Wat vind je ervan?',history:[]},OWNER);
 assert.equal(r.ok,true);
 assert.doesNotMatch(s.answers[0].summary,/pinda|170/);assert.deepEqual(s.answers[0].person,{});
});
test('review: many allergies are all kept (as group words), and unticking one removes it',async()=>{
 const s=setup();
 const r=await op(s.svc,'coach_allergies',{codes:['peanut','nuts','milk','lactose','gluten','egg','fish','shellfish','soy','sesame'],other:'koriander'});
 assert.equal(r.ok,true);
 let ex=(await s.store.load(A)).profile.excluded;
 for(const w of ['pinda','noten','melk','gluten','ei','vis','schaaldieren','soja','sesam','koriander'])assert.ok(ex.includes(w),w);
 await op(s.svc,'coach_allergies',{codes:['peanut'],other:''});
 ex=(await s.store.load(A)).profile.excluded;
 assert.ok(ex.includes('pinda'));assert.ok(!ex.includes('vis'));assert.ok(!ex.includes('melk'));
});
test('review: owner editing a schema expires open and waiting AI proposals of the same kind',async()=>{
 const s=setup({client:true});await consent(s.svc);
 const doc=await s.store.load(A);
 await s.store.apply(A,doc.revision,[{op:'ai_proposal',record:{id:'p1',kind:'training',status:'open',at:T,data:{plan:PLAN,explanation:'x'}}}]);
 const before=(await s.store.load(A)).ai.proposals.length;
 await op(s.svc,'owner_coach_plan_save',{member:A,kind:'training',plan:{name:'Van Youri',days:[{day:'tue',exercises:[ex('plank')]}]}},OWNER);
 const ps=(await s.store.load(A)).ai.proposals;
 assert.equal(before,1);assert.equal(ps[0].status,'expired');
});
test('coach_send says gift:true only on the answer where Youri\'s gift starts, so the app can show the pop-up',async()=>{
 const s=setup();let n=0;
 const svc=Svc.create({store:s.store,coach:{talk:async()=>({ok:true,text:'Antwoord.',proposals:[],usage:{input:1,output:1}})},mode:'sim',slugs:new Set(),ownerActor:OWNER,now:()=>T,
  check:async()=>({ok:true}),spend:async()=>{n++;return {ok:true,cost:1,left:9,gift:n===2};},isClient:async()=>false,personFor:async()=>({age:40,height:160,weight:50})});
 await consent(svc);
 const a=await op(svc,'coach_send',{text:'Hoi',language:'nl'});assert.equal(a.ok,true);assert.equal(a.gift,undefined);
 const b=await op(svc,'coach_send',{text:'Nog een',language:'nl'});assert.equal(b.ok,true);assert.equal(b.gift,true);
});
test('withdrawing consent wipes the chat at once (health data stays only with consent)',async()=>{
 const s=setup();await consent(s.svc);
 await op(s.svc,'coach_send',{text:'Mijn knie doet pijn',language:'nl'});
 assert.ok((await op(s.svc,'coach_read')).chat.length>0);
 const w=await op(s.svc,'coach_consent',{consent:false,photos:false});
 assert.equal(w.consent,null);assert.deepEqual(w.chat,[]);
 assert.deepEqual((await s.store.load(A)).ai.chat,[]);
 const again=await op(s.svc,'coach_consent',{consent:true,photos:true,version:Svc.CONSENT_VERSION});
 assert.equal(again.consent.version,Svc.CONSENT_VERSION);assert.deepEqual(again.chat,[]);
});

test('preferences Youri AI saved are kept (without extra cost), shown to Claude next time, and wiped with the chat',async()=>{
 const TP={goal:'sterker',level:null,days:3,place:'thuis',likes:null,dislikes:'burpees'};
 const s=setup({talk:()=>({ok:true,text:'Hoeveel dagen?',proposals:[],usage:{input:1,output:1},prefs:[{kind:'training',prefs:TP}]})});
 await consent(s.svc);
 await op(s.svc,'coach_send',{text:'Maak een schema',language:'nl'});
 assert.deepEqual((await s.store.load(A)).ai.prefs.training,TP);assert.deepEqual(s.spent,['coach_chat']);
 await op(s.svc,'coach_send',{text:'3 dagen',language:'nl'});
 assert.deepEqual(s.answers[1].prefs.training,TP);assert.match(s.answers[1].summary,/member_prefs/);
 await op(s.svc,'coach_clear');assert.deepEqual((await s.store.load(A)).ai.prefs,{training:null,nutrition:null});
});

test('Claude sees which proposals are still waiting for the member, so it does not claim they are missing',async()=>{
 const s=setup({talk:()=>({ok:true,text:'Hier is je schema.',proposals:[{kind:'training',data:{plan:PLAN,explanation:'x'}}],usage:{input:1,output:1}})});
 await consent(s.svc);
 await op(s.svc,'coach_send',{text:'Maak een schema',language:'nl'});
 await op(s.svc,'coach_send',{text:'Staat het klaar?',language:'nl'});
 const sum=JSON.parse(s.answers[1].summary);
 assert.deepEqual(sum.open_proposals,[{kind:'training',name:'Thuis',status:'open'}]);
});

const TF={kind:'training',answers:{pain:false,injury:null,goal:'Spieropbouw',level:'Beginner',days:2,place:'Thuis met dumbbells',minutes:null,likes:'squats',dislikes:'burpees'}}; // minutes null: the toy PLAN is no real 45-minute training
const NF={kind:'nutrition',answers:{goal:'Afvallen',meals:4,allergies:'noten, kiwi',likes:'kip, rijst',dislikes:'champignons',sex:'v',age:31,height:168}};
test('question form (training): answers saved as preferences and Claude is told the form was filled in',async()=>{
 const s=setup();await consent(s.svc);
 const r=await op(s.svc,'coach_send',{text:'Mijn antwoorden...',language:'nl',form:TF});
 assert.equal(r.ok,true);assert.equal(s.answers[0].form,'training');
 const d=await s.store.load(A);
 assert.deepEqual(d.ai.prefs.training,{goal:'Spieropbouw',level:'Beginner',days:2,place:'Thuis met dumbbells',likes:'squats',dislikes:'burpees',minutes:null});
 assert.deepEqual(r.prefs.training,d.ai.prefs.training); // the app can fill the form in next time
});
test('question form (nutrition): allergies become blocked foods in the profile, body details filled in',async()=>{
 const s=setup();await consent(s.svc);
 await op(s.svc,'coach_send',{text:'Mijn antwoorden...',language:'nl',form:NF});
 const d=await s.store.load(A);
 assert.deepEqual(d.ai.prefs.nutrition,{goal:'Afvallen',likes:'kip, rijst',dislikes:'champignons',meals:4});
 assert.deepEqual({sex:d.profile.sex,age:d.profile.age,height:d.profile.height},{sex:'v',age:31,height:168});
 assert.ok(d.profile.excluded.includes('noten')&&d.profile.excluded.includes('kiwi'));
 assert.ok(s.answers[0].person.excluded.includes('kiwi'));
});
test('question form: pain or injury, or a bad form, is refused and nothing is charged',async()=>{
 const s=setup();await consent(s.svc);
 let r=await op(s.svc,'coach_send',{text:'x',language:'nl',form:{kind:'training',answers:{...TF.answers,pain:true,injury:{area:'Knie',severe:true,seen:false,advice:null,consent:true}}}});
 assert.equal(r.code,'pain_refer');assert.equal(s.answers.length,0);
 for(const bad of [{kind:'x',answers:{}},{kind:'training',answers:{...TF.answers,days:9}},{kind:'training',answers:{...TF.answers,extra:1}},{kind:'nutrition',answers:{...NF.answers,allergies:'a'.repeat(301)}}]){
  r=await op(s.svc,'coach_send',{text:'x',language:'nl',form:bad});assert.equal(r.code,'request_invalid',JSON.stringify(bad));}
 assert.deepEqual(s.spent,[]);
});
test('Claude asked for the question form: the app is told to show it',async()=>{
 const s=setup({talk:()=>({ok:true,text:'Vul de vragen hieronder in.',proposals:[],form:'nutrition',usage:{input:1,output:1}})});
 await consent(s.svc);
 const r=await op(s.svc,'coach_send',{text:'Maak een voedingsschema',language:'nl'});
 assert.equal(r.form,'nutrition');assert.equal(s.answers[0].form,null);
});
test('a schema without any text from Claude still gets a short "ready" line, not the error text',async()=>{
 const s=setup({talk:()=>({ok:true,text:'',proposals:[{kind:'training',data:{plan:PLAN,explanation:'x'}}],usage:{input:1,output:1}})});
 await consent(s.svc);
 const r=await op(s.svc,'coach_send',{text:'Mijn antwoorden',language:'nl',form:TF});
 assert.match(r.chat.at(-1).text,/staat hieronder klaar/);assert.equal(r.proposals.length,1);
});
test('using a new schema puts a line in the chat that says where the schema now is',async()=>{
 const s=setup({talk:()=>({ok:true,text:'Hier is je schema.',proposals:[{kind:'training',data:{plan:PLAN,explanation:'x'}}],usage:{input:1,output:1}})});
 await consent(s.svc);
 const v=await op(s.svc,'coach_send',{text:'Mijn antwoorden',language:'nl',form:TF});
 const r=await op(s.svc,'coach_answer',{id:v.proposals[0].id,yes:true,language:'nl'});
 assert.equal(r.ok,true);
 const last=r.chat.at(-1);assert.equal(last.from,'ai');assert.match(last.text,/Thuis/);assert.match(last.text,/bij Training/);
 assert.equal(r.placed,'training');
});
test('saying no to a schema adds no line; the old answer form without language still works',async()=>{
 const s=setup({talk:()=>({ok:true,text:'Hier is je schema.',proposals:[{kind:'training',data:{plan:PLAN,explanation:'x'}}],usage:{input:1,output:1}})});
 await consent(s.svc);
 const v=await op(s.svc,'coach_send',{text:'Mijn antwoorden',language:'nl',form:TF});
 const r=await op(s.svc,'coach_answer',{id:v.proposals[0].id,yes:false});
 assert.equal(r.ok,true);assert.equal(r.chat.at(-1).text,'Hier is je schema.');assert.equal(r.placed,undefined);
});

const INJ={area:'Schouder',severe:false,seen:true,advice:'Geen druk boven het hoofd, wel roeien',consent:true};
test('an injury you can train around: the schema is made around it and Claude gets the advice',async()=>{
 const s=setup();await consent(s.svc);
 const r=await op(s.svc,'coach_send',{text:'Mijn antwoorden',language:'nl',form:{kind:'training',answers:{...TF.answers,pain:true,injury:INJ}}});
 assert.equal(r.ok,true);assert.deepEqual(s.answers[0].injury,{area:'Schouder',seen:true,advice:'Geen druk boven het hoofd, wel roeien'});
 const d=await s.store.load(A);assert.equal(JSON.stringify(d.ai.prefs).includes('Schouder'),false); // not kept in preferences
});
test('injury answers must be complete and need consent',async()=>{
 const s=setup();await consent(s.svc);
 for(const inj of [null,{...INJ,consent:false},{...INJ,area:''},{...INJ,advice:'x'.repeat(401)},{...INJ,extra:1}]){
  const r=await op(s.svc,'coach_send',{text:'x',language:'nl',form:{kind:'training',answers:{...TF.answers,pain:true,injury:inj}}});
  assert.equal(r.code,'request_invalid',JSON.stringify(inj));}
 const r=await op(s.svc,'coach_send',{text:'x',language:'nl',form:{kind:'training',answers:{...TF.answers,pain:false,injury:INJ}}});
 assert.equal(r.code,'request_invalid');assert.equal(s.answers.length,0);
});
test('Claude sees what the member does themselves: own schemas, diary and trackers of the last 7 days',async()=>{
 const s=setup();await consent(s.svc);
 const day=new Date(T).toISOString().slice(0,10);
 await s.store.apply(A,(await s.store.load(A)).revision,[{op:'set_put',day,key:'w1:push-ups:1',load:null,reps:12,rpe:null},{op:'workout_done',day,workout:'w1'},
  {op:'food_add',day,record:{id:'f1',name:'Appel',grams:150,kcal:80,protein:0,carbs:20,fat:0}}]);
 await op(s.svc,'coach_send',{text:'Hoe gaat het?',language:'nl'});
 const sum=JSON.parse(s.answers[0].summary);
 assert.deepEqual(sum.diary_last_7_days[day].workouts_done,['een training']);
 assert.equal(sum.diary_last_7_days[day].sets.length,1);
 assert.deepEqual(sum.diary_last_7_days[day].extra_food,['Appel 150 g 120 kcal']);
});
test('the diary names the workout and lists each exercise with kg and reps (own schema keys)',async()=>{
 const s=setup();await consent(s.svc);
 const day=new Date(T).toISOString().slice(0,10);
 await s.store.apply(A,(await s.store.load(A)).revision,[{op:'plan_put',kind:'training',plan:PLAN,source:'zelf'}]);
 await s.store.apply(A,(await s.store.load(A)).revision,[{op:'set_put',day,key:'own:ai-1:mon:0:1',load:20,reps:10,rpe:null},
  {op:'set_put',day,key:'own:ai-1:mon:0:2',load:null,reps:8,rpe:null},{op:'workout_done',day,workout:'own:ai-1:mon'}]);
 await op(s.svc,'coach_send',{text:'Wat heb ik deze week gedaan?',language:'nl'});
 const e=JSON.parse(s.answers[0].summary).diary_last_7_days[day];
 assert.deepEqual(e.workouts_done,['Thuis, maandag']);
 assert.deepEqual(e.sets,['push-ups: 20 kg x 10, 8 reps']);
});
test('the week totals are counted for Claude (workouts, water and steps against the goals)',async()=>{
 const s=setup();await consent(s.svc);
 const day=n=>new Date(T-n*864e5).toISOString().slice(0,10);
 await s.store.apply(A,(await s.store.load(A)).revision,[{op:'water',day:day(0),ml:2200},{op:'water',day:day(1),ml:900},{op:'steps',day:day(1),steps:9000},
  {op:'workout_done',day:day(2),workout:'w1'},{op:'workout_done',day:day(1),workout:'w2'}]);
 await op(s.svc,'coach_send',{text:'Wat heb ik deze week gedaan?',language:'nl'});
 const w=JSON.parse(s.answers[0].summary).week_totals;
 assert.equal(w.workouts_done,2);assert.equal(w.water_days_logged,2);assert.equal(w.water_avg_ml,1550);
 assert.deepEqual(w.water_days_at_goal,[day(0)]);assert.deepEqual(w.steps_days_at_goal,[day(1)]);
});
test('Claude knows the progress over the whole time: records per exercise, new records since the last answer, body trend',async()=>{
 const s=setup();await consent(s.svc);
 const day=n=>new Date(T-n*864e5).toISOString().slice(0,10);
 const L=(d,k,load,reps)=>({op:'lift',day:d,key:k,exercise:'barbell-squat',load,reps});
 await s.store.apply(A,(await s.store.load(A)).revision,[L(day(60),'a',60,8),L(day(30),'b',70,6),L(day(1),'c',80,5),
  {op:'body_put',record:{day:day(60),weight:84,waist:92,chest:null,hips:null}},{op:'body_put',record:{day:day(2),weight:81.5,waist:88,chest:null,hips:null}}]);
 await op(s.svc,'coach_send',{text:'Hoe gaat het met mijn vooruitgang?',language:'nl'});
 const p=JSON.parse(s.answers[0].summary).progress;
 assert.equal(p.records_total,3); // start record + 2 records: the same total as the badges (testronde 4)
 assert.deepEqual(p.lifts,[{exercise:'barbell-squat',start:'60 kg x 8 ('+day(60)+')',best:'80 kg x 5 ('+day(1)+')',records:2}]);
 assert.deepEqual(p.new_records_since_last_answer.map(r=>r.now),['70 kg x 6','80 kg x 5']);
 assert.deepEqual(p.body_since_start,{from:day(60),to:day(2),weight_kg:'84 -> 81.5',waist_cm:'92 -> 88'});
 // after Youri AI answered, only records after that answer are new
 s.answers.length=0;await op(s.svc,'coach_send',{text:'En nu?',language:'nl'});
 assert.deepEqual(JSON.parse(s.answers[0].summary).progress.new_records_since_last_answer,[]);
});
test('the system prompt asks to motivate with real progress and to celebrate new records',()=>{
 const C=require('./claude_chat.cjs');assert.match(C.SYSTEM,/new_records_since_last_answer/);assert.match(C.SYSTEM,/never invent/i);
});
test('question form (nutrition) with weight: today\'s weight is saved and Youri AI gets it (Youri 2026-12-22)',async()=>{
 const s=setup();await consent(s.svc);
 const r=await op(s.svc,'coach_send',{text:'Mijn antwoorden...',language:'nl',form:{kind:'nutrition',answers:{...NF.answers,weight:72.5}}});
 assert.equal(r.ok,true);
 const d=await s.store.load(A);
 assert.equal(d.body.at(-1).weight,72.5);
 assert.equal(s.answers[0].person.weight,72.5);
 for(const w of [10,500,'70'])assert.equal((await op(s.svc,'coach_send',{text:'x',language:'nl',form:{kind:'nutrition',answers:{...NF.answers,weight:w}}})).code,'request_invalid');
});
test('question form (nutrition) with target weight: kept in the profile and Youri AI gets it (Youri 2026-12-22)',async()=>{
 const s=setup();await consent(s.svc);
 const r=await op(s.svc,'coach_send',{text:'Mijn antwoorden...',language:'nl',form:{kind:'nutrition',answers:{...NF.answers,weight:80,target:72}}});
 assert.equal(r.ok,true);
 assert.equal((await s.store.load(A)).profile.target,72);
 assert.equal(s.answers[0].person.target,72);
 assert.match(s.answers[0].summary,/"target_weight_kg":72/);
 assert.equal((await op(s.svc,'coach_send',{text:'x',language:'nl',form:{kind:'nutrition',answers:{...NF.answers,target:72}}})).ok,true);
 for(const t of [10,500,'70'])assert.equal((await op(s.svc,'coach_send',{text:'x',language:'nl',form:{kind:'nutrition',answers:{...NF.answers,weight:80,target:t}}})).code,'request_invalid');
});
test('advice first: the injury of the training form is still known when the member says it sounds good (Youri 2026-12-22)',async()=>{
 const s=setup();await consent(s.svc);
 const INJ={...TF.answers,pain:true,injury:{area:'Knie',severe:false,seen:true,advice:null,consent:true}};
 await op(s.svc,'coach_send',{text:'Mijn antwoorden',language:'nl',form:{kind:'training',answers:INJ}});
 await op(s.svc,'coach_send',{text:'Klinkt goed, maak maar',language:'nl'});
 assert.equal(s.answers[1].injury.area,'Knie');
 await op(s.svc,'coach_send',{text:'Nieuwe antwoorden',language:'nl',form:TF});
 await op(s.svc,'coach_send',{text:'Klinkt goed',language:'nl'});
 assert.equal(s.answers[3].injury,null);
});
test('evaluation: 4 weeks after a Youri AI schema the member is asked how it goes; answering resets it (Youri 2026-12-22)',async()=>{
 const s=setup({talk:()=>({ok:true,text:'Hier.',proposals:[{kind:'training',data:{plan:PLAN,explanation:'x'}}],usage:{input:1,output:1}})});
 await consent(s.svc);
 const id=(await op(s.svc,'coach_send',{text:'Maak',language:'nl'})).proposals[0].id;
 let v=await op(s.svc,'coach_answer',{id,yes:true});
 assert.equal(v.check,false);assert.equal(v.plans.training.since,T);
 s.clock.t=T+29*864e5;
 v=await op(s.svc,'coach_read',{});assert.equal(v.check,true);
 v=await op(s.svc,'coach_send',{text:'Mijn evaluatie: goed',language:'nl',check:true});
 assert.equal(v.ok,true);assert.equal(v.check,false);assert.equal((await s.store.load(A)).ai.checked,T+29*864e5);
 assert.equal(s.answers.at(-1).evaluation,true);
 s.clock.t=T+29*864e5+27*864e5;assert.equal((await op(s.svc,'coach_read',{})).check,false);
 s.clock.t=T+29*864e5+29*864e5;assert.equal((await op(s.svc,'coach_read',{})).check,true);
});
test('no evaluation for own schemas or without a schema',async()=>{
 const s=setup();await consent(s.svc);
 s.clock.t=T+60*864e5;assert.equal((await op(s.svc,'coach_read',{})).check,false);
});
test('after the question form Youri AI may make that schema for 24 hours, not later (review 2026-12-22)',async()=>{
 const s=setup();await consent(s.svc);
 await op(s.svc,'coach_send',{text:'Mijn antwoorden',language:'nl',form:TF});
 const first=s.answers.at(-1);
 if(first?.form==='training'){
  s.clock.t=T+3600e3;await op(s.svc,'coach_send',{text:'Klinkt goed',language:'nl'});assert.equal(s.answers.at(-1).advised.training,true);
  s.clock.t=T+25*3600e3;await op(s.svc,'coach_send',{text:'Nieuw schema',language:'nl'});assert.equal(s.answers.at(-1).advised.training,false);
 }else assert.fail('form not accepted: '+JSON.stringify(first));
});
test('an emptied target weight field clears the target weight (review 2026-12-22)',async()=>{
 const s=setup();await consent(s.svc);
 await op(s.svc,'coach_send',{text:'a',language:'nl',form:{kind:'nutrition',answers:{...NF.answers,weight:80,target:72}}});
 await op(s.svc,'coach_send',{text:'b',language:'nl',form:{kind:'nutrition',answers:{...NF.answers,weight:80,target:null}}});
 assert.equal((await s.store.load(A)).profile.target??null,null);
});

// "Als iemand vraagt of het schema een beetje aangepast kan worden dan moet dit ook kunnen" (Youri 2026-12-22).
test('at 3 of 3 new schemas an adjustment still works: costs coach_adjust, becomes the active plan, not counted',async()=>{
 const moved={...PLAN,id:'ai-adj',days:[PLAN.days[0],{...PLAN.days[1],day:'fri'}]};
 const s=setup({talk:()=>({ok:true,text:'Donderdag is vrijdag geworden.',proposals:[{kind:'adjust_training',data:{plan:moved,explanation:''}}],usage:{input:1,output:1}})});
 await consent(s.svc);
 const month=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam'}).format(new Date(T)).slice(0,7);
 await s.store.apply(A,(await s.store.load(A)).revision,[{op:'plan_put',kind:'training',plan:PLAN,source:'ai'},
  {op:'plan_count',kind:'training',month},{op:'plan_count',kind:'training',month},{op:'plan_count',kind:'training',month}]);
 assert.deepEqual((await op(s.svc,'coach_read')).left,{training:0,nutrition:3});
 const r=await op(s.svc,'coach_send',{text:'Kan donderdag vrijdag worden?',language:'nl'});
 assert.equal(s.answers[0].limits.training,0);assert.equal(s.answers[0].current.training.id,'ai-1');
 assert.deepEqual(s.spent,['coach_adjust']);assert.equal(r.proposals.length,1);
 const a=await op(s.svc,'coach_answer',{id:r.proposals[0].id,yes:true});
 assert.equal(a.ok,true);assert.equal(a.plans.training.id,'ai-adj');assert.deepEqual(a.plans.training.days.map(d=>d.day),['mon','fri']);
 assert.deepEqual(a.left,{training:0,nutrition:3});assert.equal((await s.store.load(A)).ai.used.training,3);
});
test('a self-made 1-day schema can be adjusted and used',async()=>{
 const own={id:'own-1',name:'Zaterdag',days:[{day:'sat',exercises:[ex('push-ups'),ex('plank')]}]};
 const s=setup({talk:()=>({ok:true,text:'Plank eruit.',proposals:[{kind:'adjust_training',data:{plan:{...own,id:'ai-adj1',days:[{day:'sat',exercises:[ex('push-ups')]}]},explanation:''}}],usage:{input:1,output:1}})});
 await consent(s.svc);
 await s.store.apply(A,(await s.store.load(A)).revision,[{op:'plan_put',kind:'training',plan:own,source:'zelf'}]);
 const r=await op(s.svc,'coach_send',{text:'Plank eruit',language:'nl'});
 const a=await op(s.svc,'coach_answer',{id:r.proposals[0].id,yes:true});
 assert.equal(a.ok,true);assert.equal(a.plans.training.id,'ai-adj1');
});
test('Youri AI sees the whole current schema (rest, load, kcal and macros), so an adjustment can keep the rest the same',async()=>{
 const s=setup();await consent(s.svc);
 await s.store.apply(A,(await s.store.load(A)).revision,[{op:'plan_put',kind:'training',plan:{...PLAN,days:[{day:'mon',exercises:[{...ex('push-ups'),rest:90,load:12.5}]}]},source:'trainer'},
  {op:'plan_put',kind:'nutrition',plan:FOOD,source:'zelf'}]);
 await op(s.svc,'coach_send',{text:'Hoi',language:'nl'});
 const sum=JSON.parse(s.answers[0].summary);
 assert.deepEqual(sum.own_training.days[0].exercises[0],{slug:'push-ups',sets:3,reps:{min:8,max:12},rest:90,load:12.5});
 assert.equal(sum.own_training.source,'trainer');
 assert.deepEqual(sum.own_nutrition.meals[0].items[0],{name:'Havermout',grams:60,kcal:1800,protein:8,carbs:36,fat:4});
});
// ---- Browsertest nepklanten 2026-12-22 (Kees 67 bloeddruk + betablokkers; Sophie net bevallen, vegetarisch) ----
const putIntake=async(store,record)=>{const d=await store.load(A);await store.apply(A,d.revision,[{op:'intake_put',record:{goal:'gezond',level:'beginner',days:2,weekdays:['mon','thu'],place:'sportschool',minutes:45,food:'alles',meals:4,wish:'Ik wil fit blijven voor mijn kleinkinderen',at:T,...record}},{op:'health_consent',consent:true,version:require('../member_v1/gezondheid_toestemming.cjs').VERSION,at:1766491200000}]);}; // R7: with the health consent
const H5={bp:false,heart:false,diabetes:false,meds:false,pregnant:false};
test('nepklanten: a check code in Claude\'s text never reaches the member; a plain sentence comes instead',async()=>{
 const s=setup({talk:()=>({ok:true,text:'(Oefenmodus) Dat voorstel paste niet binnen de regels: not valid: kcal_floor (standard floor 1700 kcal, hard floor 1500 kcal)',proposals:[],usage:{input:1,output:1}})});
 await consent(s.svc);
 const r=await op(s.svc,'coach_send',{text:'Maak een voedingsschema',language:'nl'});
 assert.doesNotMatch(r.chat.at(-1).text,/not valid|kcal_floor|floor/);assert.match(r.chat.at(-1).text,/veiligheidsregels/);
 const s2=setup({talk:()=>({ok:true,text:'excluded:vlees, excluded:vis',proposals:[],usage:{input:1,output:1}})});await consent(s2.svc);
 assert.match((await op(s2.svc,'coach_send',{text:'x',language:'en'})).chat.at(-1).text,/safety rules/);
});
test('nepklanten: Youri AI gets the intake (goal, place, minutes, diet, note, after a birth) and a protein target',async()=>{
 const s=setup();await consent(s.svc);
 await putIntake(s.store,{goal:'balans',food:'vegetarisch',health:{...H5,pregnant:true},postpartum:{state:'bevallen',weeks:10,diastase:true,pelvic:null}});
 await op(s.svc,'coach_send',{text:'Hoi',language:'nl'});
 const sum=JSON.parse(s.answers[0].summary);
 assert.deepEqual({g:sum.intake.goal,p:sum.intake.place,m:sum.intake.minutes,f:sum.intake.food,w:sum.intake.wish},{g:'balans',p:'sportschool',m:45,f:'vegetarisch',w:'Ik wil fit blijven voor mijn kleinkinderen'});
 assert.deepEqual(sum.intake.postpartum,{state:'bevallen',weeks:10,diastase:true,pelvic:null});
 assert.deepEqual(s.answers[0].intake.postpartum,sum.intake.postpartum);
 assert.equal(sum.protein_target_g.min,Math.round(50*1.2*1.1),'50 kg, vegetarian: 1.2 g/kg + 10%');
});
test('nepklanten: the server refuses a schema that does not fit the health answers, age or time (whatever the AI says)',async()=>{
 const dips={id:'ai-9',name:'Borst',days:[{day:'mon',exercises:[ex('push-ups'),ex('plank')]},{day:'thu',exercises:[ex('push-ups'),ex('plank')]}]};
 const s=setup({talk:()=>({ok:true,text:'Hier is je schema.',proposals:[{kind:'training',data:{plan:dips,explanation:'x'}}],usage:{input:1,output:1}})});
 await consent(s.svc);await putIntake(s.store,{health:{...H5,bp:true,meds:true}});
 const r=await op(s.svc,'coach_send',{text:'Mijn antwoorden',language:'nl',form:TF});
 assert.equal(r.proposals.length,0,'plank with high blood pressure and beta-blockers: refused');
 assert.match(r.chat.at(-1).text,/paste niet/);assert.ok(!s.spent.includes('coach_training'));
});
test('nepklanten: the chosen time per training is kept with the preferences',async()=>{
 const s=setup();await consent(s.svc);
 await op(s.svc,'coach_send',{text:'Mijn antwoorden...',language:'nl',form:{kind:'training',answers:{...TF.answers,minutes:30}}});
 assert.equal((await s.store.load(A)).ai.prefs.training.minutes,30);
 assert.equal((await op(s.svc,'coach_send',{text:'x',language:'nl',form:{kind:'training',answers:{...TF.answers,minutes:15}}})).ok,true);
});
test('nepklanten: a second new training schema replaces the open one instead of standing next to it',async()=>{
 let n=0;const s=setup({talk:()=>({ok:true,text:'Hier.',proposals:[{kind:'training',data:{plan:{...PLAN,id:'ai-'+(++n)},explanation:'x'}}],usage:{input:1,output:1}})});
 await consent(s.svc);
 const a=await op(s.svc,'coach_send',{text:'Mijn antwoorden',language:'nl',form:TF});
 const b=await op(s.svc,'coach_send',{text:'Mijn antwoorden',language:'nl',form:TF});
 assert.equal(a.proposals.length,1);assert.equal(b.proposals.length,1);assert.notEqual(a.proposals[0].id,b.proposals[0].id);
 const d=await s.store.load(A);assert.equal(d.ai.proposals.find(p=>p.id===a.proposals[0].id).status,'expired');
});
test('nepklanten: every chat question costs exactly 1 action, also a pain question (two questions: 2)',async()=>{
 const s=setup();await consent(s.svc);
 await op(s.svc,'coach_send',{text:'Hoe vaak moet ik trainen?',language:'nl'});
 await op(s.svc,'coach_send',{text:'Ik heb pijn in mijn knie, wat nu?',language:'nl'});
 assert.deepEqual(s.spent,['coach_chat','coach_chat']);assert.equal(s.left(),298);
});
