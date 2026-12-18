'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('./catalog.cjs'),R=require('./rig.js'),G=require('./gear.js'),X=require('./poses/index.cjs');
const words=s=>s.trim().split(/\s+/).length;
test('register: elke beschreven oefening bestaat in de bibliotheek',()=>{
 for(const s of [...Object.keys(X.poses),...Object.keys(X.texts)])assert.ok(C.bySlug(s),s);
});
test('register: geen twee gelijke bewegingen',()=>{
 const seen=new Map();for(const [s,d] of Object.entries(X.poses)){const k=JSON.stringify([d.keys,d.gear,d.view]);assert.ok(!seen.has(k),`${s} = ${seen.get(k)}`);seen.set(k,s);}
});
test('register: elke beweging kan echt en tekent zonder fouten',()=>{
 for(const [s,d] of Object.entries(X.poses)){assert.deepEqual(R.check(d),[],s);for(const p of [0,.5,1])assert.doesNotMatch(R.frame(d,p),/NaN|undefined/,s);
  for(const g of d.gear||[])assert.ok(G.ids().includes(g.id),`${s}: ${g.id}`);}
});
test('register: uitleg-regels',()=>{
 for(const [s,t] of Object.entries(X.texts))for(const l of ['nl','en','de']){const x=t[l];assert.ok(x,`${s} ${l}`);
  assert.ok(x.short&&words(x.short)<=8,`${s} ${l} short`);assert.ok(x.steps.length>=3&&x.steps.length<=5,`${s} ${l} stappen`);
  for(const st of [...x.steps,x.tip]){assert.ok(st&&words(st)<=25,`${s} ${l}: ${st}`);assert.doesNotMatch(st,/\d+\s*(kg|kilo|lbs|%)/i,s);assert.doesNotMatch(st,/genees|genezen|\bcures?\b|heilt|heilen/i,s);}}
});
test('register: klare groepen zijn compleet',()=>{
 for(const g of X.DONE){const miss=C.all().filter(e=>e.primary===g&&!(X.poses[e.slug]&&X.texts[e.slug])).map(e=>e.slug);assert.deepEqual(miss,[],g);}
});
test('register: elk groepsbestand bevat alleen oefeningen van die groep',()=>{
 for(const g of X.GROUPS)for(const s of Object.keys(require(`./poses/${X.file(g)}.js`)))assert.equal(C.bySlug(s).primary,g,s);
});
test('register: borst is geladen met al zijn 88 oefeningen',()=>{
 assert.ok(X.GROUPS.includes('chest'));assert.equal(C.all().filter(e=>e.primary==='chest'&&X.poses[e.slug]&&X.texts[e.slug]).length,88);
});
