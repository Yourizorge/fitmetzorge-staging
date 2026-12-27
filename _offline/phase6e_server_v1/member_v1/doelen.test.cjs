'use strict';
const test=require('node:test'),assert=require('node:assert');
const D=require('./doelen.js'),S=require('./store.cjs'),Svc=require('./service.cjs');
const ritme={bed:'23:00',up:'07:00',sleep:'goed',day:'zittend'};
const A='16000000-0000-4000-8000-000000000001';
const TODAY='2026-12-27',NOW=Date.parse('2026-12-27T19:00:00+01:00');
const days=(n,v,end='2026-12-26')=>Object.fromEntries(Array.from({length:n},(_,i)=>[new Date(Date.parse(end+'T12:00:00Z')-i*864e5).toISOString().slice(0,10),v]));
const gezond={bp:false,heart:false,diabetes:false,meds:false,pregnant:false};

test('bereken: zittend, 80 kg, 8 uur slaap',()=>{
 assert.deepEqual(D.bereken({ritme,weight:80,age:30,health:gezond,today:TODAY}),{water:2400,steps:6000,sleep:480,bed:'23:00'});
});
test('bereken: wie weinig loopt begint laag, wie veel loopt gaat niet omlaag',()=>{
 assert.equal(D.bereken({ritme,weight:80,age:30,health:gezond,steps:days(10,3200),today:TODAY}).steps,4000);
 assert.equal(D.bereken({ritme,weight:80,age:30,health:gezond,steps:days(10,12300),today:TODAY}).steps,12000);
 assert.equal(D.bereken({ritme,weight:80,age:30,health:gezond,steps:days(4,3200),today:TODAY}).steps,6000,'te weinig dagen');
 assert.equal(D.bereken({ritme,weight:80,age:30,health:gezond,steps:{...days(6,6000),[TODAY]:0},today:TODAY}).steps,7000,'vandaag telt nog niet mee');
});
test('bereken: grenzen voor 65+, hart, zwanger en niet gedeeld',()=>{
 assert.equal(D.bereken({ritme:{...ritme,day:'staand'},weight:80,age:70,health:gezond,today:TODAY}).steps,7000);
 const h=D.bereken({ritme:{...ritme,day:'staand'},weight:100,age:40,health:{...gezond,heart:true},today:TODAY});
 assert.equal(h.steps,7000);assert.equal(h.water,2000);
 assert.equal(D.bereken({ritme:{...ritme,day:'staand'},weight:80,age:30,health:{unknown:true},today:TODAY}).steps,7000);
 assert.equal(D.bereken({ritme,weight:200,age:30,health:gezond,today:TODAY}).water,3000);
 assert.equal(D.bereken({ritme,weight:45,age:30,health:gezond,today:TODAY}).water,1500);
 assert.deepEqual(D.bereken({today:TODAY}),{water:2000,steps:7000,sleep:450,bed:null});
});
test('bereken: slaap 7-9 uur, bedtijd hooguit een half uur vroeger, ook na middernacht en bij nachtdienst',()=>{
 const f=(bed,up,age=30)=>{const r=D.bereken({ritme:{...ritme,bed,up},age,health:gezond,today:TODAY});return [r.sleep,r.bed];};
 assert.deepEqual(f('01:00','06:00'),[420,'00:30']);
 assert.deepEqual(f('00:15','07:00'),[420,'00:00']);
 assert.deepEqual(f('21:00','08:00'),[540,'21:00']);
 assert.deepEqual(f('22:00','07:00',70),[480,'22:00']);
 assert.deepEqual(f('08:00','15:30'),[450,'08:00']);
});
test('bereken: zelf gekozen doelen blijven, eerder gezette stappen ook',()=>{
 const z=D.bereken({ritme,weight:80,age:30,health:gezond,today:TODAY,goals:{water:3500,steps:11000,by:'zelf'}});
 assert.deepEqual(z,{water:3500,steps:11000,sleep:480,bed:'23:00'});
 assert.equal(D.bereken({ritme,weight:80,age:30,health:gezond,today:TODAY,goals:{water:2000,steps:9000,by:'youri_ai',at:1}}).steps,9000);
});
test('elk berekend doel past in de opslag',()=>{
 for(const day of D.DAGEN)for(const w of [null,30,75,300])for(const age of [null,18,66,99])for(const st of [{},days(9,0),days(9,40000)]){
  const g=D.bereken({ritme:{...ritme,day},weight:w,age,health:null,steps:st,today:TODAY});
  assert.doesNotThrow(()=>S.check({op:'goals',...g,by:'youri_ai',at:NOW}),JSON.stringify(g));}
});

const basis={goals:{water:2000,steps:7000,sleep:480,bed:'23:00',by:'youri_ai',at:NOW-30*864e5},ritme,weight:80,age:30,health:gezond,today:TODAY,now:NOW};
test('stap: gehaald is een klein stapje omhoog',()=>{
 const s=D.stap({...basis,steps:days(20,7400),water:days(20,2100)});
 assert.equal(s.soort,'omhoog');assert.deepEqual(s.doelen,{water:2250,steps:7500,sleep:480,bed:'23:00'});assert.deepEqual(s.van,{water:2000,steps:7000,sleep:480,bed:'23:00'});
 assert.equal(D.stap({...basis,goals:{...basis.goals,steps:5000},steps:days(20,5400)}).doelen.steps,6000);
 for(const l of ['nl','en','de'])assert.ok(s.texts[l].length>20);
 assert.match(s.texts.nl,/7\.400/);
});
test('stap: niet omhoog bij moe, stress, blessure, plafond, te weinig dagen of net veranderd',()=>{
 const st={steps:days(20,7400)};
 assert.equal(D.stap({...basis,...st,checkin:{energy:2,sleep:4,stress:2}}),null);
 assert.equal(D.stap({...basis,...st,checkin:{energy:4,sleep:2,stress:2}}),null);
 assert.equal(D.stap({...basis,...st,checkin:{energy:4,sleep:4,stress:4}}),null);
 assert.equal(D.stap({...basis,...st,injury:true}),null);
 assert.equal(D.stap({...basis,steps:days(7,7400)}),null);
 assert.equal(D.stap({...basis,...st,goals:{...basis.goals,at:NOW-10*864e5}}),null);
 assert.equal(D.stap({...basis,steps:days(20,11000),goals:{...basis.goals,steps:10000}}),null);
 assert.equal(D.stap({...basis,...st,health:{...gezond,heart:true}}),null,'plafond 7000 met hartklachten');
 assert.equal(D.stap({...basis}),null);
});
test('stap: ver onder het doel gaat omlaag, ook bij moe; oud lid zonder eigen doelen telt met 8000',()=>{
 const s=D.stap({...basis,goals:{water:2000,steps:8000},steps:days(12,3100),checkin:{energy:1,sleep:1,stress:5}});
 assert.equal(s.soort,'omlaag');assert.deepEqual(s.doelen,{water:2000,steps:3500});
 assert.equal(D.stap({...basis,water:days(12,300)}).doelen.water,1500);
});
test('stap: te kort geslapen: een kwartier eerder naar bed',()=>{
 const s=D.stap({...basis,sleep:days(12,400)});
 assert.equal(s.doelen.bed,'22:45');assert.equal(s.doelen.sleep,480);assert.equal(s.soort,'omhoog');
});
test('opslag: ritme en doelen, oude vorm blijft geldig en bewaart de slaap',()=>{
 let d=S.apply(S.empty(),A,[{op:'goals',water:2300,steps:7000,sleep:450,bed:'23:00',by:'youri_ai',at:NOW}]);
 assert.equal(d.goals.sleep,450);
 d=S.apply(d,A,[{op:'goals',water:2500,steps:10000}]);
 assert.deepEqual([d.goals.water,d.goals.steps,d.goals.sleep],[2500,10000,450]);
 d=S.apply(d,A,[{op:'ritme_put',record:{...ritme,at:NOW}}]);assert.equal(d.ritme.bed,'23:00');
 for(const x of [{...ritme,bed:'24:00',at:NOW},{...ritme,sleep:'top',at:NOW},{...ritme,day:'x',at:NOW},{...ritme}])assert.throws(()=>S.apply(d,A,[{op:'ritme_put',record:x}]));
 for(const x of [{sleep:100},{bed:'9:00'},{by:'x'},{sleep:null,bed:'23:00',steps:1}])assert.throws(()=>S.apply(d,A,[{op:'goals',water:2000,steps:8000,sleep:450,bed:null,by:'zelf',at:NOW,...x}]));
});
test('service: ritme via de intake, doelen zelf aanpassen, lezen geeft beide',async()=>{
 const store=S.memory(),svc=Svc.create({store,now:()=>NOW}),a=A;
 const go=(operation,input={})=>svc.handle(a,{operation,...input});
 const intake={goal:'fitter',level:'beginner',days:2,place:'sportschool',minutes:45,food:'alles',meals:3,wish:''};
 let r=await go('member_intake_save',{...intake,ritme});
 assert.equal(r.ok,true);assert.equal(r.ritme.up,'07:00');assert.equal(r.intake.ritme,undefined);
 r=await go('member_goals',{water:2250,steps:7500,sleep:465,bed:'22:45'});
 assert.deepEqual([r.goals.water,r.goals.steps,r.goals.sleep,r.goals.bed,r.goals.by],[2250,7500,465,'22:45','zelf']);
 r=await go('member_intake_save',intake);assert.equal(r.ritme.up,'07:00','zonder ritme blijft het oude staan');
});
// ---- vragen in intake en chatformulier ----
const IN=require('./intake.js'),C=require('./coach.js');
const antw={goal:'afvallen',level:'beginner',weekdays:['tue','thu'],days:2,minutes:45,place:'thuis_niets',food:'alles',meals:3,allergies:'',sex:'v',age:'40',height:'168',weight:'82',target:'',pain:false,injury:{area:'',severe:null,seen:null,advice:'',consent:false},health:null,healthOk:false,wish:'',ritme:{...ritme,sleep:'slecht'}};
test('intake: vraag over de dag en over de slaap, pas verder als ze klaar zijn',()=>{
 assert.equal(IN.STEPS.indexOf('dag'),IN.STEPS.indexOf('place')+1);assert.equal(IN.STEPS.indexOf('slaap'),IN.STEPS.indexOf('body')+1);
 assert.equal(IN.READY.dag({ritme:D.start()}),false);assert.equal(IN.READY.slaap({ritme:D.start()}),false);
 assert.equal(IN.READY.dag({ritme}),true);assert.equal(IN.READY.slaap({ritme}),true);
 assert.equal(IN.READY.slaap({ritme:{...ritme,bed:'07:00',up:'07:30'}}),false,'een half uur slaap klopt niet');
 assert.equal(IN.READY.slaap({ritme:{...ritme,bed:''}}),false);
});
test('intake: ritme gaat mee naar het schemaformulier en in het bericht aan Youri',()=>{
 for(const l of [0,1,2]){const fo=IN.forms(antw,l,C)[0];assert.deepEqual(fo.form.answers.ritme,{...ritme,sleep:'slecht'});assert.match(fo.text,/23:00/);
  assert.match(IN.ptMessage(antw,l),/23:00/);assert.ok(IN.ptMessage(antw,l).length<=1000);}
 assert.match(IN.forms(antw,0,C)[0].text,/slecht/);assert.match(IN.forms(antw,0,C)[0].text,/Ik zit veel/);
 assert.equal(IN.forms({...antw,ritme:undefined},0,C)[0].form.answers.ritme,undefined);
 assert.equal(IN.forms(antw,0,C)[1].form.answers.ritme,undefined,'niet in het voedingsformulier');
});
// ---- controle 2026-12-27 (frisse review) ----
const G=require('./gezondheid_toestemming.cjs');
test('hart: nooit meer dan 2 liter in een voorstel, ook niet uit eigen of oude doelen; onbekende gezondheid ook voorzichtig',()=>{
 const hart={...gezond,heart:true};
 assert.equal(D.bereken({ritme,weight:100,age:40,health:hart,today:TODAY,goals:{water:3500,steps:5000,by:'zelf',at:1}}).water,2000);
 assert.equal(D.bereken({ritme,weight:100,age:40,health:{unknown:true},today:TODAY}).water,2000);
 const s=D.stap({...basis,health:hart,goals:{...basis.goals,water:3000}});assert.equal(s.doelen.water,2000);assert.equal(s.soort,'omlaag');
 assert.deepEqual(D.veilig({water:2900,steps:12000,sleep:450,bed:'23:00'},{health:hart,age:40,steps:{},today:TODAY}),{water:2000,steps:7000,sleep:450,bed:'23:00'});
});
test('eigen doelen uit een oude app tellen als eigen',()=>{
 const g=D.bereken({ritme,weight:80,age:40,health:gezond,today:TODAY,goals:{water:3000,steps:12000}});assert.deepEqual([g.water,g.steps],[3000,12000]);
 assert.equal(D.bereken({ritme,weight:80,age:40,health:gezond,today:TODAY,goals:{water:2000,steps:8000}}).water,2400);
});
test('bedtijd: nooit meer dan een half uur eerder, en geen stapje zonder slaapritme',()=>{
 assert.equal(D.bereken({ritme:{bed:'23:14',up:'05:00',sleep:'matig',day:'zittend'},health:gezond,today:TODAY}).bed,'22:45');
 assert.equal(D.stap({...basis,ritme:null,sleep:days(12,400)}),null);
});
test('zonder slaaptoestemming gaan slaap- en dagregels niet mee in het gesprek naar Youri AI',()=>{
 const doc=v=>({ai:{consent:{version:v}},health_consent:null});
 for(const l of [0,1,2]){const t=IN.forms(antw,l,C)[0].text,p=IN.ptMessage(antw,l),st=D.stap({...basis,sleep:days(12,400)}).texts[['nl','en','de'][l]];
  for(const x of [t,p,'Kop\n\n'+st]){
   const oud=G.chatFor(doc('2026-12-23'),[{from:'lid',text:x},{from:'ai',text:x}]).map(m=>m.text).join('\n');
   assert.doesNotMatch(oud,/23:00|slaapt|Mijn slaap|My sleep|Mein Schlaf|Je sliep|You slept|geschlafen/);
   assert.match(JSON.stringify(G.chatFor(doc('2026-12-27'),[{from:'ai',text:x}])),/23:00|Je sliep|You slept|geschlafen/);}}
});
test('oude app zet twee doelen: telt als eigen keuze en sluit een open of wachtend stapje',async()=>{
 const store=S.memory(),svc=Svc.create({store,now:()=>NOW});
 await store.apply(A,0,[{op:'ai_consent',consent:{version:'2026-12-27',at:NOW,photos:false}},...[0,1].map(i=>({op:'ai_proposal',record:{id:'g-'+i,kind:'goals',data:{doelen:{water:2000,steps:7500}},at:NOW-1,status:'open'}})),{op:'ai_proposal_status',id:'g-1',from:'open',to:'waiting'}]);
 const r=await svc.handle(A,{operation:'member_goals',water:3000,steps:12000});assert.equal(r.goals.by,'zelf');assert.equal(r.goals.at,NOW);
 assert.deepEqual((await store.load(A)).ai.proposals.map(p=>p.status),['expired','expired']);
});
