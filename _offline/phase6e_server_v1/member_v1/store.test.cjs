'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs');
const A='16000000-0000-4000-8000-000000000001',T=Date.UTC(2026,11,18,12);
const msg=(id,extra={})=>({id,from:'lid',text:'Hoi Youri',at:T,seen:false,...extra});

test('rejects unknown ops and bad values',async()=>{
 const s=S.memory();
 for(const m of [{op:'magic'},{op:'water',day:'2026-12-18',ml:-1},{op:'water',day:'2026-12-18',ml:10001},{op:'water',day:'18-12-2026',ml:250},
  {op:'water',day:'2026-12-18',ml:'250'},{op:'steps',day:'2026-12-18',steps:100001},{op:'sore',day:'2026-12-18',value:11},
  {op:'body_put',record:{day:'2026-12-18',weight:19,waist:null,chest:null,hips:null}},{op:'body_put',record:{day:'2026-12-18',weight:null,waist:null,chest:null,hips:null}},
  {op:'goals',water:0,steps:8000},{op:'msg_put',record:msg('a',{from:'hacker'})},{op:'msg_put',record:msg('a',{text:''})},
  {op:'msg_put',record:msg('a',{text:'x'.repeat(1001)})},{op:'water',day:'2026-12-18',ml:250,extra:1}])
  await assert.rejects(s.apply(A,0,[m]),/mutation_invalid/,JSON.stringify(m));
 await assert.rejects(s.apply('not-a-key',0,[{op:'water',day:'2026-12-18',ml:250}]),/request_invalid/);
});
test('trackers set per day, body replaces same day, goals',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'water',day:'2026-12-18',ml:750},{op:'steps',day:'2026-12-18',steps:6420},{op:'sore',day:'2026-12-18',value:3},
  {op:'body_put',record:{day:'2026-12-18',weight:72.4,waist:80,chest:null,hips:null}},{op:'goals',water:2500,steps:10000}]);
 await s.apply(A,1,[{op:'water',day:'2026-12-18',ml:1000},{op:'body_put',record:{day:'2026-12-18',weight:72.1,waist:null,chest:null,hips:null}}]);
 const d=await s.load(A);
 assert.deepEqual([d.water,d.steps,d.sore,d.body,d.goals,d.revision],[{'2026-12-18':1000},{'2026-12-18':6420},{'2026-12-18':3},
  [{day:'2026-12-18',weight:72.1,waist:null,chest:null,hips:null}],{water:2500,steps:10000},2]);
 await assert.rejects(s.apply(A,0,[{op:'water',day:'2026-12-18',ml:1}]),/store_conflict/);
});
test('day maps and body keep only the newest LIMITS entries',async()=>{
 const s=S.memory();let rev=0;
 const day=i=>new Date(Date.UTC(2025,0,1)+i*86400000).toISOString().slice(0,10);
 const n=S.LIMITS.days+3;
 for(let i=0;i<n;i+=50){const muts=[];for(let j=i;j<Math.min(n,i+50);j++)muts.push({op:'water',day:day(j),ml:100});rev=await s.apply(A,rev,muts);}
 const d=await s.load(A);
 assert.equal(Object.keys(d.water).length,S.LIMITS.days);assert.equal(d.water[day(0)],undefined);assert.equal(d.water[day(n-1)],100);
});
test('messages: duplicate id conflicts, seen per sender, oldest evicted',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'msg_put',record:msg('a')},{op:'msg_put',record:msg('b',{from:'youri'})}]);
 await assert.rejects(s.apply(A,1,[{op:'msg_put',record:msg('a')}]),/store_conflict/);
 await s.apply(A,1,[{op:'msg_seen',from:'youri'}]);
 let d=await s.load(A);
 assert.deepEqual(d.messages.map(m=>[m.id,m.seen]),[['a',false],['b',true]]);
 const many=[];for(let i=0;i<S.LIMITS.messages;i++)many.push({op:'msg_put',record:msg('x'+i)});
 let rev=2;for(let i=0;i<many.length;i+=50)rev=await s.apply(A,rev,many.slice(i,i+50));
 d=await s.load(A);assert.equal(d.messages.length,S.LIMITS.messages);assert.equal(d.messages[0].id,'x0');
});
test('remote driver checks revision and maps errors',async()=>{
 const docs=new Map();
 const call=async r=>{if(r.op==='load')return {ok:true,doc:docs.get(r.key)||null};if(r.op==='put'){const cur=docs.get(r.key)?.revision||0;if(cur!==r.revision)return {ok:false,code:'store_conflict'};docs.set(r.key,r.doc);return {ok:true,revision:r.revision+1};}
  if(r.op==='list')return {ok:true,docs:[...docs].map(([key,doc])=>({key,doc}))};};
 const s=S.remote(call);
 assert.equal(await s.apply(A,0,[{op:'water',day:'2026-12-18',ml:250}]),1);
 await assert.rejects(s.apply(A,0,[{op:'water',day:'2026-12-18',ml:250}]),/store_conflict/);
 assert.equal((await s.list())[0].doc.water['2026-12-18'],250);
 await assert.rejects(S.remote(async()=>({ok:false,code:'boom'})).load(A),/store_unavailable/);
});
test('dagboek: sets, training klaar en maaltijden per dag',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'set_put',day:'2026-12-18',key:'workout-1:row:1',load:22.5,reps:10,rpe:7},
  {op:'meal_put',day:'2026-12-18',key:'meal-1:rice',state:'eaten',grams:150},{op:'workout_done',day:'2026-12-18',workout:'workout-1'},{op:'workout_done',day:'2026-12-18',workout:'workout-1'}]);
 let d=await s.load(A);
 assert.deepEqual(d.log['2026-12-18'],{sets:{'workout-1:row:1':{load:22.5,reps:10,rpe:7}},done:['workout-1'],meals:{'meal-1:rice':{state:'eaten',grams:150}}});
 await s.apply(A,1,[{op:'set_remove',day:'2026-12-18',key:'workout-1:row:1'},{op:'meal_put',day:'2026-12-18',key:'meal-1:rice',state:'missing',grams:null}]);
 d=await s.load(A);assert.deepEqual(d.log['2026-12-18'].sets,{});assert.deepEqual(d.log['2026-12-18'].meals,{});
 for(const bad of [{op:'set_put',day:'2026-12-18',key:'x',load:null,reps:null,rpe:null},{op:'set_put',day:'2026-12-18',key:'x',load:-1,reps:5,rpe:null},
  {op:'set_put',day:'2026-12-18',key:'x',load:10,reps:2.5,rpe:null},{op:'set_put',day:'2026-12-18',key:'x',load:10,reps:5,rpe:7.3},
  {op:'meal_put',day:'2026-12-18',key:'m',state:'eaten',grams:null},{op:'meal_put',day:'2026-12-18',key:'m',state:'not_eaten',grams:5},
  {op:'workout_done',day:'18-12-2026',workout:'w'},{op:'set_put',day:'2026-12-18',key:'bad key',load:1,reps:1,rpe:null}])
  await assert.rejects(s.apply(A,2,[bad]),/mutation_invalid/,JSON.stringify(bad));
});
test('dagboek houdt alleen de nieuwste LIMITS.logDays dagen',async()=>{
 const s=S.memory();let rev=0;const day=i=>new Date(Date.UTC(2025,0,1)+i*86400000).toISOString().slice(0,10);const n=S.LIMITS.logDays+2;
 for(let i=0;i<n;i+=50){const m=[];for(let j=i;j<Math.min(n,i+50);j++)m.push({op:'workout_done',day:day(j),workout:'w'});rev=await s.apply(A,rev,m);}
 const d=await s.load(A);assert.equal(Object.keys(d.log).length,S.LIMITS.logDays);assert.equal(d.log[day(0)],undefined);
});
test('eten toevoegen: extra eten per dag en eigen producten (barcode)',async()=>{
 const s=S.memory(),D='2026-12-18';
 const food=(o={})=>({id:'f1',name:'Havermout',grams:60,kcal:370,protein:13.5,carbs:59,fat:7,...o});
 await s.apply(A,0,[{op:'food_add',day:D,record:food()},{op:'food_add',day:D,record:food({id:'f2',name:'Banaan',grams:120,kcal:89,protein:1.1,carbs:20,fat:0.3})}]);
 let d=await s.load(A);assert.deepEqual(d.log[D].extra.map(x=>x.id),['f1','f2']);assert.equal(d.log[D].extra[0].name,'Havermout');
 await s.apply(A,1,[{op:'food_remove',day:D,id:'f1'}]);d=await s.load(A);assert.deepEqual(d.log[D].extra.map(x=>x.id),['f2']);
 await assert.rejects(s.apply(A,2,[{op:'food_add',day:D,record:food({id:'f2'})}]),/store_conflict/);
 const prod=(o={})=>({barcode:'8710400000005',name:'Kwark mager',kcal:56,protein:9,carbs:4,fat:0.2,...o});
 await s.apply(A,2,[{op:'product_put',record:prod()},{op:'product_put',record:prod({name:'Magere kwark'})}]);
 d=await s.load(A);assert.equal(d.products.length,1);assert.equal(d.products[0].name,'Magere kwark');
 for(const bad of [food({grams:0}),food({grams:5001}),food({name:''}),food({name:'x'.repeat(81)}),food({kcal:901}),food({protein:101}),food({fat:1.25}),food({id:'bad id'}),{...food(),extra:1}])
  await assert.rejects(s.apply(A,3,[{op:'food_add',day:D,record:bad}]),/mutation_invalid/);
 for(const bad of [prod({barcode:'123'}),prod({barcode:'12345678901234567'}),prod({barcode:'abcdefgh'}),prod({kcal:-1})])
  await assert.rejects(s.apply(A,3,[{op:'product_put',record:bad}]),/mutation_invalid/);
});
// ---- Browsertest nepklanten 2026-12-22: new intake answers ----
const okM=m=>{try{S.check(m);return true;}catch{return false;}};
test('intake: goal balans, 15 minutes, flexitarisch and the after-birth details (only with the pregnancy yes) are accepted',()=>{
 const H={bp:false,heart:false,diabetes:false,meds:false,pregnant:true};
 const r={goal:'balans',level:'beginner',days:2,place:'thuis_niets',minutes:15,food:'flexitarisch',meals:4,wish:'',at:T,health:H};
 assert.equal(okM({op:'intake_put',record:r}),true);
 assert.equal(okM({op:'intake_put',record:{...r,postpartum:{state:'bevallen',weeks:8,diastase:true,pelvic:null}}}),true);
 assert.equal(okM({op:'intake_put',record:{...r,health:{...H,pregnant:false},postpartum:{state:'bevallen',weeks:8,diastase:null,pelvic:null}}}),false,'no after-birth details without the yes');
 assert.equal(okM({op:'intake_put',record:{...r,postpartum:{state:'bevallen',weeks:300,diastase:null,pelvic:null}}}),false);
 assert.equal(okM({op:'ai_prefs',kind:'training',prefs:{goal:null,level:null,days:2,place:null,likes:null,dislikes:null,minutes:30}}),true);
 assert.equal(okM({op:'ai_prefs',kind:'nutrition',prefs:{goal:null,likes:null,dislikes:null,meals:3,minutes:30}}),false);
});
