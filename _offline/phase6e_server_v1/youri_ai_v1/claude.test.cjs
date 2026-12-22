'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('./claude.cjs');

const result={status:'proposal',summary:'Voorstel van Youri AI: een lichtere versie van Training maandag. Minder sets, 1 herhaling extra in reserve.',
 exercises:[{id:'a',changed:true,explanation:'Sets 2 → 1; stop elke set met 1 herhaling meer in reserve.'},{id:'b',changed:false,explanation:''}],
 dropped:[{id:'c',label:'Plank',explanation:'Valt weg omdat de tijd op is.'}]};
const reply=obj=>({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(obj)}]});
const fake=(answer,seen=[])=>({beta:{messages:{create:async req=>{seen.push(req);return typeof answer==='function'?answer(req):answer;}}}});

test('rewords summary and explanations; numbers, ids and plan stay', async()=>{
 const seen=[];
 const p=C.create({client:fake(reply({summary:'Rustiger vandaag: 1 herhaling extra in reserve en minder sets.',explanations:['Sets 2 → 1, en hou 1 herhaling over.','Plank laten we vandaag zitten.']}),seen),model:'m'});
 const r=await p.reword(result,'nl');
 assert.equal(r.ok,true);
 assert.equal(r.result.summary,'Rustiger vandaag: 1 herhaling extra in reserve en minder sets.');
 assert.equal(r.result.exercises[0].explanation,'Sets 2 → 1, en hou 1 herhaling over.');
 assert.equal(r.result.exercises[1].explanation,'');
 assert.equal(r.result.dropped[0].explanation,'Plank laten we vandaag zitten.');
 assert.equal(r.result.exercises[0].id,'a');
 assert.equal(result.summary.startsWith('Voorstel'),true,'input not mutated');
 const req=seen[0];
 assert.equal(req.model,'m');
 assert.deepEqual(req.betas,['server-side-fallback-2026-07-01']);
 assert.equal(req.fallbacks,'default');
 assert.equal(req.output_config.format.type,'json_schema');
 assert.equal(req.tools,undefined,'no tools');
});

test('an invented number falls back to the rules text', async()=>{
 const p=C.create({client:fake(reply({summary:'Doe vandaag 3 sets van 12.',explanations:['Sets 2 → 1.','Plank weg.']})),model:'m'});
 const r=await p.reword(result,'nl');
 assert.deepEqual({ok:r.ok,reason:r.reason},{ok:false,reason:'claude_changed_numbers'});
});

test('wrong count, refusal, bad JSON, too long and network errors all fall back', async()=>{
 for(const [answer,reason] of [
  [reply({summary:'Ok.',explanations:['een']}),'claude_bad_shape'],
  [{stop_reason:'refusal',content:[]},'claude_refusal'],
  [{stop_reason:'max_tokens',content:[{type:'text',text:'{"sum'}]},'claude_incomplete'],
  [{stop_reason:'end_turn',content:[{type:'text',text:'geen json'}]},'claude_bad_json'],
  [reply({summary:'x'.repeat(700),explanations:['a','b']}),'claude_bad_shape'],
  [()=>{throw new Error('net');},'claude_unavailable'],
 ]){
  const r=await C.create({client:fake(answer),model:'m'}).reword(result,'nl');
  assert.deepEqual({ok:r.ok,reason:r.reason},{ok:false,reason},reason);
 }
});

test('nothing to reword makes no call', async()=>{
 const seen=[];
 const r=await C.create({client:fake(reply({}),seen),model:'m'}).reword({status:'not_needed',summary:'Niet nodig.',exercises:[]},'nl');
 assert.deepEqual(r,{ok:false,reason:'nothing_to_reword'});
 assert.equal(seen.length,0);
});

test('key file: reads ANTHROPIC_API_KEY, never returns other lines', ()=>{
 assert.equal(C.keyFrom('# x\nANTHROPIC_API_KEY=sk-ant-test\nOTHER=1\n'),'sk-ant-test');
 assert.equal(C.keyFrom('ANTHROPIC_API_KEY=\n'),null);
 assert.equal(C.keyFrom(''),null);
});
test('reword geeft het tokengebruik terug (ook bij een afgekeurd antwoord: de tokens kosten toch geld)', async()=>{
 const usage={input_tokens:800,output_tokens:150,cache_read_input_tokens:200,cache_creation_input_tokens:0};
 const ok=await C.create({client:fake({...reply({summary:'Rustiger vandaag: 1 herhaling extra in reserve en minder sets.',explanations:['Sets 2 → 1.','Plank weg.']}),usage}),model:'m'}).reword(result,'nl');
 assert.deepEqual(ok.usage,{input:800,output:150,cacheRead:200,cacheWrite:0});
 const bad=await C.create({client:fake({stop_reason:'end_turn',content:[{type:'text',text:'geen json'}],usage}),model:'m'}).reword(result,'nl');
 assert.equal(bad.ok,false);assert.deepEqual(bad.usage,{input:800,output:150,cacheRead:200,cacheWrite:0});
});
