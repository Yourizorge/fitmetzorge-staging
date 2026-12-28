'use strict';
// Youri 2026-12-28: na elke invoer een korte balk van Youri AI; goed = compliment, veel = rustig advies voor later op de dag.
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('./eetmelding.js'),K=require('./kit.js');
const doel={kcal:2200,protein:150},dag=[{slot:'tussendoor',kcal:250},{slot:'avond',kcal:900}];
const pizza=[{name:'Pizza salami',kcal:900,protein:37}];
test('meer dan gepland: het avondeten wordt lichter en het klopt met het dagdoel',()=>{
 const m=E.message({items:pizza,slot:'lunch',total:{kcal:1350,protein:70},goal:doel,less:true,meals:dag});
 assert.equal(m.kind,'meer');assert.match(m.text,/300 kcal boven je doel/);assert.match(m.text,/je avondeten rond de 600 kcal/);
 assert.doesNotMatch(m.title+m.text,/slecht|fout|niet eten|overslaan/i);
});
test('nooit een maaltijd overslaan: het advies blijft minstens 400 kcal en 60% van de maaltijd',()=>{
 const m=E.message({items:[{name:'Taart',kcal:1500,protein:15}],slot:'lunch',total:{kcal:1950},goal:doel,less:true,meals:dag});
 assert.equal(m.kind,'meer');assert.match(m.text,/rond de 550 kcal\. Morgen/);
});
test('geen "minder eten" bij zwangerschap, diabetes, ondergewicht, spieropbouw of een laag dagdoel',()=>{
 const ok={health:{pregnant:false,diabetes:false},goal:'afvallen',profile:{height:175},body:[{day:'2026-12-20',weight:80}]};
 assert.equal(E.mayLess(ok),true);
 for(const x of [{health:{pregnant:true,diabetes:false}},{health:{pregnant:false,diabetes:true}},{health:null},{health:{unknown:true}},{postpartum:{state:'bevallen'}},{goal:'spieren'},{goal:null},{foodGoal:'Aankomen (bulk)'},{body:[{day:'2026-12-01',weight:80},{day:'2026-12-20',weight:58}]}])assert.equal(E.mayLess({...ok,...x}),false,JSON.stringify(x));
 assert.equal(E.mayLess(),false);
 assert.notEqual(E.message({items:pizza,slot:'lunch',total:{kcal:1350},goal:doel,less:false,meals:dag}).kind,'meer');
 assert.notEqual(E.message({items:pizza,slot:'lunch',total:{kcal:1350},goal:{kcal:1100},less:true,meals:dag}).kind,'meer');
});
test('aan het eind van de dag boven het doel: geen maaltijd meer, morgen gewoon verder',()=>{
 const m=E.message({items:pizza,slot:'avond',total:{kcal:2700},goal:doel,less:true,meals:[]});
 assert.match(m.text,/morgen pak je gewoon je schema weer op/);
});
test('een kleine snack na een te volle dag geeft niet nog eens een waarschuwing',()=>{
 assert.notEqual(E.message({items:[{name:'Appel',kcal:80,protein:0}],slot:'tussendoor',total:{kcal:2700},goal:doel,less:true,meals:[]}).kind,'meer');
});
test('goed: volgens schema, veel eiwit, groente of fruit; de rest krijgt de stand van de dag',()=>{
 assert.match(E.message({items:[{name:'x',kcal:450,protein:35}],name:'Ontbijt',plan:true,total:{kcal:450},goal:doel,less:true,meals:dag}).text,/Ontbijt gegeten zoals in je schema\. Je hebt vandaag nog 1750 kcal over/);
 assert.match(E.message({items:[{name:'Magere kwark',kcal:180,protein:30}],total:{kcal:180},goal:doel}).text,/30 g eiwit/);
 assert.equal(E.message({items:[{name:'Appel',kcal:80,protein:0,green:true}],total:{kcal:80},goal:doel}).kind,'goed');
 assert.equal(E.message({items:[{name:'Appeltaart',kcal:240,protein:3}],total:{kcal:240},goal:doel}).kind,'gewoon');
 assert.match(E.message({items:[{name:'Cola',kcal:100,protein:0}],total:{kcal:100,protein:0},goal:{}}).text,/Vandaag tot nu toe: 100 kcal/);
 assert.equal(E.message({items:[]}),null);
});
test('uit de echte dag: gegeten en overgeslagen maaltijden tellen niet meer als gepland',()=>{
 const r=(meal,moment,kcal,state)=>({kind:'nutrition',id:meal+moment,meal,moment,planned:{nutrients:{energy:kcal*1000}},actual:{state}});
 const view={state:{active:{nutrition:{meals:['Ontbijt','Lunch','Avondeten'].map(x=>({name:[x,x,x]}))}},records:[r('meal-1','08:00',450,'eaten'),r('meal-2','12:30',850,'missing'),r('meal-3','18:00',900,'missing')],
  foodSummary:{totals:{energy:1350000,protein:70000},goal:{totals:{energy:2200000,protein:150000}}}}};
 const m=E.fromView(view,{eatLess:true,log:{d:{extra:[{meal:'lunch',kcal:180,grams:500}]}}},K,{items:pizza,slot:'lunch',day:'d',hour:13});
 assert.notEqual(m.kind,'meer','lunch vervangen: 1350 + 900 = 2250, bijna het doel');
 const z=E.fromView(view,{eatLess:true},K,{items:pizza,slot:'ontbijt',hour:9});assert.equal(z.kind,'meer');
});
test('alle teksten in drie talen',()=>{for(const [k,v] of Object.entries(E.T))if(k==='meals')for(const x of Object.values(v))assert.equal(x.length,3);else assert.equal(v.length,3,k);});
test('een zelf ingevulde of lang voorbije maaltijd telt niet meer als gepland',()=>{
 const r=(meal,moment,kcal)=>({kind:'nutrition',id:meal,meal,moment,planned:{nutrients:{energy:kcal*1000}},actual:{state:'missing'}});
 const view={state:{active:{nutrition:{meals:['Ontbijt','Lunch','Avondeten'].map(x=>({name:[x,x,x]}))}},records:[r('meal-1','08:00',500),r('meal-2','12:30',700),r('meal-3','18:00',900)],foodSummary:{totals:{energy:1200000,protein:60000},goal:{totals:{energy:2200000}}}}};
 const lunch={eatLess:true,log:{d:{extra:[{meal:'lunch',kcal:200,grams:200},{meal:'tussendoor',kcal:350,grams:100}]}}},it=[{name:'Koek',kcal:350,protein:3}];
 assert.notEqual(E.fromView(view,lunch,K,{items:it,slot:'tussendoor',day:'d',hour:15}).kind,'meer','alleen het avondeten komt nog');
 assert.equal(E.fromView(view,{eatLess:true},K,{items:it,slot:'tussendoor',day:'d',hour:9}).kind,'meer');
});
test('boven het doel krijgt een grote extra nooit een compliment, ook niet met alleen nog een tussendoortje te gaan',()=>{
 const ribs={items:[{name:'Spareribs',kcal:1500,protein:100}],slot:'avond',total:{kcal:2750},goal:doel,meals:[{slot:'tussendoor',kcal:250}]};
 assert.match(E.message({...ribs,less:true}).text,/morgen pak je gewoon/);assert.equal(E.message(ribs).kind,'gewoon');assert.doesNotMatch(E.message(ribs).title,/Goed bezig/);
});
const rij=(meal,moment,kcal)=>({kind:'nutrition',id:meal,meal,moment,planned:{nutrients:{energy:kcal*1000}},actual:{state:'missing'}});
const dagVan=(kcal,...recs)=>({state:{active:{nutrition:{meals:['Ontbijt','Lunch','Avondeten'].map(x=>({name:[x,x,x]}))}},records:recs,foodSummary:{totals:{energy:kcal*1000,protein:0},goal:{totals:{energy:2200000}}}}});
test('het advies gaat over een maaltijd die nog komt, niet over een lunch van uren geleden',()=>{
 const m=E.fromView(dagVan(1300,rij('meal-2','12:30',900),rij('meal-3','18:00',800)),{eatLess:true},K,{items:[{name:'Taart',kcal:900,protein:9}],slot:'tussendoor',day:'d',hour:15});
 assert.match(m.text,/avondeten/);assert.doesNotMatch(m.text,/lunch/);
});
test('een koekje bij het avondeten vervangt niet het hele avondeten',()=>{
 const m=E.fromView(dagVan(2060,rij('meal-3','18:00',700)),{eatLess:true,log:{d:{extra:[{meal:'avond',kcal:160,grams:100}]}}},K,{items:[{name:'Taart',kcal:900,protein:9}],slot:'tussendoor',day:'d',hour:15});
 assert.equal(m.kind,'meer');assert.match(m.text,/avondeten/);
});
test('paprikachips is geen groente',()=>{assert.equal(E.message({items:[{name:'Paprika Chips',kcal:151,protein:2}],total:{kcal:151},goal:doel}).kind,'gewoon');});
