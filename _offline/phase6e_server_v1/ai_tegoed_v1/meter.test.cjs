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
test('mode from the environment: only sim switches it on',()=>{
 assert.equal(M.modeFrom({FMZ_AI_PROVIDER:'sim'}),'sim');assert.equal(M.modeFrom({}),'off');assert.equal(M.modeFrom({FMZ_AI_PROVIDER:'claude'}),'off');
});
