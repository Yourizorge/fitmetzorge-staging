'use strict';
// Testronde 5: "Opdrukken" and "Opdrukken (push-ups)", "Optrekken" twice. No exercise may show up twice in a pick list
// (member app and owner, Dutch, English and German), and old schemas/logs with a hidden slug keep working.
const test=require('node:test'),assert=require('node:assert/strict');
const D=require('./dubbel.js'),N=require('./names.js'),A=require('./aliases.js'),Z=require('./zoek.js'),Nm=require('./naam.js');
const Check=require('./tools/check-dubbel.cjs');
const O=require('../member_v1/oefening.js'),W=require('../owner_v1/work.js'),K=require('../member_v1/kit.js'),S=require('../member_v1/store.cjs');
const plain=s=>Z.plain(s);

test('dubbel: elke verborgen oefening wijst naar een zichtbare oefening die bestaat',()=>{
 for(const [oud,nieuw] of Object.entries(D.MAP)){assert.ok(N[oud],oud);assert.ok(N[nieuw],nieuw);assert.ok(!D.verborgen(nieuw),nieuw);}
 assert.equal(D.canon('pushups'),'push-up');assert.equal(D.canon('pullups'),'pull-up');assert.equal(D.canon('squat'),'squat');
 assert.equal(D.canon(undefined),undefined);
 assert.deepEqual(D.varianten('pushups').sort(),['push-up','pushups']);
});

test('dubbel: geen (bijna) gelijke namen in NL, EN en DE bij de zichtbare oefeningen',()=>{
 const g=Check.groepen();
 assert.deepEqual(g.map(x=>x.taal+': '+x.namen.map(n=>n[1]).join(' = ')),[]);
});

test('dubbel: de controle vindt de oude dubbelen wel (anders test hij niets)',()=>{
 const g=Check.groepen({alles:true}).map(x=>x.taal+':'+x.namen.map(n=>n[0]).join(','));
 for(const t of ['nl','en','de'])assert.ok(g.includes(t+':push-up,pushups'),t);
 assert.ok(g.includes('nl:pull-up,pullups'));
});

for(const [lang,taal] of [[0,'nl'],[1,'en'],[2,'de']]){
 test(`dubbel: keuzelijst leden (${taal}) toont elke naam één keer en geen verborgen oefening`,()=>{
  const all=O.pickList('',null,lang);
  assert.equal(all.length,Object.keys(N).length-Object.keys(D.MAP).length);
  assert.ok(!all.some(x=>D.verborgen(x.slug)));
  const namen=all.map(x=>plain(x.name)),dub=namen.filter((n,i)=>namen.indexOf(n)!==i);
  assert.deepEqual(dub,[]);
  for(const q of ['opdrukken','optrekken','push up','pull up','liegestutz','klimmzug']){
   const r=O.pickList(q,null,lang);assert.ok(!r.some(x=>D.verborgen(x.slug)),q);}
 });
 test(`dubbel: zoeken (${taal}) geeft geen verborgen oefening`,()=>{
  for(const q of ['opdrukken','optrekken','pushups','pullups','smith decline','triceps rope','kettlebell jerk'])
   assert.ok(!Z.zoek(q,{lang}).some(x=>D.verborgen(x.slug)),q);
 });
}

test('dubbel: "opdrukken" en "optrekken" geven elk precies één gewone oefening bovenaan',()=>{
 const op=O.pickList('opdrukken',null,0).filter(x=>x.name==='Opdrukken'||/^Opdrukken \(/.test(x.name)&&/push-ups/.test(x.name));
 assert.deepEqual(op.map(x=>x.slug),['push-up']);
 assert.deepEqual(O.pickList('optrekken',null,0).filter(x=>/^Optrekken( \(pull-ups\))?$/.test(x.name)).map(x=>x.slug),['pull-up']);
 assert.equal(O.pickList('optrekken',null,0)[0].slug,'pull-up');
 assert.equal(O.pickList('opdrukken',null,0)[0].slug,'push-up');
});

test('dubbel: schema-bouwer eigenaar toont en vindt geen verborgen oefening',()=>{
 assert.ok(!W.EXERCISES.includes('Pushups')&&!W.EXERCISES.includes('Pullups'));
 assert.equal(new Set(W.EXERCISES.map(plain)).size,W.EXERCISES.length);
 for(const q of ['opdrukken','optrekken','push','pull up','decline','triceps','jerk'])assert.ok(!W.zoek(q,50).some(x=>D.verborgen(x.slug)),q);
});

test('dubbel: oude slugs en namen in schema\'s blijven werken',()=>{
 for(const [oud,nieuw] of Object.entries(D.MAP)){
  assert.equal(A.resolve(oud),nieuw,oud);
  assert.equal(A.resolve(null,N[oud][0]),nieuw,N[oud][0]);
  const i=O.info({exercise:oud},0);assert.equal(i.slug,nieuw);assert.equal(i.name,Nm.naam(nieuw,0));assert.ok(i.pose,oud+' animatie');
 }
 assert.equal(A.resolve(null,'Opdrukken'),'push-up');assert.equal(A.resolve(null,'Optrekken'),'pull-up');
 assert.equal(A.name('pushups'),'Push Up');
 // owner: an old saved schema line "Pushups" shows as Opdrukken and is saved as the visible exercise
 assert.equal(W.toonNaam('Pushups'),'Opdrukken');assert.equal(W.bibNaam('Pushups'),'Push Up');assert.equal(W.bibNaam('Opdrukken (push-ups)'),'Push Up');
 // renamed look-alike: the old English name still finds it
 assert.equal(A.resolve(null,'Squat with Bands'),'squat-with-bands');
});

test('dubbel: "vorige keer" vindt sets die onder de oude slug zijn gelogd',()=>{
 const log={'2026-12-20':{sets:{'a:0:1':{load:null,reps:12,rpe:null,exercise:'pushups'}}}};
 assert.deepEqual(K.lastTime(log,'push-up','2026-12-23'),{day:'2026-12-20',sets:[{load:null,reps:12}]});
 assert.deepEqual(K.lastTime(log,'pushups','2026-12-23'),{day:'2026-12-20',sets:[{load:null,reps:12}]});
});

test('dubbel: records onder de oude en de nieuwe slug tellen samen',()=>{
 const key='00000001-0000-4000-8000-000000000000';
 let doc=S.empty();
 doc=S.apply(doc,key,[{op:'lift',day:'2026-12-01',key:'a:0:1',exercise:'pushups',load:null,reps:10}]);
 assert.deepEqual(Object.keys(doc.progress.lifts),['push-up']);
 doc=S.apply(doc,key,[{op:'lift',day:'2026-12-08',key:'b:0:1',exercise:'push-up',load:null,reps:14}]);
 assert.deepEqual(Object.keys(doc.progress.lifts),['push-up']);
 assert.equal(doc.progress.prs.length,1);assert.equal(doc.progress.prs[0].prev.reps,10);
 // an older document that still has both keys is merged
 const old={...S.empty(),progress:{count:1,prs:[{exercise:'pushups',day:'2026-12-08',key:'b:0:1',load:null,reps:14,prev:{load:null,reps:10,day:'2026-12-01'}}],
  lifts:{pushups:{first:{load:null,reps:10,day:'2026-12-01'},best:{load:null,reps:14,day:'2026-12-08'},top:{load:null,reps:14,day:'2026-12-08'}},
   'push-up':{first:{load:null,reps:8,day:'2026-12-15'},best:{load:null,reps:8,day:'2026-12-15'},top:{load:null,reps:8,day:'2026-12-15'}}}}};
 const pg=S.samenvoegen(old.progress);
 assert.deepEqual(Object.keys(pg.lifts),['push-up']);
 assert.equal(pg.lifts['push-up'].first.day,'2026-12-01');assert.equal(pg.lifts['push-up'].best.reps,14);
 assert.ok(pg.prs.every(p=>p.exercise==='push-up'));
 assert.equal(old.progress.lifts.pushups.best.reps,14,'origineel blijft ongewijzigd');
 const next=S.apply(old,key,[{op:'water',day:'2026-12-23',ml:250}]);
 assert.deepEqual(Object.keys(next.progress.lifts),['push-up']);
});
