'use strict';
// Anatomy check for the exercise animations (Youri 2026-12-23: "bij opdrukken staan de benen omgedraaid").
// For every pose and 13 pictures over the movement it looks at where the rig puts hips, knees, feet, shoulders,
// elbows and hands, and reports what a real body cannot do. Side view only for the bend rules (the rig always draws
// the same body side, he faces right when standing, so "forward" is the same turn everywhere).
//   node oefeningen_v1/tools/anatomie.cjs [slug|group]   prints every problem
const R=require('../rig.js');
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],len=v=>Math.hypot(v[0],v[1]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1],cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
const ang=(a,b)=>Math.atan2(cross(a,b),dot(a,b))*180/Math.PI;
const FLOOR=172,PS=Array.from({length:13},(_,i)=>i/12);
// Limits in degrees. Knee: shin folds back (positive turn from thigh to shin); elbow: forearm folds forward (negative).
const LIM={knee:8,elbow:10,footMin:-150,footMax:5};
function problems(def){
 const out=[],n=(def.keys||[]).length,ps=n>1?PS:[0],front=def.view==='front';
 const add=(soort,msg)=>{if(!out.some(o=>o.soort===soort&&o.msg===msg))out.push({soort,msg});};
 for(const p of ps){const q=R.at(def,p),j=R.joints(def,p),lm=R.limbs(def,q),td=R.toes(def,p),P=p.toFixed(2);
  for(const name of ['knee','kneeF','elbow','elbowF']){const [a,e,,l1,l2]=lm[name],m=j[name];
   // Bones keep their length: the end (hand, foot) has to be within reach of the joint.
   if(Math.abs(len(sub(e,m))-l2)>1.5)add('rek',`${name} p=${P}: ${name.startsWith('knee')?'onderbeen':'onderarm'} ${len(sub(e,m)).toFixed(1)} i.p.v. ${l2}`);
   if(front)continue;
   const t=ang(sub(m,a),sub(e,m));
   if(name.startsWith('knee')&&t<-LIM.knee)add('knie',`${name} p=${P}: knie buigt achterstevoren (${t.toFixed(0)}°)`);
   if(name.startsWith('elbow')&&t>LIM.elbow)add('elleboog',`${name} p=${P}: elleboog buigt achterstevoren (${t.toFixed(0)}°)`);
   // Toes: from pointed (along the shin, 0°) to at most 60° past a right angle in front of the shin (-150°); never backwards.
   if(name.startsWith('knee')){const f=ang(sub(e,m),td[name]);if(f<LIM.footMin||f>LIM.footMax)add('voet',`${name} p=${P}: voet wijst verkeerd (${f.toFixed(0)}° t.o.v. scheen)`);}
  }
  // Nothing through the floor: feet (ankle point), knees, hands, elbows and the head.
  // (the floor line is 171: a knee, elbow or fist resting on it has its middle at about 166-172, the head at most 165).
  for(const [nm,pt,mx] of [['knie',j.knee,174],['knie (ver)',j.kneeF,174],['elleboog',j.elbow,172.5],['elleboog (ver)',j.elbowF,172.5],['hand',lm.elbow[1],172.5],['voet',q.foot,172]])
   if(pt&&pt[1]>mx)add('vloer',`${nm} p=${P}: door de vloer (${pt[1].toFixed(0)})`);
  const hd=R.look(def,p).head;
  if(hd[1]>165)add('vloer',`hoofd p=${P}: door de vloer (${hd[1].toFixed(0)})`);
  // Front view: his right leg and foot stay on the picture's left.
  if(front&&q.footF&&q.foot[0]>q.footF[0]+2)add('links-rechts',`voeten p=${P}: gekruist`);
 }
 return out;
}
module.exports={problems,LIM};
if(require.main===module){
 const X=require('../poses/index.cjs'),C=require('../catalog.cjs'),a=process.argv[2];
 const list=Object.keys(X.poses).filter(s=>!a||s===a||C.bySlug(s).primary===a);
 const per={};let total=0;
 for(const s of list){const pr=problems(X.poses[s]);if(!pr.length)continue;total++;
  const kinds=[...new Set(pr.map(x=>x.soort))];for(const k of kinds)per[k]=(per[k]||0)+1;
  console.log(`${s} [${C.bySlug(s).primary}] ${kinds.join(',')}\n   `+pr.slice(0,4).map(x=>x.msg).join('\n   '));}
 console.log(`\n${total} van ${list.length} oefeningen met problemen`,per);
}
