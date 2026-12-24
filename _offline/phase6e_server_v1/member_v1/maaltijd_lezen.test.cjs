'use strict';
// Eten invoeren in gewone woorden of met een foto (Youri 2026-12-22): Claude (Haiku) leest het uit tot een voorstel
// met producten en grammen; het lid past aan en bevestigt zelf (dat logt via member_food_add). 1 AI-actie,
// alleen met AI-tegoed (Youri AI), foto nooit bewaard. Nep-client: er gaat niets naar Claude.
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('./maaltijd_lezen.cjs'),T=require('../ai_tegoed_v1/rules.cjs');
const A='16000000-0000-4000-8000-000000000001',O='00000000-0000-4000-8000-00000000000f';
const JPEG=Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0]),Buffer.alloc(200,7)]).toString('base64');
const GOOD={items:[{name:'Volkorenbrood',grams:70,kcal:240,protein:10,carbs:40,fat:3},{name:'Kaas 30+',grams:40,kcal:290,protein:32,carbs:0,fat:17},{name:'Appel',grams:150,kcal:55,protein:0.3,carbs:12,fat:0.2}],note:'Twee boterhammen met kaas en een appel.'};
function make({mode='sim',allowed=true,credit=true,provider=null,spendOk=true,consented=true}={}){
 const log={check:[],spend:[],reads:[]};
 const prov=provider||{kind:'test',async read(x){log.reads.push(x);return GOOD;}};
 const svc=M.create({mode,provider:prov,ownerActor:O,allowed:async()=>allowed,consented:async()=>consented,
  check:async(a,op)=>{log.check.push(op);return credit?{ok:true,cost:1}:{ok:false,code:'ai_credit_empty'};},
  spend:async(a,op)=>{log.spend.push(op);return spendOk?{ok:true,cost:1,left:41}:{ok:false,code:'ai_credit_empty'};}});
 return {log,call:(actor,operation,input={})=>svc.handle(actor,{operation,input})};
}

test('costs 1 AI action (ai_tegoed_v1)',()=>{assert.equal(T.costFor('meal_read'),1);});

test('status: available, access and the cost, shown before the member confirms',async()=>{
 assert.deepEqual(await make().call(A,'meal_read_status'),{ok:true,available:true,access:true,consent:true,cost:1,credit:{ok:true}});
 assert.deepEqual(await make({credit:false}).call(A,'meal_read_status'),{ok:true,available:true,access:true,consent:true,cost:1,credit:{ok:false,code:'ai_credit_empty'}});
 assert.deepEqual(await make({allowed:false}).call(A,'meal_read_status'),{ok:true,available:true,access:false,consent:false,cost:1,credit:{ok:false,code:'ai_no_access'}});
 assert.equal((await make({mode:'off'}).call(A,'meal_read_status')).available,false);
});

test('text: a proposal with products and grams; credit checked first, spent after a valid answer; nothing logged',async()=>{
 const {call,log}=make();
 const r=await call(A,'meal_read',{kind:'text',text:'2 boterhammen met kaas en een appel',lang:'nl'});
 assert.equal(r.ok,true);
 assert.deepEqual(r.items.map(i=>[i.name,i.grams]),[['Volkorenbrood',70],['Kaas 30+',40],['Appel',150]]);
 assert.deepEqual(r.items[1],{name:'Kaas 30+',grams:40,kcal:290,protein:32,carbs:0,fat:17});
 assert.equal(r.note,GOOD.note);assert.deepEqual(r.ai,{cost:1,left:41});
 assert.deepEqual(log.check,['meal_read']);assert.deepEqual(log.spend,['meal_read']);
 // actor only for counting the token cost (onUsage); the Claude adapter never sends it
 assert.deepEqual(log.reads[0],{kind:'text',text:'2 boterhammen met kaas en een appel',image:null,lang:'nl',actor:A});
});

test('photo: checked image, passed on in memory only, never stored',async()=>{
 const {call,log}=make();
 const r=await call(A,'meal_read',{kind:'photo',mime:'image/jpeg',data:JPEG,lang:'en'});
 assert.equal(r.ok,true);assert.equal(log.reads[0].image.mime,'image/jpeg');assert.equal(log.reads[0].image.data,JPEG);assert.equal(log.reads[0].text,null);
 assert.equal(JSON.stringify(r).includes(JPEG),false); // the photo does not come back
 // not an image / too big / wrong type
 assert.equal((await call(A,'meal_read',{kind:'photo',mime:'image/jpeg',data:Buffer.from('hallo wereld').toString('base64'),lang:'nl'})).code,'photo_invalid');
 assert.equal((await call(A,'meal_read',{kind:'photo',mime:'image/gif',data:JPEG,lang:'nl'})).code,'photo_invalid');
 const big=Buffer.concat([Buffer.from([0xff,0xd8,0xff]),Buffer.alloc(91*1024)]).toString('base64');
 assert.equal((await call(A,'meal_read',{kind:'photo',mime:'image/jpeg',data:big,lang:'nl'})).code,'photo_invalid');
 assert.equal(log.spend.length,1);
});

test('refusals: no access, no credit, off, bad text; no credit spent and Claude not asked',async()=>{
 for(const [opts,code] of [[{allowed:false},'ai_no_access'],[{credit:false},'ai_credit_empty'],[{mode:'off'},'meal_read_off']]){
  const {call,log}=make(opts);
  assert.equal((await call(A,'meal_read',{kind:'text',text:'een appel',lang:'nl'})).code,code);
  assert.equal(log.reads.length,0);assert.equal(log.spend.length,0);
 }
 const {call,log}=make();
 for(const input of [{kind:'text',text:'',lang:'nl'},{kind:'text',text:'x'.repeat(301),lang:'nl'},{kind:'text',text:'appel',lang:'nl',extra:1},{kind:'soep',text:'appel',lang:'nl'}])
  assert.equal((await call(A,'meal_read',input)).code,'request_invalid',JSON.stringify(input).slice(0,60));
 assert.equal(log.reads.length,0);
 assert.equal((await call(O,'meal_read',{kind:'text',text:'een appel',lang:'nl'})).ok,true); // the owner may use it too
});

test('a bad or failed answer costs nothing; nothing recognised costs nothing',async()=>{
 const bad=[null,{items:'x',note:''},{items:[{name:'Appel',grams:0,kcal:55,protein:0.3,carbs:12,fat:0.2}],note:''},
  {items:[{name:'Appel',grams:150,kcal:950,protein:0.3,carbs:12,fat:0.2}],note:''},{items:[{name:'Appel',grams:150,kcal:55,protein:60,carbs:60,fat:0.2}],note:''},
  {items:Array.from({length:13},()=>GOOD.items[2]),note:''},{items:[{...GOOD.items[2],extra:1}],note:''}];
 for(const reply of bad){
  const {call,log}=make({provider:{kind:'test',async read(){return reply;}}});
  assert.equal((await call(A,'meal_read',{kind:'text',text:'een appel',lang:'nl'})).code,'read_unavailable',JSON.stringify(reply)?.slice(0,80));
  assert.equal(log.spend.length,0);
 }
 const {call,log}=make({provider:{kind:'test',async read(){throw Error('net');}}});
 assert.equal((await call(A,'meal_read',{kind:'text',text:'een appel',lang:'nl'})).code,'read_unavailable');assert.equal(log.spend.length,0);
 const none=make({provider:{kind:'test',async read(){return {items:[],note:'Ik zie geen eten op deze foto.'};}}});
 const r=await none.call(A,'meal_read',{kind:'text',text:'mijn fiets',lang:'nl'});
 assert.deepEqual([r.ok,r.items,r.note,r.ai],[true,[],'Ik zie geen eten op deze foto.',{cost:0}]);assert.equal(none.log.spend.length,0);
 // values are rounded the way the diary stores them
 const odd=make({provider:{kind:'test',async read(){return {items:[{name:' Banaan ',grams:118.6,kcal:89.6,protein:1.06,carbs:20.04,fat:0.33}],note:''};}}});
 assert.deepEqual((await odd.call(A,'meal_read',{kind:'text',text:'banaan',lang:'nl'})).items,[{name:'Banaan',grams:119,kcal:90,protein:1.1,carbs:20,fat:0.3}]);
 // the credit ran out between check and spend: no proposal
 assert.equal((await make({spendOk:false}).call(A,'meal_read',{kind:'text',text:'appel',lang:'nl'})).code,'ai_credit_empty');
});

test('practice mode (sim): a fixed fake outcome in the member language, no network',async()=>{
 const sim=M.sim();
 const r=await sim.read({kind:'text',text:'iets',image:null,lang:'de'});
 assert.equal(M.checkReply(r).ok,true);assert.match(r.note,/Übungsmodus/);
 assert.match((await sim.read({kind:'photo',text:null,image:{mime:'image/jpeg',data:JPEG},lang:'nl'})).note,/Oefenmodus/);
});

test('Claude adapter: Haiku with the JSON schema, photo as image block, usage counted, refusal is a failure',async()=>{
 const calls=[],usage=[];
 const client={messages:{create:async req=>{calls.push(req);return {stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(GOOD)}],usage:{input_tokens:1200,output_tokens:150}};}}};
 const c=M.claude({client,model:'claude-haiku-5-5',onUsage:async(a,u,m)=>{usage.push([a,u,m]);}});
 const r=await c.read({kind:'photo',text:null,image:{mime:'image/jpeg',data:JPEG},lang:'nl',actor:A});
 assert.deepEqual(r,GOOD);
 const q=calls[0];assert.equal(q.model,'claude-haiku-5-5');assert.equal(q.output_config.format.type,'json_schema');assert.equal(q.output_config.effort,'low');
 assert.equal(q.messages[0].content.find(b=>b.type==='image').source.data,JPEG);
 assert.equal(JSON.stringify(q).includes(A),false); // no member id to Claude
 assert.deepEqual(usage,[[A,{input:1200,output:150},'claude-haiku-5-5']]);
 await c.read({kind:'text',text:'een appel',image:null,lang:'en',actor:A});
 assert.equal(calls[1].messages[0].content.some(b=>b.type==='image'),false);assert.match(JSON.stringify(calls[1].messages[0].content),/een appel/);
 const no=M.claude({client:{messages:{create:async()=>({stop_reason:'refusal',content:[],usage:{input_tokens:5,output_tokens:0}})}},model:'claude-haiku-5-5'});
 await assert.rejects(no.read({kind:'text',text:'x',image:null,lang:'nl'}));
});

// App Store 5.1.2 / AVG: eten uitlezen stuurt tekst of een foto naar Claude, dus alleen met de toestemming van Youri AI.
test('zonder Youri AI-toestemming: niets naar Claude, niets van het tegoed, status zegt het',async()=>{
 const t=make({consented:false});
 const st=await t.call(A,'meal_read_status');
 assert.equal(st.access,true);assert.equal(st.consent,false);
 const r=await t.call(A,'meal_read',{kind:'text',text:'twee boterhammen met kaas',lang:'nl'});
 assert.equal(r.ok,false);assert.equal(r.code,'consent_required');
 assert.equal(t.log.reads.length,0);assert.equal(t.log.spend.length,0);
});
test('met toestemming: status consent true en uitlezen werkt',async()=>{
 const t=make();
 assert.equal((await t.call(A,'meal_read_status')).consent,true);
 assert.equal((await t.call(A,'meal_read',{kind:'text',text:'appel',lang:'nl'})).ok,true);
});
test('standaard (geen consented meegegeven) is er geen toestemming',async()=>{
 const svc=M.create({mode:'sim',provider:{kind:'t',async read(){return GOOD;}},ownerActor:O,allowed:async()=>true,check:async()=>({ok:true}),spend:async()=>({ok:true})});
 assert.equal((await svc.handle(A,{operation:'meal_read',input:{kind:'text',text:'appel',lang:'nl'}})).code,'consent_required');
});
test('scherm: zonder toestemming een knop naar Youri AI en een eigen foutmelding',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'maaltijd.js'),'utf8');
 assert.match(src,/if\(!st\.consent\)/);assert.match(src,/e_consent_required:/);assert.match(src,/href\('ai'\)/);
});
test('echte ledenopslag: toestemming (een object met versie) telt, ingetrokken (null) niet',async()=>{
 const S=require('./store.cjs'),store=S.memory(),has=M.consentFrom(store);
 assert.equal(await has(A),false);
 let d=await store.load(A);await store.apply(A,d.revision,[{op:'ai_consent',consent:{version:'2026-12-23',at:Date.UTC(2026,11,24),photos:false}}]);
 assert.equal(await has(A),true);
 d=await store.load(A);await store.apply(A,d.revision,[{op:'ai_consent',consent:null}]);
 assert.equal(await has(A),false);
 assert.match(require('node:fs').readFileSync(require('node:path').join(__dirname,'../durable_local_front.cjs'),'utf8'),/consented:ML\.consentFrom\(member\.store\)/);
});
