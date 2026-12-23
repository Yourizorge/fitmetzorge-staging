'use strict';
// R7 (juridische check 2026-12-23, punt 7): in the intake the health questions come after their own consent box (default off).
// Without the tick the questions may be skipped; nothing about health is saved or sent (also not in the text for Youri AI or
// Youri). The AI consent text names the health answers. Existing members get the question on opening; withdrawing in Profiel.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const IN=require('./intake.js'),Coach=require('./coach.js');
globalThis.FMZMemberCoach=Coach;
const H={bp:true,heart:false,diabetes:false,meds:true,pregnant:false};
const A=(o={})=>({goal:'fitter',level:'beginner',days:2,weekdays:['mon','thu'],minutes:45,place:'sportschool',food:'alles',meals:3,allergies:'',sex:'v',age:'40',height:'170',weight:'70',target:'',
 pain:false,injury:{area:'',severe:null,seen:null,advice:'',consent:false},health:{...H},postpartum:{state:null,weeks:'',diastase:null,pelvic:null},wish:'',aiConsent:true,...o});
function ctx(member={},extra={}){
 const calls=[],m={};
 const c={lang:0,isOwner:false,d:{member:{intake:null,client:false,healthConsent:false,...member},billing:{tier:'ai'},coach:{consent:true}},mem:()=>m,rerender(){},toast(){},go(){},load:async()=>{},
  req:async(op,body)=>{calls.push([op,body]);if(op==='member_intake_save'||op==='member_health_consent')return {ok:true,client:false,intake:{},body:[],today:'2026-12-23',healthConsent:op==='member_health_consent'?body.consent:c.d.member.healthConsent};
   return {ok:true,consent:true};},...extra};
 return {c,m,calls};
}

test('the box is off by default; without it the health step may be skipped (Volgende works)',()=>{
 const {c,m}=ctx();const st=IN.state(c);
 assert.equal(st.a.healthOk,false);
 assert.equal(IN.READY.health({...A({healthOk:false}),health:{bp:null,heart:null,diabetes:null,meds:null,pregnant:null}}),true);
 assert.equal(IN.READY.health({...A({healthOk:true}),health:{bp:null,heart:null,diabetes:null,meds:null,pregnant:null}}),false,'with the tick: all questions');
 const {c:c2}=ctx({healthConsent:true});assert.equal(IN.state(c2).a.healthOk,true,'given before: the box stays on');
 void m;
});

test('save without the tick: no health and no after-birth details are sent; nothing about health in the text for Youri AI',async()=>{
 const {c,m,calls}=ctx();m.a=A({healthOk:false,health:{...H,pregnant:true},postpartum:{state:'bevallen',weeks:'8',diastase:true,pelvic:null}});m.step='summary';
 await IN.save(c,{ai:true});
 const body=calls.find(([op])=>op==='member_intake_save')[1];
 assert.equal(Object.hasOwn(body,'health'),false);assert.equal(Object.hasOwn(body,'postpartum'),false);
 assert.equal(calls.some(([op])=>op==='member_health_consent'),false,'never asked, nothing to withdraw');
 const sends=calls.filter(([op])=>op==='coach_send').map(([,b])=>b.text).join('\n');
 assert.doesNotMatch(sends,/bloeddruk|bevallen|diastase/i);
 // Review r7: no health line at all in the intake message without the consent (Claude gets 'not shared' in the summary).
 assert.doesNotMatch(sends,/Gezondheid/);assert.match(sends,/Doel/);
});

test('save with the tick: first the consent, then the answers',async()=>{
 const {c,m,calls}=ctx();m.a=A({healthOk:true});m.step='summary';
 await IN.save(c,{ai:false});
 const ops=calls.map(([op])=>op);
 assert.ok(ops.indexOf('member_health_consent')>=0&&ops.indexOf('member_health_consent')<ops.indexOf('member_intake_save'),ops.join());
 assert.deepEqual(calls.find(([op])=>op==='member_health_consent')[1],{consent:true});
 assert.deepEqual(calls.find(([op])=>op==='member_intake_save')[1].health,H);
});

test('untick in "Mijn plan aanpassen" after an earlier yes: the consent is withdrawn (answers wiped)',async()=>{
 const {c,m,calls}=ctx({healthConsent:true});m.a=A({healthOk:false});m.step='summary';
 await IN.save(c,{ai:false});
 assert.deepEqual(calls.find(([op])=>op==='member_health_consent')[1],{consent:false});
});

test('PT client without the tick: the message to Youri says "niet gedeeld", not "no to all"',()=>{
 const nl=IN.ptMessage(A({healthOk:false}),0);
 assert.match(nl,/Gezondheid: niet gedeeld/);assert.doesNotMatch(nl,/hoge bloeddruk|geen van de gezondheidsvragen/);
 assert.match(IN.ptMessage(A({healthOk:true}),0),/hoge bloeddruk/);
});

test('texts nl/en/de: why (safe plan; with Youri AI to Claude/Anthropic), the box, skipping and withdrawing',()=>{
 for(const L of [0,1,2]){
  assert.match(IN.T.hcWhy[L],/Claude/);assert.match(IN.T.hcWhy[L],/Anthropic/);
  assert.ok(IN.T.hcCheck[L].length>20);assert.ok(IN.T.hcSkip[L].length>20);
  assert.ok(IN.T.askTitle[L]&&IN.T.askYes[L]&&IN.T.askNo[L]&&IN.T.offQ[L]&&IN.T.offYes[L]&&IN.T.row[L]);
 }
 assert.match(IN.T.hcWhy[0],/veilig/);assert.match(IN.T.hcSkip[0],/voorzichtig/);assert.match(IN.T.offQ[0],/gewist/);
});

test('the Youri AI consent text names the health answers (nl/en/de), also for PT clients',()=>{
 for(const [L,re] of [[0,/gezondheidsantwoorden/],[1,/health answers/],[2,/Gesundheitsangaben/]]){
  assert.match(Coach.T.consentText[L],re);assert.match(Coach.T.ptConsentText[L],re);
 }
});

test('on opening: the question only when the server says askHealth, never for the owner or in the intake',()=>{
 const {h}=require('./kit.js');void h;
 assert.equal(IN.askNow({d:{member:{askHealth:true}},isOwner:false,route:{screen:'vandaag'}}),true);
 assert.equal(IN.askNow({d:{member:{askHealth:true}},isOwner:true,route:{screen:'vandaag'}}),false);
 assert.equal(IN.askNow({d:{member:{askHealth:true}},isOwner:false,route:{screen:'start'}}),false);
 assert.equal(IN.askNow({d:{member:{askHealth:false}},isOwner:false,route:{screen:'vandaag'}}),false);
});

test('answering the question on opening: yes sends consent true, no sends false (and wipes)',async()=>{
 for(const yes of [true,false]){
  const {c,calls}=ctx({askHealth:true});
  await IN.answer(c,yes);
  assert.deepEqual(calls.at(-1),['member_health_consent',{consent:yes}]);
 }
});

test('ui.js shows the layer; Profiel has the switch for the health consent',()=>{
 const ui=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8'),sc=fs.readFileSync(path.join(__dirname,'screens.js'),'utf8');
 assert.match(ui,/FMZMemberIntake\?\.healthLayer/);
 assert.match(sc,/healthRow/);
});
