'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const K=require('./kit.js');
const rec=(workout,day,exercise,index,actual={load:null,reps:null,rir:null,rpe:null})=>({id:`${workout}:${exercise}:${index}`,kind:'training',workout,day,exercise,label:[exercise,exercise,exercise],index,
 planned:{reps:{min:8,max:10}},actual});
test('route only answers #lid and falls back to vandaag',()=>{
 assert.equal(K.route('#eigenaar/dashboard'),null);assert.equal(K.route(''),null);
 assert.deepEqual(K.route('#lid'),{screen:'vandaag',a:null,b:null});
 assert.deepEqual(K.route('#lid/bezig/workout-1/2'),{screen:'bezig',a:'workout-1',b:'2'});
 assert.deepEqual(K.route('#lid/hack'),{screen:'vandaag',a:null,b:null});
 assert.equal(K.href('bezig','workout-1',0),'#lid/bezig/workout-1/0');
});
test('formatters',()=>{
 assert.deepEqual([K.thousands(6420),K.litres(1600),K.litres(2000),K.sleepText(440),K.kcal(1800000),K.grams(62000),K.pct(3,4),K.pct(5,4),K.pct(1,0)],
  ['6.420','1,6','2','7u 20',1800,62,75,100,0]);
 assert.deepEqual([K.greetingKey(7),K.greetingKey(13),K.greetingKey(20)],['morning','afternoon','evening']);
 assert.deepEqual(K.weekOf('2026-12-17'),['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-19','2026-12-20']);
 assert.equal(K.dateText('2026-12-17',0),'Donderdag 17 december');
});
test('workouts group sets per exercise and find the next unfinished one',()=>{
 const records=[rec('workout-1','mon','row',2,{load:20,reps:10,rir:null,rpe:null}),rec('workout-1','mon','row',1,{load:20,reps:10,rir:null,rpe:null}),
  rec('workout-2','wed','squat',1),{id:'meal-1:rice',kind:'nutrition'}];
 const list=K.workouts(records,[{day:'mon',seconds:600,exercises:[{exercise:'row',rest:90}]}]);
 assert.deepEqual(list.map(w=>[w.id,w.letter,w.total,w.recorded,w.seconds]),[['workout-1','A',2,2,600],['workout-2','B',1,0,null]]);
 assert.deepEqual(list[0].exercises[0].sets.map(s=>s.index),[1,2]);assert.equal(list[0].exercises[0].rest,90);
 assert.equal(K.nextWorkout(list).id,'workout-2');
});
test('chart scales points into the box',()=>{
 const c=K.chart([{day:'2026-12-01',value:80},{day:'2026-12-11',value:78}],340,120,10);
 assert.equal(c.path,'M10 10 L330 110');assert.equal(K.chart([],1,1).path,'');
});
test('overlay legt het dagboek over het plan (sets per week, maaltijden per dag)',()=>{
 const t={id:'workout-1:row:1',kind:'training',workout:'workout-1',actual:{load:null,reps:null,rir:null,rpe:null}};
 const t2={id:'workout-1:row:2',kind:'training',workout:'workout-1',actual:{load:null,reps:null,rir:null,rpe:null}};
 const n={id:'meal-1:rice',kind:'nutrition',meal:'meal-1',planned:{per100:{energy:130000,protein:2000,carb:28000,fat:1000}},actual:{state:'missing',grams:null}};
 const view={version:3,state:{records:[t,t2,n],foodSummary:{totals:null,goal:{totals:{energy:1}}}}};
 const log={'2026-12-14':{sets:{'workout-1:row:1':{load:20,reps:10,rpe:7}},done:['workout-1'],meals:{'meal-1:rice':{state:'eaten',grams:100}}},
  '2026-12-17':{sets:{'workout-1:row:2':{load:22.5,reps:8,rpe:null}},done:[],meals:{'meal-1:rice':{state:'eaten',grams:150}}},
  '2026-12-07':{sets:{'workout-1:row:1':{load:99,reps:1,rpe:null}},done:['workout-1'],meals:{}}};
 const v=K.overlay(view,log,'2026-12-17');
 assert.deepEqual(v.state.records.map(r=>r.actual),[{load:20,reps:10,rir:null,rpe:7},{load:22.5,reps:8,rir:null,rpe:null},{state:'eaten',grams:150}]);
 assert.deepEqual(v.state.foodSummary.totals,{energy:195000,protein:3000,carb:42000,fat:1500});
 assert.deepEqual(v.state.finishedWorkouts,['workout-1']);
 assert.equal(view.state.records[0].actual.load,null); // original untouched
 assert.equal(K.overlay(view,{},'2026-12-21').state.foodSummary.totals,null);
 assert.deepEqual(K.overlay(view,null,'2026-12-21').state.records[2].actual,{state:'missing',grams:null});
});
test('setDayOf vindt de dag van deze week waarop een set staat',()=>{
 const log={'2026-12-14':{sets:{a:{}}},'2026-12-16':{sets:{a:{},b:{}}},'2026-12-07':{sets:{c:{}}}};
 assert.equal(K.setDayOf(log,'a','2026-12-17'),'2026-12-16');assert.equal(K.setDayOf(log,'b','2026-12-17'),'2026-12-16');
 assert.equal(K.setDayOf(log,'c','2026-12-17'),null);assert.equal(K.setDayOf(null,'a','2026-12-17'),null);
});
test('eaten: lijst van wat vandaag gegeten is, met gram en kcal',()=>{
 const n=(id,meal,state,grams)=>({id,kind:'nutrition',meal,moment:'08:00',label:[id],planned:{per100:{energy:130000}},actual:{state,grams}});
 const list=K.eaten([n('a','meal-1','eaten',150),n('b','meal-1','not_eaten',0),n('c','meal-2','missing',null),{id:'t',kind:'training'}]);
 assert.deepEqual(list,[{id:'a',meal:'meal-1',label:['a'],grams:150,kcal:195}]);
 assert.deepEqual(K.eaten([]),[]);
});
test('bestLifts: beste set per oefening uit het hele dagboek, met datum',()=>{
 const r=(id,ex)=>({id,kind:'training',exercise:ex,label:[ex],unit:'kg'});
 const records=[r('w1:row:1','row'),r('w1:row:2','row'),r('w1:sq:1','squat')];
 const log={'2026-11-02':{sets:{'w1:row:1':{load:30,reps:10,rpe:null}}},'2026-12-14':{sets:{'w1:row:2':{load:25,reps:8,rpe:7},'w1:sq:1':{load:null,reps:12,rpe:null},'gone:x:1':{load:99,reps:9,rpe:null}}}};
 assert.deepEqual(K.bestLifts(records,log),[{exercise:'row',label:['row'],unit:'kg',load:30,reps:10,day:'2026-11-02'}]);
 assert.deepEqual(K.bestLifts(records,null),[]);
});
test('portion: duidelijke reden bij een foute portie',()=>{
 assert.deepEqual([K.portion('150'),K.portion(' 80 '),K.portion('150,5'),K.portion('0'),K.portion(''),K.portion('6000'),K.portion('abc')],
  [{grams:150},{grams:80},{error:'portionWhole'},{error:'portionMin'},{error:'portionMin'},{error:'portionMax'},{error:'portionWhole'}]);
});
test('voedingslijst: zoeken op naam (zonder accenten), eigen producten eerst bij barcode',()=>{
 const own=[{barcode:'8710400000005',name:'Magere kwark (eigen)',kcal:56,protein:9,carbs:4,fat:0.2}];
 const r=K.searchFoods('kip',own);assert.ok(r.length>0&&r.length<=8);assert.ok(r[0].name.toLowerCase().startsWith('kip'));
 assert.ok(K.searchFoods('Kwark',own).some(x=>x.name==='Magere kwark (eigen)'));
 assert.ok(K.searchFoods('creme',[]).length===0||K.searchFoods('crème',[]).length===K.searchFoods('creme',[]).length);
 assert.deepEqual(K.searchFoods('a',own),[]);
 assert.equal(K.findBarcode('8710400000005',own).name,'Magere kwark (eigen)');assert.equal(K.findBarcode('123',own),null);
 for(const f of K.FOODS){assert.ok(f.name&&Number.isSafeInteger(f.kcal)&&f.kcal<=900);for(const k of ['protein','carbs','fat'])assert.ok(f[k]>=0&&f[k]<=100&&Math.round(f[k]*10)===f[k]*10,f.name+' '+k);}
 assert.ok(K.FOODS.length>=40);
});
test('extra eten telt mee in het totaal en in de lijst van vandaag',()=>{
 const view={state:{records:[],foodSummary:{goals:{}}}};
 const log={'2026-12-18':{sets:{},done:[],meals:{},extra:[{id:'f1',name:'Havermout',grams:50,kcal:370,protein:13.5,carbs:59,fat:7}]}};
 const v=K.overlay(view,log,'2026-12-18');
 assert.deepEqual(v.state.foodSummary.totals,{energy:185000,protein:6750,carb:29500,fat:3500});
 assert.deepEqual(K.eaten([],log['2026-12-18'].extra),[{id:'f1',extra:true,meal:null,slot:null,label:null,name:'Havermout',grams:50,kcal:185}]);
 assert.equal(K.eaten([],[{id:'f2',name:'Kwark',grams:100,kcal:60,protein:10,carbs:4,fat:0,meal:'ontbijt'}])[0].slot,'ontbijt');
 assert.deepEqual([7,12,16,19,23].map(K.slotNow),['ontbijt','lunch','tussendoor','avond','tussendoor']);
 assert.equal(K.foodKcal({kcal:370},50),185);
});
test('productInput: nieuw product van de verpakking overnemen',()=>{
 assert.deepEqual(K.productInput({barcode:'8710400000005',name:' Kwark ',kcal:'56',protein:'9,2',carbs:'4',fat:''}),
  {product:{barcode:'8710400000005',name:'Kwark',kcal:56,protein:9.2,carbs:4,fat:0}});
 assert.deepEqual(K.productInput({barcode:'1',name:'',kcal:'56',protein:'9',carbs:'4',fat:'0'}),{error:'productName'});
 assert.deepEqual(K.productInput({barcode:'1',name:'K',kcal:'abc',protein:'9',carbs:'4',fat:'0'}),{error:'productKcal'});
 assert.deepEqual(K.productInput({barcode:'1',name:'K',kcal:'56',protein:'101',carbs:'4',fat:'0'}),{error:'productMacro'});
 assert.deepEqual(K.productInput({barcode:'1',name:'K',kcal:'56',protein:'9.25',carbs:'4',fat:'0'}).product.protein,9.3);
});
test('badges: alle 10 in vaste volgorde, behaald met datum, anders voortgang',()=>{
 const a={streak:{current:2,best:3},achievements:[{id:'train-1',title:'Eerste training',at:Date.UTC(2026,11,3,9)}],
  next:[{id:'train-10',title:'10 trainingen'},{id:'streak-4',title:'4 weken op rij'},{id:'month-1',title:'Eerste trainingsmaand'}]};
 const b=K.badges(a);
 assert.deepEqual(b.map(x=>x.id),['train-1','train-10','streak-4','month-1']);
 assert.deepEqual(b[0],{id:'train-1',title:'Eerste training',first:'1e',kind:'train',earned:true,day:'2026-12-03',now:null,goal:1});
 assert.deepEqual(b[2],{id:'streak-4',title:'4 weken op rij',first:'1e',kind:'streak',earned:false,day:null,now:3,goal:4});
 assert.equal(b[3].kind,'month');assert.deepEqual(K.badges(null),[]);
});
test('mini-Youri: vaste houdingen als svg, onbekend valt terug op lift',()=>{
 for(const p of ['lift','flame','cal','cheer']){const s=K.mini(p);assert.match(s,/^<svg [^>]*viewBox="0 0 64 64"/);assert.match(s,/aria-hidden="true"/);assert.ok(!/<script|on\w+=/i.test(s));}
 assert.equal(K.mini('nope'),K.mini('lift'));assert.notEqual(K.mini('flame'),K.mini('lift'));
 assert.equal(K.badgePose('train-1'),'lift');assert.equal(K.badgePose('train-100'),'cheer');assert.equal(K.badgePose('streak-12'),'flame');assert.equal(K.badgePose('month-1'),'cal');
});
test('an own (or Youri AI) schema replaces the plan rows; the diary still counts',()=>{
 const tr={id:'workout-1:row:1',kind:'training',workout:'workout-1',day:'mon',exercise:'x',actual:{load:null,reps:null,rir:null,rpe:null}};
 const nu={id:'meal-1:rice',kind:'nutrition',meal:'meal-1',planned:{per100:{energy:130000,protein:2000,carb:28000,fat:1000}},actual:{state:'missing',grams:null}};
 const view={version:3,state:{records:[tr,nu],active:{training:{sessions:[]},nutrition:{meals:[{name:'Rijst'}]}},foodSummary:{totals:null,goal:{totals:{energy:1}}}}};
 const plans={training:{id:'own-a',name:'Mijn schema',source:'zelf',days:[{day:'tue',exercises:[{slug:'push-ups',sets:2,reps:{min:8,max:12},rest:90,load:null}]}]},
  nutrition:{id:'ai-b',name:'Eten',source:'ai',kcal:500,meals:[{name:'Ontbijt',moment:'08:00',items:[{name:'Havermout',grams:50,kcal:200,protein:7,carbs:30,fat:4}]}]}};
 const log={'2026-12-15':{sets:{'own:own-a:tue:0:1':{load:null,reps:10,rpe:null}},done:[],meals:{'own:ai-b:0:0':{state:'eaten',grams:100}}}};
 const v=K.overlay(view,log,'2026-12-15',plans);
 const list=K.workouts(v.state.records,v.state.active.training.sessions);
 assert.equal(list.length,1);assert.equal(list[0].day,'tue');assert.equal(list[0].total,2);assert.equal(list[0].recorded,1);
 assert.equal(list[0].exercises[0].exercise,'push-ups');assert.equal(list[0].exercises[0].rest,90);
 assert.deepEqual(list[0].exercises[0].sets[0].planned,{load:null,reps:{min:8,max:12}});
 const meals=K.meals(v.state.records);
 assert.equal(meals.length,1);assert.equal(meals[0].id,'meal-1');assert.equal(meals[0].moment,'08:00');
 assert.equal(meals[0].items[0].planned.per100.energy,400000);assert.equal(meals[0].items[0].planned.grams,50);
 assert.deepEqual(v.state.active.nutrition.meals[0].name,['Ontbijt','Ontbijt','Ontbijt']);
 assert.equal(v.state.foodSummary.totals.energy,400000);assert.equal(v.state.foodSummary.goal.totals.energy,500000);
 assert.equal(K.overlay(view,log,'2026-12-15',null).state.records.length,2); // no own plan: unchanged
 assert.equal(view.state.records.length,2);
});

test('chatBlocks: AI text becomes headings, lists and paragraphs (plain text, nothing as HTML)',()=>{
 const t='Kort gezegd: eet eerst.\n\nSupplementen bij dit schema\nEten gaat voor.\n- Creatine: 3-5 g per dag.\n- **Vitamine D**: 10 microgram.\n\nMijn volgorde:\n1. Stappen eerst.\n2. Daarna rustig fietsen.\n\n<b>geen html</b>';
 assert.deepEqual(K.chatBlocks(t),[
  {type:'p',text:'Kort gezegd: eet eerst.'},
  {type:'h',text:'Supplementen bij dit schema'},
  {type:'p',text:'Eten gaat voor.'},
  {type:'ul',items:['Creatine: 3-5 g per dag.','Vitamine D: 10 microgram.']},
  {type:'p',text:'Mijn volgorde:'},
  {type:'ol',items:['Stappen eerst.','Daarna rustig fietsen.']},
  {type:'p',text:'<b>geen html</b>'}]);
 assert.deepEqual(K.chatBlocks('Hoi!'),[{type:'p',text:'Hoi!'}]);
 assert.deepEqual(K.chatBlocks('Slaap'),[{type:'p',text:'Slaap'}]); // a lone short line is no heading
 assert.deepEqual(K.chatBlocks(''),[]);
 assert.deepEqual(K.chatBlocks('Regel een\nregel twee'),[{type:'p',text:'Regel een\nregel twee'}]);
});
test('barcode scannen alleen bij Pro, Youri AI, Personal Coaching of de eigenaar',()=>{
 assert.equal(K.canScan(null),false);
 assert.equal(K.canScan({tier:'free',source:null}),false);
 assert.equal(K.canScan({tier:'pro',source:'subscription'}),true);
 assert.equal(K.canScan({tier:'ai',source:'trial'}),true);
 assert.equal(K.canScan({tier:'ai',source:'complimentary'}),true);
 assert.equal(K.canScan({tier:'free',source:'personal_coaching'}),true);
 assert.equal(K.canScan({tier:'free',source:null,isOwner:true}),true);
});
test('catalog: own and basic foods first, then catalog products without doubles; a product is logged with brand and whole kcal (Youri 2026-12-22)',()=>{
 const local=[{name:'Magere kwark',kcal:60,protein:10,carbs:4,fat:0.2}];
 const remote=[{barcode:'1',name:'Magere kwark',brand:'Milbona',unit:'g',kcal:52.4,protein:9.1,carbs:3.5,fat:0.2,source:'off'},
  {barcode:'2',name:'Magere kwark',brand:'Milbona',unit:'g',kcal:52.4,protein:9.1,carbs:3.5,fat:0.2,source:'off'},
  {barcode:'3',name:'Skyr',brand:'Arla',unit:'g',kcal:63,protein:11,carbs:4,fat:0.2,source:'off'}];
 const all=K.mergeFoods(local,remote,20);
 assert.deepEqual(all.map(x=>x.name+'|'+(x.brand||'')),['Magere kwark|','Magere kwark|Milbona','Skyr|Arla']);
 assert.equal(K.mergeFoods(local,remote,2).length,2);
 assert.equal(K.foodKey(remote[0]),'1');assert.equal(K.foodKey(local[0]),'Magere kwark');
 const it=K.logItem(remote[0]);
 assert.deepEqual(it,{name:'Magere kwark · Milbona',kcal:52,protein:9.1,carbs:3.5,fat:0.2});
 assert.equal(K.logItem({name:'x'.repeat(78),brand:'Merk',kcal:1,protein:0,carbs:0,fat:0}).name.length,80);
});
test('recently added: newest first, one row per product, with the last portion (Youri 2026-12-22)',()=>{
 const e=(id,name,grams,kcal=100)=>({id,name,grams,kcal,protein:1,carbs:2,fat:3});
 const log={'2026-12-20':{extra:[e('a','Skyr · Arla',150),e('b','Banaan',120)]},'2026-12-22':{extra:[e('c','Skyr · Arla',200)]},'2026-12-21':{sets:{}}};
 const r=K.recentFoods(log,5);
 assert.deepEqual(r.map(x=>[x.name,x.grams]),[['Skyr · Arla',200],['Banaan',120]]);
 assert.deepEqual(Object.keys(r[0]).sort(),['carbs','fat','grams','kcal','name','protein','recent']);
 assert.equal(K.recentFoods(log,1).length,1);assert.deepEqual(K.recentFoods(null,5),[]);
});
test('a product the member saved wins over the same barcode from the catalog (review 2026-12-22)',()=>{
 const own=[{barcode:'8710400000001',name:'Mijn melk',kcal:46,protein:3.5,carbs:4.7,fat:1.5,own:true}];
 const r=K.mergeFoods(own,[{barcode:'08710400000001',name:'Halfvolle melk',brand:'Campina',kcal:46,protein:3.5,carbs:4.7,fat:1.5,source:'off'}]);
 assert.deepEqual(r.map(x=>x.name),['Mijn melk']);
});
test('nepklanten 2026-12-22: no test dish ("Rijst-bonenkom", "Rijst (test)") for a member without a nutrition schema',()=>{
 const view={state:{active:{nutrition:{meals:[{name:['Rijst-bonenkom','Rice and beans','Reis']}]}},foodSummary:{goal:{totals:{energy:2000000,protein:60000}}},
  records:[{id:'t1',kind:'training',workout:'w',exercise:'squat',planned:{}},{id:'n1',kind:'nutrition',meal:'meal-1',moment:'08:00',label:['Rijst (test)','Rice (test)','Reis (test)'],planned:{grams:100,per100:{energy:1},nutrients:{energy:1}}}]}};
 const v=K.overlay(view,{},'2026-12-22',{training:null,nutrition:null,history:[]});
 assert.equal(v.state.records.some(r=>r.kind==='nutrition'),false);assert.equal(v.state.records.length,1);
 assert.equal(v.state.active.nutrition,undefined);assert.equal(v.state.foodSummary.goal,undefined);
 assert.equal(K.meals(v.state.records).length,0);
 assert.equal(K.overlay(view,{},'2026-12-22').state.records.length,2,'no member document known: unchanged');
 const own={nutrition:{id:'own-1',name:'Eten',kcal:500,meals:[{name:'Ontbijt',moment:'08:00',items:[{name:'Havermout',grams:100,kcal:370,protein:13,carbs:60,fat:7}]}]}};
 assert.deepEqual(K.meals(K.overlay(view,{},'2026-12-22',own).state.records).flatMap(m=>m.items.map(r=>r.label[0])),['Havermout']);
});
test('steps as typed: thousands separators are fine (testklanten 2026-12-22)',()=>{
 assert.deepEqual(['4.500','4,500','4 500','12000'].map(K.stepsIn),[4500,4500,4500,12000]);
 assert.ok(Number.isNaN(K.stepsIn(''))&&Number.isNaN(K.stepsIn('veel')));
});
test('basic foods without a brand (BLS) come before brands with the same name',()=>{
 const f=(name,brand,source,barcode)=>({name,brand,source,barcode,kcal:200,protein:20,carbs:0,fat:12,unit:'g',size:''});
 const r=K.mergeFoods([],[f('Zalm','AH','off','08710400000001'),f('Zalmsalade','Johma','off','08710400000002'),f('Gerookte zalm','','bls',''),f('Zalm, rauw','','bls',''),f('Zalm, uit de oven','','bls','')],30,'zalm').map(x=>x.name);
 assert.deepEqual(r.slice(0,3),['Zalm, rauw','Zalm, uit de oven','Zalm']);
});
test('a brand that is already in the name is not written twice (Youri 2026-12-29)',()=>{
 const v={kcal:236,protein:9,carbs:27,fat:10};
 assert.equal(K.logItem({name:'DR.OETKER RISTORANTE Diavola',brand:'DR.OETKER RISTORANTE',...v}).name,'DR.OETKER RISTORANTE Diavola');
 assert.equal(K.logItem({name:'Skyr naturel',brand:'Arla',...v}).name,'Skyr naturel · Arla');
 assert.equal(K.logItem({name:'Sinasappel',brand:'Sina',...v}).name,'Sinasappel · Sina');
 const log={'2026-12-29':{extra:[{name:'DR.OETKER RISTORANTE Diavola · DR.OETKER RISTORANTE',...v,grams:350},{name:'Skyr naturel · Arla',...v,grams:200}]}};
 assert.deepEqual(K.recentFoods(log).map(x=>x.name),['Skyr naturel · Arla','DR.OETKER RISTORANTE Diavola']);
});
