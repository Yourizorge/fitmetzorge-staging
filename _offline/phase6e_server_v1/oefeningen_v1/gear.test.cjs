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
