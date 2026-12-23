'use strict';
// Pose definitions (own work, FitMetZorge): lower back. Side view, mini-Youri faces right unless lying.
// Each exercise gets its own keys and equipment; builders only share the body set-up.
(function(root){
 const R1=n=>Math.round(n*10)/10,add=(p,d)=>[R1(p[0]+d[0]),R1(p[1]+d[1])];
 const T=(hip,deg)=>{const a=deg*Math.PI/180;return [R1(hip[0]+42*Math.cos(a)),R1(hip[1]-42*Math.sin(a))];};
 const nape=(hip,deg)=>{const a=deg*Math.PI/180,s=T(hip,deg);return [R1(s[0]-Math.sin(a)*8-Math.cos(a)*2),R1(s[1]-Math.cos(a)*8+Math.sin(a)*2)];};
 const B=(hip,deg,hand,foot,x)=>({hip,sh:T(hip,deg),hand,foot,...(x||{})});
 const SLOW={total:5,down:.4,hold:.3,up:.2},KNEE=[175,120];
 const lerp=(a,b,t)=>[R1(a[0]+(b[0]-a[0])*t),R1(a[1]+(b[1]-a[1])*t)];
 // Deadlift family: bar from the floor (or pins/blocks) to standing tall. Hands hang under the shoulders.
 function dl(o){const f=o.foot||[126,168],s={hip:[120,96],deg:88},b={hip:o.hip||[104,124],deg:o.deg??34},m={hip:lerp(b.hip,s.hip,.5),deg:(b.deg+s.deg)/2};
  const mk=(p,i)=>{const sh=T(p.hip,p.deg),hand=i===0&&o.barY!=null?[R1(sh[0]-1),o.barY-3]:[R1(sh[0]+(i===2?3:0)),R1(sh[1]+(i===2?46:o.reach??47))];
   return {hip:p.hip,sh,hand,foot:f,bar:add(hand,[0,3]),...(o.footF?{footF:o.footF}:{})};};
  const k=[b,m,s].map(mk);
  return {gear:o.gear||[{id:'barbell',at:'bar'}],keys:k,poles:{knee:o.knee||KNEE,elbow:[100,110]},gaze:o.gaze||[1,.4],timing:o.timing};}
 // Good mornings: bar on the upper back, hinge at the hips.
 function gm(o){const f=o.foot||[124,168],a={hip:o.startHip||[120,96],deg:o.startDeg??88},z={hip:o.hip,deg:o.deg},m={hip:lerp(a.hip,z.hip,.5),deg:(a.deg+z.deg)/2};
  const k=[a,m,z].map(p=>{const bar=nape(p.hip,p.deg);return {hip:p.hip,sh:T(p.hip,p.deg),bar,hand:add(bar,[3,3]),foot:f};});
  return {gear:o.gear,keys:k,poles:{knee:o.knee||KNEE,elbow:[110,100]},gaze:[1,.6],timing:o.timing};}
 // Lying on the back, head left.
 const SUP={hip:[124,158],sh:[82,158]};
 // Carrying a round load (stone, keg) in front of the body.
 const load=(sh,d)=>add(sh,d);
 const P={
 // Stretches en mobiliteit (Youri 2026-12-23): rustig de rek in, vasthouden, rustig terug.
  'cobra-stretch':{gear:[{id:'mat'}],keys:[{hip:[100,160],sh:[140.4,148.4],hand:[134,165],foot:[30,164],footF:[30,166],gaze:[1,0.3]},{hip:[100,160],sh:[134.8,136.5],hand:[148,165],foot:[30,164],footF:[30,166],gaze:[1,-0.3]}],poles:{knee:[60,190],elbow:[140,120]},footDir:[-1,0.2],gaze:[1,0],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  'sphinx-stretch':{gear:[{id:'mat'}],keys:[{hip:[100,160],sh:[141.8,155.6],hand:[170,165],foot:[30,164],footF:[30,166],gaze:[1,0.3]},{hip:[100,160],sh:[139.5,145.6],hand:[166,165],foot:[30,164],footF:[30,166],gaze:[1,0]}],poles:{knee:[60,190],elbow:[140,200]},footDir:[-1,0.2],gaze:[1,0],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  // Deadlifts
  'barbell-deadlift':dl({hip:[104,124],deg:34}),
  'deadlift':dl({hip:[102,122],deg:30,foot:[124,168]}),
  'deadlift-with-bands':dl({hip:[104,125],deg:35,gear:[{id:'band',from:[130,170],at:'bar'},{id:'barbell',at:'bar'}]}),
  'deadlift-with-chains':dl({hip:[103,123],deg:32,gear:[{id:'barbell',at:'bar',chains:20}]}),
  'reverse-band-deadlift':dl({hip:[105,124],deg:36,gear:[{id:'rack',x:150,top:14,hook:200},{id:'band',from:[152,16],at:'bar'},{id:'barbell',at:'bar'}]}),
  'deficit-deadlift':dl({hip:[102,118],deg:24,foot:[126,158],reach:48,gear:[{id:'box',x0:98,x1:156,y:160},{id:'barbell',at:'bar'}]}),
  'axle-deadlift':dl({hip:[104,123],deg:33,gear:[{id:'barbell',at:'bar',r:18},{id:'bars',at:'bar'}]}),
  'rack-pulls':dl({hip:[108,110],deg:50,reach:46,gear:[{id:'rack',x:146,hook:130,top:60},{id:'barbell',at:'bar'}]}),
  'rack-pull-with-bands':dl({hip:[110,106],deg:56,reach:46,gear:[{id:'rack',x:146,hook:126,top:60},{id:'band',from:[130,170],at:'bar'},{id:'barbell',at:'bar'}]}),
  // Good mornings
  'stiff-leg-barbell-good-morning':gm({hip:[96,99],deg:4,gear:[{id:'barbell',at:'bar'}]}),
  'seated-good-mornings':{gear:[{id:'seat',at:[104,128]},{id:'barbell',at:'bar'}],keys:[[90],[52],[16]].map(([d])=>{const hip=[104,118],bar=nape(hip,d);return {hip,sh:T(hip,d),bar,hand:add(bar,[3,3]),foot:[150,168],footF:[146,168]};}),poles:{knee:[150,90],elbow:[110,100]},gaze:[1,.6]},
  // Back extensions
  'hyperextensions-back-extensions':{gear:[{id:'pad',at:[118,102],len:40,leg:true},{id:'roller',at:[50,94],r:6}],keys:[{hip:[120,92],sh:T([120,92],-60),hand:add(T([120,92],-60),[4,-8]),foot:[48,100]},{hip:[120,92],sh:T([120,92],-26),hand:add(T([120,92],-26),[-2,-9]),foot:[48,100]},{hip:[120,92],sh:T([120,92],8),hand:add(T([120,92],8),[-8,6]),foot:[48,100]}],poles:{knee:[84,90],elbow:[180,110]},footDir:[0,1],gaze:[.5,1]},
  'hyperextensions-with-no-hyperextension-bench':{gear:[{id:'bench_flat',x0:28,x1:132,y:117},{id:'roller',at:[46,100],r:6}],keys:[{hip:[124,106],sh:T([124,106],-50),hand:add(T([124,106],-50),[8,-6]),foot:[52,106]},{hip:[124,106],sh:T([124,106],-22),hand:add(T([124,106],-22),[4,-10]),foot:[52,106]},{hip:[124,106],sh:T([124,106],4),hand:add(T([124,106],4),[-6,8]),foot:[52,106]}],poles:{knee:[88,130],elbow:[180,90]},footDir:[0,1],gaze:[.5,1]},
  'weighted-ball-hyperextension':{gear:[{id:'swiss_ball',c:[118,146],r:20},{id:'plate',at:'hand',r:10}],keys:[{hip:[116,124],sh:T([116,124],-42),hand:add(T([116,124],-42),[-6,-6]),foot:[56,164]},{hip:[116,124],sh:T([116,124],-12),hand:add(T([116,124],-12),[-8,-4]),foot:[56,164]},{hip:[116,124],sh:T([116,124],18),hand:add(T([116,124],18),[-8,2]),foot:[56,164]}],poles:{knee:[80,180],elbow:[160,150]},footDir:[1,.3],gaze:[.6,1]},
  'superman':{gear:[{id:'mat'}],keys:[{hip:[110,160],sh:[152,160],hand:[198,163],foot:[36.5,163],footF:[36.5,165]},{hip:[110,158],sh:[151,152],hand:[196,146],foot:[36.8,150],footF:[37,152]}],poles:{knee:[74,180],elbow:[176,120]},footDir:[-.5,1],gaze:[.6,1],timing:{total:4,down:.35,hold:.3,up:.25}},
  // Stones, kegs and loading
  'atlas-stones':{gear:[{id:'box',x0:166,x1:212,y:116},{id:'medicine_ball',at:'ld',r:15}],keys:[{hip:[104,128],sh:T([104,128],40),hand:[138,148],foot:[124,168],ld:[140,153]},{hip:[106,136],sh:T([106,136],70),hand:[132,118],foot:[124,168],ld:[134,124]},{hip:[124,98],sh:T([124,98],80),hand:[158,94],foot:[128,168],ld:[176,100]}],poles:{knee:[175,100],elbow:[150,130]},gaze:[1,.3]},
  'atlas-stone-trainer':{gear:[{id:'medicine_ball',at:'ld',r:14}],keys:[{hip:[104,128],sh:T([104,128],42),hand:[136,148],foot:[124,168],ld:[139,153]},{hip:[108,134],sh:T([108,134],74),hand:[130,118],foot:[124,168],ld:[132,124]},{hip:[122,96],sh:T([122,96],86),hand:[136,76],foot:[126,168],ld:[140,80]}],poles:{knee:[175,100],elbow:[150,130]},gaze:[1,.3]},
  'keg-load':{gear:[{id:'box',x0:170,x1:214,y:124},{id:'pad',at:'ld',len:30,th:24,angle:90,layer:'front'}],keys:[{hip:[106,124],sh:T([106,124],36),hand:[140,146],foot:[126,168],ld:[142,151]},{hip:[120,98],sh:T([120,98],84),hand:[136,90],foot:[128,168],ld:[140,96]},{hip:[126,100],sh:T([126,100],72),hand:[162,92],foot:[132,168],ld:[180,106]}],poles:{knee:[175,100],elbow:[150,130]},gaze:[1,.3]},
  // Floor mobility and stretches
  'cat-stretch':{gear:[{id:'mat'}],keys:[{hip:[116,126],sh:[158,124],hand:[160,166],foot:[80,164],gaze:[1,-.4]},{hip:[118,118],sh:[157,116],hand:[160,166],foot:[80,164],gaze:[-.2,1]}],poles:{knee:[116,175],elbow:[170,140]},footDir:[-1,0],gaze:[1,0],timing:{total:4.5,down:.4,hold:.2,up:.3}},
  'child-s-pose':{gear:[{id:'mat'}],keys:[{hip:[116,126],sh:[158,124],hand:[160,166],foot:[88,164]},{hip:[100,139],sh:[141,130],hand:[168,165],foot:[88,164]},{hip:[88,148],sh:T([88,148],-12),hand:[174,164],foot:[88,164]}],poles:{knee:[130,150],elbow:[150,140]},footDir:[-1,0],gaze:[.3,1],timing:SLOW},
  'hug-a-ball':{gear:[{id:'mat'},{id:'swiss_ball',c:[150,146],r:20,layer:'back'}],keys:[{hip:[110,124],sh:T([110,124],80),hand:[150,122],foot:[76,164]},{hip:[112,128],sh:T([112,128],38),hand:[160,134],foot:[76,164]}],poles:{knee:[110,175],elbow:[140,80]},footDir:[-1,0],gaze:[1,.6],timing:SLOW},
  'hug-knees-to-chest':{gear:[{id:'mat'}],keys:[{...SUP,hand:[124,164],foot:[154,164]},{...SUP,hand:[118,124],foot:[128,124]}],poles:{knee:[140,100],elbow:[110,150]},gaze:[0,-1],timing:SLOW},
  'dancer-s-stretch':{gear:[{id:'mat'}],keys:[{...SUP,hand:[60,164],foot:[154,164]},{...SUP,hand:[60,164],foot:[124,140]}],poles:{knee:[130,96],elbow:[70,140]},gaze:[-.2,-1],timing:SLOW},
  'lower-back-smr':{gear:[{id:'foam_roller',at:[106,156],r:8}],keys:[{hip:[118,148],sh:[78,140],hand:[96,112],foot:[160,168]},{hip:[106,146],sh:[66,138],hand:[84,110],foot:[150,168]}],poles:{knee:[140,100],elbow:[80,100]},gaze:[0,-1],timing:{total:4,down:.45,hold:.05,up:.45}},
  'pelvic-tilt-into-bridge':{gear:[{id:'mat'}],keys:[{...SUP,hand:[124,164],foot:[156,166]},{hip:[124,154],sh:[82,158],hand:[124,164],foot:[156,166]},{hip:[120,134],sh:[82,156],hand:[124,164],foot:[156,166]}],poles:{knee:[150,100],elbow:[100,140]},gaze:[0,-1],timing:{total:4,down:.45,hold:.2,up:.3}},
  'pyramid':{gear:[{id:'mat'},{id:'foam_roller',at:'ball',r:18}],keys:[{hip:[136,126],sh:[176,122],hand:[176,166],foot:[64,130],ball:[72,148]},{hip:[144,103],sh:[180,124.6],hand:[176,166],foot:[80,129],ball:[88,148]},{hip:[150,82],sh:[176,115],hand:[176,166],foot:[96,128],ball:[104,148]}],poles:{knee:[90,170],elbow:[160,140]},footDir:[-1,.4],gaze:[0,1],timing:{total:3.6,down:.45,hold:.15,up:.35}},
  // Standing
  'standing-pelvic-tilt':{keys:[{hip:[117,96],sh:T([117,96],94),hand:[124,94],foot:[124,168]},{hip:[122,97],sh:T([122,97],85),hand:[128,94],foot:[124,168]}],poles:{knee:[175,110],elbow:[100,80]},gaze:[1,0],timing:{total:3.2,down:.4,hold:.15,up:.35}},
  'crossover-reverse-lunge':{keys:[{hip:[120,96],sh:T([120,96],88),hand:[128,94],foot:[124,168],footF:[118,168]},{hip:[112,128],sh:T([112,128],82),hand:[122,126],foot:[148,168],footF:[74,164]}],poles:{knee:[190,110],kneeF:[100,190],elbow:[100,80]},gaze:[1,.2]},
 };
 if(typeof module==='object'&&module.exports)module.exports=P;else root.FMZPoses=Object.assign(root.FMZPoses||{},P);
})(typeof globalThis!=='undefined'?globalThis:this);
