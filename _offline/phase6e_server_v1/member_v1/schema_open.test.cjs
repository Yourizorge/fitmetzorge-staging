'use strict';
// Melding "je schema moet nog gemaakt worden" na de intake (Youri 2026-12-27).
const test=require('node:test'),assert=require('node:assert/strict');
const O=require('./schema_open.js'),D=require('../youri_coach_v1/duwtjes.cjs'),S=require('./store.cjs'),C=require('./coach.js');
const DAY=864e5,NOW=Date.UTC(2026,11,22,11),H=36e5;
const kop=(k,l=0)=>C.MSG_HEAD[k][l]+'\n- x';
const doc=(over={},ai={})=>({...S.empty(),intake:{goal:'fitter',at:NOW-5*H},ai:{...S.empty().ai,consent:{version:'2026-12-27',at:NOW-5*H,photos:false},...ai},...over});
const prop=(kind,status='open')=>({id:'p-'+kind,kind,data:{},at:NOW-H,status});
const plannen=o=>({training:null,nutrition:null,history:[],...o});
test('staat: niets, klaar voor ja, wacht op akkoord, of nog te maken',()=>{
 assert.deepEqual(O.HEAD,C.MSG_HEAD,'zelfde kopregels als het formulier');
 const s=(d)=>O.stand({intake:d.intake,plans:d.plans,proposals:d.ai.proposals,chat:d.ai.chat});
 assert.equal(s({...doc(),intake:null}),null,'eerst de intake');
 assert.deepEqual(s(doc()),{fase:'maken',soort:'beide'});
 assert.equal(s(doc({plans:plannen({training:{},nutrition:{}})})),null);
 assert.deepEqual(s(doc({plans:plannen({training:{}})})),{fase:'maken',soort:'nutrition'});
 assert.deepEqual(s(doc({plans:plannen({nutrition:{}})})),{fase:'maken',soort:'training'});
 assert.deepEqual(s(doc({},{proposals:[prop('training')]})),{fase:'klaar',soort:'training'});
 assert.deepEqual(s(doc({},{proposals:[prop('training'),prop('nutrition')]})),{fase:'klaar',soort:'beide'});
 for(const l of [0,1,2])assert.deepEqual(s(doc({},{chat:[{from:'lid',text:kop('training',l),at:1},{from:'ai',text:'Klinkt dit goed?',at:2}]})),{fase:'akkoord',soort:'training'});
});
test('erge pijn: alleen voedingsantwoorden verstuurd, dan nooit vragen om een trainingsschema',()=>{
 const chat=[{from:'lid',text:kop('nutrition'),at:1},{from:'ai',text:'Goed.',at:2}];
 assert.deepEqual(O.stand({intake:{},plans:null,proposals:[],chat}),{fase:'maken',soort:'nutrition'});
 assert.equal(O.stand({intake:{},plans:plannen({nutrition:{}}),proposals:[],chat}),null);
});
test('bel: pas na 3 uur, om de 3 dagen en hooguit 3 keer; nooit na zelf gestopt',()=>{
 const kinds=d=>D.plan(d,NOW).map(x=>x.kind);
 assert.deepEqual(kinds(doc()),['schema']);assert.match(D.plan(doc(),NOW)[0].body,/Youri AI/);
 assert.deepEqual(kinds(doc({intake:{at:NOW-2*H}})),[]);
 const nud=(...n)=>doc({nudges:n.map(x=>({kind:'schema',at:NOW-x*DAY})),intake:{at:NOW-9*DAY},water:{'2026-12-21':500}});
 assert.deepEqual(kinds(nud(2)),[]);assert.deepEqual(kinds(nud(3)),['schema']);assert.deepEqual(kinds(nud(9,6,3)),[]);
 assert.deepEqual(kinds(doc({plans:plannen({history:[{kind:'training'},{kind:'nutrition'}]})})),[]);
 assert.deepEqual(kinds(doc({plans:plannen({training:{days:[],since:NOW-H},nutrition:{meals:[],since:NOW-H}})})),[]);
 assert.deepEqual(kinds({...doc(),ai:{...S.empty().ai,consent:null}}),[]);
});
test('teksten in drie talen voor elke fase en soort; opslag kent het duwtje',()=>{
 for(const fase of ['maken','klaar','akkoord'])for(const soort of ['training','nutrition','beide'])for(const l of [0,1,2]){
  const x=O.tekst({fase,soort},l);assert.ok(x.title.length>5&&x.title.length<=120&&x.body.length>10);assert.doesNotMatch(x.title+x.body,/\{|undefined|–|—/);}
 assert.equal(S.apply(S.empty(),'17000000-0000-4000-8000-000000000002',[{op:'nudge_sent',kind:'schema',at:NOW}]).nudges.length,1);
});
