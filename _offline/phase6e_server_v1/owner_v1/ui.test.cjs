'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const U=require('./ui.js');
const M='16000000-0000-4000-8000-000000000003';

test('route from hash',()=>{
 assert.deepEqual(U.route('#eigenaar/dashboard'),{page:'dashboard',member:null,tab:null});
 assert.deepEqual(U.route('#eigenaar/pt'),{page:'pt',member:null,tab:null});
 assert.deepEqual(U.route('#eigenaar/pt/'+M+'/notities'),{page:'pt',member:M,tab:'notities'});
 assert.deepEqual(U.route('#eigenaar/pt/'+M),{page:'pt',member:M,tab:'overzicht'});
 assert.deepEqual(U.route('#eigenaar/pt/'+M+'/hack'),{page:'pt',member:M,tab:'overzicht'});
 assert.deepEqual(U.route('#eigenaar/leden'),{page:'leden',member:null,tab:null});
 assert.equal(U.route('#iets'),null);assert.equal(U.route(''),null);
 assert.deepEqual(U.route('#eigenaar/onbekend'),{page:'dashboard',member:null,tab:null});
});
test('task and attention links',()=>{
 assert.equal(U.taskHref({target:{page:'abonnementen'}}),'#eigenaar/abonnementen');
 assert.equal(U.taskHref({target:{page:'pt',member:M}}),'#eigenaar/pt/'+M+'/overzicht');
 assert.equal(U.taskHref({target:{page:'geld'}}),'#eigenaar/geld');
});
test('euro and texts',()=>{
 assert.equal(U.euro(124050),'€ 1.240,50');assert.equal(U.euro(0),'€ 0,00');assert.equal(U.euro(-500),'−€ 5,00');
 assert.equal(U.dayText('2026-12-17'),'17 dec 2026');assert.equal(U.dayText(null),'—');
 assert.equal(U.weeksText(1),'1 week');assert.equal(U.weeksText(3),'3 weken');
 assert.equal(U.eventText('consent_on'),'Gaf toestemming om gegevens te delen');
 assert.equal(U.eventText('pt_start'),'Personal Coaching gestart');
 assert.equal(U.headline({tasks:5,attention:2}),'5 dingen te doen, 2 klanten vragen aandacht.');
 assert.equal(U.headline({tasks:1,attention:0}),'1 ding te doen, niemand vraagt extra aandacht.');
 assert.equal(U.headline({tasks:0,attention:1}),'Niets te doen, 1 klant vraagt aandacht.');
});
test('menu has the owner items in order',()=>{
 assert.deepEqual(U.MENU.map(m=>m.label),['Dashboard','Youri AI','Berichten','Agenda','PT-klanten','Leden deze week','App-leden','Geld','Cijfers','Instroom','Abonnementen','Groei','Instellingen']);
});
test('tracker texts',()=>{
 assert.equal(U.hoursText(450),'7,5 uur');assert.equal(U.hoursText(480),'8 uur');
 assert.equal(U.average([{minutes:420},{minutes:480}],'minutes'),450);assert.equal(U.average([],'minutes'),null);
 assert.equal(U.recoveryText('low'),'Matig');assert.equal(U.recoveryText('okay'),'Goed');assert.equal(U.recoveryText(null),null);
});
test('9B every work tab has a renderer',()=>{
 const W=require('./work.js'),w=W.create({doc:{},call:async()=>({}),errText:String,longDay:String,member:'x',name:'x',rerender(){},go(){}});
 for(const t of U.TABS.filter(t=>['schema','youri','fotos'].includes(t.id)))assert.equal(typeof w[t.id],'function',t.id);
 assert.deepEqual(W.totals({meals:[{items:[{kcal:200,protein:10},{kcal:null,protein:5}]}]}),{kcal:200,protein:15});
 assert.equal(W.num(''),null);assert.equal(W.num('12,4'),12);
});
test('9B review: builder reports unsaved changes until saved',async()=>{
 const W=require('./work.js');const ev={};
 const node=()=>{const n={children:[],style:{},dataset:{},classList:{add(){},remove(){}},setAttribute(){},append(...c){n.children.push(...c);},replaceChildren(){n.children=[];},
  addEventListener(t,f){(n.on||(n.on={}))[t]=f;},focus(){},closest(){return null;}};return n;};
 const doc={createElement:node,getElementById:()=>null,body:node()};let saved=0;
 const w=W.create({doc,call:async op=>{if(op==='coach_plan_save')saved++;return {draft:null,published:null};},errText:String,longDay:String,member:'x',name:'x',rerender(){},go(){}});
 const panel=node();await w.schema(panel);
 assert.equal(w.dirty(),false);
 // Testronde 3: unsaved = the plan differs from the saved one (an input event without a change is not); the full
 // add-day / remove-day check is in owner_v1/r3_eigenaar.test.cjs.
 const all=n=>[n,...(n.children||[]).flatMap(all)];
 const kcal=all(panel).find(c=>c.type==='number'&&c.on&&c.on.input);assert.ok(kcal,'kcal field listens for input');
 kcal.on.input({target:kcal});assert.equal(w.dirty(),false);
 kcal.value='2100';kcal.on.input({target:kcal});assert.equal(w.dirty(),true);
 assert.equal(W.T.leave.length>10,true);
});
test('9C agenda helpers: week start, texts, lanes, hours, overlap',()=>{
 const A=require('./agenda.js');
 assert.equal(A.weekStart('2026-12-17'),'2026-12-14');assert.equal(A.weekStart('2026-12-14'),'2026-12-14');assert.equal(A.weekStart('2026-12-20'),'2026-12-14');
 assert.equal(A.addDays('2026-12-30',3),'2027-01-02');
 assert.equal(A.dayLong('2026-12-22'),'dinsdag 22 december');assert.equal(A.dayShort('2026-12-22'),'di 22 dec');
 assert.equal(A.rangeText('2026-12-14','2026-12-20'),'14 – 20 december 2026');
 assert.equal(A.rangeText('2026-12-28','2027-01-03'),'28 december 2026 – 3 januari 2027');
 const r=(id,time,duration)=>({id,time,duration,date:'2026-12-22',status:'planned'});
 const l=A.lanes([r('a','10:00',60),r('b','10:30',30),r('c','10:00',15),r('e','11:00',30),r('d','14:00',60)]);
 assert.deepEqual(['a','b','c','e','d'].map(k=>l.get(k)),[{lane:0,of:2},{lane:1,of:2},{lane:1,of:2},{lane:0,of:1},{lane:0,of:1}],'11:00 starts after 11:00 ends: no overlap');
 assert.deepEqual(A.hours([r('a','06:30',60),r('b','21:00',90)]),{lo:360,hi:1380});assert.deepEqual(A.hours([]),{lo:420,hi:1260});
 assert.deepEqual(A.clash({date:'2026-12-22',time:'10:45',duration:30},[r('a','10:00',60),r('b','11:15',30),{...r('c','10:30',30),status:'cancelled'}],null).map(x=>x.id),['a']);
 assert.deepEqual(A.clash({date:'2026-12-22',time:'10:45',duration:30},[r('a','10:00',60)],'a'),[]);
 assert.equal(A.T.minutes(90),'1 uur 30 min');assert.equal(A.T.minutes(45),'45 min');assert.equal(A.T.minutes(60),'1 uur');
});
test('9C agenda in menu, dossier tab and next-appointment text',()=>{
 assert.deepEqual(U.MENU.map(m=>m.id).slice(0,5),['dashboard','inbox','berichten','agenda','pt']);
 assert.ok(U.TABS.some(t=>t.id==='agenda'));assert.deepEqual(U.route('#eigenaar/agenda'),{page:'agenda',member:null,tab:null});
 assert.equal(U.nextText({date:'2026-12-22',time:'10:00'}),'di 22 dec, 10:00');
});
test('9C redesign: free time between appointments (07:00-21:00, at least 30 min; cancelled ones do not block)',()=>{
 const A=require('./agenda.js');
 const r=(time,duration,status='planned')=>({time,duration,status});
 assert.deepEqual(A.gaps([r('09:00',60),r('10:15',30),r('12:00',60),r('14:00',60,'cancelled')]),[['07:00','09:00'],['10:45','12:00'],['13:00','21:00']]);
 assert.deepEqual(A.gaps([]),[['07:00','21:00']]);
 assert.deepEqual(A.gaps([r('06:00',120),r('20:45',60)]),[['08:00','20:45']]);
 assert.deepEqual(A.gaps([r('09:00',60)],{from:'15:10'}),[['15:10','21:00']],'today: only from now on');
});
test('fase 10: Youri AI-inbox route and helpers',()=>{
 assert.deepEqual(U.route('#eigenaar/inbox'),{page:'inbox',member:null,tab:null});
 const I=require('./inbox.js');
 const it=(type,extra={})=>({name:'piet@example.invalid',proposal:{type,label:'x',...extra}});
 assert.equal(I.approveLabel(it('message')),'Versturen naar Piet');
 assert.equal(I.approveLabel(it('plan')),'Zet als concept');
 assert.equal(I.approveLabel(it('open',{label:'Foto’s bekijken'})),'Foto’s bekijken');
 assert.deepEqual(I.planLines({training:{days:[{name:'Dag A',exercises:[{name:'Squat',sets:3,reps:'8-10'}]}]}}),['Dag A: Squat 3×8-10']);
 assert.deepEqual(I.planLines({training:{days:[]}}),['Nog geen trainingsdagen.']);
 assert.equal(I.shortTitle({name:'Piet',title:'Piet: 9 dagen niet getraind'}),'9 dagen niet getraind');
 for(const k of ['health','ending','idle','noshow','recovery','fewer','food','plan','checkin','photos','praise'])assert.notEqual(I.kindText(k),'Melding');
});
test('berichten: route, menu en tekst-hulpjes',()=>{
 assert.deepEqual(U.route('#eigenaar/berichten'),{page:'berichten',member:null,tab:null});
 assert.ok(U.MENU.some(m=>m.id==='berichten'&&m.label==='Berichten'));
 const B=require('./berichten.js');
 assert.equal(B.who('sanne.devries@example.invalid'),'Sanne.devries');assert.equal(B.who('Sanne de Vries'),'Sanne de Vries');assert.equal(B.who(''),'Lid');
 const t=Date.UTC(2026,11,18,11,5); // 12:05 Amsterdam
 assert.equal(B.when(t,t+60000),'12:05');assert.equal(B.when(t,t+86400000),'gisteren');assert.equal(B.when(Date.UTC(2026,11,10,11),t),'10 dec');
 assert.equal(B.check(''),'Schrijf eerst een bericht.');assert.equal(B.check('x'.repeat(1001)),'Maximaal 1000 tekens.');assert.equal(B.check(' hoi '),null);
});
test('berichten: concept-antwoord blijft per klant bewaard',()=>{
 const B=require('./berichten.js'),d=B.drafts();
 d.set('a','hoi Sanne');d.set('b','hoi Piet');assert.equal(d.get('a'),'hoi Sanne');assert.equal(d.get('b'),'hoi Piet');
 d.clear('a');assert.equal(d.get('a'),'');assert.equal(d.get('c'),'');d.set('b','');assert.equal(d.get('b'),'');
});
test('cijfers page shows only what the server sends; few stays a word',()=>{
 const C=require('./cijfers.js');
 assert.equal(typeof C.create,'function');
 assert.equal(C.T.quietN(1),'1 lid');assert.equal(C.T.reasonsFew({n:0}),'Nog geen opzeggingen met een reden. Vanaf 5 zie je hier de redenen.');assert.equal(C.T.reasonsFew({few:true}).slice(0,13),'Minder dan 5 ');
 assert.equal(C.T.trials(1,2),'1 van 2 afgelopen proefperiodes werd betaald');
});
test('schema-kiezer: lijst met alle Engelse oefeningnamen, bekende namen worden Engels',()=>{
 const W=require('./work.js');
 assert.equal(W.EXERCISES.length,924-Object.keys(require('../oefeningen_v1/dubbel.js').MAP).length);assert.ok(W.EXERCISES.includes('Barbell Bench Press')); // dubbele oefeningen één keer
 assert.equal(W.fixName('roemeense deadlift'),'Romanian Deadlift');assert.equal(W.fixName('Mijn eigen circuit'),'Mijn eigen circuit');
 assert.equal(W.known('Barbell Bench Press'),true);assert.equal(W.known('Mijn eigen circuit'),false);
});
test('schema-kiezer: werkt ook als de oefeningenlijst pas na work.js laadt (zoals in de browser)',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
 const box={};box.globalThis=box;vm.createContext(box);
 for(const f of ['owner_v1/work.js','oefeningen_v1/names.js','oefeningen_v1/dubbel.js','oefeningen_v1/aliases.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),box,{filename:f});
 const W=box.FMZOwnerWork;
 assert.equal(W.EXERCISES.length,924-Object.keys(box.FMZOefDubbel.MAP).length);
 assert.equal(W.known('Barbell Bench Press'),true);
 assert.equal(W.fixName('roemeense deadlift'),'Romanian Deadlift');
});
test('modusbalk bovenaan het eigenaarsdeel: testmodus of live, AI-grens vanaf 80%',()=>{
 assert.deepEqual(U.modeText({payments:'sim'}).kind,'test');
 assert.match(U.modeText({payments:'sim'}).text,/^Testmodus — er wordt niet echt betaald/);
 assert.match(U.modeText({payments:'sandbox'}).text,/^Testmodus — er wordt niet echt betaald/);
 const live=U.modeText({payments:'live'});assert.equal(live.kind,'live');assert.match(live.text,/^Live — echte betalingen/);
 assert.equal(U.modeText({payments:'live',aiTotal:{warn:false}}).ai,null);
 assert.match(U.modeText({payments:'live',aiTotal:{warn:true,reached:false,pct:0.85}}).ai,/85%/);
 assert.match(U.modeText({payments:'live',aiTotal:{warn:true,reached:true,pct:1}}).ai,/gepauzeerd/);
 assert.equal(U.modeText(null),null,'onbekend: geen balk (niet gokken)');
});
test('PT-klant toevoegen = uitnodigen; nooit meer met één klik PT maken',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'ui.js'),'utf8');
 assert.doesNotMatch(src,/owner_pt_add/);assert.match(src,/owner_pt_invite/);
 assert.match(U.T.ptSure('Mila'),/Mila/);assert.match(U.T.ptSure('Mila'),/kiest zelf/);
});
