'use strict';
// Weekupdate van Youri AI: the short personal text (Claude, or the free practice text). No network, no key.
const test=require('node:test'),assert=require('node:assert/strict');
const W=require('./weekupdate_text.cjs');
const STATS={kind:'week',from:'2026-12-14',to:'2026-12-20',logged:true,workouts:3,planned:4,prs:{count:1,top:[{exercise:'barbell-squat',load:80,reps:5,prev:{load:77.5,reps:5}}]},
 weight:{now:82.4,delta:-0.6,target:78,toGo:4.4},food:{days:4,protein:95,proteinGoal:140},water:{days:5,avg:1800,goal:2000},steps:null};
const fake=replies=>{const calls=[];return {calls,beta:{messages:{create:async req=>{calls.push(structuredClone(req));const r=replies.shift();if(r instanceof Error)throw r;return r;}}}};};
const reply=t=>({stop_reason:'end_turn',content:[{type:'text',text:t}],usage:{input_tokens:700,output_tokens:90,cache_read_input_tokens:300}});

test('one small Claude request with its own short prompt, the numbers as JSON and no tools',async()=>{
 const client=fake([reply('Sterk dat je squat naar 80 kg ging! Volgende week: plan je 4e training in.')]);
 const r=await W.create({client,model:'claude-sonnet-5-5'}).weekText({stats:STATS,kind:'week',lang:'nl'});
 assert.deepEqual(r,{ok:true,text:'Sterk dat je squat naar 80 kg ging! Volgende week: plan je 4e training in.',usage:{input:1000,output:90}});
 const q=client.calls[0];
 assert.equal(q.model,'claude-sonnet-5-5');assert.ok(q.max_tokens<=400);assert.equal(q.tools,undefined);
 assert.deepEqual(q.betas,['server-side-fallback-2026-07-01']);assert.equal(q.fallbacks,'default');
 assert.equal(q.system[0].cache_control.type,'ephemeral');
 const sys=q.system.map(s=>s.text).join('\n');
 assert.match(sys,/compliment/i);assert.match(sys,/at most 4 sentences/i);assert.match(sys,/no medical advice/i);assert.match(sys,/Answer in Dutch/);
 assert.equal(q.messages.length,1);assert.equal(q.messages[0].role,'user');assert.match(q.messages[0].content,/"proteinGoal":140/);
});
test('the month review asks for the 4-week trend and points to the open evaluation instead of asking again',async()=>{
 const client=fake([reply('Vier weken op rij getraind.')]);
 await W.create({client,model:'m'}).weekText({stats:{...STATS,kind:'month',weeks:[2,3,3,4]},kind:'month',lang:'de',evaluation:true});
 const sys=client.calls[0].system.map(s=>s.text).join('\n');
 assert.match(sys,/4 weeks/);assert.match(sys,/evaluation/i);assert.match(sys,/Answer in German/);
});
test('no text, an error or a refusal gives no update text (numbers only), never a crash',async()=>{
 const w=W.create({client:fake([reply('  '),Error('overloaded'),{stop_reason:'refusal',content:[],usage:{input_tokens:5,output_tokens:0}}]),model:'m'});
 assert.equal((await w.weekText({stats:STATS,kind:'week',lang:'nl'})).ok,false);
 assert.equal((await w.weekText({stats:STATS,kind:'week',lang:'nl'})).ok,false);
 const r=await w.weekText({stats:STATS,kind:'week',lang:'nl'});assert.equal(r.ok,false);assert.deepEqual(r.usage,{input:5,output:0});
 assert.throws(()=>W.create({client:null,model:'m'}),/weekupdate_config/);
});
test('practice mode (FMZ_PROEF_AI=sim): a free, clearly marked text built from the numbers, in nl/en/de',async()=>{
 const s=W.sim();
 const nl=await s.weekText({stats:STATS,kind:'week',lang:'nl'});
 assert.equal(nl.ok,true);assert.deepEqual(nl.usage,{input:0,output:0});
 assert.match(nl.text,/^\(Oefenmodus/);assert.match(nl.text,/80 kg/);assert.match(nl.text,/95 g/);
 assert.match((await s.weekText({stats:STATS,kind:'week',lang:'en'})).text,/^\(Practice mode/);
 assert.match((await s.weekText({stats:STATS,kind:'month',lang:'de'})).text,/^\(Übungsmodus/);
 const empty=await s.weekText({stats:{...STATS,workouts:0,planned:null,prs:{count:0,top:[]},food:{days:0,protein:null,proteinGoal:null}},kind:'week',lang:'nl'});
 assert.equal(empty.ok,true);assert.ok(empty.text.split(/[.!?]\s/).length<=5);
});
const CI={energy:2,sleep:2,stress:4,hunger:4,training:3,adherence:3,weight:82.1,waist:null,note:'Drukke week.'};
test('with the check-in answers: the fixed coach format (went well, point of attention, proposal never as done, one focus)',async()=>{
 const client=fake([reply('Wat ging goed: x\nAandachtspunt: y\nVoorstel: z\nFocus volgende week: w')]);
 await W.create({client,model:'m'}).weekText({stats:STATS,kind:'week',lang:'nl',checkin:CI});
 const q=client.calls[0],sys=q.system.map(s=>s.text).join('\n');
 for(const l of ['Wat ging goed:','Aandachtspunt:','Voorstel:','Focus volgende week:'])assert.ok(sys.includes(l),l);
 assert.match(sys,/never say .*changed/i);assert.match(sys,/stress.*5 = high/i);
 assert.match(q.messages[0].content,/"note":"Drukke week."/);assert.match(q.messages[0].content,/"energy":2/);
 const sim=await W.sim().weekText({stats:STATS,kind:'week',lang:'en',checkin:CI});
 assert.deepEqual(sim.text.split('\n').map(x=>x.split(':')[0]),['(Practice mode, not real Claude) What went well','Point of attention','Proposal','Focus next week']);
});
