'use strict';
// Checks one muscle group on its own, with the same rules as register.test.cjs:
//   node oefeningen_v1/tools/check-group.cjs <group>
// Prints every problem and exits 1 when there is any.
const path=require('path'),C=require('../catalog.cjs'),R=require('../rig.js'),G=require('../gear.js');
const g=process.argv[2],f=g&&g.replace(/[^a-z]+/gi,'-').toLowerCase();
if(!g||!C.groups().includes(g)){console.error('Groep onbekend. Kies uit: '+C.groups().join(', '));process.exit(2);}
const P=require(path.join(__dirname,'..','poses',f+'.js')),T=require(path.join(__dirname,'..','text',f+'.js'));
const want=C.all().filter(e=>e.primary===g).map(e=>e.slug),bad=[],words=s=>String(s).trim().split(/\s+/).length;
for(const s of want){if(!P[s])bad.push(`geen beweging: ${s}`);if(!T[s])bad.push(`geen uitleg: ${s}`);}
for(const s of new Set([...Object.keys(P),...Object.keys(T)]))if(!want.includes(s))bad.push(`hoort niet in ${g}: ${s}`);
const seen=new Map();
for(const [s,d] of Object.entries(P)){
 const k=JSON.stringify([d.keys,d.gear,d.view]);if(seen.has(k))bad.push(`zelfde beweging: ${s} = ${seen.get(k)}`);seen.set(k,s);
 for(const c of R.check(d))bad.push(`${s}: ${c}`);
 for(const x of d.gear||[])if(!G.ids().includes(x.id))bad.push(`${s}: onbekend materiaal ${x.id}`);
 for(const p of [0,.25,.5,.75,1]){try{if(/NaN|undefined/.test(R.frame(d,p)))bad.push(`${s}: tekenfout bij ${p}`);}catch(e){bad.push(`${s}: ${e.message}`);}}
}
for(const [s,t] of Object.entries(T))for(const l of ['nl','en','de']){const x=t[l];if(!x){bad.push(`${s}: geen ${l}`);continue;}
 if(!x.short||words(x.short)>8)bad.push(`${s} ${l}: short te lang`);
 if(!Array.isArray(x.steps)||x.steps.length<3||x.steps.length>5)bad.push(`${s} ${l}: 3-5 stappen`);
 for(const st of [...(x.steps||[]),x.tip]){if(!st||words(st)>25)bad.push(`${s} ${l}: te lang of leeg: ${st}`);
  if(/\d+\s*(kg|kilo|lbs|%)/i.test(st||''))bad.push(`${s} ${l}: getal met gewicht/procent`);
  if(/genees|genezen|\bcures?\b|heilt|heilen/i.test(st||''))bad.push(`${s} ${l}: genezings-belofte`);}}
console.log(`${g}: ${want.length} oefeningen, ${Object.keys(P).length} bewegingen, ${Object.keys(T).length} uitleg, ${bad.length} problemen`);
for(const b of bad)console.log(' - '+b);process.exit(bad.length?1:0);
