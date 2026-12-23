'use strict';
// Pose definitions (own work, FitMetZorge): hamstrings. Side view, mini-Youri faces right unless lying.
// Each exercise gets its own keys and equipment; builders only share the body set-up.
(function(root){
 const R1=n=>Math.round(n*10)/10,add=(p,d)=>[R1(p[0]+d[0]),R1(p[1]+d[1])];
 // Shoulder from hip and torso angle: 90 upright, 0 bent flat forward, negative head lower than hip.
 const T=(hip,deg)=>{const a=deg*Math.PI/180;return [R1(hip[0]+42*Math.cos(a)),R1(hip[1]-42*Math.sin(a))];};
 // Where a bar rests on the upper back for a torso at deg.
 const nape=(hip,deg)=>{const a=deg*Math.PI/180,s=T(hip,deg);return [R1(s[0]-Math.sin(a)*8-Math.cos(a)*2),R1(s[1]-Math.cos(a)*8+Math.sin(a)*2)];};
 const SLOW={total:5,down:.4,hold:.3,up:.2},KNEE=[175,120];
 const B=(hip,deg,hand,foot,x)=>({hip,sh:T(hip,deg),hand,foot,...(x||{})});
 // Hip hinge from standing: torso tips forward while the hips travel back, legs (almost) straight.
 function hinge(o){const f=o.foot||[124,168],a=o.start||{hip:[120,96],deg:88},z={hip:o.hip||[100,102],deg:o.ang??18};
  // extra in-between keys so the torso keeps its length while it tips (max 4 keys)
  const n=o.mid?0:Math.min(2,Math.floor(Math.abs(a.deg-z.deg)/45)),mids=o.mid?[o.mid]:Array.from({length:n},(_,j)=>{const t=(j+1)/(n+1);return {hip:[R1(a.hip[0]+(z.hip[0]-a.hip[0])*t),R1(a.hip[1]+(z.hip[1]-a.hip[1])*t)],deg:a.deg+(z.deg-a.deg)*t};});
  const st=[a,...mids,z],top=add(f,[-12,-6]);
  const k=st.map(({hip,deg},i)=>{const sh=T(hip,deg);let hand,bar;
   if(o.grip==='back'){bar=nape(hip,deg);hand=add(bar,[3,3]);}
   else{hand=[o.handX??R1(sh[0]+(o.hx??2)),R1(sh[1]+(o.reach??47))];bar=add(hand,[0,3]);}
   const x={hip,sh,hand,foot:f,bar};
   if(o.footF)x.footF=o.footF;
   if(o.oneLeg){const t=(a.deg-deg)/(a.deg-z.deg),lo=add(hip,[-70,11]);x.footF=[R1(top[0]+(lo[0]-top[0])*t),R1(top[1]+(lo[1]-top[1])*t)];}
   if(o.free)x.handF=i===st.length-1?add(sh,[24,6]):add(sh,[16,30]);
   return x;});
  if(o.rev)k.reverse();
  return {gear:o.gear||[],keys:k,poles:{knee:o.knee||KNEE,elbow:o.elbow||[100,110]},gaze:o.gaze||[1,.6],timing:o.timing};}
 // Olympic-lift positions; a lift is a list of 2-4 of them.
 const OLY={
  floor:{hip:[104,124],deg:32,hand:[138,148]},
  below:{hip:[106,116],deg:42,hand:[136,134]},
  above:{hip:[108,108],deg:54,hand:[133,122]},
  hang:{hip:[110,104],deg:62,hand:[130,114]},
  ext:{hip:[124,90],deg:98,hand:[126,96],foot:[130,163]},
  rack:{hip:[112,110],deg:86,hand:'rack'},
  squatRack:{hip:[104,136],deg:76,hand:'rack'},
  stand:{hip:[120,96],deg:88,hand:[125,101]},
  standRack:{hip:[120,98],deg:88,hand:'rack'},
  oh:{hip:[114,112],deg:88,hand:'oh'},
  ohStand:{hip:[120,104],deg:89,hand:'oh',foot:[124,168]},
  ohSquat:{hip:[100,138],deg:72,hand:'oh'},
  split:{hip:[116,112],deg:87,hand:'oh',foot:[154,168],footF:[74,166]},
 };
 function oly(names,o={}){const k=names.map(n=>{const p=OLY[n],sh=T(p.hip,p.deg),f=p.foot||o.foot||[126,168];
   const hand=p.hand==='rack'?add(sh,[11,-3]):p.hand==='oh'?add(sh,[-2,-41]):add(p.hand,o.hand||[0,0]);
   const bar=p.hand==='rack'?add(hand,[2,-3]):p.hand==='oh'?add(hand,[0,-2]):add(hand,[0,o.barDy??4]);
   const x={hip:p.hip,sh,hand,foot:f,bar};if(p.footF)x.footF=p.footF;else x.footF=add(f,[-6,0]);return x;});
  if(o.fixX!=null)for(const x of k){x.bar=[o.fixX,x.bar[1]];x.hand=[o.fixX-1,x.hand[1]];}
  return {gear:o.gear||[{id:'barbell',at:'bar',r:15}],keys:k,poles:{knee:o.knee||KNEE,elbow:o.elbow||[168,84]},gaze:[1,.2],timing:o.timing};}
 // Kettlebell and dumbbell positions for swings and cleans.
 const KB={
  floor:{hip:[104,128],deg:45,hand:[132,146]},
  back:{hip:[102,104],deg:30,hand:[116,126]},
  hang:{hip:[114,100],deg:70,hand:[130,106]},
  rack:{hip:[120,96],deg:88,hand:[133,62]},
  palm:{hip:[120,96],deg:88,hand:[137,56]},
  front:{hip:[120,96],deg:86,hand:[170,62]},
  up:{hip:[120,98],deg:90,hand:[126,14]},
 };
 function kb(names,o={}){const k=names.map((n,i)=>{const p=KB[n],sh=T(p.hip,p.deg),x={hip:p.hip,sh,hand:add(p.hand,o.hand||[0,0]),foot:o.foot||[126,168]};
   if(o.handF)x.handF=o.handF[i]==null?add(x.hand,[-3,-2]):add(KB[o.handF[i]].hand,[-3,-2]);
   if(o.freeF)x.handF=add(sh,[-14,40]);return x;});
  return {gear:o.gear||[{id:'kettlebell',at:'hand'}],keys:k,poles:{knee:KNEE,elbow:o.elbow||[150,120]},gaze:[1,.3],timing:o.timing};}
 // Jumps onto or over a box.
 function jump(o){const bx=o.box||{x0:146,x1:192,y:140},top=bx.y-2;
  const k=[{hip:[84,126],sh:T([84,126],50),hand:[76,122],foot:[104,168]},{hip:[124,90],sh:T([124,90],80),hand:[160,30],foot:[124,132]},
   {hip:[o.landX??150,top-36],sh:T([o.landX??150,top-36],58),hand:[(o.landX??150)+38,top-50],foot:[(o.landX??150)+16,top]}];
  if(o.stand){const h=[(o.landX??150)+4,top-50],s=T(h,82);k.push({hip:h,sh:s,hand:add(s,[14,30]),foot:[(o.landX??150)+12,top]});}
  return {gear:o.gear||[{id:'box',...bx}],keys:k,poles:{knee:[200,90],elbow:[130,110]},gaze:[1,.3],timing:o.timing||{total:2.4,down:.5,hold:.05,up:.3}};}
 const P={
 // Stretches en mobiliteit (Youri 2026-12-23): rustig de rek in, vasthouden, rustig terug.
  'half-kneeling-hamstring-stretch':{gear:[{id:'mat'}],keys:[{hip:[110,128],sh:[111.5,86],hand:[134,124],foot:[170,164],footF:[74,166]},{hip:[106,128],sh:[141.6,105.7],hand:[160,142],foot:[170,164],footF:[74,166]}],poles:{knee:[150,100],kneeF:[120,190],elbow:[120,150]},footDir:[0.2,-1],gaze:[1,0.5],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  'downward-dog-stretch':{gear:[{id:'mat'}],keys:[{hip:[112,110],sh:[142.2,139.2],hand:[168,164],foot:[72,166]},{hip:[104,100],sh:[133.7,129.7],hand:[168,164],foot:[72,166]}],poles:{knee:[140,120],elbow:[150,180]},gaze:[-0.4,1],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  'leg-swings':{keys:[{hip:[120,96],sh:[120,54],hand:[126,100],foot:[86,160],footF:[122,168]},{hip:[120,96],sh:[118.5,54],hand:[126,100],foot:[174,140],footF:[122,168]}],poles:{knee:[180,110],kneeF:[180,120],elbow:[100,80]},gaze:[1,0],timing:{total:2.6,down:0.45,hold:0,up:0.45}},
  // Lying and seated stretches
  '90-90-hamstring':{gear:[{id:'mat'}],keys:[{hip:[124,158],sh:[82,158],hand:[118,124],foot:[160,120],footF:[192,163]},{hip:[124,158],sh:[82,158],hand:[118,126],foot:[130,86],footF:[192,163]}],poles:{knee:[128,96],elbow:[110,170]},footDir:[0,-1],gaze:[0,-1],timing:SLOW},
  'hamstring-stretch':{gear:[{id:'mat'}],keys:[{hip:[124,158],sh:[82,158],hand:[100,140],foot:[190,128],footF:[186,152]},{hip:[124,158],sh:[84,156],hand:[116,120],foot:[140,88],footF:[186,152]}],poles:{knee:[190,110],kneeF:[160,120],elbow:[110,170]},footDir:[0,-1],gaze:[0,-1],timing:SLOW},
  'lying-hamstring':{gear:[{id:'mat'},{id:'band',from:[146,84],at:'hand'}],keys:[{hip:[124,158],sh:[82,158],hand:[112,122],foot:[146,88],footF:[192,163]},{hip:[124,158],sh:[84,154],hand:[106,130],foot:[140,88],footF:[192,163]}],poles:{knee:[180,100],elbow:[110,170]},footDir:[0,-1],gaze:[.2,-1],timing:SLOW},
  'leg-up-hamstring-stretch':{gear:[{id:'mat'},{id:'rack',x:138,top:40,hook:200}],keys:[{hip:[112,158],sh:[70,158],hand:[100,166],foot:[134,90],footF:[180,163]},{hip:[124,158],sh:[82,158],hand:[112,166],foot:[134,86],footF:[192,163]}],poles:{knee:[180,100],elbow:[90,140]},footDir:[0,-1],gaze:[0,-1],timing:SLOW},
  'intermediate-groin-stretch':{gear:[{id:'mat'}],keys:[{hip:[124,158],sh:[82,158],hand:[116,124],foot:[128,86],footF:[192,163]},{hip:[124,158],sh:[82,158],hand:[124,140],foot:[166,104],footF:[192,163]}],poles:{knee:[180,90],elbow:[110,170]},footDir:[0,-1],gaze:[0,-1],timing:SLOW},
  'seated-floor-hamstring-stretch':{gear:[{id:'mat'}],keys:[B([96,160],88,[132,150],[170,162]),B([96,160],34,[172,158],[170,162])],poles:{knee:[130,120],elbow:[130,180]},footDir:[0,-1],gaze:[1,.4],timing:SLOW},
  'seated-hamstring':{gear:[{id:'mat'}],keys:[B([96,160],84,[134,150],[170,162],{footF:[126,166]}),B([96,160],30,[174,156],[170,162],{footF:[126,166]})],poles:{knee:[130,120],kneeF:[120,130],elbow:[130,180]},footDir:[0,-1],gaze:[1,.4],timing:SLOW},
  'seated-hamstring-and-calf-stretch':{gear:[{id:'mat'},{id:'band',from:[176,150],at:'hand'}],keys:[B([96,160],80,[142,140],[170,162],{footF:[164,164]}),B([96,160],52,[146,130],[170,162],{footF:[164,164]})],poles:{knee:[130,120],elbow:[120,170]},footDir:[0,-1],gaze:[1,.3],timing:SLOW},
  'the-straddle':{gear:[{id:'mat'}],keys:[B([92,160],86,[124,158],[164,164],{footF:[152,160]}),B([92,160],55,[142,162],[164,164],{footF:[152,160]}),B([92,160],24,[158,166],[164,164],{footF:[152,160]})],poles:{knee:[130,120],elbow:[120,190]},footDir:[0,-1],far:[-2,-3],gaze:[1,.6],timing:SLOW},
  'chair-leg-extended-stretch':{gear:[{id:'seat',at:[104,126]}],keys:[B([104,114],90,[128,108],[150,166],{footF:[134,168]}),B([104,114],52,[140,124],[150,166],{footF:[134,168]})],poles:{knee:[130,60],kneeF:[150,110],elbow:[110,140]},gaze:[1,.4],timing:SLOW},
  'upper-back-leg-grab':{gear:[{id:'mat'}],keys:[B([100,160],86,[130,140],[150,168]),B([100,160],112,[126,138],[150,168])],poles:{knee:[130,100],elbow:[100,170]},gaze:[1,.6],timing:SLOW},
  'hamstring-smr':{gear:[{id:'foam_roller',at:[150,159],r:8}],keys:[B([126,145],140,[82,166],[196,152]),B([104,145],140,[60,166],[174,152])],poles:{knee:[150,100],elbow:[110,160]},footDir:[0,-1],gaze:[1,.3],timing:{total:4,down:.45,hold:.05,up:.45}},
  // Standing stretches and mobility
  'standing-hamstring-and-calf-stretch':{gear:[{id:'box',x0:146,x1:182,y:152}],keys:[B([112,98],88,[124,100],[160,148],{footF:[108,168]}),B([106,102],42,[148,118],[160,148],{footF:[108,168]})],poles:{knee:[140,60],kneeF:[150,110],elbow:[130,110]},footDir:[1,-.4],gaze:[1,.5],timing:SLOW},
  'standing-toe-touches':hinge({hip:[104,98],ang:-58,reach:34,hx:6,gaze:[.4,1],timing:SLOW}),
  'runner-s-stretch':{gear:[{id:'mat'}],keys:[B([116,136],30,[158,164],[160,168],{footF:[62,164]}),B([104,124],10,[150,164],[160,168],{footF:[62,164]})],poles:{knee:[170,100],kneeF:[100,170],elbow:[160,140]},gaze:[1,.7],timing:SLOW},
  'world-s-greatest-stretch':{gear:[{id:'mat'}],keys:[B([112,130],20,[150,164],[158,168],{footF:[48,160],handF:[146,162]}),B([112,130],26,[150,162],[158,168],{footF:[48,160],handF:[140,64]})],poles:{knee:[170,100],kneeF:[80,175],elbow:[180,120],elbowF:[100,60]},gaze:[.2,-1],timing:SLOW},
  'inchworm':{gear:[{id:'mat'}],keys:[B([66,98],-55,[90,166],[72,166]),B([90,120],-12,[134,164],[72,166]),{hip:[137,138],sh:[176,122],hand:[178,166],foot:[72,166]}],poles:{knee:[120,110],elbow:[150,110]},gaze:[1,1],footDir:[1,.2],timing:{total:4.4,down:.5,hold:.1,up:.3}},
  'front-leg-raises':{keys:[B([120,96],88,[100,84],[88,160],{footF:[122,168],handF:[150,82]}),B([120,96],84,[100,84],[184,108],{footF:[122,168],handF:[150,82]})],poles:{knee:[120,60],kneeF:[160,130],elbow:[100,40]},gaze:[1,0],timing:{total:2.4,down:.42,hold:.05,up:.42}},
  // Romanian and stiff-legged deadlifts, good mornings
  'romanian-deadlift':hinge({hip:[100,102],ang:20,gear:[{id:'barbell',at:'bar'}]}),
  'romanian-deadlift-from-deficit':hinge({foot:[124,156],start:{hip:[120,86],deg:88},hip:[98,92],ang:6,reach:48,gear:[{id:'box',x0:96,x1:156,y:158},{id:'barbell',at:'bar'}]}),
  'stiff-legged-barbell-deadlift':hinge({hip:[96,100],ang:0,reach:47,rev:true,gear:[{id:'barbell',at:'bar'}]}),
  'stiff-legged-dumbbell-deadlift':hinge({hip:[98,100],ang:4,hx:0,gear:[{id:'dumbbell',at:'hand',side:true}]}),
  'dumbbell-romanian-extension':hinge({hip:[102,101],ang:24,hx:-2,mid:{hip:[112,99],deg:60},gear:[{id:'dumbbell',at:'hand',side:true}]}),
  'smith-machine-stiff-legged-deadlift':hinge({hip:[100,102],ang:20,handX:134,reach:46,gear:[{id:'smith',x:150},{id:'barbell',at:'bar',r:15}]}),
  'wide-stance-stiff-legs':hinge({hip:[102,104],ang:10,foot:[126,168],footF:[110,168],reach:46,gear:[{id:'barbell',at:'bar'}],knee:[150,60]}),
  'kettlebell-one-legged-deadlift':hinge({hip:[110,100],ang:8,oneLeg:true,free:true,gear:[{id:'kettlebell',at:'hand'}],knee:[175,100]}),
  'good-morning':hinge({hip:[98,101],ang:12,grip:'back',gear:[{id:'barbell',at:'bar'}],elbow:[110,100]}),
  'good-morning-off-pins':hinge({hip:[98,100],ang:6,grip:'back',rev:true,gear:[{id:'rack',x:146,hook:98,top:60},{id:'barbell',at:'bar'}],elbow:[110,100]}),
  'hanging-bar-good-morning':hinge({hip:[100,102],ang:16,grip:'back',gear:[{id:'barbell',at:'bar',r:12,chains:26}],elbow:[110,100]}),
  'band-good-morning':hinge({hip:[102,100],ang:22,grip:'back',gear:[{id:'band',from:[128,170],at:'bar'}],elbow:[110,100]}),
  'band-good-morning-pull-through':hinge({hip:[100,104],ang:24,hx:-22,reach:46,rev:true,gear:[{id:'band',from:[40,150],post:true,at:'hand'}],elbow:[90,100]}),
  // Deadlifts from the floor
  'clean-deadlift':oly(['floor','below','stand']),
  'snatch-deadlift':oly(['floor','above','stand'],{hand:[0,3],gear:[{id:'barbell',at:'bar',r:16}]}),
  'snatch-pull':oly(['floor','hang','ext']),
  'sumo-deadlift':{gear:[{id:'barbell',at:'bar'}],keys:[{hip:[108,130],sh:T([108,130],46),hand:[136,148],foot:[124,168],footF:[112,168],bar:[136,152]},{hip:[120,96],sh:T([120,96],88),hand:[125,101],foot:[124,168],footF:[112,168],bar:[125,104]}],poles:{knee:[180,80],kneeF:[150,60],elbow:[100,110]},gaze:[1,.3]},
  'sumo-deadlift-with-bands':{gear:[{id:'band',from:[130,170],at:'bar'},{id:'barbell',at:'bar'}],keys:[{hip:[108,131],sh:T([108,131],47),hand:[135,149],foot:[124,168],footF:[112,168],bar:[135,153]},{hip:[120,96],sh:T([120,96],89),hand:[124,100],foot:[124,168],footF:[112,168],bar:[124,103]}],poles:{knee:[180,80],kneeF:[150,60],elbow:[100,110]},gaze:[1,.3]},
  'sumo-deadlift-with-chains':{gear:[{id:'barbell',at:'bar',chains:20}],keys:[{hip:[108,130],sh:T([108,130],45),hand:[137,148],foot:[124,168],footF:[112,168],bar:[137,151]},{hip:[121,96],sh:T([121,96],87),hand:[126,101],foot:[124,168],footF:[112,168],bar:[126,104]}],poles:{knee:[180,80],kneeF:[150,60],elbow:[100,110]},gaze:[1,.3]},
  'reverse-band-sumo-deadlift':{gear:[{id:'rack',x:150,top:14,hook:200},{id:'band',from:[152,16],at:'bar'},{id:'barbell',at:'bar'}],keys:[{hip:[109,130],sh:T([109,130],46),hand:[136,148],foot:[124,168],footF:[112,168],bar:[136,152]},{hip:[120,96],sh:T([120,96],88),hand:[125,100],foot:[124,168],footF:[112,168],bar:[125,103]}],poles:{knee:[180,80],kneeF:[150,60],elbow:[100,110]},gaze:[1,.3]},
  // Olympic lifts
  'clean':oly(['floor','hang','ext','squatRack']),
  'power-clean':oly(['floor','below','ext','rack']),
  'power-clean-from-blocks':oly(['above','ext','rack'],{gear:[{id:'box',x0:116,x1:158,y:140},{id:'barbell',at:'bar',r:15}]}),
  'smith-machine-hang-power-clean':oly(['hang','ext','rack'],{fixX:132,gear:[{id:'smith',x:146},{id:'barbell',at:'bar',r:14}]}),
  'hang-snatch':oly(['hang','ext','ohSquat']),
  'hang-snatch-below-knees':oly(['below','ext','oh']),
  'power-snatch':oly(['floor','below','ext','oh']),
  'muscle-snatch':oly(['hang','ext','ohStand']),
  'split-snatch':oly(['floor','hang','ext','split']),
  // Kettlebell and dumbbell cleans and swings
  'kettlebell-dead-clean':kb(['floor','rack']),
  'kettlebell-hang-clean':kb(['hang','rack']),
  'one-arm-kettlebell-clean':kb(['back','hang','rack'],{freeF:true}),
  'one-arm-kettlebell-swings':kb(['back','front'],{freeF:true}),
  'one-arm-open-palm-kettlebell-clean':kb(['back','hang','palm'],{freeF:true,elbow:[150,90]}),
  'open-palm-kettlebell-clean':kb(['back','hang','palm'],{handF:[null,null,null],elbow:[150,90]}),
  'alternating-hang-clean':kb(['hang','rack','hang','hang'],{handF:['hang','hang','hang','rack'],gear:[{id:'kettlebell',at:'handF',layer:'back'},{id:'kettlebell',at:'hand'}]}),
  'double-kettlebell-alternating-hang-clean':kb(['rack','hang','back','hang'],{handF:['hang','hang','back','rack'],gear:[{id:'kettlebell',at:'handF',layer:'back'},{id:'kettlebell',at:'hand'}]}),
  'dumbbell-clean':{gear:[{id:'dumbbell',at:'hand',side:true}],keys:[{hip:[104,126],sh:T([104,126],40),hand:[134,150],foot:[126,168]},{hip:[112,108],sh:T([112,108],70),hand:[130,116],foot:[127,167]},{hip:[124,90],sh:T([124,90],98),hand:[125,98],foot:[130,163]},{hip:[106,132],sh:T([106,132],78),hand:[128,92],foot:[126,168]}],poles:{knee:KNEE,elbow:[170,90]},gaze:[1,.2]},
  'vertical-swing':kb(['back','front','up'],{handF:[null,null,null],gear:[{id:'dumbbell',at:'hand',r:9}],timing:{total:2.6,down:.45,hold:.05,up:.35}}),
  // Leg curls and glute-ham raises
  'lying-leg-curls':{gear:[{id:'bench_flat',x0:74,x1:188},{id:'roller',at:'roll',pivot:[74,112]}],keys:[{hip:[114,106],sh:[156,106],hand:[170,124],foot:[40,108],roll:[40,101]},{hip:[114,106],sh:[156,106],hand:[170,124],foot:[90,74],roll:[96,77]}],poles:{knee:[70,140],elbow:[154,140]},gaze:[.2,1],footDir:[-.5,1]},
  'seated-leg-curl':{gear:[{id:'seat',at:[116,126],w:44,back:[100,86,-82]},{id:'pad',at:[146,100],len:28},{id:'roller',at:'roll',pivot:[154,112]}],keys:[{hip:[116,116],sh:T([116,116],98),hand:[126,118],foot:[186,118],roll:[186,125]},{hip:[116,116],sh:T([116,116],98),hand:[126,118],foot:[146,160],roll:[139,158]}],poles:{knee:[150,90],elbow:[90,130]},gaze:[1,.2]},
  'standing-leg-curl':{gear:[{id:'pad',at:[138,86],len:40,angle:90,leg:true},{id:'roller',at:'roll',pivot:[126,138]}],keys:[{hip:[120,96],sh:T([120,96],86),hand:[142,70],foot:[124,166],footF:[120,168],roll:[117,163]},{hip:[120,96],sh:T([120,96],86),hand:[142,70],foot:[94,124],footF:[120,168],roll:[96,117]}],poles:{knee:[160,150],elbow:[110,100]},gaze:[1,.3]},
  'seated-band-hamstring-curl':{gear:[{id:'seat',at:[110,126]},{id:'band',from:[206,140],post:true,at:'foot'}],keys:[B([110,114],92,[124,118],[178,138]),B([110,114],94,[124,118],[130,166])],poles:{knee:[150,80],elbow:[100,130]},gaze:[1,.3]},
  'prone-manual-hamstring':{gear:[{id:'mat'}],keys:[{hip:[110,157],sh:[152,157],hand:[170,164],foot:[37,158],footF:[40,160]},{hip:[110,157],sh:[152,157],hand:[170,164],foot:[78,122],footF:[40,160]}],poles:{knee:[70,166],elbow:[160,140]},gaze:[.2,1],footDir:[-.5,1]},
  'ball-leg-curl':{gear:[{id:'mat'},{id:'foam_roller',at:'ball',r:14}],keys:[{hip:[120,140],sh:[82,158],hand:[124,164],foot:[188,140],ball:[190,156]},{hip:[124,128],sh:[88,156],hand:[128,164],foot:[158,138],ball:[160,155]}],poles:{knee:[150,90],elbow:[100,140]},footDir:[0,-1],gaze:[0,-1]},
  'platform-hamstring-slides':{gear:[{id:'mat'},{id:'pad',at:'slide',len:18,th:5}],keys:[{hip:[120,148],sh:[80,160],hand:[122,164],foot:[192,162],slide:[194,165]},{hip:[122,132],sh:[84,154],hand:[126,164],foot:[154,162],slide:[156,165]}],poles:{knee:[150,90],elbow:[100,140]},footDir:[1,-.3],gaze:[0,-1]},
  'glute-ham-raise':{gear:[{id:'pad',at:[100,138],len:30,th:10,leg:true},{id:'roller',at:[64,116],r:6}],keys:[{hip:[138,128],sh:T([138,128],0),hand:[172,134],foot:[64,122]},{hip:[126.9,101.1],sh:T([126.9,101.1],44),hand:[152,80],foot:[64,122]},{hip:[102,90],sh:T([102,90],88),hand:[112,58],foot:[64,122]}],poles:{knee:[100,150],elbow:[150,150]},footDir:[-1,0],gaze:[.5,1]},
  'natural-glute-ham-raise':{gear:[{id:'pad',at:[104,160],len:40,th:10},{id:'roller',at:[66,143],r:6}],keys:[{hip:[104,114],sh:T([104,114],88),hand:[114,82],foot:[68,150]},{hip:[125.8,120.9],sh:T([125.8,120.9],35),hand:[162,105],foot:[68,150]},{hip:[140,139],sh:T([140,139],-18),hand:[172,152],foot:[68,150]}],poles:{knee:[104,175],elbow:[140,140]},footDir:[-1,0],gaze:[.6,1]},
  'floor-glute-ham-raise':{gear:[{id:'mat'}],keys:[{hip:[100,122],sh:T([100,122],88),hand:[110,92],foot:[64,160]},{hip:[123.4,130],sh:T([123.4,130],39),hand:[172,130],foot:[64,160]},{hip:[136,150],sh:T([136,150],-10),hand:[174,165],foot:[64,160]},{hip:[124,140],sh:T([124,140],25),hand:[168,165],foot:[64,160]}],poles:{knee:[100,190],elbow:[170,120]},footDir:[-1,0],gaze:[.6,1]},
  'reverse-hyperextension':{gear:[{id:'pad',at:[142,106],len:52,leg:true},{id:'roller',at:'roll',r:6}],keys:[{hip:[120,96],sh:[162,98],hand:[176,116],foot:[112,166],roll:[118,162]},{hip:[120,96],sh:[162,98],hand:[176,116],foot:[48,92],roll:[52,86]}],poles:{knee:[90,120],elbow:[190,110]},footDir:[0,1],gaze:[.3,1]},
  // Plyometrics and sprint drills
  'box-jump-multiple-response':jump({box:{x0:146,x1:192,y:142},stand:true}),
  'front-box-jump':jump({box:{x0:150,x1:196,y:132},landX:156}),
  'box-skip':{gear:[{id:'box',x0:150,x1:196,y:150}],keys:[{hip:[98,98],sh:T([98,98],84),hand:[92,102],handF:[126,78],foot:[94,168],footF:[128,128]},{hip:[124,84],sh:T([124,84],82),hand:[150,70],handF:[112,80],foot:[124,150],footF:[100,144]},{hip:[146,102],sh:T([146,102],80),hand:[140,104],handF:[170,80],foot:[160,148],footF:[110,150]}],poles:{knee:[200,80],kneeF:[180,90],elbow:[110,140],elbowF:[130,120]},gaze:[1,.2],timing:{total:2.2,down:.5,hold:.05,up:.3}},
  'hurdle-hops':{gear:[{id:'box',x0:128,x1:134,y:140}],keys:[{hip:[78,126],sh:T([78,126],52),hand:[70,124],foot:[96,168]},{hip:[124,86],sh:T([124,86],78),hand:[154,62],foot:[130,122]},{hip:[160,124],sh:T([160,124],54),hand:[194,110],foot:[178,168]}],poles:{knee:[210,90],elbow:[140,110]},gaze:[1,.3],timing:{total:2.2,down:.55,hold:.05,up:.3}},
  'knee-tuck-jump':{keys:[{hip:[110,124],sh:T([110,124],58),hand:[104,130],foot:[126,168]},{hip:[118,80],sh:T([118,80],86),hand:[150,74],foot:[126,108]}],poles:{knee:[170,60],elbow:[120,110]},gaze:[1,0],timing:{total:1.8,down:.4,hold:.08,up:.35}},
  'split-squats':{keys:[B([114,104],88,[118,110],[150,168],{footF:[76,166]}),B([112,128],86,[116,134],[150,168],{footF:[70,166]})],poles:{knee:[190,110],kneeF:[100,190],elbow:[100,130]},gaze:[1,0]},
  'lunge-pass-through':{gear:[{id:'kettlebell',at:'hand'}],keys:[B([112,128],80,[134,132],[154,168],{footF:[70,166],handF:[100,100]}),B([112,128],78,[106,130],[154,168],{footF:[70,166],handF:[100,100]})],poles:{knee:[190,110],kneeF:[100,190],elbow:[120,150]},gaze:[1,.4]},
  'linear-3-part-start-technique':{keys:[{hip:[98,124],sh:T([98,124],14),hand:[140,164],handF:[100,112],foot:[124,166],footF:[78,166]},{hip:[112,112],sh:T([112,112],34),hand:[118,130],handF:[170,94],foot:[128,166],footF:[96,140]},{hip:[134,104],sh:T([134,104],52),hand:[178,92],handF:[130,108],foot:[120,166],footF:[168,140]}],poles:{knee:[190,110],kneeF:[190,100],elbow:[120,150],elbowF:[120,150]},gaze:[1,.5],footDir:[1,.2],timing:{total:2.4,down:.6,hold:.05,up:.25}},
  'linear-acceleration-wall-drill':{gear:[{id:'rack',x:192,top:20,hook:200}],keys:[{hip:[132,112],sh:T([132,112],45),hand:[190,88],foot:[96,164],footF:[150,124]},{hip:[132,112],sh:T([132,112],45),hand:[190,88],foot:[150,124],footF:[96,164]}],poles:{knee:[190,90],elbow:[150,140]},gaze:[1,.2],footDir:[1,.3],timing:{total:1.6,down:.4,hold:.05,up:.4}},
  'moving-claw-series':{keys:[{hip:[120,94],sh:T([120,94],86),hand:[106,96],handF:[146,80],foot:[178,120],footF:[118,168]},{hip:[124,96],sh:T([124,96],86),hand:[110,98],handF:[136,92],foot:[128,160],footF:[118,168]},{hip:[128,96],sh:T([128,96],84),hand:[150,80],handF:[108,96],foot:[86,146],footF:[124,168]}],poles:{knee:[200,60],kneeF:[180,100],elbow:[120,130],elbowF:[110,120]},gaze:[1,0],timing:{total:1.8,down:.55,hold:.05,up:.35}},
  'prowler-sprint':{gear:[{id:'sled',x:160},{id:'lever',pivot:[178,150],at:'hand',r:3}],keys:[{hip:[96,112],sh:T([96,112],30),hand:[154,126],foot:[126,164],footF:[64,160]},{hip:[104,112],sh:T([104,112],30),hand:[156,128],foot:[76,158],footF:[134,164]}],poles:{knee:[190,90],elbow:[120,160]},gaze:[1,.2],footDir:[1,.2],timing:{total:1.6,down:.45,hold:0,up:.45}},
  'power-stairs':{gear:[{id:'box',x0:154,x1:200,y:128},{id:'plate',at:'hand',r:11}],keys:[{hip:[104,126],sh:T([104,126],40),hand:[136,148],foot:[126,168]},{hip:[118,98],sh:T([118,98],84),hand:[126,104],foot:[126,168]},{hip:[124,104],sh:T([124,104],70),hand:[160,108],foot:[130,168]}],poles:{knee:KNEE,elbow:[160,110]},gaze:[1,.4]},
 };
 if(typeof module==='object'&&module.exports)module.exports=P;else root.FMZPoses=Object.assign(root.FMZPoses||{},P);
})(typeof globalThis!=='undefined'?globalThis:this);
