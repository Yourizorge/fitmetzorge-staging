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

test('around 24 recipes, every text in NL/EN/DE, ingredients known, steps present',()=>{
 assert.ok(R.RECIPES.length>=22&&R.RECIPES.length<=30,String(R.RECIPES.length));
 const ids=new Set();
 for(const r of R.RECIPES){
  assert.match(r.id,/^[a-z0-9-]{3,40}$/);assert.ok(!ids.has(r.id),r.id);ids.add(r.id);
  for(const l of [0,1,2])assert.ok(typeof r.name[l]==='string'&&r.name[l].trim(),r.id+' name '+l);
  assert.ok(Object.keys(r.ing).length>=2);
  for(const [k,g] of Object.entries(r.ing)){assert.ok(R.INGR[k],r.id+': '+k);assert.ok(Number.isInteger(g)&&g>0&&g<=400,r.id+' '+k);}
  assert.ok(r.steps.length>=2&&r.steps.length<=6,r.id);
  for(const s of r.steps)for(const l of [0,1,2])assert.ok(typeof s[l]==='string'&&s[l].length>5&&s[l].length<=220,r.id+' step');
  assert.ok(Number.isInteger(r.min)&&r.min>=5&&r.min<=60);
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
 for(const x of R.RECIPES){const m=R.nutrition(x);assert.ok(m.kcal>=250&&m.kcal<=750,x.id+' '+m.kcal);}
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
