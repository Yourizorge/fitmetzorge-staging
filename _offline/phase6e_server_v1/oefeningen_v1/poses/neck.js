'use strict';
// Pose definitions (own work, FitMetZorge): neck. Side view, mini-Youri faces right unless lying.
// The head always follows the line of the torso, so a nod is shown as a small tilt of the upper body
// plus the gaze; hands show where the head is held or pushed.
(function(root){
 const R=n=>Math.round(n*10)/10;
 const up=(hip,a)=>[R(hip[0]+42*Math.cos(a*Math.PI/180)),R(hip[1]-42*Math.sin(a*Math.PI/180))];
 const STRETCH={total:5,down:.4,hold:.3,up:.2};
 const HOLD={total:6,down:.3,hold:.4,up:.2};
 // Seated on a bench, feet flat.
 const SIT={hip:[116,120],foot:[156,168]};
 const seat=[{id:'seat',at:[114,128],w:36}];
 const sit=(keys,o)=>({gear:seat,keys:keys.map(k=>({...SIT,sh:[118,78],...k})),poles:{knee:[150,96],elbow:o.elbow},gaze:o.gaze||[1,0],timing:o.timing});
 const P={
  'chin-to-chest-stretch':sit([{hand:[106,52],gaze:[1,0]},{sh:[126,80],hand:[120,52],gaze:[1,1]}],{elbow:[150,40],timing:STRETCH}),
  'isometric-neck-exercise-front-and-back':sit([{hand:[132,50]},{sh:[119,78],hand:[133,50]},{hand:[105,50]},{sh:[117,78],hand:[104,50]}],{elbow:[150,50],timing:HOLD}),
  'isometric-neck-exercise-sides':sit([{hand:[118,54],handF:[140,114]},{hand:[142,112],handF:[116,53]}],{elbow:[96,60],timing:HOLD}),
  'side-neck-stretch':{keys:[{hip:[120,98],sh:[122,56],hand:[124,104],handF:[118,104],foot:[126,168],footF:[114,168]},{hip:[120,98],sh:[122,56],hand:[120,18],handF:[118,104],foot:[126,168],footF:[114,168]}],
   poles:{knee:[170,120],elbow:[140,30]},gaze:[1,.3],timing:STRETCH},
  // Lying on a bench with the head over the end, a plate held on the head
  'lying-face-down-plate-neck-resistance':{gear:[{id:'bench_flat',x0:40,x1:140,y:117},{id:'plate',at:'w',r:10}],
   keys:[{hip:[96,106],sh:[137,112],hand:[163.5,102],foot:[26,112],w:[166.5,97]},{hip:[96,106],sh:[137,100],hand:[158,82],foot:[26,112],w:[161,77]}],
   poles:{knee:[60,80],elbow:[150,140]},gaze:[.2,1],footDir:[-.2,1]},
  'lying-face-up-plate-neck-resistance':{gear:[{id:'bench_flat',x0:100,x1:190,y:117},{id:'plate',at:'w',r:10}],
   keys:[{hip:[136,106],sh:[95,112],hand:[69.5,101],foot:[170,168],w:[65.5,97]},{hip:[136,106],sh:[95,100],hand:[75,81],foot:[170,168],w:[71,77]}],
   poles:{knee:[160,80],elbow:[90,60]},gaze:[0,-1]},
  // Foam roller under the neck, lying on the back, knees bent
  'neck-smr':{gear:[{id:'mat'},{id:'foam_roller',at:[86,162],r:7}],keys:[{hip:[138,158],sh:[96,154],hand:[118,150],foot:[170,168]},{hip:[142,158],sh:[100,153],hand:[122,149],foot:[170,168]}],
   poles:{knee:[158,120],elbow:[100,130]},gaze:[0,-1],timing:{total:4,down:.45,hold:.05,up:.45}},
  // Head harness: chain from the head to a plate, head lowered and raised
  'seated-head-harness-neck-resistance':{gear:[{id:'seat',at:[112,128],w:36},{id:'barbell',at:'hd',r:6,chains:40},{id:'plate',at:'wt',r:10}],
   keys:[{hip:[112,120],sh:up([112,120],55),hand:[140,118],foot:[152,168],hd:[161,71],wt:[161,111],gaze:[.3,1]},{hip:[112,120],sh:up([112,120],80),hand:[140,118],foot:[152,168],hd:[136,54],wt:[136,94],gaze:[1,-.2]}],
   poles:{knee:[150,96],elbow:[110,120]}},
 };
 if(typeof module==='object'&&module.exports)module.exports=P;else root.FMZPoses=Object.assign(root.FMZPoses||{},P);
})(typeof globalThis!=='undefined'?globalThis:this);
