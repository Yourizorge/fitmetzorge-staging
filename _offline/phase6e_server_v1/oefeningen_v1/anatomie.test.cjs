'use strict';
// Anatomy of every exercise animation (Youri 2026-12-23: "bij opdrukken staan de benen omgedraaid, loop alle animaties door").
// tools/anatomie.cjs looks at 13 pictures per exercise: knees and elbows bend the right way, feet point a way an ankle
// can, bones keep their length, and no knee, elbow, hand, foot or head goes through the floor.
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('./rig.js'),X=require('./poses/index.cjs'),A=require('./tools/anatomie.cjs');
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],cross=(a,b)=>a[0]*b[1]-a[1]*b[0];

test('anatomie: opdrukken — knieën buigen niet omhoog, benen gestrekt',()=>{
 for(const s of ['pushups','push-up','incline-push-up','tr-ceps-push-up']){const d=X.poses[s];
  for(let i=0;i<=12;i++){const p=i/12,q=R.at(d,p),j=R.joints(d,p);
   // face down, head right: a knee that bends goes toward the floor, never up; here the legs stay (nearly) straight.
   const t=Math.atan2(cross(sub(j.knee,q.hip),sub(q.foot,j.knee)),(j.knee[0]-q.hip[0])*(q.foot[0]-j.knee[0])+(j.knee[1]-q.hip[1])*(q.foot[1]-j.knee[1]))*180/Math.PI;
   assert.ok(t>-8&&t<12,`${s} p=${p}: knie ${t.toFixed(0)}°`);}}
});
test('anatomie: de knie buigt naar voren, ook als de pool de andere kant op wijst',()=>{
 const d={gaze:[1,0],keys:[{hip:[122,110],sh:[128,68],hand:[150,90],foot:[124,168]}],poles:{knee:[60,140],elbow:[160,60]}};
 const j=R.joints(d,0);assert.ok(j.knee[0]>122,'knie voor de heup-enkel-lijn');assert.ok(j.elbow[0]<150,'elleboog naar achteren');
 assert.deepEqual(A.problems(d),[]);
});
test('anatomie: voeten wijzen nooit achteruit',()=>{
 const d={gaze:[1,0],footDir:[-1,0],keys:[{hip:[122,96],sh:[128,54],hand:[150,70],foot:[140,168]}],poles:{}};
 const t=R.toes(d,0).knee;assert.ok(t[0]>0,'tenen naar voren');
});
test('anatomie: alle oefeningen, 13 beelden per oefening',()=>{
 const bad=[];for(const [s,d] of Object.entries(X.poses)){const p=A.problems(d);if(p.length)bad.push(`${s}: ${p.slice(0,2).map(x=>x.msg).join('; ')}`);}
 assert.deepEqual(bad,[]);
});
