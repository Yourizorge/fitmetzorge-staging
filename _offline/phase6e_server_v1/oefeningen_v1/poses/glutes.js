'use strict';
// Pose definitions (own work, FitMetZorge): glutes. Side view, mini-Youri faces right.
// Lying on the back = head left, on the belly = head right. Bridges keep the shoulders still.
(function(root){
 const R1=n=>Math.round(n*10)/10,add=(p,d)=>[R1(p[0]+d[0]),R1(p[1]+d[1])];
 // Shoulder from hip: lean in degrees (0 upright, + forward, -90 on the back), or a fixed point.
 const up=(hip,deg)=>{if(Array.isArray(deg))return deg;const a=deg*Math.PI/180;return [R1(hip[0]+42*Math.sin(a)),R1(hip[1]-42*Math.cos(a))];};
 const A=(sh,deg,l=46)=>{const a=deg*Math.PI/180;return [R1(sh[0]+l*Math.sin(a)),R1(sh[1]+l*Math.cos(a))];};
 const AF=(sh,deg,l=46)=>A(add(sh,[-3,-2]),deg,l);
 const k=(hip,lean,foot,x={})=>({hip,sh:up(hip,lean),foot,...x});
 function mk(keys,o={}){
  const ks=keys.map(x=>{const y={...x};if(o.pts)Object.assign(y,o.pts(y));return y;});
  const poles={knee:o.knee||[150,100],elbow:o.elbow||[90,110]};if(o.kneeF)poles.kneeF=o.kneeF;if(o.elbowF)poles.elbowF=o.elbowF;
  const d={gear:o.gear||[],keys:ks,poles,gaze:o.gaze||[1,0]};
  for(const n of ['timing','footDir','armBeforeHead'])if(o[n])d[n]=o[n];return d;}
 // Bridge family: shoulders stay put, hips rise from low to high.
 function bridge(o){const sh=o.sh,f=o.foot;
  return mk([k(o.low,sh,f,{...(o.x0||{})}),k(o.high,sh,f,{...(o.x1||{})})],{knee:[130,96],elbow:o.elbow||[90,120],gaze:o.gaze||[.4,-1],...o});}
 const ST={total:5,down:.4,hold:.3,up:.2},SQZ={total:3.6,down:.4,hold:.18,up:.3};
 const onBar=x=>{const b=add(x.hip,[0,-9]);return {bar:b,hand:b};};
 const P={
 // Stretches en mobiliteit (Youri 2026-12-23): rustig de rek in, vasthouden, rustig terug.
  'pigeon-stretch':{gear:[{id:'mat'}],keys:[{hip:[110,152],sh:[112.9,110.1],hand:[136,150],foot:[122,166],footF:[40,164]},{hip:[110,154],sh:[149.5,139.6],hand:[182,165],foot:[122,166],footF:[40,164]}],poles:{knee:[160,170],kneeF:[80,190],elbow:[150,180]},footDir:[1,0],gaze:[1,0.4],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  'seated-figure-four-stretch':{gear:[{id:'seat',at:[100,128]}],keys:[{hip:[100,118],sh:[100,76],hand:[126,104],foot:[136,110],footF:[134,168]},{hip:[100,118],sh:[124.1,83.6],hand:[138,108],foot:[136,110],footF:[134,168]}],poles:{knee:[120,80],kneeF:[150,110],elbow:[100,130]},footDir:[1,0.3],gaze:[1,0.3],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  'deep-squat-stretch':{keys:[{hip:[120,96],sh:[120,54],hand:[128,100],foot:[124,168]},{hip:[106,146],sh:[121.7,107.1],hand:[138,116],foot:[124,168]}],poles:{knee:[180,110],elbow:[110,150]},gaze:[1,0],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  'standing-knee-hug':{keys:[{hip:[120,96],sh:[120,54],hand:[124,100],foot:[124,168],footF:[118,168]},{hip:[120,96],sh:[121.5,54],hand:[138,80],foot:[128,104],footF:[118,168]}],poles:{knee:[180,60],kneeF:[180,120],elbow:[110,90]},gaze:[1,0],timing:{total:3.6,down:0.4,hold:0.25,up:0.35}},
  // Hip thrusts and bridges
  'hip-thrust':bridge({sh:[72,114],low:[100,148],high:[114,112],foot:[146,168],pts:onBar,elbow:[96,80],gaze:[1,.2],timing:SQZ,gear:[{id:'bench_flat',x0:22,x1:80,y:120},{id:'barbell',at:'bar',r:14,layer:'front'}]}),
  'dumbbell-hip-thrust':bridge({sh:[74,112],low:[102,146],high:[116,110],foot:[148,168],pts:x=>{const b=add(x.hip,[0,-8]);return {bar:b,hand:add(b,[-2,0])};},elbow:[98,80],gaze:[1,.2],timing:SQZ,gear:[{id:'bench_flat',x0:24,x1:82,y:118},{id:'dumbbell',at:'bar',side:true}]}),
  'glute-bridge':bridge({sh:[72,146],low:[114,152],high:[110,136],foot:[140,168],pts:onBar,elbow:[96,110],timing:SQZ,gear:[{id:'mat'},{id:'barbell',at:'bar',r:13,layer:'front'}]}),
  'butt-lift-bridge':bridge({sh:[72,146],low:[114,152],high:[110,136],foot:[138,168],pts:()=>({hand:[104,166]}),elbow:[90,190],gear:[{id:'mat'}]}),
  'single-leg-glute-bridge':bridge({sh:[72,146],low:[114,152],high:[110,136],foot:[136,168],x0:{footF:[150,112]},x1:{footF:[172,118]},kneeF:[150,60],pts:()=>({hand:[102,166]}),elbow:[90,190],gear:[{id:'mat'}]}),
  'hip-lift-with-band':bridge({sh:[74,146],low:[116,152],high:[112,138],foot:[142,168],pts:x=>({hand:[100,166],belt:add(x.hip,[0,-7])}),elbow:[90,190],gear:[{id:'mat'},{id:'band',from:[96,170],at:'belt'},{id:'band',from:[132,170],at:'belt'}]}),
  'physioball-hip-bridge':bridge({sh:[74,118],low:[98,152],high:[116,118],foot:[148,168],pts:x=>({hand:add(x.hip,[-2,-10])}),elbow:[100,150],gaze:[1,.2],gear:[{id:'swiss_ball',c:[72,142],r:20}]}),
  // Lying stretches on the back
  'ankle-on-the-knee':mk([k([110,154],-90,[134,128],{footF:[140,166],hand:[96,166]}),k([110,154],-90,[92,124],{footF:[124,128],hand:[96,128]})],{knee:[120,110],kneeF:[100,90],elbow:[80,190],gaze:[.4,-1],gear:[{id:'mat'}],timing:ST}),
  'knee-across-the-body':mk([k([110,154],-90,[138,166],{footF:[180,164],hand:[40,164],handF:[96,166]}),k([110,154],-90,[118,138],{footF:[180,164],hand:[40,164],handF:[96,124]})],{knee:[100,110],kneeF:[150,200],elbow:[50,190],elbowF:[80,190],gaze:[.4,-1],gear:[{id:'mat'}],timing:ST}),
  'lying-glute':mk([k([110,154],-90,[136,166],{footF:[138,166],hand:[108,134]}),k([110,154],-90,[104,130],{footF:[138,166],hand:[92,120]})],{knee:[90,100],kneeF:[130,100],elbow:[70,110],gaze:[.4,-1],gear:[{id:'mat'}],timing:ST}),
  'one-knee-to-chest':mk([k([110,154],-90,[140,166],{footF:[180,164],hand:[100,150]}),k([110,154],-90,[112,128],{footF:[180,164],hand:[98,122]})],{knee:[96,96],kneeF:[150,200],elbow:[70,100],gaze:[.4,-1],gear:[{id:'mat'}],timing:ST}),
  // On hands and knees, or on the belly
  'glute-kickback':mk([k([96,124],90,[62,166],{footF:[60,166]}),k([96,124],88,[58,84],{footF:[60,166]})],{pts:()=>({hand:[140,166],handF:[136,166]}),knee:[40,130],kneeF:[96,190],elbow:[150,150],gaze:[1,.5],footDir:[1,.3],gear:[{id:'mat'}],timing:SQZ}),
  'flutter-kicks':mk([k([104,120],90,[36,110],{footF:[36,134]}),k([104,120],90,[36,134],{footF:[36,110]})],{pts:()=>({hand:[156,140]}),knee:[70,190],kneeF:[70,190],elbow:[140,150],gaze:[1,.5],gear:[{id:'bench_flat',x0:96,x1:196,y:128}],timing:{total:1.2,down:.45,hold:.05,up:.45}}),
  'downward-facing-balance':mk([k([96,122],100,[40,166],{footF:[42,166]}),k([96,122],100,[24,116],{footF:[42,166]})],{pts:()=>({hand:[146,166]}),knee:[60,190],kneeF:[60,190],elbow:[150,150],gaze:[1,.6],gear:[{id:'swiss_ball',c:[104,148],r:20}],timing:SQZ}),
  // Standing hip extensions
  'leg-lift':mk([k([118,98],20,[118,168],{footF:[122,168]}),k([118,98],24,[60,132],{footF:[122,168]})],{pts:()=>({hand:[156,90]}),knee:[90,190],kneeF:[150,110],elbow:[150,120],gear:[{id:'rack',x:158,top:40,hook:200}],timing:SQZ}),
  'hip-extension-with-bands':mk([k([120,96],8,[126,166],{footF:[122,168]}),k([120,96],12,[74,148],{footF:[122,168]})],{pts:x=>({hand:add(x.hip,[8,-8]),ank:add(x.foot,[0,-6])}),knee:[110,190],kneeF:[150,110],elbow:[70,90],gear:[{id:'band',from:[178,160],post:true,at:'ank'}],timing:SQZ}),
  'cable-hip-extension':mk([k([146,98],8,[148,166],{footF:[150,168]}),k([146,98],12,[96,146],{footF:[150,168]})],{pts:x=>({hand:[188,82],ank:add(x.foot,[0,-6])}),knee:[130,190],kneeF:[180,110],elbow:[170,120],gear:[{id:'cable_stack',x:196,y:160,at:'ank'}],timing:SQZ}),
  'one-legged-cable-kickback':mk([k([140,106],40,[140,160],{footF:[146,168]}),k([140,106],44,[96,104],{footF:[146,168]})],{pts:x=>({hand:[190,90],ank:add(x.foot,[0,-6])}),knee:[110,160],kneeF:[180,110],elbow:[170,120],gaze:[1,.3],gear:[{id:'cable_stack',x:196,y:160,at:'ank'}],timing:SQZ}),
  'pull-through':mk([k([98,104],62,[124,168],{hand:[116,128]}),k([118,96],-2,[124,168],{hand:[122,100]})],{knee:[170,120],elbow:[80,100],gaze:[1,.3],gear:[{id:'cable_stack',x:26,y:160,at:'hand',handle:'rope'}],timing:SQZ}),
  // Kneeling with a barbell
  'kneeling-squat':mk([k([116,124],0,[82,166]),k([86,149],30,[82,166])],{pts:x=>({hand:add(x.sh,[-11,5]),bar:add(x.sh,[-13,4])}),knee:[130,196],elbow:[100,130],gear:[{id:'mat'},{id:'barbell',at:'bar',r:13,layer:'mid'}],armBeforeHead:true}),
  'kneeling-jump-squat':mk([k([98,140],20,[84,166]),k([112,110],20,[118,146]),k([100,132],38,[124,168])],{pts:x=>({hand:add(x.sh,[-11,5]),bar:add(x.sh,[-13,4])}),knee:[170,150],elbow:[100,130],gear:[{id:'mat'},{id:'barbell',at:'bar',r:13,layer:'mid'}],armBeforeHead:true,timing:{total:2.4,down:.45,hold:.06,up:.4}}),
  // Seated stretches and rolling
  'seated-glute':mk([k([96,120],0,[140,122],{footF:[130,168],hand:[116,122]}),k([96,120],30,[140,122],{footF:[130,168],hand:[120,124]})],{knee:[120,100],kneeF:[150,90],elbow:[130,150],gaze:[1,.5],gear:[{id:'seat',at:[96,128],w:40}],timing:ST}),
  'piriformis-smr':mk([k([100,146],-30,[132,124],{footF:[150,168],hand:[72,158]}),k([108,146],-30,[140,124],{footF:[150,168],hand:[80,158]})],{knee:[126,170],kneeF:[130,110],elbow:[60,120],gaze:[1,.4],gear:[{id:'foam_roller',at:[100,160],r:8}],timing:{total:3.2,down:.45,hold:.05,up:.45}}),
  // Step-up with a knee drive
  'step-up-with-knee-raise':mk([k([110,106],6,[150,150],{footF:[98,168]}),k([146,94],2,[150,150],{footF:[158,126]})],{pts:x=>(x.hip[0]<120?{hand:A(x.sh,40),handF:AF(x.sh,-30)}:{hand:A(x.sh,-30),handF:AF(x.sh,70)}),knee:[180,100],kneeF:[190,80],elbow:[120,150],gear:[{id:'box',x0:130,x1:186,y:152}],timing:{total:3,down:.45,hold:.1,up:.35}}),
 };
 if(typeof module==='object'&&module.exports)module.exports=P;else root.FMZPoses=Object.assign(root.FMZPoses||{},P);
})(typeof globalThis!=='undefined'?globalThis:this);
