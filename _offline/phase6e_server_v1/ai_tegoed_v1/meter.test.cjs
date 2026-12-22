'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('./meter.cjs');
const fake=({check={ok:true,cost:1},spend={ok:true,cost:1,left:9,notice:false}}={})=>{const log=[];
 return {log,check:async(a,op)=>{log.push(['check',op]);return check;},spend:async(a,op)=>{log.push(['spend',op]);return spend;},notify:async a=>{log.push(['notify',a]);}};};
test('off: nothing is checked or spent',async()=>{
 const f=fake(),m=M.create({mode:'off',...f});
 assert.deepEqual(await m.run('a','youri_day_propose',async o=>({ok:true,o})),{ok:true,o:{ai:false}});assert.deepEqual(f.log,[]);
});
test('sim: free operations pass untouched',async()=>{
 const f=fake(),m=M.create({mode:'sim',...f});
 assert.deepEqual(await m.run('a','youri_day_read',async()=>({ok:true})),{ok:true});assert.deepEqual(f.log,[]);
});
test('sim: credit taken only after a successful result, with what is left',async()=>{
 const f=fake(),m=M.create({mode:'sim',...f});
 assert.deepEqual(await m.run('a','youri_day_propose',async o=>({ok:true,allowed:o.ai})),{ok:true,allowed:true,ai:{provider:'claude_sim',cost:1,left:9}});
 assert.deepEqual(f.log,[['check','youri_day_propose'],['spend','youri_day_propose']]);
 const g=fake(),n=M.create({mode:'sim',...g});
 assert.deepEqual(await n.run('a','youri_day_propose',async()=>({ok:false,code:'x'})),{ok:false,code:'x'});assert.deepEqual(g.log,[['check','youri_day_propose']]);
});
test('sim: empty credit pauses only the AI part; the rule-based answer still comes',async()=>{
 const f=fake({check:{ok:false,code:'ai_credit_empty'}}),m=M.create({mode:'sim',...f});
 assert.deepEqual(await m.run('a','youri_day_propose',async o=>({ok:true,allowed:o.ai})),{ok:true,allowed:false,ai:{paused:true,code:'ai_credit_empty'}});
 assert.ok(!f.log.some(x=>x[0]==='spend'));
});
test('sim: the 80% warning is sent once the spend says so; a lost race pauses',async()=>{
 const f=fake({spend:{ok:true,cost:1,left:5,notice:true}}),m=M.create({mode:'sim',...f});
 await m.run('a','youri_day_propose',async()=>({ok:true}));assert.deepEqual(f.log.at(-1),['notify','a']);
 const g=fake({spend:{ok:false,code:'ai_credit_empty'}}),n=M.create({mode:'sim',...g});
 assert.deepEqual((await n.run('a','youri_day_propose',async()=>({ok:true}))).ai,{paused:true,code:'ai_credit_empty'});
});
test('mode from the environment: sim or claude switches it on, anything else is off',()=>{
 assert.equal(M.modeFrom({FMZ_AI_PROVIDER:'sim'}),'sim');assert.equal(M.modeFrom({}),'off');assert.equal(M.modeFrom({FMZ_AI_PROVIDER:'gpt'}),'off');
});
test('claude: mode from env; credit used only when Claude really reworded',async()=>{
 assert.equal(M.modeFrom({FMZ_AI_PROVIDER:'claude'}),'claude');
 assert.equal(M.modeFrom({FMZ_AI_PROVIDER:'openai'}),'off');
 const f=fake(),m=M.create({mode:'claude',...f,enrich:async(op,r,body)=>({used:true,result:{...r,text:'claude',lang:body.lang}})});
 assert.deepEqual(await m.run('a','youri_day_propose',async()=>({ok:true,text:'rules'}),{lang:'nl'}),{ok:true,text:'claude',lang:'nl',ai:{provider:'claude',cost:1,left:9}});
 assert.deepEqual(f.log,[['check','youri_day_propose'],['spend','youri_day_propose']]);
 const g=fake(),n=M.create({mode:'claude',...g,enrich:async()=>({used:false})});
 assert.deepEqual(await n.run('a','youri_day_propose',async()=>({ok:true,text:'rules'})),{ok:true,text:'rules',ai:{provider:'rules'}});
 assert.deepEqual(g.log,[['check','youri_day_propose']]);
 const h=fake(),o=M.create({mode:'claude',...h,enrich:async()=>{throw Error('x');}});
 assert.deepEqual((await o.run('a','youri_day_propose',async()=>({ok:true}))).ai,{provider:'rules'});
 const e=fake({check:{ok:false,code:'ai_credit_empty'}});let called=false;
 const p=M.create({mode:'claude',...e,enrich:async()=>{called=true;return {used:true,result:{}};}});
 assert.deepEqual((await p.run('a','youri_day_propose',async()=>({ok:true}))).ai,{paused:true,code:'ai_credit_empty'});assert.equal(called,false);
});
test('claude: enrich krijgt ook het lid mee (zodat de echte kosten van het herformuleren op zijn teller komen)',async()=>{
 const f=fake();let seen=null;
 const m=M.create({mode:'claude',...f,enrich:async(op,r,body,actor)=>{seen=actor;return {used:true,result:r};}});
 await m.run('lid-7','youri_day_propose',async()=>({ok:true}),{});
 assert.equal(seen,'lid-7');
});
