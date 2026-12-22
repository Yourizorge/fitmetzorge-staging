'use strict';
// PT-assistent: the draft text for Youri (summary + message to his client). Fake client only: no real Claude.
const test=require('node:test'),assert=require('node:assert/strict');
const AT=require('./assistent_text.cjs');
const stats={kind:'week',from:'2026-12-14',to:'2026-12-20',logged:true,workouts:2,planned:3,prs:{count:0,top:[]},weight:null,food:{days:4,protein:null,proteinGoal:null},water:null,steps:null};
const checkin={energy:2,sleep:2,stress:4,hunger:3,training:3,adherence:3,note:'Drukke week op werk'};

test('real writer: one small request in Youri\'s tone, the answer split into summary (for Youri) and message (to the client)',async()=>{
 const seen=[];
 const client={beta:{messages:{create:async req=>{seen.push(req);return {stop_reason:'end_turn',usage:{input_tokens:800,cache_read_input_tokens:200,output_tokens:120},
  content:[{type:'text',text:'SAMENVATTING: Zware werkweek, energie 2/5. Twee van de drie trainingen gedaan.\nBERICHT: Hoi! Twee trainingen in zo\'n drukke week, top. Zullen we volgende week één training korter maken?'}]};}}}};
 const w=AT.create({client,model:'claude-x'});
 const out=await w.draft({kind:'checkin',lang:'en',stats,checkin,questions:[],chat:[],adjust:['Lichtere week: een derde minder sets.']});
 assert.equal(out.ok,true);
 assert.equal(out.summary,'Zware werkweek, energie 2/5. Twee van de drie trainingen gedaan.');
 assert.match(out.message,/^Hoi! Twee trainingen/);
 assert.deepEqual(out.usage,{input:1000,output:120});
 const req=seen[0],sys=req.system.map(s=>s.text).join('\n'),user=req.messages[0].content;
 assert.equal(req.model,'claude-x');assert.ok(req.max_tokens<=500);
 assert.match(sys,/Youri/);assert.match(sys,/je\/jij/);assert.match(sys,/English/); // message in the client's language
 assert.match(sys,/never say.*changed/i);
 assert.match(user,/Drukke week op werk/);assert.match(user,/Lichtere week/);
 assert.doesNotMatch(JSON.stringify(req),/Sanne|@/); // no name, no e-mail
});

test('real writer: a chat question goes with the recent chat; empty, refused or broken answers are not a draft',async()=>{
 let reply={stop_reason:'end_turn',usage:{input_tokens:10,output_tokens:5},content:[{type:'text',text:'SAMENVATTING: Vraagt naar rust.\nBERICHT: 60 tot 90 seconden is prima.'}]};
 const seen=[];const client={beta:{messages:{create:async req=>{seen.push(req);if(reply instanceof Error)throw reply;return reply;}}}};
 const w=AT.create({client,model:'m'});
 const ok=await w.draft({kind:'chat',lang:'nl',stats,checkin:null,questions:['Hoe lang rust tussen sets?'],chat:[{from:'youri',text:'Hoi!'},{from:'lid',text:'Hoe lang rust tussen sets?'}],adjust:[]});
 assert.equal(ok.ok,true);assert.match(seen[0].messages[0].content,/Hoe lang rust/);
 reply={stop_reason:'refusal',usage:{input_tokens:10,output_tokens:0},content:[]};
 assert.deepEqual(await w.draft({kind:'chat',lang:'nl',stats,checkin:null,questions:['x'],chat:[],adjust:[]}),{ok:false,reason:'claude_empty',usage:{input:10,output:0}});
 reply={stop_reason:'end_turn',usage:{input_tokens:10,output_tokens:3},content:[{type:'text',text:'zomaar wat tekst'}]};
 assert.equal((await w.draft({kind:'chat',lang:'nl',stats,checkin:null,questions:['x'],chat:[],adjust:[]})).ok,false);
 reply=Error('netwerk');
 assert.equal((await w.draft({kind:'chat',lang:'nl',stats,checkin:null,questions:['x'],chat:[],adjust:[]})).reason,'claude_unavailable');
 assert.throws(()=>AT.create({client:null,model:'m'}),/assistent_config/);
});

test('practice writer (sim): free, clearly marked, summary in Dutch, message in the client\'s language',async()=>{
 const s=AT.sim();
 const nl=await s.draft({kind:'checkin',lang:'nl',stats,checkin,questions:[],chat:[],adjust:[]});
 assert.equal(nl.ok,true);assert.deepEqual(nl.usage,{input:0,output:0});
 assert.match(nl.summary,/^\(Oefenmodus/);assert.match(nl.summary,/energie 2\/5/);assert.match(nl.summary,/2 van 3 trainingen/);
 assert.match(nl.message,/^\(Oefenmodus/);
 const de=await s.draft({kind:'chat',lang:'de',stats,checkin:null,questions:['Wie lange Pause?'],chat:[],adjust:[]});
 assert.match(de.message,/Übungsmodus/);assert.match(de.summary,/vraag/i);
 const en=await s.draft({kind:'week',lang:'en',stats,checkin:null,questions:[],chat:[],adjust:[]});
 assert.match(en.message,/Practice mode/);
 for(const x of [nl,de,en])assert.ok(x.message.length<=1000&&x.summary.length<=900);
});
