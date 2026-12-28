'use strict';
// Pose definitions (own work, FitMetZorge): chest. Side view, mini-Youri faces right unless lying.
// Each exercise gets its own keys and equipment; builders only share the body set-up.
(function(root){
 const add=(p,d)=>[Math.round((p[0]+d[0])*10)/10,Math.round((p[1]+d[1])*10)/10];
 const withBar=(k,d=[0,-1])=>k.map(x=>({...x,bar:add(x.hand,d)}));
 // Lying on a bench or the floor, pressing or flying from the chest.
 const BED={
  flat:{hip:[136,106],sh:[93,106],foot:[170,168],gear:[{id:'bench_flat'}],top:[93,58],chest:[101,90],gaze:[0,-1],knee:[160,80]},
  incline:{hip:[132,111],sh:[98,87],foot:[180,168],gear:[{id:'bench_incline'}],top:[96,40],chest:[106,74],gaze:[.3,-1],knee:[175,95]},
  decline:{hip:[146,98],sh:[106,111],foot:[178,104],gear:[{id:'bench_decline'}],top:[110,64],chest:[116,98],gaze:[-.2,-1],knee:[170,70],free:true},
  floor:{hip:[138,156],sh:[96,156],foot:[170,168],gear:[{id:'mat'}],top:[98,108],chest:[106,140],gaze:[0,-1],knee:[160,120]},
 };
 function lying(bed,o){const b=BED[bed],top=add(b.top,o.top||[0,0]),bot=add(b.chest,o.bot||[0,0]);
  const k=[{hip:b.hip,sh:b.sh,hand:top,foot:b.foot},{hip:b.hip,sh:b.sh,hand:bot,foot:b.foot}];
  if(o.mid)k.splice(1,0,{hip:b.hip,sh:b.sh,hand:add(b.chest,o.mid),foot:b.foot});
  if(o.alt){k[0].handF=add(top,[-3,-2]);k[1].handF=add(top,[-3,-2]);}
  if(o.oneArm){for(const x of k)x.handF=add(b.sh,[10,-8]);}
  return {gear:[...(o.base===false?[]:b.gear),...(o.gear||[])],keys:o.bar?withBar(k,o.barOff):k,poles:{knee:b.knee,elbow:o.elbow||[b.sh[0]+18,b.sh[1]+34]},gaze:b.gaze,timing:o.timing,armBeforeHead:o.armBeforeHead};}
 // Push-up family: body straight from feet to shoulders, hands under the shoulders.
 function pushup(o){const hy=o.handY??166,fy=o.footY??166,hx=o.handX??142,ty=o.topY??(hy-44),dy=fy-ty;
  // Straight legs (Youri 2026-12-23: knees not bent up or down): feet to shoulders is torso plus full leg in every
  // key, so going down the shoulders swing a little forward over the hands, as in a real push-up.
  const LL=42+73.75,foot=[Math.round(Math.max(o.footX??40,hx-2-Math.sqrt(Math.max(0,LL*LL-dy*dy)))),fy];
  const pose=(shY)=>{const sh=[Math.round((foot[0]+Math.sqrt(Math.max(0,LL*LL-(fy-shY)**2)))*10)/10,shY],v=[sh[0]-foot[0],sh[1]-foot[1]],l=Math.hypot(v[0],v[1]),t=1-42/l;return {hip:add(foot,[v[0]*t,v[1]*t]),sh,hand:[hx+(o.wide||0),hy],foot};};
  const k=[pose(ty),pose(o.botY??(hy-17))];if(o.air)k.push({...pose(ty),hand:[hx+4,hy-14]});
  if(o.oneArm)for(const x of k)x.handF=add(x.hip,[10,-6]);
  if(o.sideArm){k.push({...k[0],handF:add(k[0].sh,[-6,-46])});}
  return {gear:o.gear||[{id:'mat'}],keys:k,poles:{knee:[90,110],elbow:o.elbow||[124,128]},gaze:[1,1],footDir:[.3,1],timing:o.timing};}
 // Standing, facing right, feet staggered for cable and band work.
 const STAND={hip:[122,96],sh:[128,54],foot:[140,168],footF:[106,168]};
 function stand(hands,o={}){const k=hands.map(h=>({...STAND,...(o.body||{}),hand:h[0],...(h[1]?{handF:h[1]}:{})}));
  return {gear:o.gear||[],keys:k,poles:{knee:[170,110],elbow:o.elbow||[110,90]},gaze:o.gaze||[1,0],timing:o.timing,armBeforeHead:o.armBeforeHead??true};}
 // Seated in a machine, back against the pad.
 const SEAT={hip:[118,118],sh:[112,77],foot:[158,168]};
 function seated(hands,o={}){const k=hands.map(h=>({...SEAT,hand:h}));
  return {gear:o.gear,keys:k,poles:{knee:[150,100],elbow:o.elbow||[96,110]},gaze:[1,0],timing:o.timing};}
 // Dip bars: body hangs between the bars, knees bent.
 function dip(o){const bars=[120,98],a=(o.lean||5)*Math.PI/180,up=h=>[Math.round((h[0]+42*Math.sin(a))*10)/10,Math.round((h[1]-42*Math.cos(a))*10)/10];
  const h0=[114-(o.lean||0)*.8,91],h1=[110-(o.lean||0)*.9,120];
  return {gear:[{id:'dip_bars',at:bars},...(o.gear||[])],keys:[{hip:h0,sh:up(h0),hand:bars,foot:[h0[0]-26,119]},{hip:h1,sh:up(h1),hand:bars,foot:[h1[0]-26,148]}],
   poles:{knee:[140,130],elbow:[70,100]},gaze:[1,o.lean?.4:0],armBeforeHead:true};}
 const P={
 // Stretches en mobiliteit (Youri 2026-12-23): rustig de rek in, vasthouden, rustig terug.
  'hands-behind-back-chest-stretch':{keys:[{hip:[120,96],sh:[120,54],hand:[108,100],foot:[124,168]},{hip:[120,96],sh:[117.1,54.1],hand:[84,92],foot:[124,168]}],poles:{knee:[180,110],elbow:[80,60]},gaze:[1,-0.15],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  'arm-swings':{view:'front',keys:[{hip:[120,98],sh:[120,56],hand:[62,62],handF:[178,62],foot:[112,170],footF:[128,170]},{hip:[120,98],sh:[120,56],hand:[134,78],handF:[106,74],foot:[112,170],footF:[128,170]}],poles:{elbow:[90,110],elbowF:[150,110]},gaze:[0,0],timing:{total:2.6,down:0.45,hold:0,up:0.45}},
  // Barbell bench presses
  'barbell-bench-press':lying('flat',{bar:true,gear:[{id:'rack'},{id:'barbell',at:'bar'}]}),
  'barbell-bench-press-medium-grip':lying('flat',{bar:true,bot:[-2,1],gear:[{id:'rack'},{id:'barbell',at:'bar'}],elbow:[108,140]}),
  'wide-grip-barbell-bench-press':lying('flat',{bar:true,bot:[0,-6],gear:[{id:'rack'},{id:'barbell',at:'bar'}],elbow:[96,140]}),
  'barbell-guillotine-bench-press':lying('flat',{bar:true,bot:[-10,-2],gear:[{id:'rack'},{id:'barbell',at:'bar'}],elbow:[90,140]}),
  'neck-press':lying('flat',{bar:true,bot:[-12,0],top:[-4,0],gear:[{id:'rack'},{id:'barbell',at:'bar',r:15}],elbow:[86,140]}),
  'bench-press-with-bands':lying('flat',{bar:true,gear:[{id:'rack'},{id:'band',at:'bar',from:[96,168]},{id:'barbell',at:'bar'}]}),
  'chain-press':lying('flat',{bar:true,gear:[{id:'rack'},{id:'barbell',at:'bar',chains:40}]}),
  'barbell-incline-bench-press':lying('incline',{bar:true,gear:[{id:'rack',x:60,hook:52,top:30},{id:'barbell',at:'bar'}],elbow:[118,120]}),
  'barbell-incline-bench-press-medium-grip':lying('incline',{bar:true,bot:[-2,1],gear:[{id:'rack',x:60,hook:52,top:30},{id:'barbell',at:'bar'}],elbow:[122,124]}),
  'decline-barbell-bench-press':lying('decline',{bar:true,gear:[{id:'barbell',at:'bar'}],elbow:[126,130]}),
  'wide-grip-decline-barbell-bench-press':lying('decline',{bar:true,bot:[0,-6],gear:[{id:'barbell',at:'bar'}],elbow:[116,134]}),
  // Smith machine
  'smith-machine-bench-press':lying('flat',{bar:true,gear:[{id:'smith'},{id:'barbell',at:'bar',r:15}],top:[0,2]}),
  'smith-machine-incline-bench-press':lying('incline',{bar:true,gear:[{id:'smith',x:60},{id:'barbell',at:'bar',r:15}],top:[0,2]}),
  'smith-machine-decline-press':lying('decline',{bar:true,gear:[{id:'smith',x:80},{id:'barbell',at:'bar',r:15}],top:[0,2]}),
  'decline-smith-press':lying('decline',{bar:true,gear:[{id:'smith',x:84},{id:'barbell',at:'bar',r:14}],top:[2,4],bot:[2,0]}),
  // Dumbbell presses and flyes
  'dumbbell-bench-press':lying('flat',{gear:[{id:'dumbbell'}],top:[2,0],bot:[-2,4]}),
  'dumbbell-bench-press-with-neutral-grip':lying('flat',{gear:[{id:'dumbbell',side:true,angle:90}],top:[2,0],bot:[0,4],elbow:[118,140]}),
  'one-arm-dumbbell-bench-press':lying('flat',{oneArm:true,gear:[{id:'dumbbell'}],bot:[-2,4]}),
  'incline-dumbbell-press':lying('incline',{gear:[{id:'dumbbell'}],bot:[-2,4],top:[2,4]}),
  'hammer-grip-incline-db-bench-press':lying('incline',{gear:[{id:'dumbbell',side:true,angle:90}],bot:[0,4],top:[2,4],elbow:[124,120]}),
  'decline-dumbbell-bench-press':lying('decline',{gear:[{id:'dumbbell'}],bot:[-2,2]}),
  'dumbbell-flyes':lying('flat',{gear:[{id:'dumbbell',side:true}],top:[2,0],bot:[-8,22],elbow:[70,96],timing:{down:.45,up:.35}}),
  'one-arm-flat-bench-dumbbell-flye':lying('flat',{oneArm:true,gear:[{id:'dumbbell',side:true}],top:[2,0],bot:[-8,22],elbow:[70,96]}),
  'incline-dumbbell-flyes':lying('incline',{gear:[{id:'dumbbell',side:true,angle:-35}],top:[4,6],bot:[-6,26],elbow:[74,80]}),
  'incline-dumbbell-flyes-with-a-twist':lying('incline',{gear:[{id:'dumbbell',side:true,angle:55}],top:[4,6],bot:[-6,26],mid:[-2,10],elbow:[74,80]}),
  'decline-dumbbell-flyes':lying('decline',{gear:[{id:'dumbbell',side:true,angle:18}],top:[0,0],bot:[-8,24],elbow:[86,100]}),
  'around-the-worlds':lying('flat',{gear:[{id:'dumbbell'}],top:[44,40],mid:[-40,-10],bot:[-48,22],elbow:[100,70],timing:{down:.5,hold:.04,up:.4}}),
  'bent-arm-dumbbell-pullover':{...lying('flat',{gear:[{id:'dumbbell',side:true,angle:90}],top:[0,0],bot:[-38,6],elbow:[60,70]}),gaze:[-.3,-1]},
  'straight-arm-dumbbell-pullover':{...lying('flat',{gear:[{id:'dumbbell',side:true,angle:90}],top:[0,0],bot:[-46,16],elbow:[110,40]}),gaze:[-.3,-1]},
  'front-raise-and-pullover':{...lying('flat',{bar:true,gear:[{id:'barbell',at:'bar',r:14}],top:[40,46],mid:[-8,-30],bot:[-46,16],elbow:[110,40]}),gaze:[-.3,-1]},
  'wide-grip-decline-barbell-pullover':{...lying('decline',{bar:true,gear:[{id:'barbell',at:'bar',r:14}],top:[0,0],bot:[-50,12],elbow:[130,40]}),gaze:[-.5,-1]},
  // Floor presses
  'alternating-floor-press':lying('floor',{alt:true,gear:[{id:'kettlebell',at:'hand',up:true}]}),
  'one-arm-kettlebell-floor-press':lying('floor',{oneArm:true,gear:[{id:'kettlebell',at:'hand',up:true}],bot:[-2,0]}),
  'extended-range-one-arm-kettlebell-floor-press':lying('floor',{oneArm:true,gear:[{id:'kettlebell',at:'hand',up:true}],bot:[-4,10]}),
  'leg-over-floor-press':{...lying('floor',{oneArm:true,gear:[{id:'kettlebell',at:'hand',up:true}],bot:[2,2]}),poles:{knee:[120,130],elbow:[114,170]}},
  // Push-ups
  'push-up':pushup({}),
  // Testronde 4: at home without equipment, hands against the wall at shoulder height, body straight.
  'wall-push-up':{gear:[{id:'wall',x:186}],keys:[{hip:[129,99.4],sh:[143.4,59.9],hand:[184,64],foot:[104,168]},{hip:[140.5,104.8],sh:[161.5,68.4],hand:[184,64],foot:[104,168]}],
   poles:{knee:[175,120],elbow:[166,100]},gaze:[1,0],footDir:[1,.45],timing:{total:3,down:.45,hold:.05,up:.4}},
  'pushups':pushup({topY:121,botY:150}),
  'push-up-wide':pushup({wide:4,elbow:[140,124]}),
  'pushups-close-and-wide-hand-positions':pushup({wide:-6,elbow:[110,140],topY:123}),
  'clock-push-up':{...pushup({topY:123,botY:148}),keys:pushup({}).keys.concat([{...pushup({}).keys[0],hand:[150,166],handF:[132,166]}])},
  'decline-push-up':pushup({footY:132,footX:44,gear:[{id:'box',x0:30,x1:62,y:138}]}),
  'push-ups-with-feet-elevated':pushup({footY:124,footX:48,gear:[{id:'bench_flat',x0:28,x1:70,y:128}]}),
  'push-ups-with-feet-on-an-exercise-ball':pushup({footY:132,footX:52,gear:[{id:'swiss_ball',c:[52,150],r:19}]}),
  'incline-push-up':pushup({handY:126,handX:150,footX:44,gear:[{id:'bench_flat',x0:140,x1:200,y:130}]}),
  'incline-push-up-medium':pushup({handY:126,handX:152,footX:46,topY:84,gear:[{id:'bench_flat',x0:140,x1:200,y:130}]}),
  'incline-push-up-wide':pushup({handY:126,handX:152,footX:46,wide:4,elbow:[150,90],gear:[{id:'bench_flat',x0:140,x1:200,y:130}]}),
  'incline-push-up-reverse-grip':pushup({handY:126,handX:148,footX:42,elbow:[120,96],gear:[{id:'bench_flat',x0:138,x1:200,y:130}]}),
  'incline-push-up-depth-jump':pushup({handY:132,handX:150,footX:46,air:true,gear:[{id:'box',x0:140,x1:196,y:136}],timing:{down:.3,hold:.05,up:.3}}),
  'plyo-push-up':pushup({air:true,timing:{down:.3,hold:.04,up:.3}}),
  'single-arm-push-up':pushup({oneArm:true,footX:36}),
  'push-up-to-side-plank':pushup({sideArm:true}),
  'plyo-kettlebell-pushups':pushup({handY:150,air:true,gear:[{id:'mat'},{id:'kettlebell',at:[146,154]}]}),
  'drop-push':pushup({handY:150,air:true,gear:[{id:'box',x0:130,x1:160,y:154}]}),
  'suspended-push-up':pushup({handY:140,handX:146,footX:40,gear:[{id:'straps',from:[150,14]}]}),
  'isometric-wipers':{...pushup({wide:8}),keys:[pushup({wide:8,botY:140}).keys[0],pushup({wide:8,botY:140}).keys[1]],timing:{total:4,down:.4,hold:.2,up:.3}},
  // Kneeling EZ-bar rollout: the bar rolls forward on the floor, body stays one line from knees to head.
  'bodyweight-flyes':{gear:[{id:'mat'},{id:'ez_bar',at:'bar'}],keys:withBar([{hip:[100,132],sh:[139,117],hand:[134,158],foot:[56,166]},{hip:[112,140],sh:[153,148],hand:[196,158],foot:[56,166]}],[0,2]),poles:{knee:[88,190],elbow:[150,170]},gaze:[1,.6],timing:{down:.45,hold:.05,up:.4}},
  // Dips
  'dip':dip({}),
  'dips-chest-version':dip({lean:24}),
  // Cable work, standing
  'cable-chest-fly':stand([[[110,60]],[[152,92]]],{gear:[{id:'cable_stack',x:30,y:30,at:'hand',handle:'d'}],elbow:[110,40]}),
  'low-cable-crossover':stand([[[114,100]],[[150,74]]],{gear:[{id:'cable_stack',x:30,y:150,at:'hand'}],elbow:[110,150]}),
  'single-arm-cable-crossover':stand([[[110,62],[114,96]],[[150,96],[114,96]]],{gear:[{id:'cable_stack',x:30,y:32,at:'hand'}],elbow:[112,42]}),
  'cable-iron-cross':stand([[[100,40]],[[120,100]]],{gear:[{id:'cable_stack',x:30,y:24,at:'hand'}],elbow:[160,70]}),
  'standing-cable-chest-press':stand([[[136,74]],[[170,74]]],{gear:[{id:'cable_stack',x:30,y:70,at:'hand'}],elbow:[118,96]}),
  'cable-chest-press':seated([[132,74],[158,76]],{gear:[{id:'bench_flat',x0:90,x1:150,y:124},{id:'cable_stack',x:30,y:76,at:'hand'}]}),
  'cross-over-with-bands':stand([[[108,62]],[[150,90]]],{gear:[{id:'band',from:[40,60],post:true,at:'hand'}],elbow:[110,40]}),
  'flat-bench-cable-flyes':lying('flat',{gear:[{id:'cable_stack',x:30,y:150,at:'hand'}],top:[2,0],bot:[-8,22],elbow:[70,96]}),
  'incline-cable-flye':lying('incline',{gear:[{id:'cable_stack',x:30,y:150,at:'hand'}],top:[4,6],bot:[-6,26],elbow:[74,80]}),
  'incline-cable-chest-press':lying('incline',{gear:[{id:'cable_stack',x:30,y:140,at:'hand'}],top:[2,4],bot:[-2,4],elbow:[124,118]}),
  // Machines
  'butterfly':seated([[116,64],[150,64]],{gear:[{id:'pec_deck',at:'hand'}],elbow:[124,104]}),
  'machine-pec-fly':seated([[72,90],[110,96],[150,86]],{gear:[{id:'pec_deck',at:'hand'}],elbow:[112,124]}),
  'machine-bench-press':seated([[132,76],[158,78]],{gear:[{id:'machine_press',at:'hand',pivot:[176,24],back:[104,86,-82]}]}),
  'leverage-chest-press':seated([[134,74],[159,74]],{gear:[{id:'machine_press',at:'hand',pivot:[150,150],back:[104,86,-82]}]}),
  'leverage-incline-chest-press':seated([[128,66],[138,38]],{gear:[{id:'machine_press',at:'hand',pivot:[120,160],back:[100,84,-70]}]}),
  'leverage-decline-chest-press':seated([[132,84],[152,100]],{gear:[{id:'machine_press',at:'hand',pivot:[150,20],back:[104,86,-86]}]}),
  // Medicine ball and power work (standing, explosive)
  'medicine-ball-chest-pass':stand([[[138,76]],[[170,72]]],{gear:[{id:'medicine_ball',at:'hand'}],elbow:[116,100],timing:{down:.25,hold:.05,up:.4}}),
  'chest-push-single-response':stand([[[136,100]],[[170,78]]],{body:{hip:[110,112],sh:[140,80],foot:[146,168],footF:[96,168]},gear:[{id:'medicine_ball',at:'hand'}],elbow:[118,120],timing:{down:.22,hold:.08,up:.5}}),
  'chest-push-multiple-response':stand([[[136,100]],[[170,78]],[[136,100]]],{body:{hip:[110,112],sh:[140,80],foot:[146,168],footF:[96,168]},gear:[{id:'medicine_ball',at:'hand'}],elbow:[118,120]}),
  'chest-push-from-3-point-stance':{gear:[{id:'medicine_ball',at:'hand'}],keys:[{hip:[96,118],sh:[137,127],hand:[144,150],foot:[134,168],footF:[84,168]},{hip:[110,104],sh:[146,86],hand:[178,80],foot:[146,168],footF:[96,168]}],poles:{knee:[150,100],elbow:[130,140]},gaze:[1,.3]},
  'chest-push-with-run-release':{gear:[{id:'medicine_ball',at:'hand'}],keys:[{hip:[104,110],sh:[138,92],hand:[138,104],foot:[140,168],footF:[90,168]},{hip:[126,108],sh:[162,88],hand:[190,82],foot:[172,150],footF:[120,168]}],poles:{knee:[176,110],elbow:[120,120]},gaze:[1,0]},
  'heavy-bag-thrust':stand([[[150,76]],[[168,74]]],{body:{hip:[116,100],sh:[140,64],foot:[140,168],footF:[96,168]},gear:[{id:'heavy_bag',x:186}],elbow:[124,96],timing:{down:.25,hold:.05,up:.4}}),
  'forward-drag-with-press':{gear:[{id:'sled',x:30},{id:'straps',from:[60,152],at:'hand'}],keys:[{hip:[112,104],sh:[136,68],hand:[138,74],foot:[150,168],footF:[110,168]},{hip:[124,104],sh:[150,71],hand:[178,72],foot:[158,168],footF:[124,160]}],poles:{knee:[170,110],elbow:[118,96]},gaze:[1,0]},
  'svend-press':stand([[[140,76]],[[170,76]]],{gear:[{id:'plate',at:'hand',r:11}],elbow:[118,96]}),
  // Stretches and holds
  'behind-head-chest-stretch':stand([[[116,40]],[[112,40]]],{elbow:[150,30],timing:{total:5,down:.4,hold:.3,up:.2}}),
  'chest-and-front-of-shoulder-stretch':stand([[[96,52]],[[90,58]]],{gear:[{id:'rack',x:84,hook:200,top:20}],elbow:[110,40],gaze:[1,0],timing:{total:5,down:.4,hold:.3,up:.2}}),
  'elbows-back':stand([[[132,96]],[[110,92]]],{elbow:[100,70],timing:{total:4,down:.4,hold:.25,up:.25}}),
  'dynamic-chest-stretch':stand([[[164,60]],[[90,62]]],{elbow:[120,20],timing:{total:2.4,down:.42,hold:.04,up:.42}}),
  'isometric-chest-squeezes':stand([[[146,78]],[[147,77]]],{elbow:[118,100],timing:{total:5,down:.3,hold:.4,up:.2}}),
  'chest-stretch-on-stability-ball':{gear:[{id:'swiss_ball',c:[108,148],r:21}],keys:[{hip:[134,130],sh:[94,122],hand:[80,92],foot:[168,168]},{hip:[134,130],sh:[94,124],hand:[74,124],foot:[168,168]}],poles:{knee:[160,110],elbow:[70,90]},gaze:[0,-1],timing:{total:5,down:.4,hold:.3,up:.2}},
 };
 if(typeof module==='object'&&module.exports)module.exports=P;else root.FMZPoses=Object.assign(root.FMZPoses||{},P);
})(typeof globalThis!=='undefined'?globalThis:this);
