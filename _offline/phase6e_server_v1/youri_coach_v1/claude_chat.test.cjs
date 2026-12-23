'use strict';
// The Youri AI-coach turn with a scripted fake Claude (no network, no key).
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('./claude_chat.cjs'),Sim=require('./sim.cjs');
const CATALOG=[{slug:'push-ups',name_en:'Push-Ups',primary:'chest',secondary:[],equipment:'Body Only'},
 {slug:'bodyweight-squat',name_en:'Bodyweight Squat',primary:'quadriceps',secondary:[],equipment:'Body Only'},
 {slug:'plank',name_en:'Plank',primary:'core',secondary:[],equipment:'Body Only'}];
// A plank is held: its numbers are seconds (testronde 3).
const ex=slug=>({slug,sets:3,reps:slug==='plank'?{min:20,max:30}:{min:8,max:12},rest:60,load:null});
const GOOD={name:'Thuis 2 dagen',explanation:'Rustig opbouwen.',pain_checked:true,days:[{day:'mon',exercises:[ex('push-ups')]},{day:'thu',exercises:[ex('bodyweight-squat')]}]};
const BAD={...GOOD,days:[{day:'mon',exercises:[ex('magic')]},GOOD.days[1]]};
const text=t=>({stop_reason:'end_turn',content:[{type:'text',text:t}],usage:{input_tokens:100,output_tokens:20}});
const tool=(name,input,id='t'+Math.random())=>({stop_reason:'tool_use',content:[{type:'tool_use',id,name,input}],usage:{input_tokens:100,output_tokens:50}});
function fake(script){
 const calls=[];
 return {calls,beta:{messages:{create:async req=>{calls.push(structuredClone(req));const next=script.shift();if(next instanceof Error)throw next;if(!next)throw Error('script_empty');return next;}}}};
}
// Testronde 3: a new schema comes in the turn after the advice (advised), never in the form turn itself.
const base={form:null,advised:{training:true,nutrition:true},retryForm:false,history:[{from:'lid',text:'Maak een schema voor thuis'}],summary:'{}',language:'nl',limits:{training:2,nutrition:2},person:{sex:'v',age:40,height:160,weight:50,excluded:[]},now:Date.UTC(2026,11,19,12),
 prefs:{training:{goal:null,level:null,days:null,place:null,likes:null,dislikes:null},nutrition:{goal:null,likes:null,dislikes:null,meals:null}}};
const coach=client=>C.create({client,model:'claude-sonnet-5-5',catalog:CATALOG});
const NOPREFS={...base,prefs:{training:null,nutrition:null}};

test('a plain question gives text and no proposals; request has the agreed settings',async()=>{
 const client=fake([text('Train 3 keer per week.')]);
 const r=await coach(client).talk(base);
 assert.deepEqual({ok:r.ok,text:r.text,n:r.proposals.length},{ok:true,text:'Train 3 keer per week.',n:0});
 const q=client.calls[0];
 assert.equal(q.model,'claude-sonnet-5-5');assert.deepEqual(q.betas,['server-side-fallback-2026-07-01']);assert.equal(q.fallbacks,'default');
 assert.equal(q.output_config.effort,'low');assert.deepEqual(q.tool_choice,{type:'auto'});
 assert.ok(q.tools.some(t=>t.name==='schema_voorstel'));
 assert.deepEqual(q.tools.filter(t=>t.strict).map(t=>t.name),['tracker_voorstel']);
 assert.equal(q.system[0].cache_control.type,'ephemeral');
 assert.deepEqual(r.usage,{input:100,output:20});
});
test('a valid schema tool call becomes one proposal',async()=>{
 const r=await coach(fake([tool('schema_voorstel',GOOD),text('Hier is je schema.')])).talk(base);
 assert.equal(r.ok,true);assert.equal(r.proposals.length,1);assert.equal(r.proposals[0].kind,'training');
 assert.equal(r.proposals[0].data.plan.days.length,2);assert.equal(r.proposals[0].data.explanation,'Rustig opbouwen.');
 assert.match(r.proposals[0].data.plan.id,/^ai-/);
});
test('invalid then valid: Claude gets the problems back and one proposal remains',async()=>{
 const client=fake([tool('schema_voorstel',BAD,'a'),tool('schema_voorstel',GOOD,'b'),text('Aangepast.')]);
 const r=await coach(client).talk(base);
 assert.equal(r.proposals.length,1);
 const back=client.calls[1].messages.at(-1).content[0];
 assert.equal(back.type,'tool_result');assert.equal(back.is_error,true);assert.match(back.content,/unknown_exercise:magic/);
});
test('two invalid proposals: no proposal, the text still comes',async()=>{
 const client=fake([tool('schema_voorstel',BAD),tool('schema_voorstel',BAD),text('Dat lukte niet, vraag het Youri.')]);
 const r=await coach(client).talk(base);
 assert.equal(r.ok,true);assert.equal(r.proposals.length,0);assert.match(r.text,/vraag het Youri/);
 assert.match(client.calls[2].messages.at(-1).content[0].content,/no more proposals/i);
});
test('no schema left this month: the tool refuses even if Claude tries',async()=>{
 const client=fake([tool('schema_voorstel',GOOD),text('Volgende maand weer.')]);
 const r=await coach(client).talk({...base,limits:{training:0,nutrition:2}});
 assert.equal(r.proposals.length,0);assert.match(client.calls[1].messages.at(-1).content[0].content,/limit/);
});
test('the search tool only returns catalogue exercises',async()=>{
 const client=fake([tool('zoek_oefening',{text:'squat',muscle:null,equipment:'Body Only'}),text('Gevonden.')]);
 await coach(client).talk(base);
 const out=JSON.parse(client.calls[1].messages.at(-1).content[0].content);
 assert.deepEqual(out.map(x=>x.slug),['bodyweight-squat']);
});
test('tracker and nutrition proposals',async()=>{
 const food={name:'Afvallen',explanation:'Rustig minder.',kcal:1500,meals:[{name:'Ontbijt',moment:'08:00',items:[{name:'Havermout',grams:60,kcal:1500,protein:65,carbs:36,fat:45}]}]};
 const r=await coach(fake([{stop_reason:'tool_use',content:[{type:'tool_use',id:'x',name:'tracker_voorstel',input:{kind:'water',day:'2026-12-19',value:500}},
  {type:'tool_use',id:'y',name:'voeding_voorstel',input:food}],usage:{input_tokens:1,output_tokens:1}},text('Klaar.')])).talk({...base});
 assert.deepEqual(r.proposals.map(p=>p.kind),['tracker','nutrition']);
 assert.deepEqual(r.proposals[0].data,{kind:'water',day:'2026-12-19',value:500});
});
test('a tracker for a future day or an absurd value is refused',async()=>{
 const r=await coach(fake([tool('tracker_voorstel',{kind:'water',day:'2026-12-25',value:500}),tool('tracker_voorstel',{kind:'steps',day:'2026-12-19',value:900000}),text('ok')])).talk(base);
 assert.equal(r.proposals.length,0);
});
test('refusal, network error and too many steps',async()=>{
 assert.deepEqual(await coach(fake([{stop_reason:'refusal',content:[],usage:{input_tokens:1,output_tokens:0}}])).talk(base),{ok:false,reason:'claude_refusal'});
 assert.deepEqual(await coach(fake([Error('net')])).talk(base),{ok:false,reason:'claude_unavailable'});
 const loop=fake([1,2,3,4,5].map(()=>tool('zoek_oefening',{text:'x',muscle:null,equipment:null})).concat([text('Eindelijk.')]));
 const r=await coach(loop).talk(base);
 assert.equal(r.text,'Eindelijk.');assert.equal(loop.calls.length,6);assert.deepEqual(loop.calls[5].tool_choice,{type:'none'});
});
test('history goes as alternating turns, long texts cut, last 20 only',async()=>{
 const client=fake([text('ok')]);
 const history=Array.from({length:30},(_,i)=>({from:i%2?'ai':'lid',text:(i===29?'y':'x').repeat(i===28?3000:5)}));
 history.push({from:'lid',text:'nog een vraag'});
 await coach(client).talk({...base,history});
 const m=client.calls[0].messages;
 assert.equal(m[0].role,'user');assert.equal(m.at(-1).role,'user');assert.ok(m.length<=21);
 assert.ok(m.every((x,i)=>i===0||x.role!==m[i-1].role));
 assert.ok(m.every(x=>x.content.length<=1200));
});
test('sim client: schema, nutrition, water and plain answers work offline',async()=>{
 const sim=C.create({client:Sim.create({catalog:CATALOG}),model:'sim',catalog:CATALOG});
 const ask=t=>sim.talk({...base,history:[{from:'lid',text:t}]}); // after the advice (testronde 3)
 assert.equal((await ask('Maak een trainingsschema')).proposals[0]?.kind,'training');
 assert.equal((await ask('Ik wil een voedingsschema','nutrition')).proposals[0]?.kind,'nutrition');
 assert.equal((await ask('Ik heb 500 ml water gedronken')).proposals[0]?.kind,'tracker');
 const plain=await ask('Hoe lang moet ik rusten?');assert.equal(plain.proposals.length,0);assert.ok(plain.text.length>10);
});

test('review fix: with 1 training slot left, a second new schema in the same turn is refused',async()=>{
 const client=fake([tool('schema_voorstel',GOOD),tool('schema_voorstel',{...GOOD,name:'Nog een'}),text('Klaar.')]);
 const r=await coach(client).talk({...base,limits:{training:1,nutrition:2}});
 assert.equal(r.proposals.length,1);
 assert.match(JSON.stringify(client.calls[2].messages.at(-1)),/monthly limit reached/);
});
test('trainer audience adds the private trainer instruction to the system prompt',async()=>{
 const seen=[];const client={beta:{messages:{create:async req=>{seen.push(req);return {stop_reason:'end_turn',content:[{type:'text',text:'ok'}],usage:{}};}}}};
 const c=C.create({client,model:'m',catalog:CATALOG});
 await c.talk({history:[{from:'lid',text:'hoi'}],summary:'{}',language:'nl',limits:{training:9,nutrition:9},person:{},audience:'trainer'});
 assert.ok(seen[0].system.some(b=>/talk with Youri, the personal trainer/.test(b.text)));
 await c.talk({history:[{from:'lid',text:'hoi'}],summary:'{}',language:'nl',limits:{training:1,nutrition:1},person:{}});
 assert.ok(!seen[1].system.some(b=>/talk with Youri, the personal trainer/.test(b.text)));
});

test('tool schemas: a list of choices never sits next to a mixed type (the API refuses that with a 400)',()=>{
 const catalog=require('../oefeningen_v1/catalog.json');const bad=[];
 const walk=(n,at)=>{if(!n||typeof n!=='object')return;
  if(Array.isArray(n.enum)&&Array.isArray(n.type))bad.push(at);
  for(const [k,v] of Object.entries(n))walk(v,at+'.'+k);};
 for(const t of C.tools(catalog))walk(t.input_schema,t.name);
 assert.deepEqual(bad,[]);
});

test('a malformed proposal from Claude goes back as an error instead of breaking the turn',async()=>{
 const catalog=require('../oefeningen_v1/catalog.json');let n=0;
 const client={beta:{messages:{create:async()=>{n++;
  if(n===1)return {stop_reason:'tool_use',content:[{type:'tool_use',id:'t1',name:'schema_voorstel',input:{days:'geen lijst'}}],usage:{}};
  return {stop_reason:'end_turn',content:[{type:'text',text:'Sorry, ik leg het uit.'}],usage:{}};}}}};
 const chat=C.create({client,model:'m',catalog});
 const r=await chat.talk({history:[{from:'lid',text:'maak een schema'}],summary:'{}',language:'nl',limits:{training:2,nutrition:2},person:{},current:null});
 assert.equal(r.ok,true);assert.equal(r.proposals.length,0);assert.match(r.text,/Sorry/);
});

// Ask first, remember, never serve what the member dislikes (spec 2026-12-20-youri-ai-kennis-en-vraaggesprek-design.md)
const TP={goal:'sterker worden',level:null,days:2,place:'thuis',likes:null,dislikes:'burpees'};
const DAY={name:'Dag',explanation:'x',kcal:1800,meals:[{name:'Avond',moment:'18:00',items:[{name:'Rijst met champignons',grams:400,kcal:1800,protein:60,carbs:250,fat:50}]}]};
test('a new schema without the question form goes back as "show the form" and does not count as a mistake',async()=>{
 const client=fake([tool('schema_voorstel',GOOD,'a'),tool('schema_voorstel',GOOD,'b'),tool('schema_voorstel',GOOD,'c'),text('Vul de vragen hieronder in.')]);
 const r=await coach(client).talk({...NOPREFS,form:null,advised:null});
 assert.equal(r.proposals.length,0);assert.equal(r.form,'training');
 const res=client.calls[1].messages.at(-1).content[0];assert.equal(res.is_error,true);assert.match(res.content,/question form/i);
 const third=client.calls[3].messages.at(-1).content[0];assert.match(third.content,/question form/i);
});
test('saving preferences and proposing in one turn works, and the preferences come back',async()=>{
 const client=fake([{stop_reason:'tool_use',content:[{type:'tool_use',id:'p',name:'voorkeuren_opslaan',input:{kind:'training',...TP}},
  {type:'tool_use',id:'s',name:'schema_voorstel',input:GOOD}],usage:{}},text('Klaar.')]);
 const r=await coach(client).talk(NOPREFS);
 assert.equal(r.proposals.length,1);assert.deepEqual(r.prefs,[{kind:'training',prefs:TP}]);
});
test('a malformed preferences call goes back as an error and saves nothing',async()=>{
 const client=fake([tool('voorkeuren_opslaan',{kind:'training',goal:'x'.repeat(300)}),text('Sorry.')]);
 const r=await coach(client).talk(NOPREFS);
 assert.deepEqual(r.prefs,[]);assert.equal(client.calls[1].messages.at(-1).content[0].is_error,true);
});
test('food the member does not like is refused like an allergen',async()=>{
 const client=fake([tool('voeding_voorstel',DAY),text('Ik pas het aan.')]);
 const r=await coach(client).talk({...base,prefs:{training:null,nutrition:{goal:null,likes:null,dislikes:'Champignons, vis',meals:null}}});
 assert.equal(r.proposals.length,0);assert.match(client.calls[1].messages.at(-1).content[0].content,/excluded:champignons/);
});
test('adjustments and Youri\'s own trainer conversation do not need preferences',async()=>{
 const client=fake([tool('schema_voorstel',GOOD),text('Klaar.')]);
 const r=await coach(client).talk({...NOPREFS,audience:'trainer'});
 assert.equal(r.proposals.length,1);
});

test('the coaching knowledge rides along in the cached instructions, and its absence breaks nothing',async()=>{
 for(const [knowledge,want] of [['KNOWLEDGE-TEST',true],['',false]]){
  const client=fake([text('Ok.')]);
  await C.create({client,model:'m',catalog:CATALOG,knowledge}).talk(base);
  const s=client.calls[0].system[0];
  assert.equal(s.cache_control.type,'ephemeral');assert.ok(s.text.startsWith(C.SYSTEM));assert.equal(s.text.includes('KNOWLEDGE-TEST'),want);
 }
 assert.equal(typeof C.KNOWLEDGE,'string');
});

test('text Claude writes before saving preferences is shown too, not only the last part',async()=>{
 const client=fake([{stop_reason:'tool_use',content:[{type:'text',text:'Wat is je doel?'},{type:'tool_use',id:'p',name:'voorkeuren_opslaan',input:{kind:'training',...TP}}],usage:{}},text('Laat het me weten.')]);
 const r=await coach(client).talk(base);
 assert.equal(r.text,'Wat is je doel?\n\nLaat het me weten.');
});
test('working notes next to an exercise search are not shown to the member',async()=>{
 const client=fake([{stop_reason:'tool_use',content:[{type:'text',text:'Squat gaf niks; ik zoek breder.'},{type:'tool_use',id:'z',name:'zoek_oefening',input:{text:'squat',muscle:null,equipment:null}}],usage:{}},text('Klaar.')]);
 const r=await coach(client).talk(base);
 assert.equal(r.text,'Klaar.');
});

test('saving preferences and a schema in the same reply works whatever their order',async()=>{
 const client=fake([{stop_reason:'tool_use',content:[{type:'tool_use',id:'s',name:'schema_voorstel',input:GOOD},
  {type:'tool_use',id:'p',name:'voorkeuren_opslaan',input:{kind:'training',...TP}}],usage:{}},text('Klaar.')]);
 const r=await coach(client).talk(NOPREFS);
 assert.equal(r.proposals.length,1);
});
test('words written next to a proposal that failed are not shown as if it worked',async()=>{
 const client=fake([{stop_reason:'tool_use',content:[{type:'text',text:'Je schema staat klaar, tik op Ja, gebruiken.'},{type:'tool_use',id:'s',name:'schema_voorstel',input:BAD}],usage:{}},
  text('Dat lukte niet; ik probeer het opnieuw.')]);
 const r=await coach(client).talk(base);
 assert.equal(r.proposals.length,0);assert.equal(r.text,'Dat lukte niet; ik probeer het opnieuw.');
});

test('a firm cut: refused without the accepted warning, allowed with it and marked for the warning on the card',async()=>{
 const woman={sex:'v',age:40,height:160,weight:50,excluded:[]};
 const day=kcal=>({name:'Cut',explanation:'x',kcal,meals:[{name:'Avond',moment:'18:00',items:[{name:'Kip met rijst',grams:400,kcal,protein:60,carbs:100,fat:40}]}]});
 let client=fake([tool('voeding_voorstel',day(1250)),text('Eerst de waarschuwing.')]);
 let r=await coach(client).talk({...base,person:woman});
 assert.equal(r.proposals.length,0);assert.match(client.calls[1].messages.at(-1).content[0].content,/low_kcal_ok/);
 client=fake([tool('voeding_voorstel',{...day(1250),low_kcal_ok:true}),text('Klaar.')]);
 r=await coach(client).talk({...base,person:woman});
 assert.equal(r.proposals.length,1);assert.equal(r.proposals[0].data.warning,'low_kcal');assert.equal('low_kcal_ok' in r.proposals[0].data.plan,false);
 client=fake([tool('voeding_voorstel',{...day(1150),low_kcal_ok:true}),text('Nee.')]);
 r=await coach(client).talk({...base,person:woman});
 assert.equal(r.proposals.length,0);assert.match(client.calls[1].messages.at(-1).content[0].content,/kcal_hard_floor/);
 client=fake([tool('voeding_voorstel',{...day(1600),low_kcal_ok:true}),text('Ok.')]);
 r=await coach(client).talk({...base,person:woman});
 assert.equal(r.proposals[0].data.warning,undefined);
});

test('the whole knowledge file reaches Claude (nothing cut off)',()=>{
 const full=require('node:fs').readFileSync(require('node:path').join(__dirname,'kennis.txt'),'utf8').trim();
 assert.equal(C.KNOWLEDGE,full);assert.match(C.KNOWLEDGE,/SUPPLEMENTS/);assert.match(C.KNOWLEDGE,/AGGRESSIVE CUT/);
});

test('with a new schema Claude adds which supplements fit the goal',()=>{
 const sys=Array.isArray(C.SYSTEM)?C.SYSTEM.join(' '):String(C.SYSTEM);
 assert.match(sys,/With every new training or nutrition schema/);assert.match(sys,/creatine/i);
});

test('a new schema only after the question form: without it the app is told to show the form',async()=>{
 let client=fake([tool('schema_voorstel',GOOD),text('Vul de vragen hieronder in.')]);
 let r=await coach(client).talk({...NOPREFS,form:null,advised:null});
 assert.equal(r.proposals.length,0);assert.equal(r.form,'training');
 assert.match(client.calls[1].messages.at(-1).content[0].content,/question form/);
 client=fake([tool('schema_voorstel',GOOD),text('Klaar.')]);
 r=await coach(client).talk({...base,form:'training'});
 // testronde 3: in the turn with the form answers only advice; the schema comes after the yes
 assert.equal(r.proposals.length,0);assert.match(client.calls[1].messages.at(-1).content[0].content,/advice first/i);
 client=fake([tool('schema_voorstel',GOOD),text('Klaar.')]);
 r=await coach(client).talk(base);
 assert.equal(r.proposals.length,1);assert.equal(r.form,undefined);
 client=fake([tool('schema_voorstel',GOOD),text('Klaar.')]);
 r=await coach(client).talk({...base,form:null,audience:'trainer'});
 assert.equal(r.proposals.length,1);
});
test('Claude can open the question form itself (free, no proposal)',async()=>{
 const client=fake([tool('vragenlijst',{kind:'nutrition'}),text('Vul de vragen hieronder in.')]);
 const r=await coach(client).talk({...base,form:null});
 assert.equal(r.form,'nutrition');assert.equal(r.proposals.length,0);assert.equal(r.text,'Vul de vragen hieronder in.');
});
test('after the question form Youri AI first gives advice and asks if it sounds good: no nudge, no schema yet (Youri 2026-12-22)',async()=>{
 const client=fake([text('Mijn advies: 3 dagen full body, 5 oefeningen per training. Klinkt dat goed?')]);
 const r=await coach(client).talk({...base,form:'training',retryForm:true});
 assert.equal(r.proposals.length,0);assert.match(r.text,/Klinkt dat goed/);assert.equal(client.calls.length,1);
});
test('when the member agrees later, the schema is made without a new form, because the answers are known',async()=>{
 const client=fake([tool('schema_voorstel',GOOD),text('Dit schema heb ik zo gemaakt omdat... Is het goed zo, of wil je iets anders?')]);
 const r=await coach(client).talk({...base,form:null,advised:{training:true,nutrition:false},prefs:{training:TP,nutrition:null},history:[{from:'lid',text:'Klinkt goed, maak maar'}]});
 assert.equal(r.proposals.length,1);assert.equal(r.form,undefined);
});
test('instructions: advice first, then make, then explain and ask; exercise list and target weight in the prompt',async()=>{
 const client=fake([text('ok')]);
 await coach(client).talk({...base,form:null});
 const sys=client.calls[0].system.map(b=>b.text).join('\n');
 assert.match(sys,/first give your advice/i);assert.match(sys,/sounds good/i);assert.match(sys,/why you made it this way/i);
 assert.match(sys,/bodyweight-squat \| quadriceps \| Body Only/);
 assert.match(sys,/target_weight_kg/);
 assert.ok(client.calls[0].max_tokens>=8000);
});
test('without a form there is no nudge',async()=>{
 const client=fake([text('Gewoon een antwoord.')]);
 const r=await coach(client).talk({...base,form:null,retryForm:true});
 assert.equal(r.text,'Gewoon een antwoord.');assert.equal(client.calls.length,1);
});
test('an injury from the form: Claude is told to build around it and the schema card carries the injury note',async()=>{
 const client=fake([tool('schema_voorstel',GOOD),text('Klaar.')]);
 const r=await coach(client).talk({...base,injury:{area:'Schouder',seen:true,advice:'Geen druk boven het hoofd'}});
 const sys=client.calls[0].system.map(b=>b.text).join('\n');
 assert.match(sys,/Schouder/);assert.match(sys,/Geen druk boven het hoofd/);assert.match(sys,/leave out every exercise/i);
 assert.equal(r.proposals[0].data.injury,'Schouder');
});
test('the safety rule no longer refuses every injury, but still sends severe signs to the GP',()=>{
 assert.match(C.SYSTEM,/build the schema around/i);assert.match(C.SYSTEM,/pain at rest/i);
});
test('advice says it gives the most progress for now; an evaluation turn is a real coach check-in (Youri 2026-12-22)',async()=>{
 const client=fake([text('ok'),text('ok')]);
 await coach(client).talk({...base,form:null});
 const sys=client.calls[0].system.map(b=>b.text).join('\n');
 assert.match(sys,/most progress/i);
 await coach(client).talk({...base,form:null,evaluation:true});
 const sys2=client.calls[1].system.map(b=>b.text).join('\n');
 assert.match(sys2,/evaluation/i);assert.doesNotMatch(sys,/This message is the member's evaluation/);
});
test('old answers alone do not open a new schema: the form (with the pain check) must be recent (review 2026-12-22)',async()=>{
 const client=fake([tool('schema_voorstel',GOOD),text('x')]);
 const r=await coach(client).talk({...base,form:null,advised:{training:false,nutrition:false},prefs:{training:TP,nutrition:null},history:[{from:'lid',text:'Maak een nieuw schema'}]});
 assert.equal(r.proposals.length,0);assert.equal(r.form,'training');
});

// "Als iemand vraagt of het schema een beetje aangepast kan worden dan moet dit ook kunnen" (Youri 2026-12-22).
const CUR_T={id:'ai-cur',name:'Thuis 2 dagen',source:'ai',days:[{day:'mon',exercises:[ex('push-ups')]},{day:'thu',exercises:[ex('bodyweight-squat')]}]};
const meal=(name,moment,kcal)=>({name,moment,items:[{name:'Rijst met kip',grams:300,kcal,protein:30,carbs:60,fat:10}]});
const CUR_N={id:'ai-curn',name:'Dag',source:'ai',kcal:1800,meals:[meal('Ontbijt','08:00',450),meal('Lunch','12:30',450),meal('Snack','15:30',450),meal('Avond','18:30',450)]};
const ADJ={...NOPREFS,form:null,limits:{training:0,nutrition:0},current:{training:CUR_T,nutrition:CUR_N},history:[{from:'lid',text:'Kan ik liever vrijdag dan donderdag trainen?'}]};
test('adjustment: a training day may move (same number of days), also with 0 new schemas left and no form',async()=>{
 const moved={...GOOD,days:[GOOD.days[0],{...GOOD.days[1],day:'fri'}]};
 const r=await coach(fake([tool('training_aanpassen',moved),text('Donderdag is nu vrijdag.')])).talk(ADJ);
 assert.equal(r.proposals.length,1);assert.equal(r.proposals[0].kind,'adjust_training');
 assert.deepEqual(r.proposals[0].data.plan.days.map(d=>d.day),['mon','fri']);assert.equal(r.form,undefined);
});
test('adjustment: another number of training days is a new schema',async()=>{
 const client=fake([tool('training_aanpassen',{...GOOD,days:[GOOD.days[0]]}),text('Dat is een nieuw schema.')]);
 const r=await coach(client).talk(ADJ);
 assert.equal(r.proposals.length,0);assert.match(client.calls[1].messages.at(-1).content[0].content,/number of training days/);
});
test('adjustment of a self-made 1-day schema stays possible',async()=>{
 const own={id:'own-1',name:'Mijn dag',source:'zelf',days:[{day:'sat',exercises:[ex('push-ups'),ex('plank')]}]};
 const r=await coach(fake([tool('training_aanpassen',{name:'Mijn dag',explanation:'Plank eruit.',days:[{day:'sat',exercises:[ex('push-ups')]}]}),text('Klaar.')]))
  .talk({...ADJ,current:{training:own,nutrition:null}});
 assert.equal(r.proposals.length,1);assert.equal(r.proposals[0].kind,'adjust_training');
});
test('adjustment: one meal fewer (or more) is fine, two fewer is a new schema',async()=>{
 const three={name:'Dag',explanation:'Snack eruit.',kcal:1800,meals:[meal('Ontbijt','08:00',600),meal('Lunch','12:30',600),meal('Avond','18:30',600)]};
 const r=await coach(fake([tool('voeding_aanpassen',three),text('Klaar.')])).talk(ADJ);
 assert.equal(r.proposals.length,1);assert.equal(r.proposals[0].kind,'adjust_nutrition');
 const two={...three,meals:[meal('Lunch','12:30',900),meal('Avond','18:30',900)]};
 const client=fake([tool('voeding_aanpassen',two),text('Nee.')]);
 assert.equal((await coach(client).talk(ADJ)).proposals.length,0);
 assert.match(client.calls[1].messages.at(-1).content[0].content,/one meal/);
});
test('the instructions let an adjustment move days and change one meal',async()=>{
 assert.doesNotMatch(C.SYSTEM,/same training days/);
 assert.match(C.SYSTEM,/same number of training days/);assert.match(C.SYSTEM,/one meal/);
 const t=C.tools(CATALOG);
 assert.match(t.find(x=>x.name==='training_aanpassen').description,/number of training days/);
 assert.match(t.find(x=>x.name==='voeding_aanpassen').description,/one meal/);
});
// ---- Review 2026-12-22: health check from the intake ----
const sys=req=>req.system.map(b=>b.text).join('\n');
test('caffeine is only suggested without a yes in the health check and not under 18; with a yes the health part is in the prompt',async()=>{
 const ok=fake([text('ok')]);await coach(ok).talk(base);
 assert.match(sys(ok.calls[0]),/optional caffeine/i);assert.doesNotMatch(sys(ok.calls[0]),/HEALTH SCREENING/);
 assert.doesNotMatch(C.SYSTEM,/optional caffeine/i,'not in the fixed instructions any more');
 const flagged=fake([text('ok')]);await coach(flagged).talk({...base,health:{bp:true,heart:false,diabetes:false,meds:false,pregnant:false}});
 const s=sys(flagged.calls[0]);
 assert.doesNotMatch(s,/optional caffeine/i);assert.match(s,/HEALTH CHECK/);assert.match(s,/high blood pressure/);
 assert.match(s,/never advise caffeine, pre-workout/i);assert.match(s,/GP/);
 const young=fake([text('ok')]);await coach(young).talk({...base,person:{...base.person,age:16}});
 assert.doesNotMatch(sys(young.calls[0]),/optional caffeine/i);assert.match(sys(young.calls[0]),/never advise caffeine/i);
});
test('browsertest 2026-12-22: saving preferences with days unknown keeps the chosen weekdays; a schema on other days goes back to Claude as an error',async()=>{
 const prefs={training:{goal:null,level:'Beginner',days:2,place:null,likes:null,dislikes:null,weekdays:['tue','thu']},nutrition:{goal:null,likes:null,dislikes:null,meals:3}};
 const wrong={...GOOD,days:[{day:'mon',exercises:[ex('push-ups')]},{day:'wed',exercises:[ex('plank')]},{day:'fri',exercises:[ex('plank')]}]};
 const client=fake([{stop_reason:'tool_use',content:[{type:'tool_use',id:'p1',name:'voorkeuren_opslaan',input:{kind:'training'}},{type:'tool_use',id:'s1',name:'schema_voorstel',input:wrong}],usage:{input_tokens:1,output_tokens:1}},text('Sorry.')]);
 const r=await coach(client).talk({...base,prefs});
 assert.equal(r.proposals.length,0);
 assert.deepEqual(r.prefs[0].prefs.weekdays,['tue','thu']);
 const res=client.calls[1].messages.at(-1).content.find(b=>b.tool_use_id==='s1');
 assert.equal(res.is_error,true);assert.match(res.content,/weekdays|training days/);
});
test('browsertest 2026-12-22: the practice (sim) coach follows the chosen weekdays and number of meals, without jumps',async()=>{
 const catalog=require('../oefeningen_v1/catalog.json'),R=require('./rules.cjs');
 const prefs={training:{goal:null,level:'Beginner',days:2,place:null,likes:null,dislikes:null,weekdays:['tue','thu']},nutrition:{goal:null,likes:null,dislikes:null,meals:3}};
 const co=C.create({client:Sim.create({catalog}),model:'sim',catalog});
 const sum=JSON.stringify({member_prefs:prefs});
 const t=await co.talk({...base,prefs,summary:sum,history:[{from:'lid',text:'Maak een trainingsschema'}]});
 const p=t.proposals.find(x=>x.kind==='training');assert.ok(p,JSON.stringify(t));
 assert.deepEqual(p.data.plan.days.map(d=>d.day),['tue','thu']);
 assert.ok(p.data.plan.days.flatMap(d=>d.exercises).every(e=>!R.isJump(e.slug)&&!R.isAdvanced(e.slug)));
 const n=await co.talk({...base,prefs,summary:sum,history:[{from:'lid',text:'Maak een voedingsschema'}]});
 assert.equal(n.proposals.find(x=>x.kind==='nutrition').data.plan.meals.length,3);
});
// ---- Youri 2026-12-22: a yes in the health check is no stop; Youri AI builds a schema adapted to it ----
const H0={bp:false,heart:false,diabetes:false,meds:false,pregnant:false};
const healthSys=async h=>{const f=fake([text('ok')]);await coach(f).talk({...base,health:{...H0,...h}});return f.calls[0].system.map(b=>b.text).find(t=>t.startsWith('HEALTH CHECK'))||'';};
test('health check yes: build the schema and adapt it safely, with concrete rules per condition, never stimulants',async()=>{
 const all=await healthSys({bp:true,heart:true,diabetes:true,meds:true,pregnant:true});
 assert.doesNotMatch(all,/do not create/i);assert.doesNotMatch(all,/optional caffeine/i);
 assert.match(all,/never advise caffeine, pre-workout, fat burners/i);
 assert.match(all,/build the schema/i);assert.match(all,/one short sentence/i);
 const bp=await healthSys({bp:true});
 assert.match(bp,/Valsalva/);assert.match(bp,/RPE 7/);assert.doesNotMatch(bp,/hypo/i);assert.doesNotMatch(bp,/pelvic floor/i);
 const meds=await healthSys({meds:true});
 assert.match(meds,/beta-blocker/i);assert.match(meds,/talk test/i);assert.match(meds,/Valsalva/);
 const dia=await healthSys({diabetes:true});
 assert.match(dia,/regular meals/i);assert.match(dia,/insulin or sulfonylurea/i);assert.match(dia,/hypo/i);assert.match(dia,/GLP-1/);
 const preg=await healthSys({pregnant:true});
 assert.match(preg,/no calorie deficit/i);assert.match(preg,/lying on the (belly|stomach)/i);assert.match(preg,/flat on the back/i);assert.match(preg,/pelvic floor/i);
 const heart=await healthSys({heart:true});
 assert.match(heart,/low to moderate intensity/i);assert.match(heart,/chest pain or fainting/i);assert.match(heart,/GP/);assert.match(heart,/no HIIT/i);
});
test('health check yes: the practice (sim) coach also makes a schema, a calmer one',async()=>{
 const catalog=require('../oefeningen_v1/catalog.json');
 const prefs={training:{goal:null,level:'Beginner',days:2,place:null,likes:null,dislikes:null,weekdays:['tue','thu']},nutrition:{goal:null,likes:null,dislikes:null,meals:3}};
 const co=C.create({client:Sim.create({catalog}),model:'sim',catalog});
 const ask=health=>co.talk({...base,prefs,health,summary:JSON.stringify({member_prefs:prefs,health_screening:health}),history:[{from:'lid',text:'Maak een trainingsschema'}]});
 const calm=(await ask({...H0,bp:true})).proposals.find(x=>x.kind==='training');
 const usual=(await ask(H0)).proposals.find(x=>x.kind==='training');
 assert.ok(calm&&usual);
 const ex1=calm.data.plan.days.flatMap(d=>d.exercises),ex2=usual.data.plan.days.flatMap(d=>d.exercises);
 assert.ok(ex1.every(e=>e.sets<=2&&e.rest>=90&&e.reps.min>=10),JSON.stringify(ex1));
 assert.ok(ex2.every(e=>e.sets===3));
 assert.match(calm.data.explanation,/rekening/i);
});
test('coaching knowledge: the health screening rule builds an adapted plan (GP as advice), the old stop is gone',()=>{
 const k=require('node:fs').readFileSync(require('node:path').join(__dirname,'kennis.txt'),'utf8');
 assert.doesNotMatch(k,/do not create a plan yourself/);assert.doesNotMatch(k,/Screening rule stays|Rule stays: pregnancy/);
 assert.match(k,/a yes is there so you know what to keep in mind, not a stop/);
 assert.match(C.SYSTEM,/no reason to refuse a schema/);
});
// ---- Browsertest nepklanten 2026-12-22: Kees (67, bloeddruk + betablokkers, sportschool, gezond en fit blijven) and
// Sophie (34, net bevallen, vegetarisch, knie, thuis, 30 minuten). The practice coach must pass the server's own checks. ----
const NEP=(()=>{const catalog=require('../oefeningen_v1/catalog.json'),R=require('./rules.cjs');
 const H={bp:false,heart:false,diabetes:false,meds:false,pregnant:false};
 const kees={person:{sex:'m',age:67,height:178,weight:86,excluded:[]},health:{...H,bp:true,meds:true},intake:{goal:'gezond',place:'sportschool',minutes:45,food:'alles'},
  prefs:{training:{goal:'Gezond en fit blijven',level:'Beginner',days:3,place:'Sportschool',likes:null,dislikes:null,weekdays:['mon','wed','fri'],minutes:45},nutrition:{goal:'Op gewicht blijven',likes:null,dislikes:null,meals:4}}};
 const sophie={person:{sex:'v',age:34,height:168,weight:60,excluded:['vlees','vis']},health:{...H,pregnant:true},intake:{goal:'fitter',place:'thuis_niets',minutes:30,food:'vegetarisch',postpartum:{state:'bevallen',weeks:12,diastase:true,pelvic:false}},
  injury:{area:'knie',seen:false,advice:null},
  prefs:{training:{goal:'Fitter worden',level:'Beginner',days:3,place:'Thuis zonder materiaal',likes:null,dislikes:null,weekdays:['tue','thu','sat'],minutes:30},nutrition:{goal:'Op gewicht blijven',likes:null,dislikes:null,meals:5}}};
 const sum=m=>JSON.stringify({person:{sex:m.person.sex,age:m.person.age,height_cm:m.person.height,weight_kg:m.person.weight,target_weight_kg:null},excluded_foods:m.person.excluded,
  member_prefs:m.prefs,kcal_floor:R.floorKcal(m.person),health_screening:m.health,intake:m.intake,body_known:true});
 // Testronde 3: the form answers get advice first; the schema comes after "Klinkt goed, maak het maar".
 const ask=async(m,form)=>C.create({client:Sim.create({catalog}),model:'sim',catalog}).talk({...base,person:m.person,prefs:m.prefs,health:m.health,intake:m.intake,injury:m.injury||null,
  summary:sum(m),form:null,advised:{[form]:true},history:[{from:'lid',text:form==='training'?'Mijn antwoorden voor een nieuw trainingsschema:\n- Voor Youri: ik wil beter eten':'Mijn antwoorden voor een nieuw voedingsschema:'},
   {from:'ai',text:'Mijn advies: ... Klinkt dat goed?'},{from:'lid',text:'Klinkt goed, maak het maar'}]});
 return {catalog,R,kees,sophie,ask};})();
test('nepklanten: Kees gets a nutrition schema (not the English check text) with enough protein and kcal above the floor',async()=>{
 const r=await NEP.ask(NEP.kees,'nutrition'),p=r.proposals.find(x=>x.kind==='nutrition');
 assert.ok(p,r.text);assert.doesNotMatch(r.text,/not valid|kcal_floor|excluded:/);
 assert.ok(p.data.plan.kcal>=NEP.R.floorKcal(NEP.kees.person));
 assert.ok(NEP.R.proteinOf(p.data.plan)>=103*0.9,'Kees 86 kg: at least about 1.2 g/kg, not 60 g');
});
test('nepklanten: Sophie (vegetarian) gets no meat or fish and enough protein',async()=>{
 const r=await NEP.ask(NEP.sophie,'nutrition'),p=r.proposals.find(x=>x.kind==='nutrition');
 assert.ok(p,r.text);
 const names=p.data.plan.meals.flatMap(m=>m.items.map(i=>i.name)).join(' ').toLowerCase();
 assert.doesNotMatch(names,/kip|zalm|vis|vlees|\(test\)/);
 assert.equal(p.data.plan.meals.length,5);
 assert.ok(NEP.R.proteinOf(p.data.plan)>=NEP.R.proteinTarget(NEP.sophie.person,{veg:true}).min*0.9);
});
test('nepklanten: Kees gets a calm gym schema with balance work, no dips/sit-ups/holds, fitting 45 minutes, named after the gym',async()=>{
 const r=await NEP.ask(NEP.kees,'training'),p=r.proposals.find(x=>x.kind==='training');
 assert.ok(p,r.text);const plan=p.data.plan,all=plan.days.flatMap(d=>d.exercises);
 assert.deepEqual(plan.days.map(d=>d.day),['mon','wed','fri']);
 assert.ok(plan.days.every(d=>d.exercises.some(e=>NEP.R.isBalance(e.slug))),'balance every day (67)');
 assert.ok(all.every(e=>!/dip|sit-up|crunch|plank|clock-push-up|jump/.test(e.slug)),all.map(e=>e.slug).join());
 assert.match(plan.name,/sportschool/);assert.doesNotMatch(plan.name,/Thuis/);
 assert.doesNotMatch(p.data.explanation,/RPE/);
 assert.deepEqual(NEP.R.fitsChoices('training',plan,{prefs:NEP.kees.prefs,health:NEP.kees.health,age:67,minutes:45}),[]);
});
test('nepklanten: Sophie (after birth, knee, home, 30 min) gets no sit-ups, crunches, stretches in reps or knee-loading work',async()=>{
 const r=await NEP.ask(NEP.sophie,'training'),p=r.proposals.find(x=>x.kind==='training');
 assert.ok(p,r.text);const plan=p.data.plan,all=plan.days.flatMap(d=>d.exercises);
 assert.ok(all.every(e=>!/sit-up|crunch|plank|stretch|squat|lunge|step-up|jump|clock-push-up/.test(e.slug)),all.map(e=>e.slug).join());
 assert.ok(plan.days.every(d=>d.exercises.length>=3));
 assert.deepEqual(NEP.R.fitsChoices('training',plan,{prefs:NEP.sophie.prefs,health:NEP.sophie.health,age:34,minutes:30,postpartum:NEP.sophie.intake.postpartum,injury:NEP.sophie.injury}),[]);
 assert.match(p.data.explanation,/bekkenbodem/);
});
test('nepklanten: a refused proposal reaches the member as plain words, never as check codes (sim)',async()=>{
 const sim=Sim.create({catalog:CATALOG});
 const r=await sim.beta.messages.create({system:[{type:'text',text:''}],messages:[{role:'user',content:[{type:'tool_result',tool_use_id:'x',is_error:true,content:'not valid: kcal_floor (standard floor 1700 kcal, hard floor 1500 kcal)'}]}]});
 assert.doesNotMatch(r.content[0].text,/not valid|kcal_floor|floor/);assert.match(r.content[0].text,/veiligheidsregels/);
});
test('nepklanten: Claude is told the protein target, the intake, the person rules and never to show check codes or RPE',()=>{
 for(const re of [/protein_target_g/,/intake/,/balance exercise on every training day/,/no dips/,/no sit-ups, crunches/,/stretches are never exercises/,/never write RPE/,/Never show the member technical check messages/])assert.match(C.SYSTEM,re);
});
test('nepklanten: real Claude path: a protein-poor or unfitting new schema goes back to Claude as an error with the reason',async()=>{
 const food={name:'Eten',explanation:'x',kcal:2300,meals:[{name:'Dag',moment:'12:00',items:[{name:'Rijst',grams:500,kcal:1150,protein:15,carbs:250,fat:5},{name:'Pasta',grams:500,kcal:1150,protein:30,carbs:230,fat:5}]}]};
 const client=fake([tool('voeding_voorstel',food,'v1'),text('Sorry.')]);
 const r=await coach(client).talk({...base,person:NEP.kees.person});
 assert.equal(r.proposals.length,0);
 const res=client.calls[1].messages.at(-1).content.find(b=>b.tool_use_id==='v1');
 assert.equal(res.is_error,true);assert.match(res.content,/protein_low/);assert.match(res.content,/protein at least \d+ g/);
 const dips={...GOOD,days:[{day:'mon',exercises:[ex('push-ups')]},{day:'thu',exercises:[ex('plank')]}]};
 const c2=fake([tool('schema_voorstel',dips,'s1'),text('Sorry.')]);
 await coach(c2).talk({...base,health:{bp:true}});
 assert.match(c2.calls[1].messages.at(-1).content.find(b=>b.tool_use_id==='s1').content,/strain:plank/);
});
