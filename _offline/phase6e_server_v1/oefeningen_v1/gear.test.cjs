'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),G=require('./gear.js'),C=require('./catalog.cjs');
const pts={hip:[130,110],sh:[95,100],hand:[100,60],bar:[100,59],foot:[170,168]};
test('gear: elk materiaal uit de bibliotheek heeft een tekening',()=>{
 for(const e of new Set(C.all().map(x=>x.equipment))){const ids=G.forEquipment(e);assert.ok(ids.length,e);for(const id of ids)assert.ok(G.ids().includes(id),id);}
});
test('gear: elke tekening is geldig',()=>{
 for(const id of G.ids()){const o=G.draw({id,at:id==='dip_bars'?[100,90]:undefined},pts),s=o.back+o.mid+o.front;assert.ok(s.length>20,id);assert.doesNotMatch(s,/NaN|undefined/,id);}
});
test('gear: onbekend materiaal geeft een duidelijke fout',()=>{assert.throws(()=>G.draw({id:'zweefding'},pts),/zweefding/);});
test('gear: machine-onderdelen voor benen en rug tekenen zonder fouten',()=>{
 const pts={hip:[110,120],sh:[100,80],hand:[130,90],foot:[160,100],bar:[130,88]};
 for(const it of [{id:'seat',at:[110,126],back:[96,90,-80]},{id:'pad',at:[120,110],angle:20,leg:true},{id:'roller',at:'foot',pivot:[140,120]},{id:'leg_press',at:'foot',seat:[100,130]}]){
  const o=G.draw(it,pts);assert.doesNotMatch(o.back+o.mid+o.front,/NaN|undefined/,it.id);assert.ok((o.back+o.front).length>20,it.id);}
});
test('gear: kleine schijf (r<5) tekent geen negatieve ring',()=>{
 const G=require('./gear.js');const s=[{id:'barbell',at:[100,100],r:4},{id:'lever',at:[100,100],r:3}].map(i=>{const o=G.draw(i,{});return o.back+o.mid+o.front;}).join('');
 assert.doesNotMatch(s,/r="-/);
});
