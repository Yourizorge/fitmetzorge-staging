'use strict';
// Pose definitions (own work, FitMetZorge): core. Side view. Lying on the back = head to the left
// (face up); lying on the belly or in a plank = head to the right (face down); standing faces right.
// Builders: K() makes one key from a hip point and a torso angle (0 = right, 90 = up, 180 = left);
// hands and feet are absolute points or L(angle, length) from the shoulder or the hip.
(function(root){
 const R=n=>Math.round(n*10)/10,rad=a=>a*Math.PI/180;
 const pol=(o,a,l)=>[R(o[0]+Math.cos(rad(a))*l),R(o[1]-Math.sin(rad(a))*l)];
 const add=(p,d)=>[R(p[0]+d[0]),R(p[1]+d[1])];
 const L=(a,l)=>({a,l}),pt=(o,v)=>v&&!Array.isArray(v)?pol(o,v.a,v.l):v;
 function K(hip,ta,hand,foot,x={}){const sh=pol(hip,ta,42),k={hip,sh,hand:pt(sh,hand),foot:pt(hip,foot)};
  if(x.handF)k.handF=pt(sh,x.handF);if(x.footF)k.footF=pt(hip,x.footF);
  for(const n of Object.keys(x))if(!(n in k))k[n]=x[n];return k;}
 // Same, but the shoulder stays put and the hip swings around it (hips curling off the floor).
 const KS=(sh,ha,hand,foot,x)=>K(pol(sh,ha,42),ha+180,hand,foot,x);
 const def=(keys,o={})=>({gear:o.gear||[],keys,poles:{knee:o.knee||[170,110],elbow:o.elbow||[110,100],...(o.poles||{})},gaze:o.gaze||[1,0],
  footDir:o.footDir,timing:o.timing,armBeforeHead:o.armBeforeHead});
 const bar=(k,d=[0,1])=>k.map(x=>({...x,bar:add(x.hand,d)}));
 const MAT={id:'mat'},HOLD={total:5,down:.3,hold:.4,up:.2},STRETCH={total:5,down:.4,hold:.3,up:.2},FAST={down:.22,hold:.06,up:.5};
 const HB=ta=>L(ta+20,15);          // hands behind the head
 const SIDE=ta=>L(ta+172,44);       // arms flat on the floor beside the body
 // Lying on the back on a mat, knees bent and feet flat unless a key says otherwise.
 const H=[134,156],FT=[170,168];
 function sup(ks,o={}){return def(ks.map(([ta,h,f,x])=>K((x&&x.hip)||o.hip||H,ta,h,f||o.foot||FT,x)),
  {gear:o.gear||[MAT],knee:o.knee||[152,96],elbow:o.elbow||[96,112],gaze:o.gaze||[.5,-1],footDir:o.footDir,timing:o.timing,poles:o.poles});}
 // Kneeling: knee on the floor, shin flat behind, hip placed by the thigh angle over the knee.
 const kneeHip=(kn,a)=>pol([kn[0],kn[1]-3],a,38),shinFoot=kn=>[kn[0]-34,168];
 // Standing: feet staggered, facing right.
 const ST={hip:[120,98],foot:[138,168],footF:[104,168]};
 const stand=(hip,ta,hand,x={})=>K(hip||ST.hip,ta,hand,x.foot||ST.foot,{footF:ST.footF,...x});
 // Hanging from a high bar, arms nearly straight.
 const HANG={hand:[126,16],sh:[124,64],hip:[122,106]};
 // Plank on the forearms / on the hands (belly down, head right).
 const FA={sh:[150,140],hand:[174,165],foot:[40,166]};
 const onLine=(sh,foot)=>{const v=[foot[0]-sh[0],foot[1]-sh[1]],l=Math.hypot(v[0],v[1]);return add(sh,[v[0]*42/l,v[1]*42/l]);};

 const P={
  // --- Crunches and sit-ups on the floor ---
  'crunches':sup([[180,HB(180)],[148,HB(148)]]),
  'crunch-hands-overhead':sup([[180,L(180,47)],[150,L(152,47)]],{elbow:[70,110]}),
  'crunch-legs-on-exercise-ball':sup([[180,HB(180),[172,125]],[150,HB(150),[172,125]]],{gear:[MAT,{id:'swiss_ball',c:[174,149],r:21}],knee:[128,100]}),
  'tuck-crunch':sup([[180,HB(180),[160,130]],[146,HB(146),[150,126]]],{knee:[140,96]}),
  'weighted-crunches':sup([[180,L(84,46)],[145,L(72,46)]],{gear:[MAT,{id:'medicine_ball',at:'hand'}],elbow:[60,90]}),
  'cross-body-crunch':sup([[180,HB(180)],[150,HB(146),[154,130],{footF:[166,168]}]],{gaze:[.8,-.6]}),
  'oblique-crunches':sup([[180,HB(180),FT,{handF:L(-8,44)}],[156,HB(150),FT,{handF:L(-24,44)}]],{gaze:[.9,-.6]}),
  'oblique-crunches-on-the-floor':sup([[180,HB(180),[166,168],{handF:L(190,40)}],[158,HB(158),[166,168],{handF:L(200,40)}]],{knee:[176,150],gaze:[.8,-.7]}),
  'alternate-heel-touchers':sup([[162,L(-28,40),[162,168]],[160,L(-30,48),[162,168]]],{gaze:[.8,-.4],elbow:[120,190]}),
  'toe-touchers':sup([[180,L(70,46),L(82,72)],[136,[140,92],L(82,72)]],{knee:[170,110],footDir:[.2,-1],elbow:[100,60]}),
  'air-bike':sup([[155,HB(150),[148,126],{footF:L(14,70)}],[155,HB(160),L(14,70),{footF:[146,126]}]],{knee:[140,90],gaze:[.8,-.6]}),
  'elbow-to-knee':sup([[180,HB(180),[166,120],{footF:[163,121]}],[146,HB(146),[148,124],{footF:L(18,70)}]],{knee:[136,94]}),
  'side-jackknife':sup([[180,HB(180),L(-4,72)],[156,HB(156),L(22,72)]],{hip:[128,156],knee:[170,90],footDir:[.4,-1]}),
  'dead-bug':sup([[180,L(90,46),[166,120],{handF:L(92,46),footF:[164,121]}],[180,L(172,47),[166,120],{handF:L(92,46),footF:L(8,70)}]],
   {hip:[132,156],knee:[130,96],elbow:[60,100],gaze:[0,-1],timing:{total:4,down:.4,hold:.12,up:.35}}),
  '3-4-sit-up':sup([[180,SIDE(180)],[150,L(-12,46)],[125,L(-15,48)]],{elbow:[120,190],gaze:[.8,-.6]}),
  'sit-up':sup([[180,HB(180)],[130,HB(130)],[82,HB(82),FT,{gaze:[1,.2]}]],{elbow:[150,90]}),
  'janda-sit-up':sup([[180,L(60,40)],[140,L(20,44)],[105,L(-10,46)]],{foot:[162,168],knee:[150,100],elbow:[110,190],timing:{total:4.4,down:.5,hold:.1,up:.32}}),
  'frog-sit-ups':sup([[180,L(-10,44)],[135,L(-20,46)],[95,L(-40,46)]],{foot:[158,168],knee:[156,146],elbow:[110,130],gaze:[.8,-.4]}),
  'jackknife-sit-up':sup([[180,L(180,46),L(-4,72)],[155,L(110,46),L(22,72)],[125,[146,100],L(55,72)]],{hip:[126,156],knee:[180,80],elbow:[100,50],footDir:[.4,-1]}),
  'cocoons':sup([[180,L(180,46),L(-3,72)],[160,L(120,46),L(30,60)],[140,[138,116],L(56,38)]],{hip:[128,156],knee:[132,92],elbow:[110,60],footDir:[.4,-1]}),
  'press-sit-up':def(bar([K(H,180,L(110,14),FT),K(H,130,L(60,14),FT),K(H,94,L(92,46),FT)],[0,-1]),
   {gear:[MAT,{id:'barbell',at:'bar',r:14}],knee:[152,96],elbow:[150,150],gaze:[.6,-1]}),
  'otis-up':sup([[180,L(110,14)],[130,L(60,14)],[100,L(55,46)]],{gear:[MAT,{id:'plate',at:'hand',r:13}],foot:[166,168],elbow:[140,160]}),
  'weighted-sit-ups-with-bands':sup([[180,L(110,12)],[135,L(65,12)],[90,L(20,12)]],{gear:[MAT,{id:'band',from:[44,166],at:'hand'},{id:'plate',at:'hand',r:11}],elbow:[150,160]}),
  'supine-one-arm-overhead-throw':sup([[180,L(178,46),FT,{handF:SIDE(180)}],[132,L(40,48),FT,{handF:L(-40,44)}]],
   {gear:[MAT,{id:'medicine_ball',at:'hand',r:10}],elbow:[80,100],timing:FAST}),
  'supine-two-arm-overhead-throw':sup([[180,L(176,46)],[124,L(30,48)]],{gear:[MAT,{id:'medicine_ball',at:'hand',r:12}],elbow:[80,96],timing:FAST}),
  // --- Leg raises, reverse crunches, hip raises on the floor ---
  'leg-raise':sup([[180,SIDE(180),L(-6,72)],[180,SIDE(180),L(40,72)],[180,SIDE(180),L(84,72)]],{hip:[128,156],knee:[176,90],footDir:[.4,-1],gaze:[.3,-1]}),
  'scissor-kick':sup([[180,SIDE(180),L(14,72),{footF:L(32,72)}],[180,SIDE(180),L(32,72),{footF:L(14,72)}]],{hip:[128,156],knee:[176,80],footDir:[.4,-1],gaze:[.3,-1],timing:{total:1.8,down:.45,hold:0,up:.45}}),
  'leg-pull-in':sup([[180,SIDE(180),L(-5,72)],[172,[130,156],L(58,38)]],{hip:[128,156],knee:[118,96],footDir:[.4,-1]}),
  'reverse-crunch':def([KS([92,156],0,[134,163],[176,138]),KS([92,156],20,[134,163],[146,100])],{gear:[MAT],knee:[140,96],elbow:[110,120],gaze:[.4,-1]}),
  'bent-knee-hip-raise':def([KS([92,156],0,[134,163],[166,122]),KS([92,156],18,[134,163],[164,104])],{gear:[MAT],knee:[134,96],elbow:[110,120],gaze:[.4,-1]}),
  'bottoms-up':def([KS([88,156],0,[130,164],L(88,70)),KS([88,156],22,[130,164],L(96,72))],{gear:[MAT],knee:[170,100],elbow:[110,120],gaze:[.3,-1],footDir:[0,-1]}),
  'cable-reverse-crunch':def([KS([96,156],0,[54,160],[180,140]),KS([96,156],22,[54,160],[150,102])],
   {gear:[MAT,{id:'cable_stack',x:28,y:158,from:[36,158],at:'foot'}],knee:[142,94],elbow:[70,120],gaze:[.4,-1]}),
  'smith-machine-hip-raise':def([KS([88,156],0,[130,164],L(90,70)),KS([88,156],20,[130,164],L(92,70))].map(k=>({...k,bar:add(k.foot,[0,-6])})),
   {gear:[MAT,{id:'smith',x:156},{id:'barbell',at:'bar',r:15}],knee:[170,100],elbow:[110,120],gaze:[.2,-1],footDir:[.2,-1]}),
  'torso-rotation':sup([[180,SIDE(180),[178,127]],[180,SIDE(180),[172,140],{footF:[168,142]}]],{gear:[MAT,{id:'swiss_ball',c:[178,150],r:20}],knee:[138,98],elbow:[96,120],gaze:[.6,-1],timing:{total:4,down:.4,hold:.12,up:.35}}),
  // --- On a bench ---
  'flat-bench-lying-leg-raise':def([K([136,106],180,[72,114],L(-4,72)),K([136,106],180,[72,114],L(40,72)),K([136,106],180,[72,114],L(82,72))],
   {gear:[{id:'bench_flat',x1:150}],knee:[180,40],elbow:[80,80],gaze:[.3,-1],footDir:[.4,-1]}),
  'flat-bench-leg-pull-in':def([K([136,106],180,[72,114],L(-4,70)),K([136,106],176,[72,114],L(52,36))],{gear:[{id:'bench_flat',x1:150}],knee:[120,50],elbow:[80,80],gaze:[.4,-1],footDir:[.4,-1]}),
  'seated-flat-bench-leg-pull-in':def([K([110,108],120,[84,116],L(-12,72)),K([110,108],108,[84,116],[152,100])],{gear:[{id:'bench_flat',x0:52,x1:136}],knee:[140,60],elbow:[60,120],gaze:[1,.3]}),
  'decline-crunch':def([K([146,98],198,HB(198),[178,104]),K([146,98],174,HB(174),[178,104]),K([146,98],150,HB(150),[178,104])],{gear:[{id:'bench_decline'}],knee:[170,70],elbow:[110,70],gaze:[.5,-1]}),
  'decline-oblique-crunch':def([K([146,98],198,HB(198),[178,104],{handF:[138,106]}),K([146,98],160,HB(150),[178,104],{handF:[138,104]})],{gear:[{id:'bench_decline'}],knee:[170,70],elbow:[110,70],gaze:[.8,-.6]}),
  'decline-reverse-crunch':def([KS([98,87],-35,[64,72],[178,146]),KS([98,87],-8,[64,72],[155,48])],{gear:[{id:'bench_incline'}],knee:[110,50],elbow:[80,50],gaze:[.4,-1]}),
  // --- On a ball or balance trainer ---
  'exercise-ball-crunch':sup([[190,HB(190),[184,168],{hip:[150,118]}],[152,HB(152),[184,168],{hip:[150,118]}]],{gear:[{id:'swiss_ball',c:[129,152],r:18}],knee:[180,100]}),
  'balance-trainer-crunch':sup([[190,HB(190),[176,168],{hip:[140,128]}],[150,HB(150),[176,168],{hip:[140,128]}]],{gear:[{id:'swiss_ball',c:[116,170],r:26}],knee:[170,100]}),
  'bosu-ball-cable-crunch-with-side-bends':sup([[192,HB(192),[178,168],{hip:[142,128]}],[158,HB(158),[178,168],{hip:[142,128]}]],
   {gear:[{id:'swiss_ball',c:[116,170],r:26},{id:'cable_stack',x:28,y:146,from:[36,146],at:'hand',handle:'rope'}],knee:[172,100]}),
  'weighted-ball-side-bend':sup([[200,HB(200),[182,168],{hip:[134,124],footF:[170,168]}],[160,HB(160),[182,168],{hip:[134,124],footF:[170,168]}]],
   {gear:[{id:'swiss_ball',c:[132,154],r:18},{id:'plate',at:'hand',r:10}],knee:[160,100],gaze:[.7,-.7]}),
  'cable-russian-twists':def([K([138,124],180,[86,100],[170,168]),K([138,124],180,[98,78],[170,168]),K([138,124],180,[110,98],[170,168])],
   {gear:[{id:'swiss_ball',c:[94,155],r:18},{id:'cable_stack',x:28,y:92,from:[36,92],at:'hand'}],knee:[160,110],elbow:[70,60],gaze:[.2,-1]}),
  'exercise-ball-pull-in':def([{hip:onLine([158,122],[48,132]),sh:[158,122],hand:[160,166],foot:[48,132],ball:[48,152]},
   {hip:pol([158,122],150,42),sh:[158,122],hand:[160,166],foot:[100,132],ball:[100,152]}],
   {gear:[MAT,{id:'foam_roller',at:'ball',r:18,layer:'back'}],knee:[130,175],elbow:[180,140],gaze:[1,.8],footDir:[.3,1]}),
  // --- Seated twists ---
  'russian-twist':def([K([104,156],120,[112,160],[152,158]),K([104,156],120,[126,130],[152,158]),K([104,156],122,[116,152],[152,158],{handF:[110,148]})],
   {gear:[MAT],knee:[140,104],elbow:[100,170],gaze:[1,.6]}),
  'plate-twist':def([K([102,156],128,[108,158],[150,150]),K([102,156],128,[118,126],[150,150]),K([102,156],130,[104,152],[150,150])],
   {gear:[MAT,{id:'plate',at:'hand',r:12}],knee:[136,100],elbow:[96,170],gaze:[1,.6]}),
  'seated-leg-tucks':def([K([100,156],122,[80,164],L(8,72)),K([100,156],106,[80,164],[142,136])],{gear:[MAT],knee:[150,90],elbow:[60,150],gaze:[1,.3]}),
  'seated-barbell-twist':def([K([112,118],90,[104,68],[154,168],{bar:[86,66]}),K([112,118],90,[120,68],[154,168],{bar:[138,66]})],
   {gear:[{id:'bench_flat',x0:70,x1:150,y:126},{id:'barbell',at:'bar',r:15}],knee:[150,100],elbow:[112,110],timing:{total:3,down:.42,hold:.06,up:.42}}),
  // --- Planks, bridges, crawls (belly down, head right) ---
  // Testronde 4: one straight line from shoulder to heel (hips and knees stayed low): the feet sit a full leg length
  // (thigh + shin, 74) behind the hip, and a slack knee would bend up, never down to the floor.
  'plank':def([{hip:onLine([152,139],[39,166]),sh:[152,139],hand:[176,165],foot:[39,166]},{hip:add(onLine([152,139],[39,166]),[0,-1]),sh:[152,138.6],hand:[176,165],foot:[39,166]}],
   {gear:[MAT],knee:[80,90],elbow:[150,190],gaze:[1,.6],footDir:[.3,1],timing:HOLD}),
  // Youri 2026-12-27: the plank on straight arms, hands under the shoulders.
  'high-plank':def([{hip:onLine([144.6,116.4],[40,166]),sh:[144.6,116.4],hand:[145,166],foot:[40,166]},{hip:add(onLine([144.6,116.4],[40,166]),[0,-1]),sh:[144.6,116.2],hand:[145,166],foot:[40,166]}],
   {gear:[MAT],knee:[80,90],elbow:[120,140],gaze:[1,.6],footDir:[.3,1],timing:HOLD}),
  'butt-ups':def([{hip:onLine(FA.sh,FA.foot),sh:FA.sh,hand:FA.hand,foot:FA.foot},{hip:[100,124],sh:[138.8,140],hand:FA.hand,foot:FA.foot}],
   {gear:[MAT],knee:[80,200],elbow:[150,190],gaze:[1,.5],footDir:[.3,1]}),
  'side-bridge':def([{hip:[111,155],sh:[150,140],hand:[114,150],handF:[174,165],foot:[40,166]},{hip:[110,146],sh:[150,140],hand:[113,140],handF:[174,165],foot:[40,166]}],
   {gear:[MAT],knee:[80,200],elbow:[136,100],poles:{elbowF:[150,190]},gaze:[1,0],footDir:[.3,1],timing:{total:4,down:.35,hold:.25,up:.3}}),
  'spider-crawl':def([{hip:onLine([150,122],[44,166]),sh:[150,122],hand:[152,166],foot:[44,166],footF:[46,166]},{hip:[113,137],sh:[150,122],hand:[168,166],handF:[150,164],foot:[112,164],footF:[46,166]}],
   {gear:[MAT],knee:[140,90],poles:{kneeF:[80,200]},elbow:[170,140],gaze:[1,.8],footDir:[.3,1]}),
  'lower-back-curl':def([K([100,156],0,HB(0),[28,163]),K([100,156],18,HB(18),[28,163])],{gear:[MAT],knee:[64,200],elbow:[150,110],gaze:[1,.6],footDir:[-1,0]}),
  // --- Rollouts ---
  'ab-roller':def([K(kneeHip([90,166],80),25,[138,158],shinFoot([90,166])),K(kneeHip([90,166],25),5,[206,160],shinFoot([90,166]))],
   {gear:[MAT,{id:'roller',at:'hand',r:8}],knee:[90,200],elbow:[150,190],gaze:[1,.6],footDir:[-1,.2],timing:{down:.45,hold:.06,up:.38}}),
  'abs-wheel-rollout':def([K(kneeHip([84,166],88),22,[130,160],shinFoot([84,166])),K(kneeHip([84,166],55),12,[170,160],shinFoot([84,166])),K(kneeHip([84,166],22),3,[204,160],shinFoot([84,166]))],
   {gear:[MAT,{id:'roller',at:'hand',r:9}],knee:[84,200],elbow:[150,190],gaze:[1,.7],footDir:[-1,.2],timing:{total:4,down:.45,hold:.08,up:.35}}),
  'barbell-ab-rollout-on-knees':def(bar([K(kneeHip([84,166],80),25,[134,152],shinFoot([84,166])),K(kneeHip([84,166],30),5,[200,152],shinFoot([84,166]))]),
   {gear:[MAT,{id:'barbell',at:'bar',r:15}],knee:[84,200],elbow:[150,190],gaze:[1,.6],footDir:[-1,.2]}),
  'barbell-ab-rollout':def(bar([{hip:[70,96],sh:[111,105],hand:[116,152],foot:[50,168]},{hip:pol([50,168],40,72),sh:pol(pol([50,168],40,72),10,42),hand:[172,152],foot:[50,168]},{hip:[120,156],sh:[161.4,148.9],hand:[204,152],foot:[50,168]}]),
   {gear:[{id:'barbell',at:'bar',r:16}],knee:[110,150],elbow:[150,190],gaze:[1,.7],footDir:[.4,1],timing:{total:4,down:.45,hold:.08,up:.35}}),
  'barbell-rollout-from-bench':def(bar([K(kneeHip([90,120],60),-40,[146,153],[56,121]),K(kneeHip([90,120],15),-10,[200,153],[56,121])],[0,0]),
   {gear:[{id:'bench_flat',x0:30,x1:100,y:128},{id:'barbell',at:'bar',r:16}],knee:[90,160],elbow:[150,190],gaze:[1,.8],footDir:[-1,.2]}),
  // --- Hanging and supported on bars ---
  'hanging-leg-raise':def([{...HANG,foot:[104,156]},{...HANG,foot:pol(HANG.hip,-35,72)},{...HANG,foot:pol(HANG.hip,8,72)}],
   {gear:[{id:'pullup_bar',y:16}],knee:[150,140],elbow:[140,40],gaze:[1,.3],armBeforeHead:true}),
  'hanging-pike':def([{...HANG,foot:[104,156]},{...HANG,hip:[128,105.6],foot:pol([128,105.6],2,72)},{hand:HANG.hand,sh:[120,62],hip:pol([120,62],-58,42),foot:[136,26]}],
   {gear:[{id:'pullup_bar',y:16}],knee:[150,150],elbow:[140,40],gaze:[1,.2],footDir:[1,-.3],armBeforeHead:true}),
  'wind-sprints':def([{...HANG,foot:[148,130],footF:[104,156]},{...HANG,foot:[104,156],footF:[146,130]}],
   {gear:[{id:'pullup_bar',y:16}],knee:[170,90],elbow:[140,40],gaze:[1,.3],armBeforeHead:true,timing:{total:2,down:.45,hold:.02,up:.45}}),
  'gorilla-chin-crunch':def([{hand:[128,26],sh:[124,74],hip:[122,116],foot:[146,156]},{hand:[128,26],sh:[126,46],hip:[126,88],foot:[148,98]}],
   {gear:[{id:'pullup_bar',y:26}],knee:[170,70],elbow:[150,70],gaze:[1,-.2],armBeforeHead:true}),
  'knee-hip-raise-on-parallel-bars':def([{hand:[120,84],sh:[118,36],hip:[116,78],foot:[104,144]},{hand:[120,84],sh:[118,36],hip:[116,78],foot:[146,110]}],
   {gear:[{id:'dip_bars',at:[120,84]}],knee:[170,80],elbow:[80,60],gaze:[1,.2],armBeforeHead:true}),
  // --- Suspension straps ---
  'suspended-fallout':def([{hip:pol([80,168],70,72),sh:pol([80,168],70,114),hand:[146,78],foot:[80,168]},{hip:pol([80,168],45,72),sh:pol([80,168],45,114),hand:pol(pol([80,168],45,114),50,46),foot:[80,168]}],
   {gear:[{id:'straps',from:[176,14],at:'hand'}],knee:[140,110],elbow:[140,110],gaze:[1,.4],timing:{total:4,down:.45,hold:.08,up:.35}}),
  'suspended-reverse-crunch':def([{hip:onLine([158,122],[46,131]),sh:[158,122],hand:[160,166],foot:[46,131]},{hip:pol([158,122],150,42),sh:[158,122],hand:[160,166],foot:[104,128]}],
   {gear:[MAT,{id:'straps',from:[52,14],at:'foot'}],knee:[130,170],elbow:[180,140],gaze:[1,.8],footDir:[-.3,1]}),
  // --- Cable crunches and chops ---
  'cable-crunch':def([80,52,25].map(t=>K([108,128],t,L(t-25,14),[74,168])),{gear:[{id:'cable_stack',y:28,at:'hand',handle:'rope'}],knee:[110,200],elbow:[100,130],gaze:[1,.5]}),
  'rope-crunch':def([K([104,128],85,L(75,16),[66,168]),K([98,132],40,L(30,16),[66,168]),K([96,132],15,L(5,16),[66,168])],
   {gear:[{id:'cable_stack',y:24,at:'hand',handle:'rope'}],knee:[100,200],elbow:[96,140],gaze:[1,.7]}),
  'kneeling-cable-crunch-with-alternating-oblique-twists':def([K([110,128],82,L(57,14),[76,168],{handF:L(62,14)}),K([110,128],30,L(-30,16),[76,168],{handF:L(40,12)})],
   {gear:[{id:'cable_stack',y:30,at:'hand',handle:'rope'}],knee:[112,200],elbow:[100,140],gaze:[1,.6]}),
  'cable-seated-crunch':def([92,68,44].map(t=>K([112,118],t,HB(t),[154,168])),{gear:[{id:'bench_flat',x0:70,x1:150,y:126},{id:'cable_stack',x:30,y:26,from:[36,26],at:'hand',handle:'rope'}],knee:[150,100],elbow:[170,90],gaze:[1,.4]}),
  'ab-crunch-machine':def([96,76,56].map(t=>K([116,118],t,L(t-35,18),[152,168])),{gear:[{id:'machine_press',at:'hand',pivot:[78,30],back:[100,86,-84]}],knee:[150,100],elbow:[150,110],gaze:[1,.4]}),
  'standing-rope-crunch':def([[[118,98],90],[[114,100],62],[[112,102],38]].map(([h,t])=>stand(h,t,L(t-120,12))),{gear:[{id:'cable_stack',x:30,y:26,from:[36,26],at:'hand',handle:'rope'}],knee:[170,110],elbow:[150,110],gaze:[1,.4]}),
  'cable-judo-flip':def([stand([112,128],92,[116,70],{foot:[78,168],footF:[72,168]}),stand([111,129],60,[150,100],{foot:[78,168],footF:[72,168]}),stand([110,130],30,[170,150],{foot:[78,168],footF:[72,168]})],
   {gear:[{id:'cable_stack',x:30,y:30,from:[36,30],at:'hand',handle:'rope'}],knee:[112,200],elbow:[100,130],gaze:[1,.6],timing:FAST}),
  'one-arm-high-pulley-cable-side-bends':def([{...ST,sh:[121,56],hand:[124,38],handF:[124,94]},{...ST,sh:[125,60],hand:[130,44],handF:[126,96]}],
   {gear:[{id:'cable_stack',x:30,y:24,from:[36,24],at:'hand'}],elbow:[100,40],gaze:[1,0],armBeforeHead:true}),
  'standing-cable-wood-chop':def([stand([120,98],95,[92,30],{footF:[100,168]}),stand([118,104],70,[158,108],{footF:[100,168]})],
   {gear:[{id:'cable_stack',x:30,y:26,from:[36,26],at:'hand'}],elbow:[110,120],gaze:[1,.2],armBeforeHead:true}),
  'standing-cable-lift':def([stand([118,106],80,[106,108],{footF:[100,168]}),stand([122,96],95,[156,24],{footF:[100,168]})],
   {gear:[{id:'cable_stack',x:30,y:152,from:[36,152],at:'hand'}],elbow:[110,120],gaze:[1,-.2],armBeforeHead:true}),
  'pallof-press':def([stand([120,100],89,[138,82]),stand([120,100],89,[164,80])],{gear:[{id:'cable_stack',x:110,y:82,from:[116,82],at:'hand'}],elbow:[130,110],armBeforeHead:true,timing:{total:4,down:.3,hold:.3,up:.3}}),
  'pallof-press-with-rotation':def([stand([120,100],89,[138,82]),stand([120,100],89,[164,80]),{...stand([120,100],89,[146,86]),sh:[116,58.3]}],
   {gear:[{id:'cable_stack',x:110,y:82,from:[116,82],at:'hand'}],elbow:[130,110],armBeforeHead:true}),
  // --- Standing side bends and stretches ---
  'dumbbell-side-bend':def([{...ST,sh:[121,56],hand:[122,104],handF:pol([121,56],110,15)},{...ST,sh:[125,60],hand:[126,110],handF:pol([125,60],110,15)}],
   {gear:[{id:'dumbbell',at:'hand'}],elbow:[110,90],armBeforeHead:true}),
  'barbell-side-bend':def([{...ST,sh:[121,56],hand:[114,46],bar:[117,46]},{...ST,sh:[125,59.5],hand:[118,50],bar:[121,49.5]}],
   {gear:[{id:'barbell',at:'bar',r:17,layer:'back'}],elbow:[112,90],armBeforeHead:true}),
  'stomach-vacuum':def([{...ST,sh:[122,56],hand:[128,96],foot:[134,168]},{...ST,sh:[122.5,54.6],hand:[128,96],foot:[134,168]}],
   {elbow:[96,80],armBeforeHead:true,timing:{total:6,down:.3,hold:.45,up:.2}}),
  'overhead-stretch':def([{...ST,sh:[122,56],hand:[126,104]},{...ST,sh:[120,56],hand:[126,16]}],{elbow:[150,40],gaze:[1,-.5],armBeforeHead:true,timing:STRETCH}),
  'standing-lateral-stretch':def([{...ST,sh:[121,56],hand:[124,16],handF:[118,102]},{...ST,sh:[123,60],hand:[134,28],handF:[118,108]}],{elbow:[150,30],gaze:[1,-.2],armBeforeHead:true,timing:STRETCH}),
  'seated-overhead-stretch':def([K([110,156],90,[146,146],[140,166],{footF:[132,164]}),K([110,156],90,[114,68],[140,166],{footF:[132,164]})],
   {gear:[MAT],knee:[160,140],elbow:[150,60],gaze:[1,-.3],timing:STRETCH}),
  // --- Kettlebells, medicine ball, dumbbells, barbell, hammer ---
  'kettlebell-windmill':def([K([116,98],90,[118,14],ST.foot,{handF:[112,100],footF:ST.footF}),K([111,101],50,[140,22],ST.foot,{handF:[140,110],footF:ST.footF}),K([106,104],12,[150,48],ST.foot,{handF:[150,140],footF:ST.footF})],
   {gear:[{id:'kettlebell',at:'hand'}],elbow:[100,40],gaze:[.3,-1],armBeforeHead:true}),
  'advanced-kettlebell-windmill':def([K([116,98],90,[126,46],ST.foot,{handF:[112,100],footF:ST.footF}),K([111,101],50,[146,40],ST.foot,{handF:[142,112],footF:ST.footF}),K([104,106],8,[148,52],ST.foot,{handF:[152,146],footF:ST.footF})],
   {gear:[{id:'kettlebell',at:'hand'}],elbow:[110,90],gaze:[.3,-1],armBeforeHead:true}),
  'double-kettlebell-windmill':def([K([118,98],90,[120,15],ST.foot,{handF:[116,104],footF:ST.footF}),K([110,102],45,[142,24],ST.foot,{handF:[146,118],footF:ST.footF}),K([106,106],10,[150,50],ST.foot,{handF:[152,148],footF:ST.footF})],
   {gear:[{id:'kettlebell',at:'hand'},{id:'kettlebell',at:'handF',layer:'back'}],elbow:[100,40],gaze:[.3,-1],armBeforeHead:true}),
  'bent-press':def([K([120,98],90,[132,48],ST.foot,{handF:[118,100],footF:ST.footF}),K([112,104],35,[148,32],ST.foot,{handF:[150,122],footF:ST.footF,gaze:[0,-1]})],
   {gear:[{id:'kettlebell',at:'hand'}],elbow:[110,90],gaze:[1,-.3],armBeforeHead:true,timing:{total:4,down:.45,hold:.1,up:.3}}),
  'kettlebell-figure-8':def([K([100,114],15,[148,128],[136,168],{footF:[100,168],handF:[110,96],kb:[148,138]}),K([100,116],12,[120,146],[136,168],{footF:[100,168],handF:[116,150],kb:[118,156]}),K([100,114],15,[112,100],[136,168],{footF:[100,168],handF:[146,136],kb:[146,146]})],
   {gear:[{id:'kettlebell',at:'kb'}],knee:[160,120],elbow:[130,150],gaze:[1,.8]}),
  'kettlebell-pass-between-the-legs':def([K([100,118],15,[150,140],[138,168],{footF:[100,168],handF:[118,150],kb:[150,150]}),K([100,118],15,[120,150],[138,168],{footF:[100,168],handF:[116,150],kb:[118,160]})],
   {gear:[{id:'kettlebell',at:'kb'}],knee:[160,120],elbow:[130,170],gaze:[1,.8]}),
  'spell-caster':def([{...ST,sh:[118,56.2],hand:[114,104],handF:[111,102]},{...ST,sh:[122,56.1],hand:[160,70],handF:[157,68]},{...ST,sh:[124,56.3],hand:[150,36],handF:[147,34]}],
   {gear:[{id:'dumbbell',at:'hand'},{id:'dumbbell',at:'handF',layer:'back'}],elbow:[110,120],gaze:[1,-.2],armBeforeHead:true}),
  'medicine-ball-full-twist':def([{...ST,sh:[121,56],hand:[86,80]},{...ST,sh:[121,56],hand:[160,78]},{...ST,sh:[119,56],hand:[92,72]}],
   {gear:[{id:'medicine_ball',at:'hand',r:10}],elbow:[120,120],armBeforeHead:true,timing:{total:3,down:.45,hold:.04,up:.45}}),
  'one-arm-medicine-ball-slam':def([stand([120,98],95,[124,18],{handF:[112,100],footF:[102,168]}),stand([110,110],48,[166,120],{handF:[140,120],footF:[102,168]})],
   {gear:[{id:'medicine_ball',at:'hand',r:10}],elbow:[100,50],gaze:[1,.4],armBeforeHead:true,timing:FAST}),
  'sledgehammer-swings':def([stand([118,98],95,[106,30],{ham:[86,22],footF:[100,168]}),stand([116,100],85,[140,24],{ham:[168,30],footF:[100,168]}),stand([112,108],50,[170,112],{ham:[182,141],footF:[100,168]})],
   {gear:[{id:'box',x0:168,x1:206,y:150},{id:'dumbbell',at:'ham',r:7}],elbow:[110,120],gaze:[1,.5],armBeforeHead:true,timing:{total:3,down:.3,hold:.08,up:.45}}),
  'landmine-180-s':def([stand([118,100],88,[140,104]),stand([118,100],90,[164,74]),stand([118,100],92,[138,100])],
   {gear:[{id:'lever',pivot:[208,166],at:'hand',r:12}],elbow:[120,130],gaze:[1,.3],armBeforeHead:true,timing:{total:3.4,down:.45,hold:.05,up:.45}}),
 };
 if(typeof module==='object'&&module.exports)module.exports=P;else root.FMZPoses=Object.assign(root.FMZPoses||{},P);
})(typeof globalThis!=='undefined'?globalThis:this);
