'use strict';
// Pose definitions (own work, FitMetZorge): abductors. Side view, mini-Youri faces right unless lying.
// Leg moves to the side are shown with the far leg (footF), the knee path or the machine pads.
(function(root){
 const R1=n=>Math.round(n*10)/10,add=(p,d)=>[R1(p[0]+d[0]),R1(p[1]+d[1])];
 const T=(hip,deg)=>{const a=deg*Math.PI/180;return [R1(hip[0]+42*Math.cos(a)),R1(hip[1]-42*Math.sin(a))];};
 const B=(hip,deg,hand,foot,x)=>({hip,sh:T(hip,deg),hand,foot,...(x||{})});
 const SLOW={total:5,down:.4,hold:.3,up:.2},CIRCLE={total:4,down:.45,hold:0,up:.45};
 // On hands and knees, facing right.
 const QUAD={hip:[116,126],sh:[158,122],hand:[160,166]};
 const P={
  'hip-circles-prone':{gear:[{id:'mat'}],keys:[[90,134],[98,118],[112,124],[100,140]].map(f=>({...QUAD,foot:f,footF:[82,166]})),poles:{knee:[110,170],kneeF:[116,175],elbow:[170,140]},footDir:[-1,0],gaze:[.4,1],timing:CIRCLE},
  'standing-hip-circles':{keys:[[118,96],[121,94],[124,96],[121,98]].map(h=>({hip:h,sh:T(h,90+(120-h[0])*1.2),hand:add(h,[6,-2]),foot:[124,168],footF:[116,168]})),poles:{knee:[175,110],elbow:[100,70]},gaze:[1,0],timing:CIRCLE},
  'monster-walk':{gear:[{id:'band',from:[132,164],at:'footF'}],keys:[{hip:[118,116],sh:T([118,116],76),hand:[132,110],foot:[132,168],footF:[104,168]},{hip:[124,114],sh:T([124,114],76),hand:[138,108],foot:[132,168],footF:[122,156]},{hip:[132,116],sh:T([132,116],76),hand:[146,110],foot:[132,168],footF:[160,168]}],poles:{knee:[190,110],elbow:[110,110]},gaze:[1,.3],timing:{total:2.4,down:.6,hold:.05,up:.3}},
  'thigh-abductor':{gear:[{id:'seat',at:[104,128],back:[90,92,-82]},{id:'lever',pivot:[110,164],at:'kp',r:4},{id:'pad',at:'kp',len:14,th:14,layer:'front'}],keys:[{hip:[104,118],sh:T([104,118],96),hand:[112,124],foot:[150,150],footF:[146,149],kp:[146,112]},{hip:[104,118],sh:T([104,118],96),hand:[112,124],foot:[150,150],footF:[130,143],kp:[141,118]}],poles:{knee:[150,90],elbow:[90,140]},gaze:[1,.2],timing:{total:3,down:.4,hold:.15,up:.35}},
  'lying-crossover':{gear:[{id:'mat'}],keys:[{hip:[124,158],sh:[82,158],hand:[60,164],foot:[150,164],footF:[194,163]},{hip:[124,158],sh:[82,158],hand:[60,164],foot:[118,150],footF:[194,163]}],poles:{knee:[140,100],elbow:[70,140]},gaze:[0,-1],timing:SLOW},
  'it-band-and-glute-stretch':{gear:[{id:'mat'}],keys:[B([98,160],88,[132,132],[132,166],{footF:[170,162]}),B([98,160],80,[124,128],[128,166],{footF:[170,162]})],poles:{knee:[130,100],kneeF:[130,120],elbow:[130,150]},gaze:[1,.2],timing:SLOW},
  'iliotibial-tract-smr':{gear:[{id:'foam_roller',at:[132,160],r:8}],keys:[{hip:[118,148],sh:[80,134],hand:[86,166],foot:[188,154],footF:[150,166]},{hip:[132,148],sh:[94,134],hand:[100,166],foot:[200,154],footF:[164,166]}],poles:{knee:[150,130],kneeF:[150,120],elbow:[60,170]},footDir:[0,-1],gaze:[1,.4],timing:{total:4,down:.45,hold:.05,up:.45}},
  'windmills':{keys:[{hip:[118,96],sh:T([118,96],88),hand:[122,100],handF:[118,12],foot:[130,168],footF:[110,168]},{hip:[114.7,97.3],sh:T([114.7,97.3],49),hand:[138,110],handF:[136,22],foot:[130,168],footF:[110,168]},{hip:[111.3,98.7],sh:T([111.3,98.7],10),hand:[140,136],handF:[160,52],foot:[130,168],footF:[110,168]},{hip:[108,100],sh:T([108,100],-30),hand:[136,166],handF:[150,72],foot:[130,168],footF:[110,168]}],poles:{knee:[175,110],elbow:[150,100],elbowF:[180,60]},gaze:[-.3,-1],timing:{total:4,down:.45,hold:.15,up:.35}},
 };
 if(typeof module==='object'&&module.exports)module.exports=P;else root.FMZPoses=Object.assign(root.FMZPoses||{},P);
})(typeof globalThis!=='undefined'?globalThis:this);
