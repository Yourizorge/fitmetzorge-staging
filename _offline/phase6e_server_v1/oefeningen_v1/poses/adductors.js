'use strict';
// Pose definitions (own work, FitMetZorge): adductors. Side view, mini-Youri faces right unless lying.
// Leg moves to the side are shown with the far leg (footF) or the knee dropping towards the floor.
(function(root){
 const R1=n=>Math.round(n*10)/10,add=(p,d)=>[R1(p[0]+d[0]),R1(p[1]+d[1])];
 const T=(hip,deg)=>{const a=deg*Math.PI/180;return [R1(hip[0]+42*Math.cos(a)),R1(hip[1]-42*Math.sin(a))];};
 const B=(hip,deg,hand,foot,x)=>({hip,sh:T(hip,deg),hand,foot,...(x||{})});
 const SLOW={total:5,down:.4,hold:.3,up:.2},HOP={total:2,down:.5,hold:.05,up:.35};
 // Lying on the back, head left, knees bent; a knee that falls open looks lower from the side.
 const SUP={hip:[124,158],sh:[82,158]};
 const P={
 // Stretches en mobiliteit (Youri 2026-12-23): rustig de rek in, vasthouden, rustig terug.
  'happy-baby-stretch':{gear:[{id:'mat'}],keys:[{hip:[124,158],sh:[82,158],hand:[112,164],foot:[160,166]},{hip:[124,158],sh:[82,158],hand:[100,114],foot:[100,98]}],poles:{knee:[90,120],elbow:[100,150]},footDir:[0,-1],gaze:[0,-1],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  'butterfly-stretch':{gear:[{id:'mat'}],keys:[{hip:[110,160],sh:[117.3,118.6],hand:[138,160],foot:[142,166]},{hip:[110,160],sh:[139.7,130.3],hand:[140,162],foot:[142,166]}],poles:{knee:[130,110],elbow:[150,120]},footDir:[1,0],gaze:[1,0.4],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  'side-lunge-stretch':{view:'front',keys:[{hip:[117,110],sh:[117,68],hand:[111,104],handF:[123,104],foot:[78,168],footF:[156,168]},{hip:[100,120],sh:[102,78],hand:[96,114],handF:[108,114],foot:[78,168],footF:[156,168]}],poles:{knee:[40,140],kneeF:[190,140],elbow:[70,110],elbowF:[150,110]},gaze:[0,0],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  'adductor':{gear:[{id:'foam_roller',at:[132,161],r:7}],keys:[{hip:[100,150],sh:[140,140],hand:[166,164],foot:[104,146],footF:[30,164]},{hip:[86,150],sh:[126,140],hand:[152,164],foot:[90,146],footF:[18+6,164]}],poles:{knee:[140,168],elbow:[150,176]},footDir:[-1,.3],gaze:[.5,1],timing:{total:4,down:.45,hold:.05,up:.45}},
  'adductor-groin':{gear:[{id:'mat'}],keys:[{...SUP,hand:[126,150],foot:[148,164],footF:[144,164]},{...SUP,hand:[128,156],foot:[166,164],footF:[164,164]}],poles:{knee:[140,90],elbow:[100,130]},gaze:[0,-1],timing:SLOW},
  'lying-bent-leg-groin':{gear:[{id:'mat'}],keys:[{...SUP,hand:[118,162],foot:[150,164],footF:[148,164]},{...SUP,hand:[120,162],foot:[170,164],footF:[148,164]}],poles:{knee:[145,90],elbow:[100,130]},gaze:[0,-1],timing:SLOW},
  'groin-and-back-stretch':{gear:[{id:'mat'}],keys:[B([100,160],88,[130,158],[134,165],{footF:[130,166]}),B([100,160],46,[136,160],[134,165],{footF:[130,166]})],poles:{knee:[125,110],elbow:[120,110]},gaze:[1,.6],timing:SLOW},
  'side-lying-groin-stretch':{gear:[{id:'mat'}],keys:[{hip:[114,156],sh:[74,148],hand:[116,136],foot:[146,150],footF:[184,164]},{hip:[114,156],sh:[74,148],hand:[112,128],foot:[134,132],footF:[184,164]}],poles:{knee:[150,100],kneeF:[150,180],elbow:[110,160]},gaze:[1,-.3],timing:SLOW},
  'side-leg-raises':{gear:[{id:'mat'}],keys:[{hip:[114,156],sh:[74,148],hand:[64,124],foot:[140,166],footF:[184,164]},{hip:[114,156],sh:[74,148],hand:[64,124],foot:[140,166],footF:[180,144]}],poles:{knee:[130,110],kneeF:[150,170],elbow:[60,150]},gaze:[1,0],timing:{total:3,down:.4,hold:.15,up:.35}},
  'band-hip-adductions':{gear:[{id:'band',from:[36,158],post:true,at:'footF'}],keys:[{hip:[120,96],sh:T([120,96],88),hand:[128,94],foot:[124,168],footF:[96,160]},{hip:[121,96],sh:T([121,96],89),hand:[128,94],foot:[124,168],footF:[132,164]}],poles:{knee:[175,110],elbow:[100,80]},gaze:[1,.3],timing:{total:3,down:.4,hold:.15,up:.35}},
  'thigh-adductor':{gear:[{id:'seat',at:[104,128],back:[90,92,-82]},{id:'lever',pivot:[110,164],at:'kp',r:4},{id:'pad',at:'kp',len:14,th:14,layer:'front'}],keys:[{hip:[104,118],sh:T([104,118],96),hand:[112,124],foot:[150,150],footF:[132,144],kp:[140,120]},{hip:[104,118],sh:T([104,118],96),hand:[112,124],foot:[150,150],footF:[146,149],kp:[143,114]}],poles:{knee:[150,90],elbow:[90,140]},gaze:[1,.2],timing:{total:3,down:.4,hold:.15,up:.35}},
  'groiners':{gear:[{id:'mat'}],keys:[{hip:[137,138],sh:[176,122],hand:[178,166],foot:[72,166],footF:[74,166]},{hip:[133,135],sh:[172.5,120.5],hand:[178,166],foot:[124,140],footF:[74,166]},{hip:[130,134],sh:[170,120],hand:[178,166],foot:[160,166],footF:[74,166]}],poles:{knee:[150,110],kneeF:[100,140],elbow:[160,140]},gaze:[1,1],footDir:[1,.2],timing:{total:2,down:.45,hold:.05,up:.4}},
  'carioca-quick-step':{keys:[{hip:[118,98],sh:T([118,98],86),hand:[108,100],handF:[136,98],foot:[124,168],footF:[146,166]},{hip:[122,94],sh:T([122,94],88),hand:[130,98],handF:[114,96],foot:[120,166],footF:[120,166]},{hip:[118,98],sh:T([118,98],86),hand:[136,98],handF:[106,98],foot:[124,168],footF:[96,166]},{hip:[120,96],sh:T([120,96],88),hand:[126,98],handF:[116,98],foot:[116,160],footF:[122,168]}],poles:{knee:[180,100],elbow:[120,80]},gaze:[1,0],timing:{total:1.8,down:.6,hold:0,up:.3}},
  'lateral-bound':{keys:[{hip:[112,118],sh:T([112,118],64),hand:[104,120],handF:[150,92],foot:[124,168],footF:[96,146]},{hip:[120,86],sh:T([120,86],84),hand:[146,70],handF:[108,86],foot:[118,150],footF:[128,148]},{hip:[118,118],sh:T([118,118],64),hand:[150,92],handF:[108,120],foot:[100,146],footF:[126,168]}],poles:{knee:[180,100],elbow:[110,120]},gaze:[1,.3],timing:HOP},
  'lateral-box-jump':{gear:[{id:'box',x0:96,x1:156,y:144}],keys:[{hip:[110,126],sh:T([110,126],56),hand:[104,130],foot:[126,168]},{hip:[118,86],sh:T([118,86],82),hand:[146,60],foot:[124,126]},{hip:[112,104],sh:T([112,104],64),hand:[150,90],foot:[126,142]}],poles:{knee:[180,90],elbow:[120,120]},gaze:[1,.3],timing:HOP},
  'lateral-cone-hops':{gear:[{id:'box',x0:120,x1:126,y:154}],keys:[{hip:[96,110],sh:T([96,110],70),hand:[110,118],foot:[104,168]},{hip:[120,94],sh:T([120,94],80),hand:[134,98],foot:[124,150]},{hip:[144,110],sh:T([144,110],70),hand:[158,118],foot:[150,168]}],poles:{knee:[200,90],elbow:[120,130]},gaze:[1,.4],timing:{total:1.6,down:.55,hold:.05,up:.35}},
 };
 if(typeof module==='object'&&module.exports)module.exports=P;else root.FMZPoses=Object.assign(root.FMZPoses||{},P);
})(typeof globalThis!=='undefined'?globalThis:this);
