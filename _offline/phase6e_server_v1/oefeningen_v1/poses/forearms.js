'use strict';
// Pose definitions (own work, FitMetZorge): forearms. Side view, mini-Youri faces right.
// Wrist work keeps the forearm still: the elbow and forearm are fixed, the hand only rocks a little,
// and the weight ('bar' point) swings around the hand to show the wrist bending (degrees: 0 = right, 90 = down).
(function(root){
 const R1=n=>Math.round(n*10)/10,RAD=Math.PI/180;
 const pol=(o,l,a)=>[R1(o[0]+l*Math.cos(a*RAD)),R1(o[1]+l*Math.sin(a*RAD))];
 const add=(p,d)=>[R1(p[0]+d[0]),R1(p[1]+d[1])];
 const elb=(sh,u)=>pol(sh,26,u),hnd=(sh,u,f)=>pol(elb(sh,u),24,f);
 const reach=(sh,h,m=50.5)=>{const v=[h[0]-sh[0],h[1]-sh[1]],l=Math.hypot(v[0],v[1]);return l<=m?h:[R1(sh[0]+v[0]*m/l),R1(sh[1]+v[1]*m/l)];};
 const STRETCH={total:5,down:.4,hold:.3,up:.2},SLOW={total:3.6,down:.42,hold:.1,up:.38};
 const STAND={hip:[118,98],sh:[118,56],foot:[126,168],footF:[110,168],knee:[170,110]};
 // Kneeling behind a flat bench, forearms on the pad, hands over the far edge.
 const KNEEL={hip:[92,128],sh:pol([92,128],42,-45),foot:[56,166],knee:[96,180]};
 const BENCH={id:'bench_flat',x0:120,x1:156,y:126};
 // Seated, leaning forward, forearms along the thighs.
 const SIT=l=>({hip:[112,120],sh:pol([112,120],42,-90+l),foot:[156,168],knee:[150,100]});
 const SEAT={id:'seat',at:[106,128]};
 function pose(body,ks,o={}){
  const {knee,...b}=body,keys=ks.map(k=>{const x={...b,...(Array.isArray(k)?{hand:k}:k)};if(o.farHand)x.handF=x.handF||add(x.hand,o.far||[-3,-2]);if(x.handF)x.handF=reach(x.sh,x.handF);return x;});
  const d={gear:o.gear||[],keys,poles:{knee:o.knee||knee||[170,110],elbow:o.elbow||[b.sh[0],b.sh[1]+40]},gaze:o.gaze||[1,.6]};
  for(const k of ['timing','far','footDir','armBeforeHead'])if(o[k]!==undefined)d[k]=o[k];
  return d;}
 // Wrist curl: forearm angle f stays, hand rocks by o.rock degrees, weight swings through the angles in arc.
 function wrist(body,u,f,arc,o={}){const e=elb(body.sh,u),n=arc.length,rock=o.rock??4;
  const ks=arc.map((a,i)=>{const h=pol(e,24,f+rock*(n>1?(i/(n-1))*2-1:0)),k={hand:h,bar:pol(h,o.r||8,a)};if(o.F)k.handF=o.F[i]||o.F[0];return k;});
  return pose(body,ks,{timing:SLOW,...o,elbow:o.elbow||e});}
 // Walking a few steps in place while carrying.
 function walk(o){const h=hnd(STAND.sh,o.u||92,o.f||90);
  const steps=[[[140,168],[102,168]],[[128,158],[116,168]],[[110,168],[136,166]],[[118,168],[124,158]]];
  return pose(STAND,steps.map(([a,b])=>({foot:a,footF:b,hand:h})),{...o,armBeforeHead:true,timing:{total:2.4,down:.45,hold:0,up:.45},gaze:[1,0]});}
 const DB2=[{id:'dumbbell',at:'handF',layer:'back'},{id:'dumbbell',at:'bar'}];
 const P={
 // Stretches en mobiliteit (Youri 2026-12-23): rustig de rek in, vasthouden, rustig terug.
  'wrist-flexor-stretch':{keys:[{hip:[120,96],sh:[120,54],hand:[146,74],handF:[140,76],foot:[124,168]},{hip:[120,96],sh:[120,54],hand:[168,58],handF:[164,58],foot:[124,168]}],poles:{knee:[180,110],elbow:[120,110],elbowF:[120,110]},gaze:[1,0.1],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  // Over a bench, kneeling
  'palms-up-barbell-wrist-curl-over-a-bench':wrist(KNEEL,60,0,[80,-10,-75],{gear:[BENCH,{id:'barbell',at:'bar',r:13}],footDir:[-.2,1]}),
  'palms-up-dumbbell-wrist-curl-over-a-bench':wrist(KNEEL,62,2,[75,-5,-70],{farHand:true,gear:[BENCH,...DB2],footDir:[-.2,1]}),
  'palms-down-wrist-curl-over-a-bench':wrist(KNEEL,60,-2,[70,20,-35],{rock:3,gear:[BENCH,{id:'barbell',at:'bar',r:13}],footDir:[-.2,1]}),
  'palms-down-dumbbell-wrist-curl-over-a-bench':wrist(KNEEL,62,0,[68,22,-30],{rock:3,farHand:true,gear:[BENCH,...DB2],footDir:[-.2,1]}),
  // Seated, forearms on the thighs
  'seated-palm-up-barbell-wrist-curl':wrist(SIT(35),94,6,[82,0,-72],{gear:[SEAT,{id:'barbell',at:'bar',r:13}]}),
  'seated-palms-down-barbell-wrist-curl':wrist(SIT(35),94,8,[72,25,-30],{rock:3,gear:[SEAT,{id:'barbell',at:'bar',r:13}]}),
  'seated-dumbbell-palms-up-wrist-curl':wrist(SIT(32),96,4,[80,5,-66],{farHand:true,far:[-4,-2],gear:[SEAT,...DB2]}),
  'seated-dumbbell-palms-down-wrist-curl':wrist(SIT(32),96,6,[70,28,-26],{rock:3,farHand:true,far:[-4,-2],gear:[SEAT,...DB2]}),
  'seated-one-arm-dumbbell-palms-up-wrist-curl':wrist(SIT(38),92,4,[80,0,-70],{F:[[150,110]],gear:[SEAT,{id:'dumbbell',at:'bar'}]}),
  'seated-one-arm-dumbbell-palms-down-wrist-curl':wrist(SIT(38),92,6,[70,24,-30],{rock:3,F:[[150,110]],gear:[SEAT,{id:'dumbbell',at:'bar'}]}),
  'seated-two-arm-palms-up-low-pulley-wrist-curl':wrist(SIT(35),94,6,[78,2,-66],{gear:[SEAT,{id:'cable_stack',x:200,y:164,at:'bar',handle:'bar'}]}),
  'finger-curls':(()=>{const d=wrist(SIT(35),94,6,[95,90,-20],{rock:2,gear:[SEAT,{id:'barbell',at:'bar',r:13}]});d.keys[0].bar=pol(d.keys[0].hand,13,95);return d;})(),
  // Standing wrist work
  'cable-wrist-curl':wrist({...STAND,foot:[132,168],footF:[108,168]},90,0,[80,0,-70],{gear:[{id:'cable_stack',x:196,y:160,at:'bar',handle:'bar'}],armBeforeHead:true}),
  'standing-palms-up-barbell-behind-the-back-wrist-curl':wrist(STAND,100,98,[95,140,175],{rock:3,r:7,gear:[{id:'barbell',at:'bar',r:13,layer:'back'}],gaze:[1,0]}),
  'wrist-rotations-with-straight-bar':(()=>{const h=hnd(STAND.sh,60,10);return pose(STAND,[-90,0,90].map(a=>({hand:h,bar:pol(h,22,a)})),{elbow:elb(STAND.sh,60),gear:[{id:'lever',pivot:h,at:'bar',r:6}],timing:SLOW,armBeforeHead:true,gaze:[1,.4]});})(),
  'wrist-circles':(()=>{const c=hnd(STAND.sh,20,-30);return pose(STAND,[[0,-4],[4,0],[0,4],[-4,0]].map(d=>({hand:add(c,d),bar:add(c,[d[0]*2+6,d[1]*2])})),{elbow:elb(STAND.sh,20),farHand:true,timing:{total:2.4,down:.45,hold:0,up:.45},armBeforeHead:true,gaze:[1,0]});})(),
  'wrist-roller':(()=>{const h=hnd(STAND.sh,-2,2);return pose(STAND,[0,1,2].map(i=>({hand:h,bar:pol(h,6,-90+i*120),load:[h[0],150-i*16]})),{elbow:elb(STAND.sh,-2),gear:[{id:'straps',from:add(h,[0,4]),at:'load'},{id:'plate',at:'load',r:11},{id:'barbell',at:'hand',r:6}],timing:{total:4.4,down:.48,hold:.04,up:.4},armBeforeHead:true,gaze:[1,.5]});})(),
  // Lying face down on a bench, forearm on the pad, turning the dumbbell
  'dumbbell-lying-pronation':wrist({hip:[96,100],sh:[138,100],foot:[30,104],knee:[64,70]},30,0,[-90,-45,0],{rock:0,r:9,gear:[{id:'bench_flat',x0:28,x1:172,y:116},{id:'dumbbell',at:'bar'}],gaze:[.3,1],footDir:[0,1]}),
  'dumbbell-lying-supination':wrist({hip:[96,100],sh:[138,100],foot:[30,104],knee:[64,70]},30,0,[90,45,0],{rock:0,r:9,gear:[{id:'bench_flat',x0:28,x1:172,y:116},{id:'dumbbell',at:'bar'}],gaze:[.3,1],footDir:[0,1]}),
  // Grip holds and carries
  'plate-pinch':pose(STAND,[{hand:hnd(STAND.sh,92,90),bar:add(hnd(STAND.sh,92,90),[0,8])},{hand:add(hnd(STAND.sh,92,90),[0,-2]),bar:add(hnd(STAND.sh,92,90),[0,6])}],{elbow:elb(STAND.sh,92),farHand:true,gear:[{id:'plate',at:'handF',r:12,layer:'back'},{id:'plate',at:'bar',r:12}],timing:{total:5,down:.2,hold:.6,up:.15},armBeforeHead:true,gaze:[1,0]}),
  'standing-olympic-plate-hand-squeeze':pose(STAND,[{hand:hnd(STAND.sh,90,0),bar:add(hnd(STAND.sh,90,0),[3,8])},{hand:hnd(STAND.sh,90,-4),bar:add(hnd(STAND.sh,90,-4),[3,5])}],{elbow:elb(STAND.sh,90),gear:[{id:'plate',at:'bar',r:14}],timing:{total:4.4,down:.25,hold:.5,up:.15},armBeforeHead:true,gaze:[1,.4]}),
  'farmer-s-walk':walk({farHand:true,gear:[{id:'dumbbell',side:true,at:'handF',layer:'back'},{id:'dumbbell',side:true}]}),
  'rickshaw-carry':walk({u:96,f:94,far:[-2,-1],gear:[{id:'plate',at:[70,146],r:16,layer:'back'},{id:'lever',pivot:[44,160],at:'hand',r:6}]}),
  'bottoms-up-clean-from-the-hang-position':{gear:[{id:'kettlebell',at:'hand',up:true}],keys:[{hip:[104,102],sh:pol([104,102],42,-58),hand:[134,114],foot:[124,168],footF:[108,168]},{hip:[116,98],sh:[118,56],hand:[132,94],foot:[126,168],footF:[110,168]},{hip:[118,98],sh:[118,56],hand:[134,58],foot:[126,168],footF:[110,168]}],poles:{knee:[176,110],elbow:[122,96]},gaze:[1,.2],armBeforeHead:true,timing:{total:3,down:.35,hold:.15,up:.35}},
  // Stretch
  'kneeling-forearm-stretch':{gear:[{id:'mat'}],keys:[{hip:[104,128],sh:pol([104,128],42,-30),hand:[146,158],foot:[64,166]},{hip:[96,134],sh:pol([96,134],42,-34),hand:[146,158],foot:[64,166]}],poles:{knee:[104,190],elbow:[120,160]},gaze:[1,.6],footDir:[-.2,1],timing:STRETCH},
 };
 if(typeof module==='object'&&module.exports)module.exports=P;else root.FMZPoses=Object.assign(root.FMZPoses||{},P);
})(typeof globalThis!=='undefined'?globalThis:this);
