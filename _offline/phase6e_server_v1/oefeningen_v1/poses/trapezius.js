'use strict';
// Pose definitions (own work, FitMetZorge): trapezius. Side view, mini-Youri faces right.
// Shrugs lift the shoulders a few pixels (torso 39 -> 45 long) with straight arms; upright rows lift the elbows high.
(function(root){
 const R=n=>Math.round(n*10)/10;
 const add=(p,d)=>[R(p[0]+d[0]),R(p[1]+d[1])];
 const up=(hip,a)=>[R(hip[0]+42*Math.cos(a*Math.PI/180)),R(hip[1]-42*Math.sin(a*Math.PI/180))];
 const withBar=(k,d=[0,-1])=>k.map(x=>({...x,bar:add(x.hand,d)}));
 // The far hand mirrors the near one, written out so equipment can hang in it.
 const both=k=>k.map(x=>({...x,handF:x.handF||add(x.hand,[-3,-2])}));
 // Standing shrug: shoulders from low (sh0) to high (6 higher), hands follow with straight arms.
 function shrug(o){const hip=o.hip||[120,98],foot=o.foot||[126,168],sh0=add(hip,[o.sx??2,-39]),sh1=add(sh0,[0,-6]);
  const k=[{hip,sh:sh0,hand:o.hand,foot},{hip,sh:sh1,hand:add(o.hand,[0,-6]),foot}];
  for(const x of k)if(o.footF)x.footF=o.footF;
  return {gear:o.gear,keys:o.bar?withBar(k):both(k),poles:{knee:[170,120],elbow:o.elbow||[106,80]},gaze:o.gaze||[1,0],timing:o.timing||{total:3,down:.35,hold:.15,up:.3},armBeforeHead:o.armBeforeHead};}
 // Upright row: hands from the thighs to the chest, elbows lead and go high.
 function urow(o){const hip=o.hip||[120,98],foot=o.foot||[126,168],sh=o.sh||[122,56];
  const k=[{hip,sh,hand:o.h0,foot},{hip,sh,hand:o.h1,foot}];
  return {gear:o.gear,keys:o.bar?withBar(k):both(k),poles:{knee:[170,120],elbow:o.elbow||[110,36]},gaze:[1,0]};}
 const P={
  'barbell-shrug':shrug({hand:[128,107],bar:true,gear:[{id:'barbell',at:'bar'}],elbow:[110,80]}),
  'barbell-shrug-behind-the-back':shrug({sx:3,hand:[114,106],bar:true,gear:[{id:'barbell',at:'bar',layer:'back'}],elbow:[140,80],armBeforeHead:true}),
  'smith-machine-behind-the-back-shrug':shrug({sx:3,hand:[112,106],bar:true,gear:[{id:'smith',x:108},{id:'barbell',at:'bar',r:15,layer:'back'}],elbow:[140,84]}),
  'dumbbell-shrug':shrug({sx:1,hand:[122,108],gear:[{id:'dumbbell',side:true},{id:'dumbbell',side:true,at:'handF',layer:'back'}],elbow:[100,84]}),
  'cable-shrugs':shrug({hip:[118,98],foot:[124,168],footF:[112,168],sx:3,hand:[130,106],gear:[{id:'cable_stack',x:196,from:[192,160],at:'hand',handle:'bar'}],elbow:[104,80]}),
  'leverage-shrug':shrug({sx:1,hand:[124,108],gear:[{id:'lever',pivot:[44,128],at:'hand',r:6}],elbow:[100,82]}),
  // Calf machine: shoulders under the pads, standing on the platform, pushing the pads up with a shrug.
  'calf-machine-shoulder-shrug':{gear:[{id:'rack',x:96,top:16,hook:400},{id:'box',x0:104,x1:152,y:160},{id:'pad',at:'yoke',len:26,layer:'front'}],
   keys:[{hip:[120,94],sh:[122,55],hand:[134,52],foot:[126,160],yoke:[124,47]},{hip:[120,94],sh:[122,49],hand:[134,46],foot:[126,160],yoke:[124,41]}],
   poles:{knee:[170,120],elbow:[128,96]},gaze:[1,0],timing:{total:3,down:.35,hold:.15,up:.3}},
  // Explosive pulls: hips and knees extend, heels come up, shoulders shrug at the top
  'clean-shrug':{gear:[{id:'barbell',at:'bar'}],keys:withBar([{hip:[112,104],sh:up([112,104],62),hand:[134,114],foot:[128,168],footF:[122,168]},{hip:[120,96],sh:[124,51],hand:[128,99],foot:[128,166],footF:[122,166]}]),
   poles:{knee:[160,120],elbow:[110,80]},gaze:[1,0],timing:{total:2.8,down:.25,hold:.08,up:.4}},
  'snatch-shrug':{gear:[{id:'barbell',at:'bar'}],far:[-10,-2],keys:withBar([{hip:[108,106],sh:up([108,106],52),hand:[138,118],foot:[126,168],footF:[120,168]},{hip:[120,96],sh:[123,51],hand:[126,93],foot:[126,166],footF:[120,166]}]),
   poles:{knee:[160,124],elbow:[108,76]},gaze:[1,0],timing:{total:2.8,down:.25,hold:.08,up:.4}},
  'kettlebell-sumo-high-pull':{gear:[{id:'kettlebell'}],keys:[{hip:[104,126],sh:up([104,126],60),hand:[126,140],foot:[124,168],footF:[116,168]},{hip:[120,98],sh:[122,56],hand:[136,52],foot:[124,168],footF:[116,168]}],
   poles:{knee:[160,120],elbow:[110,30]},gaze:[1,.2],timing:{total:2.8,down:.3,hold:.08,up:.4}},
  // Upright rows
  'smith-machine-upright-row':urow({sh:[124,56],h0:[134,104],h1:[134,52],bar:true,gear:[{id:'smith',x:131},{id:'barbell',at:'bar',r:15}],elbow:[108,38]}),
  'standing-dumbbell-upright-row':urow({h0:[130,104],h1:[135,52],gear:[{id:'dumbbell'},{id:'dumbbell',at:'handF',layer:'back'}],elbow:[112,36]}),
  'upright-cable-row':urow({hip:[118,98],sh:[121,56],h0:[132,104],h1:[134,51],gear:[{id:'cable_stack',x:196,from:[192,162],at:'hand',handle:'bar'}],elbow:[110,40]}),
  'upright-row-with-bands':urow({h0:[130,102],h1:[135,51],gear:[{id:'band',from:[128,168],at:'hand'},{id:'band',from:[122,168],at:'handF'}],elbow:[114,34]}),
  // Dead hang from a high bar, arms straight: only the shoulder blades pull the body up a few px
  'scapular-pull-up':{gear:[{id:'pullup_bar',y:0}],keys:[{hip:[122,92],sh:[124,50],hand:[126,0],foot:[96,132]},{hip:[122,89],sh:[124,47],hand:[126,0],foot:[96,129]}],
   poles:{knee:[130,150],elbow:[110,20]},gaze:[1,-.3],timing:{total:3.2,down:.35,hold:.2,up:.3}},
 };
 if(typeof module==='object'&&module.exports)module.exports=P;else root.FMZPoses=Object.assign(root.FMZPoses||{},P);
})(typeof globalThis!=='undefined'?globalThis:this);
