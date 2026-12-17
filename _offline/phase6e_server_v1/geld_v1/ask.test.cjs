'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const A=require('./ask.js'),M=require('./model.js');
const D={period:{kind:'quarter',year:2026,n:4},summary:{in:30250,out:24659,vat:1542,left:4049},
 bank:{open:2,rows:[]},todo:[{kind:'bank',count:2},{kind:'late',count:1},{kind:'vat',period:{kind:'quarter',year:2026,n:4},deadline:'2027-01-31'},{kind:'receipt',count:4}],
 vat:{deadline:'2027-01-31',filed:{total:14}},trips:{km:120,amount:2760},closed:false};
const ask=(q,extra={})=>A.answer(q,{d:D,M,...extra});
const go=r=>r.actions.map(a=>a.go.view+(a.go.panel?':'+a.go.panel:''));

test('what to do: lists the todo items with a button to each',()=>{
 for(const q of ['Wat moet ik nog doen?','wat staat er open','heb ik nog iets te doen']){const r=ask(q);assert.equal(r.intent,'todo',q);
  assert.match(r.text,/4 dingen/);assert.deepEqual(go(r),['bank','facturen','btw','overzicht']);}
 assert.match(A.answer('wat moet ik doen',{d:{...D,todo:[]},M}).text,/Alles is bij/);
});
test('how much is left / in / out / vat: answers with the amount of the period',()=>{
 let r=ask('Hoeveel heb ik over dit kwartaal?');assert.equal(r.intent,'left');assert.match(r.text,/€ 40,49/);assert.match(r.text,/4e kwartaal 2026/);
 r=ask('hoeveel btw moet ik betalen');assert.equal(r.intent,'vat_amount');assert.match(r.text,/€ 15,42/);assert.match(r.text,/31 januari 2027/);assert.deepEqual(go(r),['btw']);
 r=ask('wat is mijn omzet');assert.equal(r.intent,'in');assert.match(r.text,/€ 302,50/);
 r=ask('hoeveel kosten heb ik gemaakt');assert.equal(r.intent,'out');assert.match(r.text,/€ 246,59/);
});
test('where/how questions explain in one sentence and offer "Breng me erheen"',()=>{
 const cases=[['Waar vul ik de btw in?','vat_how',['btw']],['waar zet ik een bon','receipt',['overzicht:out']],['hoe maak ik een foto van een bonnetje','receipt',['overzicht:out']],
  ['hoe lees ik de bank in','bank',['bank']],['waar vind ik mijn bankafschrift','bank',['bank']],['factuur maken','invoice_new',['facturen:invoice']],
  ['ik heb een laptop gekocht','assets',['bezittingen']],['wat moet ik invullen bij de inkomstenbelasting','year',['jaar']],
  ['waar zet ik mijn kilometers','km',['overzicht:trip']],['waar verander ik mijn iban','settings',['instellingen']]];
 for(const [q,intent,views] of cases){const r=ask(q);assert.equal(r.intent,intent,q);assert.deepEqual(go(r),views,q);assert.ok(r.text.length>20&&r.text.length<400,q);}
 assert.equal(ask('waar vul ik de btw in').actions[0].label,'Breng me erheen');
});
test('late invoices and errors are explained',()=>{
 let r=ask('wie heeft nog niet betaald');assert.equal(r.intent,'late');assert.match(r.text,/1 factuur/);
 r=ask('waarom gaat het fout',{lastError:'Dit bestand ken ik niet. Er moet een kolom met datum, bedrag en naam in staan.'});
 assert.equal(r.intent,'error');assert.match(r.text,/bestand ken ik niet/);assert.match(r.text,/CSV/);
 r=ask('er klopt iets niet',{lastError:null});assert.equal(r.intent,'error');assert.match(r.text,/bankregels/);
 r=ask('wat betekent deze melding',{lastError:'Dit kwartaal is afgesloten.'});assert.match(r.text,/afgesloten/);assert.deepEqual(go(r),['btw']);
});
test('unknown or empty: friendly fallback with example questions, never throws',()=>{
 for(const q of ['','   ','banaan',null,'x'.repeat(5000)]){const r=A.answer(q,{d:D,M});assert.equal(r.intent,'unknown');assert.ok(r.examples.length>=3);}
 assert.doesNotThrow(()=>A.answer('wat moet ik doen',{d:{summary:D.summary,todo:[]},M}));
 assert.equal(A.EXAMPLES.length>=4,true);
});
