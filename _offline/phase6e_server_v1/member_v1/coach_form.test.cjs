'use strict';
// The question form in the Youri AI chat: what the member sees as their message and what goes to the server.
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('./coach.js');
test('training form: message lists the answers, payload has exactly the server fields',()=>{
 const a={pain:false,goal:'Spieropbouw',level:null,days:3,place:'Sportschool',minutes:45,likes:'squats',dislikes:''};
 const f=C.formOut(0,'training',a);
 assert.deepEqual(f.form,{kind:'training',answers:{pain:false,injury:null,goal:'Spieropbouw',level:null,days:3,place:'Sportschool',minutes:45,likes:'squats',dislikes:null}});
 assert.match(f.text,/trainingsschema/);assert.match(f.text,/Pijn of blessure: nee/);assert.match(f.text,/Niveau: weet ik niet/);assert.match(f.text,/Dagen per week: 3/);
 assert.ok(f.text.length<=2000);
});
test('nutrition form: allergies and dislikes as typed, body details only when given',()=>{
 const a={goal:'Afvallen',meals:4,allergies:' noten, kiwi ',likes:'kip',dislikes:'champignons',sex:'v',age:'31',height:''};
 const f=C.formOut(0,'nutrition',a);
 assert.deepEqual(f.form.answers,{goal:'Afvallen',meals:4,allergies:'noten, kiwi',likes:'kip',dislikes:'champignons',sex:'v',age:31,height:null,weight:null,target:null});
 assert.match(f.text,/Allergie of eet ik niet: noten, kiwi/);
});
test('training form is only ready once the pain question is answered (and with an injury: where, how bad, seen, consent)',()=>{
 assert.equal(C.formReady('training',{pain:null}),false);
 assert.equal(C.formReady('training',{pain:false}),true);
 const inj={area:'Schouder',severe:false,seen:true,advice:'',consent:false};
 assert.equal(C.formReady('training',{pain:true,injury:inj}),false);
 assert.equal(C.formReady('training',{pain:true,injury:{...inj,consent:true}}),true);
 assert.equal(C.formReady('training',{pain:true,injury:{...inj,area:null,consent:true}}),false);
 assert.equal(C.formReady('training',{pain:true,injury:{...inj,severe:true}}),false);
 assert.equal(C.formReady('nutrition',{}),false,'weight is required now');
});
// A tiny stand-in for the app's h(): elements as plain objects, so text and buttons can be checked.
const fakeC=()=>{const mems={},calls=[];
 const h=(tag,attrs,...kids)=>({tag,attrs:typeof attrs==='string'?{class:attrs}:attrs||{},kids:kids.flat().filter(x=>x!==null&&x!==undefined&&x!==false)});
 const text=n=>typeof n==='string'||typeof n==='number'?String(n):(n.kids||[]).map(text).join(' ');
 const buttons=n=>typeof n!=='object'?[]:[...(n.tag==='button'?[n]:[]),...n.kids.flatMap(buttons)];
 return {c:{h,lang:0,mem:k=>mems[k]||(mems[k]={}),icon:()=>'*',rerender:()=>{},go:x=>calls.push(x)},text,buttons,calls,mems};};
test('after using a schema the pop-up says where it is and goes there',()=>{
 const f=fakeC();const pop=C.donePopup(f.c,{kind:'nutrition',waiting:false});
 assert.match(f.text(pop),/bij Voeding/);
 const go=f.buttons(pop).find(b=>/Bekijk bij Voeding/.test(f.text(b)));go.attrs.on.click();
 assert.deepEqual(f.calls,['voeding']);
});
test('a PT client is told the schema waits for Youri',()=>{
 const f=fakeC();const pop=C.donePopup(f.c,{kind:'training',waiting:true});
 assert.match(f.text(pop),/Youri je schema eerst na/);assert.match(f.text(pop),/bij Training/);
});
test('the schema pop-up shows the whole schema and where it will go',()=>{
 const f=fakeC();
 const p={id:'p1',kind:'training',status:'open',data:{explanation:'Uitleg',plan:{name:'Thuis 3',days:[{day:'mon',exercises:[{slug:'push-ups',sets:3,reps:{min:8,max:12},rest:60,load:null}]}]}}};
 const t=f.text(C.schemaPopup(f.c,p));
 assert.match(t,/Thuis 3/);assert.match(t,/meteen bij Training/);assert.match(t,/Iets aanpassen/);assert.match(t,/Ja, gebruiken/);
});
test('training form with an injury: the message and payload carry it',()=>{
 const a={pain:true,injury:{area:'Schouder',severe:false,seen:true,advice:' geen druk boven het hoofd ',consent:true},goal:'Sterker worden',level:null,days:3,place:null,minutes:null,likes:'',dislikes:''};
 const f=C.formOut(0,'training',a);
 assert.deepEqual(f.form.answers.injury,{area:'Schouder',severe:false,seen:true,advice:'geen druk boven het hoofd',consent:true});
 assert.match(f.text,/Pijn of blessure: ja, Schouder/);assert.match(f.text,/fysio of huisarts: ja/);assert.match(f.text,/Advies: geen druk boven het hoofd/);
});
test('a schema built around an injury says to follow the GP or physio first and that FitMetZorge is not liable',()=>{
 const f=fakeC();
 const p={id:'p2',kind:'training',status:'open',data:{explanation:'Uitleg',injury:'Schouder',plan:{name:'Thuis 3',days:[{day:'mon',exercises:[{slug:'push-ups',sets:3,reps:{min:8,max:12},rest:60,load:null}]}]}}};
 const t=f.text(C.schemaPopup(f.c,p));
 assert.match(t,/altijd eerst het advies van je huisarts of fysio/);assert.match(t,/niet aansprakelijk/);
});
test('nutrition form asks the weight: required, decimal comma allowed, sent as kg (Youri 2026-12-22)',()=>{
 const a={goal:'Aankomen (bulk)',meals:5,allergies:'',likes:'',dislikes:'',sex:'m',age:'30',height:'182'};
 assert.equal(C.formReady('nutrition',{...a,weight:''}),false);
 assert.equal(C.formReady('nutrition',{...a,weight:'78,5'}),true);
 const f=C.formOut(0,'nutrition',{...a,weight:'78,5'});
 assert.equal(f.form.answers.weight,78.5);assert.match(f.text,/Gewicht: 78.5 kg/);
 assert.equal(C.formOut(0,'nutrition',{...a,weight:'7'}).form.answers.weight,null);
});
test('nutrition form: target weight (streefgewicht) goes along and shows in the message (Youri 2026-12-22)',()=>{
 const f=C.formOut(0,'nutrition',{goal:'Afvallen',meals:4,allergies:'',likes:'',dislikes:'',sex:'v',age:'31',height:'170',weight:'80',target:'72,5'});
 assert.equal(f.form.answers.target,72.5);
 assert.match(f.text,/Streefgewicht: 72.5 kg/);
});
test('the "Klinkt goed" button shows only right after advice on the form answers',()=>{
 const form=C.formOut(0,'training',{pain:false,goal:'Fit',level:null,days:3,place:null,minutes:null,likes:'',dislikes:''}).text;
 const chat=(...m)=>({chat:m.map(([from,text])=>({from,text})),proposals:[]});
 assert.equal(C.adviceWaiting(chat(['lid',form],['ai','Mijn advies... Klinkt dat goed?'])),true);
 assert.equal(C.adviceWaiting(chat(['lid','Hoe gaat het?'],['ai','Goed!'])),false);
 assert.equal(C.adviceWaiting({...chat(['lid',form],['ai','advies']),proposals:[{status:'open'}]}),false);
});
test('texts: the consent button and the "sounds good" button have their own words',()=>{
 assert.match(C.T.agree[0],/Akkoord/);assert.match(C.T.agreeAdvice[0],/Klinkt goed/);
});
test('evaluation form: the answers become one clear message (Youri 2026-12-22)',()=>{
 const m=C.evalOut(0,{feel:1,progress:0,wish:2,note:' knie doet beter mee '});
 assert.match(m,/^Mijn evaluatie van de afgelopen weken:/);
 assert.match(m,/Hoe gaat het: Goed/);assert.match(m,/Vooruitgang: Ja, duidelijk/);assert.match(m,/Minder tijd per training/);assert.match(m,/knie doet beter mee/);
 assert.equal(C.evalReady({feel:1,progress:0,wish:null}),false);assert.equal(C.evalReady({feel:1,progress:0,wish:0}),true);
});
test('"Klinkt goed" not after a reply that asks nothing (limit reached) or once a proposal came from that advice (review 2026-12-22)',()=>{
 const form=C.formOut(0,'training',{pain:false,goal:'Fit',level:null,days:3,place:null,minutes:null,likes:'',dislikes:''}).text;
 const co=(ai,proposals=[])=>({chat:[{from:'lid',text:form,at:10},{from:'ai',text:ai,at:11}],proposals});
 assert.equal(C.adviceWaiting(co('Je hebt deze maand al 3 schema\'s gemaakt.')),false);
 assert.equal(C.adviceWaiting(co('Mijn advies: 3 dagen. Klinkt dat goed?',[{status:'done',at:12}])),false);
 assert.equal(C.adviceWaiting(co('Mijn advies: 3 dagen. Klinkt dat goed?',[{status:'done',at:5}])),true);
});
test('with an active schema the chat suggests "Pas mijn schema aan"',()=>{
 assert.ok(!C.chipsFor({plans:{training:null,nutrition:null}},0).includes('Pas mijn schema aan'));
 assert.ok(C.chipsFor({plans:{training:{id:'x'},nutrition:null}},0).includes('Pas mijn schema aan'));
 assert.ok(C.chipsFor({plans:{training:null,nutrition:{id:'y'}}},1).includes('Adjust my plan')); // "plan" in English (testronde 3)
 assert.equal(C.chipsFor({plans:{training:{id:'x'}}},0)[0],'Maak een trainingsschema voor mij','the form chips stay first');
});

// PT-assistent (2026-12-22): an adjustment Youri accepted shows as his proposal, in nl/en/de.
test('a proposal from Youri (data.van youri) is labelled "Voorstel van Youri"',()=>{
 const C=require('./coach.js');
 assert.deepEqual(C.T.spFromYouri,['Voorstel van Youri','Proposal from Youri','Vorschlag von Youri']);
 assert.equal(C.fromLabel({data:{van:'youri'}},0),'Voorstel van Youri');assert.equal(C.fromLabel({data:{}},2),'Vorschlag von Youri AI');
});
test('browsertest 2026-12-22: the pop-up only says "your previous schema stays" when there is one',()=>{
 const C2=require('./coach.js');
 for(const L of [0,1,2])for(const w of ['training','nutrition']){
  assert.doesNotMatch(C2.whereText(L,w,false),/vorige|previous|vorheriger/);assert.match(C2.whereText(L,w,true),/vorige|previous|vorheriger/);}
});
// ---- Browsertest nepklanten 2026-12-22 ----
test('nepklanten: the "schema ready" pop-up is shown once: leaving the chat forgets it',()=>{
 const C=require('./coach.js'),ls={};
 const prev={add:globalThis.addEventListener,rm:globalThis.removeEventListener};
 globalThis.addEventListener=(e,f)=>{ls[e]=f;};globalThis.removeEventListener=e=>{delete ls[e];};
 try{
  const mem={done:{kind:'training',waiting:false},popup:'p1'};
  C.onceShown(mem);C.onceShown(mem);assert.equal(typeof ls.hashchange,'function');
  ls.hashchange();assert.equal(mem.done,null);assert.equal(mem.popup,null);assert.equal(ls.hashchange,undefined);
 }finally{globalThis.addEventListener=prev.add;globalThis.removeEventListener=prev.rm;}
});
test('nepklanten: no second, separate schema form: without intake the intake comes first; with a schema the member is asked to replace it',()=>{
 const C=require('./coach.js'),calls=[];let answer=true;
 const prevIn=globalThis.FMZMemberIntake,prevC=globalThis.confirm;
 globalThis.FMZMemberIntake={forAi:()=>true,done:c=>!!c.d.member.intake,isPt:()=>false,restart:()=>calls.push('intake')};
 globalThis.confirm=q=>{calls.push(q);return answer;};
 try{
  const mem={},c={lang:0,d:{member:{intake:null},coach:{plans:{training:null,nutrition:null}}},rerender(){}};
  C.openForm(c,mem,'training');assert.deepEqual(calls,['intake']);assert.equal(mem.form,undefined);
  c.d.member.intake={goal:'fitter'};c.d.coach.plans.training={id:'x'};calls.length=0;answer=false;
  C.openForm(c,mem,'training');assert.match(calls[0],/vervangt het/);assert.equal(mem.form,undefined,'no: nothing opens');
  answer=true;C.openForm(c,mem,'training');assert.deepEqual(mem.form,{kind:'training'});
 }finally{globalThis.FMZMemberIntake=prevIn;globalThis.confirm=prevC;}
});
test('nepklanten: the chat counter says what the server takes (question 1, new schema 5) next to the schema maximum',()=>{
 const C=require('./coach.js');
 assert.match(C.T.credit[0],/vraag 1, nieuw schema 5/);assert.match(C.T.left[0],/van 3 training/);
 assert.match(C.T.replaceAsk.nutrition[2],/ersetzt/);
});
