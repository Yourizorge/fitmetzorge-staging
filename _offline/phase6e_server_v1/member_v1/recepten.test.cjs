'use strict';
// Recepten met boodschappenlijst (Youri 2026-12-22): vaste set recepten, filters, macro's per portie,
// loggen als maaltijd en een boodschappenlijst per lid (server-side, in het ledendocument).
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('./recepten.js'),S=require('./store.cjs'),Svc=require('./service.cjs');
const A='16000000-0000-4000-8000-000000000001',O='00000000-0000-4000-8000-00000000000f';
const T=Date.UTC(2026,11,22,11);
function make(){
 const svc=Svc.create({store:S.memory(),ownerActor:O,isClient:async()=>false,isMember:()=>true,now:()=>T});
 return (actor,operation,input={})=>svc.handle(actor,{operation,...input});
}

test('about 270 recipes, every text in NL/EN/DE, ingredients known and > 0 g, steps present, unique ids',()=>{
 assert.ok(R.RECIPES.length>=255&&R.RECIPES.length<=300,String(R.RECIPES.length));
 const ids=new Set();
 for(const r of R.RECIPES){
  assert.match(r.id,/^[a-z0-9-]{3,40}$/);assert.ok(!ids.has(r.id),r.id);ids.add(r.id);
  for(const l of [0,1,2])assert.ok(typeof r.name[l]==='string'&&r.name[l].trim(),r.id+' name '+l);
  assert.ok(Object.keys(r.ing).length>=2);
  for(const [k,g] of Object.entries(r.ing)){assert.ok(R.INGR[k],r.id+': '+k);assert.ok(Number.isInteger(g)&&g>0&&g<=400,r.id+' '+k);}
  assert.ok(r.steps.length>=2&&r.steps.length<=6,r.id);
  for(const s of r.steps)for(const l of [0,1,2])assert.ok(typeof s[l]==='string'&&s[l].length>5&&s[l].length<=220,r.id+' step');
  assert.ok(Number.isInteger(r.min)&&r.min>=3&&r.min<=90,r.id);
  assert.ok(R.MEALS.includes(r.meal),r.id+' meal');
  assert.ok(typeof r.prijs==='number'&&r.prijs>=0.2&&r.prijs<=8,r.id+' prijs');
  assert.equal(r.cheap,r.prijs<2.5,r.id+' cheap follows prijs');
 }
 for(const [k,i] of Object.entries(R.INGR)){
  for(const l of [0,1,2])assert.ok(i.name[l],k);
  assert.ok(i.kcal>=0&&i.kcal<=900&&[i.protein,i.carbs,i.fat].every(x=>x>=0&&x<=100),k);
  assert.ok(i.protein+i.carbs+i.fat<=101,k);
  assert.ok(['vegan','vega','vlees','vis'].includes(i.diet),k);
 }
});

test('nutrition per portion is the sum of the ingredients (product database values)',()=>{
 const r=R.byId('havermout-banaan-kwark');
 const n=R.nutrition(r);
 // havermout 50 g, halfvolle melk 200 g, banaan 100 g, magere kwark 100 g (member_v1/foods.js values)
 assert.equal(n.grams,450);
 assert.equal(n.kcal,Math.round(370*.5+46*2+90+60));
 assert.equal(n.protein,Math.round((13.5*.5+3.5*2+1.1+10)*10)/10);
 // The foods.js values are used where the ingredient is in that list.
 const F=require('./foods.js'),oats=F.find(f=>f.name==='Havermout');
 assert.equal(R.INGR.havermout.kcal,oats.kcal);assert.equal(R.INGR.havermout.protein,oats.protein);
 // Realistic portions per meal (snacks and desserts are smaller).
 const range={ontbijt:[250,650],lunch:[300,750],avond:[350,850],snack:[100,400],toetje:[120,450]};
 for(const x of R.RECIPES){const m=R.nutrition(x),[lo,hi]=range[x.meal];assert.ok(m.kcal>=lo&&m.kcal<=hi,x.id+' '+m.kcal);}
});

test('filters: goedkoop, vegan, vegetarisch, snel (<= 15 min), veel eiwit (>= 25 g)',()=>{
 const all=R.RECIPES;
 const vegan=R.filter(all,['vegan']);assert.ok(vegan.length>=6);
 for(const r of vegan)assert.ok(Object.keys(r.ing).every(k=>R.INGR[k].diet==='vegan'),r.id);
 const vega=R.filter(all,['vega']);assert.ok(vega.length>vegan.length);
 for(const r of vega)assert.ok(Object.keys(r.ing).every(k=>['vegan','vega'].includes(R.INGR[k].diet)),r.id);
 for(const r of R.filter(all,['snel']))assert.ok(r.min<=15);
 for(const r of R.filter(all,['eiwit']))assert.ok(R.nutrition(r).protein>=25);
 for(const r of R.filter(all,['goedkoop']))assert.equal(r.cheap,true);
 assert.ok(R.filter(all,['snel']).length>=6&&R.filter(all,['eiwit']).length>=8&&R.filter(all,['goedkoop']).length>=10);
 // several filters: all must hold
 for(const r of R.filter(all,['vegan','snel']))assert.ok(r.min<=15&&R.tags(r).includes('vegan'));
 assert.deepEqual(R.filter(all,[]),all);
});

test('logItem: one diary entry per portion, values per 100 g within the store rules',()=>{
 for(const r of R.RECIPES){
  const it=R.logItem(r,0),n=R.nutrition(r);
  assert.equal(it.name,r.name[0]);assert.equal(it.grams,n.grams);
  assert.ok(Number.isInteger(it.kcal)&&it.kcal<=900);
  for(const k of ['protein','carbs','fat'])assert.equal(Math.round(it[k]*10),it[k]*10,r.id+' '+k);
  assert.ok(Math.abs(it.kcal*it.grams/100-n.kcal)<=it.grams/100+1,r.id);
  S.check({op:'food_add',day:'2026-12-22',record:{id:'r1',name:it.name,grams:it.grams,kcal:it.kcal,protein:it.protein,carbs:it.carbs,fat:it.fat}});
 }
 assert.equal(R.logItem(R.RECIPES[0],1).name,R.RECIPES[0].name[1]);
});

test('shopping list: recipes add up per ingredient, tick, clear done or all; own document only',async()=>{
 const call=make();
 let r=await call(A,'member_shop_add',{recipe:'kip-rijst-broccoli',portions:2});
 assert.equal(r.ok,true);
 const kip=r.shop.items.find(i=>i.key==='kipfilet');assert.equal(kip.grams,260);assert.equal(kip.done,false);
 r=await call(A,'member_shop_add',{recipe:'wrap-kip-groente',portions:1});
 assert.equal(r.shop.items.find(i=>i.key==='kipfilet').grams,260+R.byId('wrap-kip-groente').ing.kipfilet);
 assert.deepEqual(r.shop.recipes.map(x=>x.id),['kip-rijst-broccoli','wrap-kip-groente']);
 r=await call(A,'member_shop_tick',{key:'kipfilet',done:true});
 assert.equal(r.shop.items.find(i=>i.key==='kipfilet').done,true);
 // adding more of a ticked item makes it open again (you need more)
 r=await call(A,'member_shop_add',{recipe:'kip-rijst-broccoli',portions:1});
 assert.equal(r.shop.items.find(i=>i.key==='kipfilet').done,false);
 await call(A,'member_shop_tick',{key:'broccoli',done:true});
 r=await call(A,'member_shop_clear',{which:'done'});
 assert.equal(r.shop.items.some(i=>i.key==='broccoli'),false);assert.equal(r.shop.items.some(i=>i.key==='kipfilet'),true);
 r=await call(A,'member_shop_clear',{which:'all'});
 assert.deepEqual(r.shop,{items:[],recipes:[]});
 // bad input
 for(const [op,inp] of [['member_shop_add',{recipe:'bestaat-niet',portions:1}],['member_shop_add',{recipe:'wrap-kip-groente',portions:0}],['member_shop_add',{recipe:'wrap-kip-groente',portions:9}],
  ['member_shop_tick',{key:'kipfilet'}],['member_shop_tick',{key:'onbekend',done:true}],['member_shop_clear',{which:'x'}]])
  assert.equal((await call(A,op,inp)).code,'request_invalid',op);
 assert.deepEqual((await call(A,'member_read')).shop,{items:[],recipes:[]});
});

test('shopping list store rules: unknown keys and too many items refused',()=>{
 assert.throws(()=>S.check({op:'shop_add',recipe:'x',items:[{key:'nope',grams:10}]}));
 assert.throws(()=>S.check({op:'shop_add',recipe:'kip-rijst-broccoli',items:[{key:'kipfilet',grams:0}]}));
 assert.throws(()=>S.check({op:'shop_tick',key:'kipfilet',done:'ja'}));
 S.check({op:'shop_add',recipe:'kip-rijst-broccoli',items:[{key:'kipfilet',grams:130}]});
 S.check({op:'shop_clear',which:'all'});
});

test('shop text: grams rounded up for the shop, pieces where that is how you buy it',()=>{
 assert.equal(R.amountText({key:'ei',grams:165},0),'3 stuks');
 assert.equal(R.amountText({key:'kipfilet',grams:263},0),'270 g');
 assert.equal(R.amountText({key:'halfvolle-melk',grams:450},1),'450 ml');
 assert.equal(R.amountText({key:'ei',grams:110},1),'2 pieces');
});

test('kcal per recipe matches 4 kcal/g protein, 4 kcal/g carbs and 9 kcal/g fat within 15%',()=>{
 for(const r of R.RECIPES){const n=R.nutrition(r),e=4*n.protein+4*n.carbs+9*n.fat;assert.ok(Math.abs(e/n.kcal-1)<=0.15,r.id+': '+n.kcal+' vs '+Math.round(e));}
});

test('vegan recipes contain no animal products; vegetarian ones no meat or fish',()=>{
 // Every part of the ingredient key is checked (so 'champignons' does not count as ham).
 const animal=/^(kip\w*|kalkoen\w*|rundergehakt|gehakt|biefstuk|varkens\w*|ham|zalm|tonijn|kabeljauw|garnalen|makreel|haring|witvis|kwark|skyr|yoghurt|melk|kaas|cottage|feta|mozzarella\w*|parmezaan|roomkaas|roomboter|kookroom|ricotta|hamburger|stoofvlees|rookworst|karbonade|ei|eiwit|whey|honing|mie|pesto|krentenbol|beschuit)$/;
 const plant=new Set(['sojadrink','havermelk','sojayoghurt','soja-skyr','plantaardig-gehakt','vegan-eiwitpoeder']);
 for(const [k,i] of Object.entries(R.INGR))if(!plant.has(k)&&k.split('-').some(x=>animal.test(x)))assert.notEqual(i.diet,'vegan',k+' is an animal product');
 for(const r of R.filter(R.RECIPES,['vegan']))for(const k of Object.keys(r.ing))assert.equal(R.INGR[k].diet,'vegan',r.id+': '+k);
 for(const r of R.filter(R.RECIPES,['vega']))for(const k of Object.keys(r.ing))assert.ok(!['vlees','vis'].includes(R.INGR[k].diet),r.id+': '+k);
});

test('minimum numbers per filter and per meal',()=>{
 const n=on=>R.filter(R.RECIPES,on).length,meal=m=>R.RECIPES.filter(r=>r.meal===m).length;
 assert.ok(n(['vega'])>=50,'vega '+n(['vega']));assert.ok(n(['vegan'])>=30,'vegan '+n(['vegan']));
 assert.ok(n(['goedkoop'])>=50,'goedkoop');assert.ok(n(['snel'])>=60,'snel');assert.ok(n(['eiwit'])>=60,'eiwit');
 assert.ok(meal('ontbijt')>=35,'ontbijt '+meal('ontbijt'));assert.ok(meal('lunch')>=40,'lunch');assert.ok(meal('avond')>=60,'avond');
 assert.ok(meal('snack')>=25,'snack');assert.ok(meal('toetje')>=12,'toetje');
 for(const r of R.filter(R.RECIPES,['goedkoop']))assert.ok(r.prijs<2.5,r.id);
});

test('pick: meal filter, search by name (any language, accents ignored) and tag filters together',()=>{
 const all=R.RECIPES;
 const lunch=R.pick(all,{meal:'lunch'});assert.ok(lunch.length>=40);for(const r of lunch)assert.equal(r.meal,'lunch');
 assert.deepEqual(R.pick(all,{}),all);
 const soep=R.pick(all,{q:'  SOEP '});assert.ok(soep.length>=3);for(const r of soep)assert.match(r.name.join(' ').toLowerCase(),/soep/);
 assert.ok(R.pick(all,{q:'oatmeal'}).some(r=>r.id==='havermout-banaan-kwark'),'English name is found too');
 assert.ok(R.pick(all,{q:'haferbrei'}).some(r=>r.id==='havermout-banaan-kwark'),'German name is found too');
 assert.ok(R.pick(all,{q:'creme'}).length===R.pick(all,{q:'crème'}).length,'accents ignored');
 for(const r of R.pick(all,{meal:'avond',on:['vegan'],q:'curry'}))assert.ok(r.meal==='avond'&&R.tags(r).includes('vegan')&&/curry/i.test(r.name.join(' ')));
 assert.equal(R.pick(all,{q:'xyzxyz'}).length,0);
});

test('soort: pasta, rijst en aardappel volgen uit de ingrediënten; genoeg keuze per soort (Youri 2026-12-27)',()=>{
 assert.deepEqual(R.SOORTEN,['pasta','rijst','aardappel']);
 assert.equal(R.soort(R.byId('pasta-bolognese')),'pasta');assert.equal(R.soort(R.byId('kip-rijst-broccoli')),'rijst');
 assert.equal(R.soort(R.byId('andijviestamppot-gehakt')),'aardappel');assert.equal(R.soort(R.byId('havermout-banaan-kwark')),null);
 const n=s=>R.pick(R.RECIPES,{soort:s,meal:'avond'}).length;
 assert.ok(n('pasta')>=30,'pasta '+n('pasta'));assert.ok(n('rijst')>=30,'rijst '+n('rijst'));assert.ok(n('aardappel')>=40,'aardappel '+n('aardappel'));
 // together with the other filters and the member's diet
 for(const r of R.pick(R.RECIPES,{soort:'pasta',on:['snel'],diet:'vegetarisch'}))assert.ok(R.soort(r)==='pasta'&&r.min<=15&&R.tags(r).includes('vega'));
 assert.deepEqual(R.pick(R.RECIPES,{soort:null}),R.RECIPES);
 for(const s of R.SOORTEN)for(const l of [0,1,2])assert.ok(R.T['s_'+s][l]);
});

test('every recipe data file is served to the browser, before recepten.js',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const front=fs.readFileSync(path.join(__dirname,'../durable_local_front.cjs'),'utf8'),main=front.indexOf("'member_v1/recepten.js'");
 const files=fs.readdirSync(__dirname).filter(f=>/^recepten_data_\d+\.js$/.test(f));assert.ok(files.length>=8);
 let total=0;
 for(const f of files){const at=front.indexOf("'member_v1/"+f+"'");assert.ok(at>0&&at<main,f);total+=require('./'+f).length;}
 assert.equal(total,R.RECIPES.length,'the server reads every data file too');
});

test('no two recipes with the same name in a language',()=>{
 for(const l of [0,1,2]){const seen=new Map();for(const r of R.RECIPES){const k=r.name[l].toLowerCase();assert.ok(!seen.has(k),k+': '+r.id+' and '+seen.get(k));seen.set(k,r.id);}}
});

test('allergie: zuivel, gluten, noten en soja verbergen ook ingrediënten die het niet in hun naam hebben',()=>{
 const has=(ex,keys)=>R.pick(R.RECIPES,{excluded:[ex]}).filter(r=>Object.keys(r.ing).some(k=>keys.includes(k))).map(r=>r.id);
 const zuivel=['ricotta','feta','mozzarella-light','parmezaan','roomkaas-light','kookroom-light','roomboter','whey','pesto','cottage-cheese','kaas'];
 for(const w of ['lactose','zuivel','geen melk','dairy','lactose-intolerant','koemelkallergie'])assert.deepEqual(has(w,zuivel),[],w);
 assert.deepEqual(has('gluten',['pasta','volkoren-pasta','bloem','gnocchi','bulgur','mie','couscous','volkoren-crackers','beschuit','krentenbol','volkoren-pita','muesli','havermout','sojasaus','ketjap']),[]);
 assert.deepEqual(has('noten',['cashewnoten','walnoten','amandelen','pesto']),[]);
 assert.deepEqual(has('soja',['sojasaus','ketjap','tofu','tempeh','edamame']),[]);
 assert.deepEqual(has('notenallergie',['cashewnoten','walnoten','amandelen','pesto']),[]);
 assert.ok(R.pick(R.RECIPES,{excluded:['muskaatnoot']}).some(r=>r.ing.walnoten),'nutmeg is not a nut');
 assert.deepEqual(R.pick(R.RECIPES,{excluded:['noten']}).filter(r=>r.id==='pasta-bolognese').length,1);
 // not too wide: cauliflower is not flour, rice and potatoes stay
 const g=R.pick(R.RECIPES,{excluded:['gluten']});
 assert.ok(g.some(r=>r.ing.bloemkool));assert.ok(g.filter(r=>R.soort(r)==='rijst').length>=15&&g.filter(r=>R.soort(r)==='aardappel').length>=30);
});
