'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),C=require('./catalog.cjs');
test('catalog: 901 unieke oefeningen met Engelse naam',()=>{
 const a=C.all();assert.equal(a.length,901);assert.equal(new Set(a.map(e=>e.slug)).size,901);
 for(const e of a){assert.ok(e.name_en.trim(),e.slug);assert.ok(e.equipment,e.slug);}
 assert.equal(C.groups().length,16);assert.equal(C.bySlug('barbell-bench-press').name_en,'Barbell Bench Press');
 assert.equal(a.filter(e=>e.primary==='chest').length,89);
});
