'use strict';
// Pose definitions (own work, FitMetZorge): quadriceps. Side view, mini-Youri faces right.
// Lying on the back = head left (lean -90), on the belly = head right (lean 90).
// Builders only share the body set-up; every exercise has its own keys and equipment.
(function(root){
 const R1=n=>Math.round(n*10)/10,add=(p,d)=>[R1(p[0]+d[0]),R1(p[1]+d[1])];
 // Shoulder from hip and torso lean in degrees (0 upright, + forward, -90 lying on the back).
 const up=(hip,deg)=>{const a=deg*Math.PI/180;return [R1(hip[0]+42*Math.sin(a)),R1(hip[1]-42*Math.cos(a))];};
 // Hand from shoulder: deg 0 hangs down, 90 straight forward, 180 straight up, negative = backwards.
 const A=(sh,deg,l=46)=>{const a=deg*Math.PI/180;return [R1(sh[0]+l*Math.sin(a)),R1(sh[1]+l*Math.cos(a))];};
 const AF=(sh,deg,l=46)=>A(add(sh,[-3,-2]),deg,l);
 // Where the hands (and bar) go for each way of holding the load.
 const HOLD={
  back:k=>({hand:add(k.sh,[-11,5]),bar:add(k.sh,[-13,4])}),
  high:k=>({hand:add(k.sh,[-9,4]),bar:add(k.sh,[-11,3])}),
  front:k=>({hand:add(k.sh,[8,4]),bar:add(k.sh,[10,1])}),
  clean:k=>({hand:add(k.sh,[6,2]),bar:add(k.sh,[10,0])}),
  over:k=>{const x=k.over??k.foot[0]-2,dx=Math.max(-46,Math.min(46,x-k.sh[0])),h=[R1(k.sh[0]+dx),R1(k.sh[1]-Math.sqrt(48*48-dx*dx))];return {hand:h,bar:add(h,[0,-1])};},
  goblet:k=>({hand:add(k.sh,[14,16])}),
  rack2:k=>({hand:add(k.sh,[9,8])}),
  side:k=>({hand:A(k.sh,-4)}),
  hang:k=>({hand:A(k.sh,2),bar:A(k.sh,2)}),
  zercher:k=>({hand:add(k.sh,[15,12]),bar:add(k.sh,[18,22])}),
  fwd:k=>({hand:A(k.sh,88,48)}),
  hips:k=>({hand:add(k.hip,[8,-8])}),
  head:k=>({hand:add(k.sh,[-12,-22])}),
  chest:k=>({hand:add(k.sh,[13,12])}),
 };
 const ELB={back:[100,125],high:[100,128],front:[196,70],clean:[196,66],over:[120,10],goblet:[150,170],rack2:[150,170],side:[80,100],hang:[80,100],zercher:[150,175],fwd:[140,10],hips:[70,90],head:[190,20],chest:[150,160]};
 // k(hip, lean, foot, extra): one key. extra may hold footF, hand, handF, bar, hold, custom points.
 const k=(hip,lean,foot,x={})=>({hip,sh:up(hip,lean),foot,...x});
 function mk(keys,o={}){
  const ks=keys.map(x=>{const h=x.hold||o.hold,y={...x};delete y.hold;if(!y.hand&&h)Object.assign(y,HOLD[h](y));if(o.pts)Object.assign(y,o.pts(y));return y;});
  const poles={knee:o.knee||[170,120],elbow:o.elbow||ELB[o.hold]||[90,110]};if(o.kneeF)poles.kneeF=o.kneeF;if(o.elbowF)poles.elbowF=o.elbowF;
  const d={gear:o.gear||[],keys:ks,poles,gaze:o.gaze||[1,0]};
  for(const n of ['timing','footDir','armBeforeHead','far'])if(o[n])d[n]=o[n];return d;}
 // Two-key squat: top and bottom, same feet. o.top/o.bot = hips, o.tl/o.bl = torso lean.
 function sq(o={}){const f=o.foot||[124,168],x=o.ff?{footF:o.ff}:{};
  const ks=[k(o.top||[120,96],o.tl??8,f,{...x}),k(o.bot||[96,134],o.bl??42,f,{...x})];
  if(o.mid)ks.splice(1,0,k(o.mid[0],o.mid[1],f,{...x}));if(o.more)ks.push(...o.more);
  return mk(ks,{hold:'back',...o});}
 // Split stance: front foot is the near leg, back foot the far leg.
 function split(o={}){const F=o.front||[148,168],B=o.back||[76,166];
  return mk([k(o.top||[112,106],o.tl??4,F,{footF:B}),k(o.bot||[114,132],o.bl??6,F,{footF:B}),...(o.more||[])],{knee:[178,110],kneeF:[118,196],...o});}
 const BB={id:'barbell',at:'bar',r:13,layer:'mid'},BBF={id:'barbell',at:'bar',r:13,layer:'front'},OLY={id:'barbell',at:'bar',r:15,layer:'front'};
 const DBS={id:'dumbbell',at:'hand',side:true},KB={id:'kettlebell',at:'hand'};
 const ST={total:5,down:.4,hold:.3,up:.2},FAST={total:1.8,down:.35,hold:.05,up:.3},JUMP={total:2.2,down:.45,hold:.04,up:.4},RUN={total:1.1,down:.45,hold:.04,up:.45},OL={total:2.6,down:.5,hold:.12,up:.3};
 const BELT=[{id:'pad',at:[122,166],len:150,th:6},{id:'rack',x:192,top:66,hook:200}];
 // Leg extension: knee on the machine axis, the roller on the front of the lower shin.
 const KNEE=[142,120];
 const ext=(deg)=>{const a=deg*Math.PI/180,f=[R1(KNEE[0]+36*Math.sin(a)),R1(KNEE[1]+36*Math.cos(a))];return {f,roll:[R1(f[0]+7*Math.cos(a)-4*Math.sin(a)),R1(f[1]-7*Math.sin(a)-4*Math.cos(a))]};};
 const EXT_SEAT={id:'seat',at:[108,128],w:40,back:[93,100,-96,56]};
 const P={
 // Stretches en mobiliteit (Youri 2026-12-23): rustig de rek in, vasthouden, rustig terug.
  'couch-stretch':{gear:[{id:'mat'},{id:'wall',x:56}],keys:[{hip:[90,132],sh:[111,95.6],hand:[128,138],foot:[68,130],footF:[146,166]},{hip:[94,136],sh:[94,94],hand:[98,134],foot:[68,130],footF:[146,166]}],poles:{knee:[70,190],kneeF:[150,100],elbow:[80,110]},footDir:[0,-1],gaze:[1,0],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  'lizard-stretch':{gear:[{id:'mat'}],keys:[{hip:[110,132],sh:[149.5,117.6],hand:[148,165],foot:[154,166],footF:[50,164]},{hip:[100,144],sh:[139.9,131],hand:[146,165],foot:[154,166],footF:[50,164]}],poles:{knee:[160,110],kneeF:[80,190],elbow:[150,120]},footDir:[1,0],gaze:[1,0.5],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  // Back squats with a barbell
  'barbell-squat':sq({gear:[BB],armBeforeHead:true}),
  'barbell-full-squat':sq({bot:[100,146],bl:30,gear:[BB],armBeforeHead:true}),
  'olympic-squat':sq({hold:'high',tl:4,bot:[104,146],bl:24,gear:[BB],armBeforeHead:true}),
  'narrow-stance-squats':sq({ff:[124,168],bot:[100,134],bl:36,knee:[180,110],gear:[BB],armBeforeHead:true}),
  'wide-stance-barbell-squat':sq({ff:[112,168],bot:[90,132],bl:46,knee:[160,112],gear:[BB],armBeforeHead:true}),
  'speed-squats':sq({bot:[98,130],bl:40,gear:[BB],timing:FAST,armBeforeHead:true}),
  'squat-with-bands':sq({bot:[97,133],bl:41,gear:[{id:'rack',x:66},{id:'band',from:[116,170],at:'bar'},BB],armBeforeHead:true}),
  'squat-with-chains':sq({bot:[96,132],bl:43,gear:[{id:'barbell',at:'bar',r:13,layer:'mid',chains:34}],armBeforeHead:true}),
  'squat-with-plate-movers':sq({bot:[95,135],bl:42,mid:[[106,118],26],gear:[{id:'barbell',at:'bar',r:15,layer:'mid'}],timing:{total:4,down:.45,hold:.12,up:.3},armBeforeHead:true}),
  'reverse-band-power-squat':sq({ff:[116,168],bot:[92,132],bl:44,gear:[{id:'rack',x:66,top:14},{id:'band',from:[110,14],at:'bar'},BB],armBeforeHead:true}),
  'barbell-squat-to-a-bench':sq({bot:[92,132],bl:44,gear:[{id:'bench_flat',x0:60,x1:106,y:142},BB],armBeforeHead:true}),
  'box-squat':sq({ff:[118,168],bot:[87,131],bl:46,gear:[{id:'box',x0:64,x1:106,y:140},BB],armBeforeHead:true}),
  'box-squat-with-bands':sq({ff:[118,168],bot:[89,130],bl:45,gear:[{id:'box',x0:66,x1:106,y:139},{id:'band',from:[112,170],at:'bar'},BB],armBeforeHead:true}),
  'box-squat-with-chains':sq({ff:[118,168],bot:[88,132],bl:47,gear:[{id:'box',x0:64,x1:106,y:141},{id:'barbell',at:'bar',r:13,layer:'mid',chains:30}],armBeforeHead:true}),
  'reverse-band-box-squat':sq({ff:[118,168],bot:[87,132],bl:47,gear:[{id:'rack',x:56,top:14},{id:'box',x0:64,x1:106,y:141},{id:'band',from:[106,14],at:'bar'},BB],armBeforeHead:true}),
  'speed-box-squat':sq({ff:[118,168],bot:[88,130],bl:44,gear:[{id:'box',x0:66,x1:106,y:139},BB],timing:FAST,armBeforeHead:true}),
  'smith-machine-squat':sq({foot:[132,168],top:[124,96],tl:2,bot:[102,134],bl:22,gear:[{id:'smith',x:70},{id:'barbell',at:'bar',r:15,layer:'mid'}],armBeforeHead:true}),
  'weighted-jump-squat':sq({bot:[104,124],bl:30,more:[k([120,90],4,[126,150],{footF:[120,150]})],gear:[BB],timing:JUMP,armBeforeHead:true}),
  'jefferson-squats':mk([k([122,98],2,[142,168],{footF:[104,168]}),k([120,134],10,[142,168],{footF:[104,168]})],{hold:'hang',gear:[BB],elbow:[70,100]}),
  'barbell-hack-squat':mk([k([118,98],6,[124,168]),k([100,136],18,[124,168])],{pts:x=>{const h=A(x.sh,-5,47);return {hand:h,bar:h};},gear:[{id:'barbell',at:'bar',r:13,layer:'back'}],elbow:[80,100]}),
  'barbell-side-split-squat':mk([k([118,96],6,[124,168],{footF:[108,168]}),k([96,124],34,[124,168],{footF:[34,166]})],{hold:'back',kneeF:[60,120],gear:[BB],armBeforeHead:true}),
  // Front-loaded and overhead squats
  'front-barbell-squat':sq({hold:'front',tl:4,bot:[100,138],bl:22,gear:[BBF]}),
  'front-squat-clean-grip':sq({hold:'clean',tl:2,bot:[104,144],bl:18,gear:[BBF]}),
  'front-barbell-squat-to-a-bench':sq({hold:'front',tl:4,bot:[96,134],bl:26,gear:[{id:'bench_flat',x0:60,x1:106,y:143},BBF]}),
  'frankenstein-squat':sq({tl:4,bot:[100,138],bl:20,pts:x=>({hand:A(x.sh,90,48),bar:add(x.sh,[9,1])}),elbow:[140,10],gear:[BBF]}),
  'zercher-squats':sq({hold:'zercher',tl:4,bot:[100,138],bl:26,gear:[BBF]}),
  'overhead-squat':sq({hold:'over',top:[119,100],tl:2,bot:[102,142],bl:24,gear:[{id:'barbell',at:'bar',r:14,layer:'front'}],armBeforeHead:true}),
  'goblet-squat':sq({hold:'goblet',tl:4,bot:[104,142],bl:22,gear:[KB]}),
  'front-squats-with-two-kettlebells':sq({hold:'rack2',tl:4,bot:[100,138],bl:24,gear:[{id:'kettlebell',at:'hand',up:true}]}),
  'one-arm-overhead-kettlebell-squats':sq({hold:'over',top:[119,100],tl:4,bot:[100,140],bl:26,pts:x=>({handF:add(x.hip,[4,-8])}),gear:[KB],armBeforeHead:true}),
  'dumbbell-squat':sq({hold:'side',tl:4,bot:[98,134],bl:36,gear:[DBS]}),
  'dumbbell-squat-to-a-bench':sq({hold:'side',tl:4,bot:[92,133],bl:40,gear:[{id:'bench_flat',x0:60,x1:104,y:142},DBS]}),
  'plie-dumbbell-squat':sq({ff:[112,168],top:[120,96],tl:0,bot:[118,134],bl:4,pts:x=>({hand:A(x.sh,6,44)}),knee:[170,150],gear:[{id:'dumbbell',at:'hand',side:true,angle:90}]}),
  'squats-with-bands':sq({tl:4,bot:[98,134],bl:36,pts:x=>({hand:add(x.sh,[10,6])}),elbow:[150,170],gear:[{id:'band',from:[124,171],at:'hand'}]}),
  'weighted-squat':mk([k([120,92],10,[126,158]),k([98,128],36,[126,158])],{pts:x=>({hand:A(x.sh,80,44),w:add(x.hip,[12,22])}),gear:[{id:'box',x0:100,x1:156,y:160},{id:'kettlebell',at:'w'}],elbow:[140,10]}),
  // Bodyweight squats
  'bodyweight-squat':mk([k([120,96],6,[124,168],{hand:[124,100]}),k([96,134],40,[124,168],{hold:'fwd'})],{elbow:[100,140]}),
  'squat':sq({hold:'chest',tl:4,bot:[98,134],bl:38}),
  'sit-squats':sq({tl:6,bot:[92,140],bl:48,pts:x=>({hand:A(x.sh,62,46)}),elbow:[140,180]}),
  'freehand-jump-squat':sq({hold:'head',tl:4,bot:[100,128],bl:34,more:[k([120,90],4,[124,150],{footF:[120,150]})],timing:JUMP}),
  'balance-trainer-squat':sq({foot:[124,160],top:[119,94],bot:[98,126],bl:38,hold:'fwd',gear:[{id:'swiss_ball',c:[124,180],r:18}]}),
  'chair-squat':sq({tl:6,bot:[90,134],bl:30,hold:'fwd',gear:[{id:'seat',at:[88,143],w:34,back:[72,118,-86,46]}]}),
  // Single-leg squats
  'kettlebell-pistol-squat':mk([k([120,96],6,[124,168],{footF:[150,152]}),k([98,140],36,[124,168],{footF:[168,136]})],{hold:'goblet',kneeF:[150,70],gear:[KB]}),
  'smith-machine-pistol-squat':mk([k([120,96],8,[124,168],{footF:[148,150]}),k([96,138],40,[124,168],{footF:[166,132]})],{hold:'back',kneeF:[150,70],gear:[{id:'smith',x:66},{id:'barbell',at:'bar',r:15,layer:'mid'}],armBeforeHead:true}),
  'single-leg-high-box-squat':mk([k([118,88],12,[124,146],{footF:[146,150]}),k([96,124],40,[124,146],{footF:[150,146]})],{hold:'fwd',kneeF:[170,110],gear:[{id:'box',x0:88,x1:140,y:148}]}),
  'weighted-sissy-squat':mk([k([120,96],0,[124,166]),k([110,122],-30,[124,166])],{pts:x=>({hand:add(x.sh,[14,10])}),knee:[196,130],elbow:[130,150],gear:[{id:'plate',at:'hand',r:11}]}),
  // Lunges, split squats, step-ups
  'barbell-lunge':mk([k([100,96],4,[104,168],{footF:[98,168]}),k([120,132],6,[152,168],{footF:[84,166]})],{hold:'back',knee:[178,110],kneeF:[118,196],gear:[BB],armBeforeHead:true}),
  'barbell-walking-lunge':mk([k([90,98],4,[94,168],{footF:[88,168]}),k([108,132],6,[140,168],{footF:[76,166]}),k([134,98],4,[140,168],{footF:[132,168]})],{hold:'back',knee:[178,110],kneeF:[118,196],gear:[BB],timing:{total:3.6,down:.45,hold:.06,up:.35},armBeforeHead:true}),
  'bodyweight-walking-lunge':mk([k([88,98],2,[92,168],{footF:[86,168]}),k([106,132],4,[138,168],{footF:[72,166]}),k([132,98],2,[138,168],{footF:[130,168]})],{hold:'hips',knee:[178,110],kneeF:[118,196],timing:{total:3.4,down:.45,hold:.06,up:.35}}),
  'dumbbell-lunges':mk([k([98,96],2,[102,168],{footF:[96,168]}),k([118,132],4,[150,168],{footF:[82,166]})],{hold:'side',knee:[178,110],kneeF:[118,196],gear:[DBS]}),
  'dumbbell-rear-lunge':mk([k([124,96],2,[128,168],{footF:[122,168]}),k([106,132],8,[130,168],{footF:[70,166]})],{hold:'side',knee:[178,110],kneeF:[110,196],gear:[DBS]}),
  'split-squat-with-dumbbells':split({hold:'side',top:[112,106],tl:2,bot:[112,134],bl:4,gear:[DBS]}),
  'smith-single-leg-split-squat':split({hold:'back',front:[146,168],back:[80,166],top:[113,104],tl:2,bot:[113,132],bl:2,gear:[{id:'smith',x:64},{id:'barbell',at:'bar',r:15,layer:'mid'}],armBeforeHead:true}),
  'one-leg-barbell-squat':split({hold:'back',front:[146,168],back:[70,128],top:[114,104],tl:6,bot:[112,134],bl:12,kneeF:[100,196],gear:[{id:'bench_flat',x0:26,x1:82,y:132},BB],armBeforeHead:true}),
  'suspended-split-squat':split({hold:'hips',front:[146,168],back:[70,124],top:[114,104],tl:4,bot:[112,134],bl:8,kneeF:[100,196],gear:[{id:'straps',from:[60,14],at:'footF'}]}),
  'elevated-back-lunge':mk([k([128,92],8,[132,158],{footF:[126,158]}),k([108,128],8,[132,158],{footF:[70,166]})],{hold:'back',knee:[178,110],kneeF:[150,175],gear:[{id:'box',x0:100,x1:170,y:160},BB],armBeforeHead:true}),
  'barbell-step-ups':mk([k([112,104],8,[152,150],{footF:[100,168]}),k([146,93],6,[152,150],{footF:[140,150]})],{hold:'back',knee:[180,100],gear:[{id:'box',x0:132,x1:186,y:152},BB],armBeforeHead:true}),
  'dumbbell-step-ups':mk([k([110,104],6,[150,148],{footF:[98,168]}),k([144,94],4,[150,148],{footF:[138,148]})],{hold:'side',knee:[180,100],gear:[{id:'box',x0:130,x1:186,y:150},DBS]}),
  // Machines
  'leg-press':mk([k([92,138],-54,[144,86]),k([92,138],-54,[122,108])],{pts:()=>({hand:[96,136]}),knee:[110,60],elbow:[80,150],gaze:[1,-.3],footDir:[-.7,-.7],gear:[{id:'pad',at:[64,140],angle:36,len:62,th:10},{id:'leg_press',angle:-45,seat:[93,150],backAngle:36}]}),
  'narrow-stance-leg-press':mk([k([92,138],-54,[140,88]),k([92,138],-54,[114,114])],{pts:()=>({hand:[98,138]}),knee:[104,50],elbow:[80,150],gaze:[1,-.3],footDir:[-.7,-.7],gear:[{id:'pad',at:[64,140],angle:36,len:62,th:10},{id:'leg_press',angle:-45,seat:[93,150],backAngle:36}]}),
  'smith-machine-leg-press':mk([k([120,154],-90,[144,86]),k([120,154],-90,[140,114])],{pts:x=>({hand:[112,162],bar:add(x.foot,[0,-6])}),knee:[80,90],elbow:[80,180],gaze:[.3,-1],footDir:[-1,0],gear:[{id:'mat'},{id:'smith',x:168},{id:'barbell',at:'bar',r:14,layer:'front'}]}),
  'hack-squat':mk([k([110,100],-30,[140,160]),k([124,124],-30,[140,160])],{pts:x=>({hand:add(x.sh,[10,30]),bk:[R1((x.hip[0]+x.sh[0])/2-17.3),R1((x.hip[1]+x.sh[1])/2+10)]}),knee:[190,100],elbow:[140,120],footDir:[1,-.2],gear:[{id:'pad',at:'bk',angle:-120,len:64,th:10},{id:'pad',at:[146,167],len:46,angle:-12,th:6}]}),
  'narrow-stance-hack-squats':mk([k([108,102],-28,[134,162]),k([120,130],-28,[134,162])],{pts:x=>({hand:add(x.sh,[10,30]),bk:[R1((x.hip[0]+x.sh[0])/2-17.7),R1((x.hip[1]+x.sh[1])/2+9.4)]}),knee:[196,110],elbow:[140,120],footDir:[1,-.2],gear:[{id:'pad',at:'bk',angle:-118,len:64,th:10},{id:'pad',at:[140,169],len:46,angle:-12,th:6}]}),
  'lying-machine-squat':mk([k([96,114],-50,[158,150]),k([122,129],-50,[158,150])],{pts:x=>({hand:add(x.sh,[6,26]),bk:[R1((x.hip[0]+x.sh[0])/2-12.9),R1((x.hip[1]+x.sh[1])/2+15.3)]}),knee:[150,60],elbow:[110,150],footDir:[.6,-.8],gaze:[1,-.4],gear:[{id:'pad',at:'bk',angle:-140,len:66,th:10},{id:'pad',at:[166,156],len:40,angle:-55,th:6,leg:true}]}),
  'leg-extensions':mk([k([104,120],-6,ext(0).f,{roll:ext(0).roll}),k([104,120],-6,ext(45).f,{roll:ext(45).roll}),k([104,120],-6,ext(88).f,{roll:ext(88).roll})],{pts:()=>({hand:[108,124]}),knee:[150,100],elbow:[80,110],gaze:[1,.2],gear:[EXT_SEAT,{id:'roller',at:'roll',pivot:KNEE}]}),
  'single-leg-leg-extension':mk([k([104,120],-6,ext(4).f,{roll:ext(4).roll,footF:[136,158]}),k([104,120],-6,ext(86).f,{roll:ext(86).roll,footF:[136,158]})],{pts:()=>({hand:[108,124]}),knee:[150,100],kneeF:[150,100],elbow:[80,110],gaze:[1,.3],gear:[EXT_SEAT,{id:'roller',at:'roll',pivot:KNEE}],timing:{total:3.6,down:.42,hold:.14,up:.32}}),
  'leverage-deadlift':mk([k([96,122],52,[124,168],{hand:[130,140]}),k([120,96],0,[124,168],{hand:[122,102]})],{elbow:[80,100],gear:[{id:'lever',pivot:[204,160],r:13}]}),
  // Deadlift and pull variations
  'trap-bar-deadlift':mk([k([98,124],34,[124,168],{hand:[122,136]}),k([120,96],0,[124,168],{hand:[121,102]})],{pts:x=>({bar:x.hand}),elbow:[80,100],gear:[{id:'barbell',at:'bar',r:15,layer:'mid'},{id:'bars',at:'hand'}]}),
  'cable-deadlifts':mk([k([96,122],50,[124,168],{hand:[134,142]}),k([118,96],2,[124,168],{hand:[128,101]})],{elbow:[80,100],gear:[{id:'cable_stack',x:198,y:160,at:'hand',handle:'bar'}]}),
  'one-arm-side-deadlift':mk([k([102,130],24,[124,168],{hand:[118,138]}),k([120,96],0,[124,168],{hand:[121,102]})],{pts:x=>({bar:x.hand,handF:AF(x.sh,70)}),elbow:[80,100],gear:[{id:'barbell',at:'bar',r:13,layer:'front'}]}),
  'car-deadlift':mk([k([100,124],40,[124,168],{hand:[128,138]}),k([120,96],0,[124,168],{hand:[122,102]})],{elbow:[80,100],gear:[{id:'lever',pivot:[24,118],r:5},{id:'bars',at:'hand'}]}),
  'rickshaw-deadlift':mk([k([100,126],34,[124,168],{hand:[124,138]}),k([120,96],0,[124,168],{hand:[121,103]})],{elbow:[80,100],gear:[{id:'pad',at:'hand',len:76,th:6,layer:'front'},{id:'bars',at:'hand'}]}),
  // Olympic lifts
  'clean-pull':mk([k([97,126],64,[124,168],{hand:[130,152]}),k([104,116],46,[124,168],{hand:[132,132]}),k([124,92],-8,[126,164],{hand:[122,96]})],{pts:x=>({bar:add(x.hand,[0,1])}),elbow:[80,100],gear:[OLY],timing:OL}),
  'clean-from-blocks':mk([k([100,118],40,[124,168],{hand:[130,134]}),k([124,94],-6,[126,166],{hand:[124,98]}),k([100,142],22,[124,168],{hold:'front'})],{pts:x=>x.bar?{}:{bar:x.hand},elbow:[196,70],gear:[{id:'box',x0:96,x1:150,y:150},OLY],timing:OL}),
  'hang-clean':mk([k([108,102],24,[124,168],{hand:[128,110]}),k([122,94],-6,[126,165],{hand:[124,98]}),k([110,116],14,[124,168],{hold:'front'})],{pts:x=>x.bar?{}:{bar:x.hand},elbow:[196,70],gear:[OLY],timing:OL}),
  'hang-clean-below-the-knees':mk([k([100,114],44,[124,168],{hand:[132,130]}),k([122,93],-6,[126,165],{hand:[124,97]}),k([106,122],16,[124,168],{hold:'front'})],{pts:x=>x.bar?{}:{bar:x.hand},elbow:[196,70],gear:[OLY],timing:OL}),
  'split-clean':mk([k([97,126],62,[124,168],{hand:[131,152]}),k([124,92],-8,[126,164],{hand:[122,96]}),k([116,126],4,[150,168],{footF:[80,166],hold:'front'})],{pts:x=>x.bar?{}:{bar:x.hand},knee:[178,110],kneeF:[150,175],elbow:[196,70],gear:[OLY],timing:OL}),
  'snatch':mk([k([94,126],60,[124,168],{hand:[130,152]}),k([124,94],-8,[126,165],{hand:[124,100]}),k([104,144],24,[124,168],{hold:'over'})],{pts:x=>x.bar?{}:{bar:x.hand},elbow:[80,100],gear:[OLY],timing:OL,armBeforeHead:true}),
  'snatch-from-blocks':mk([k([102,116],40,[124,168],{hand:[130,130]}),k([124,94],-6,[126,165],{hand:[124,100]}),k([102,142],26,[124,168],{hold:'over'})],{pts:x=>x.bar?{}:{bar:x.hand},elbow:[80,100],gear:[{id:'box',x0:98,x1:152,y:146},OLY],timing:OL,armBeforeHead:true}),
  'power-snatch-from-blocks':mk([k([100,118],42,[124,168],{hand:[130,134]}),k([124,94],-6,[126,165],{hand:[124,100]}),k([114,116],10,[124,168],{hold:'over'})],{pts:x=>x.bar?{}:{bar:x.hand},elbow:[80,100],gear:[{id:'box',x0:96,x1:150,y:148},{id:'barbell',at:'bar',r:14,layer:'front'}],timing:OL,armBeforeHead:true}),
  'snatch-balance':mk([k([120,96],4,[124,168],{hold:'back'}),k([102,144],24,[124,168],{hold:'over'})],{elbow:[100,40],gear:[{id:'barbell',at:'bar',r:14,layer:'front'}],armBeforeHead:true,timing:{total:2.4,down:.4,hold:.12,up:.36}}),
  'heaving-snatch-balance':mk([k([120,96],4,[124,168],{hold:'back'}),k([115,110],6,[124,168],{hold:'back'}),k([104,142],22,[124,168],{hold:'over'})],{elbow:[100,40],gear:[{id:'barbell',at:'bar',r:14,layer:'front'}],armBeforeHead:true,timing:OL}),
  'jerk-dip-squat':mk([k([120,96],2,[124,168]),k([116,110],2,[124,168])],{hold:'front',gear:[BBF],timing:{total:2.2,down:.35,hold:.1,up:.3}}),
  'power-jerk':mk([k([120,96],2,[124,168],{hold:'front'}),k([116,110],2,[124,168],{hold:'front'}),k([121,93],0,[124,165]),k([116,108],4,[124,168],{hold:'over'})],{pts:x=>x.hand?{}:{hand:add(x.sh,[3,-26]),bar:add(x.sh,[3,-27])},elbow:[196,40],gear:[BBF],timing:OL}),
  'split-jerk':mk([k([120,96],2,[124,168],{hold:'front'}),k([116,110],2,[124,168],{hold:'front'}),k([114,118],2,[148,168],{footF:[78,166],over:126,hold:'over'})],{knee:[178,110],kneeF:[150,175],elbow:[196,40],gear:[BBF],timing:OL}),
  'squat-jerk':mk([k([120,96],2,[124,168],{hold:'front'}),k([116,110],2,[124,168],{hold:'front'}),k([104,144],20,[124,168],{hold:'over'})],{elbow:[196,40],gear:[BBF],timing:OL}),
  // Strongman and sleds
  'yoke-walk':mk([k([114,98],6,[138,168],{footF:[100,168]}),k([124,98],6,[116,166],{footF:[146,168]})],{hold:'back',pts:x=>({yk:add(x.sh,[-13,58])}),gear:[{id:'pad',at:'yk',angle:90,len:108,th:6},{id:'barbell',at:'bar',r:15,layer:'mid'}],timing:{total:1.6,down:.45,hold:.05,up:.45},armBeforeHead:true}),
  'conan-s-wheel':mk([k([112,100],10,[136,168],{footF:[100,168]}),k([124,100],10,[118,166],{footF:[146,168]})],{hold:'zercher',gear:[{id:'lever',pivot:[22,92],at:'bar',r:5}],timing:{total:1.8,down:.45,hold:.05,up:.45}}),
  'sandbag-load':mk([k([96,136],40,[124,168],{hand:[132,150]}),k([100,132],10,[124,168],{hand:[128,118]}),k([122,96],4,[124,168],{hand:[154,96]})],{pts:x=>({bag:x.hand[0]>140?[160,117]:add(x.hand,[0,6])}),elbow:[150,170],gear:[{id:'box',x0:150,x1:200,y:130},{id:'medicine_ball',at:'bag',r:13}],timing:{total:3.4,down:.5,hold:.1,up:.3}}),
  'tire-flip':mk([k([96,136],50,[124,168],{hand:[146,154]}),k([118,104],30,[124,168],{hand:[160,112]}),k([134,100],34,[150,168],{footF:[118,168],hand:[204,74]})],{elbow:[120,170],gear:[{id:'lever',pivot:[208,168],r:5}],timing:{total:3,down:.5,hold:.08,up:.35}}),
  'backward-drag':mk([k([96,104],-14,[116,168],{footF:[82,168]}),k([88,104],-14,[76,166],{footF:[104,168]})],{pts:x=>({hand:A(x.sh,32)}),elbow:[80,140],gear:[{id:'sled',x:158},{id:'straps',from:[160,150],at:'hand'}],timing:{total:1.8,down:.45,hold:.05,up:.45}}),
  'sled-drag-harness':mk([k([120,100],26,[146,166],{footF:[92,168]}),k([128,100],26,[106,166],{footF:[150,168]})],{pts:x=>({hand:A(x.sh,x.foot[0]>130?-30:40),handF:AF(x.sh,x.foot[0]>130?40:-30)}),elbow:[100,140],gear:[{id:'sled',x:22},{id:'straps',from:[68,152],at:'sh'}],timing:{total:1.6,down:.45,hold:.05,up:.45}}),
  'sled-push':mk([k([108,110],50,[80,168],{footF:[126,150]}),k([112,110],50,[128,150],{footF:[82,168]})],{pts:x=>({hand:[176,104]}),kneeF:[170,120],elbow:[150,140],gaze:[1,.2],gear:[{id:'sled',x:156},{id:'rack',x:176,top:72,hook:200}],timing:{total:1.4,down:.45,hold:.05,up:.45}}),
  'bear-crawl-sled-drags':mk([k([100,124],84,[82,168],{footF:[94,168],hand:[150,166],handF:[140,166]}),k([110,124],84,[96,168],{footF:[86,168],hand:[154,166],handF:[162,166]})],{knee:[120,176],kneeF:[120,176],elbow:[170,150],gaze:[1,.6],footDir:[.4,1],gear:[{id:'sled',x:20},{id:'straps',from:[66,152],at:'hip'}],timing:{total:1.6,down:.45,hold:.05,up:.45}}),
  // Machines for cardio
  'bicycling':mk([k([96,110],60,[116,136],{footF:[116,164]}),k([96,110],60,[130,150],{footF:[102,150]}),k([96,110],60,[116,164],{footF:[116,136]})],{pts:()=>({hand:[158,108]}),knee:[150,80],elbow:[140,140],gaze:[1,.1],gear:[{id:'seat',at:[96,118],w:22},{id:'bars',at:'hand'}],timing:{total:1.3,down:.48,hold:.02,up:.48}}),
  'bicycling-stationary':mk([k([100,112],22,[126,139],{footF:[126,165]}),k([100,112],22,[139,152],{footF:[113,152]}),k([100,112],22,[126,165],{footF:[126,139]})],{pts:()=>({hand:[150,94]}),knee:[160,90],elbow:[130,130],gear:[{id:'seat',at:[100,120],w:24},{id:'pad',at:[160,118],len:30,angle:-70,leg:true},{id:'bars',at:'hand'}],timing:{total:1.4,down:.48,hold:.02,up:.48}}),
  'recumbent-bike':mk([k([92,130],-24,[148,123],{footF:[148,149]}),k([92,130],-24,[161,136],{footF:[135,136]}),k([92,130],-24,[148,149],{footF:[148,123]})],{pts:()=>({hand:[96,128]}),knee:[130,80],elbow:[60,150],gear:[{id:'seat',at:[92,138],w:34,back:[67,118,-114,50]},{id:'pad',at:[150,150],len:24,angle:-70,leg:true}],timing:{total:1.4,down:.48,hold:.02,up:.48}}),
  'elliptical-trainer':mk([k([118,92],10,[140,154],{footF:[100,158],hand:[150,84],handF:[132,90]}),k([118,92],10,[104,158],{footF:[140,154],hand:[134,90],handF:[148,84]})],{pts:x=>({fp:add(x.foot,[0,6]),fpF:add(x.footF,[0,6])}),elbow:[110,120],gear:[{id:'pad',at:[122,168],len:120,th:5},{id:'pad',at:'fpF',len:26,th:5},{id:'pad',at:'fp',len:26,th:5,layer:'front'},{id:'lever',pivot:[160,22],at:'hand',r:6},{id:'lever',pivot:[160,22],at:'handF',r:6}],timing:{total:1.6,down:.48,hold:.02,up:.48}}),
  'stairmaster':mk([k([118,92],14,[140,140],{footF:[116,160]}),k([118,92],14,[118,160],{footF:[140,140]})],{pts:x=>({hand:[148,92],fp:add(x.foot,[2,6]),fpF:add(x.footF,[2,6])}),elbow:[110,120],gear:[{id:'rack',x:166,top:60,hook:200},{id:'pad',at:'fpF',len:28,th:6},{id:'pad',at:'fp',len:28,th:6,layer:'front'},{id:'bars',at:'hand'}],timing:{total:1.4,down:.48,hold:.02,up:.48}}),
  'step-mill':mk([k([130,96],12,[162,142],{footF:[130,158]}),k([148,92],10,[162,142],{footF:[176,128]})],{pts:()=>({hand:[166,84]}),knee:[190,100],kneeF:[190,100],elbow:[130,130],gear:[{id:'box',x0:112,x1:200,y:160},{id:'box',x0:146,x1:200,y:144},{id:'box',x0:170,x1:200,y:130},{id:'bars',at:'hand'}],timing:{total:1.6,down:.48,hold:.02,up:.48}}),
  'rowing-stationary':mk([k([104,148],28,[140,150]),k([86,148],20,[140,150]),k([72,148],-24,[140,150])],{pts:x=>({hand:x.hip[0]>100?[168,120]:x.hip[0]>80?[146,116]:[84,118],seat:add(x.hip,[0,10])}),knee:[130,90],elbow:[40,140],footDir:[.4,-1],gear:[{id:'pad',at:[112,163],len:150,th:6},{id:'pad',at:'seat',len:22,th:8},{id:'pad',at:[146,154],len:24,angle:-70,th:6},{id:'cable_stack',x:196,y:140,at:'hand',handle:'bar'}],timing:{total:2.6,down:.45,hold:.05,up:.4}}),
  'walking-treadmill':mk([k([120,92],2,[140,160],{footF:[104,160]}),k([120,92],2,[104,160],{footF:[140,160]})],{pts:x=>({hand:A(x.sh,x.foot[0]>120?-22:24),handF:AF(x.sh,x.foot[0]>120?24:-22)}),knee:[170,110],elbow:[100,120],gear:BELT,timing:{total:1.6,down:.48,hold:.02,up:.48}}),
  'jogging-treadmill':mk([k([120,90],6,[142,160],{footF:[100,152]}),k([120,90],6,[100,152],{footF:[142,160]})],{pts:x=>(x.foot[0]>120?{hand:add(x.sh,[-10,34]),handF:add(x.sh,[19,24])}:{hand:add(x.sh,[22,26]),handF:add(x.sh,[-13,32])}),knee:[170,110],elbow:[96,124],gear:BELT,timing:RUN}),
  'running-treadmill':mk([k([120,92],12,[146,160],{footF:[92,140]}),k([120,92],12,[96,140],{footF:[142,160]})],{pts:x=>(x.foot[0]>120?{hand:add(x.sh,[-14,30]),handF:add(x.sh,[24,18])}:{hand:add(x.sh,[26,20]),handF:add(x.sh,[-17,28])}),knee:[170,110],elbow:[96,124],gear:BELT,timing:{total:.9,down:.45,hold:.04,up:.45}}),
  'trail-running-walking':mk([k([120,100],12,[146,168],{footF:[96,166]}),k([120,100],12,[98,166],{footF:[140,168]})],{pts:x=>({hand:A(x.sh,x.foot[0]>120?-28:34),handF:AF(x.sh,x.foot[0]>120?34:-28)}),knee:[170,110],elbow:[100,120],gaze:[1,.4],timing:{total:1.4,down:.48,hold:.02,up:.48}}),
  // Running drills and jumps
  'fast-skipping':mk([k([122,96],6,[138,140],{footF:[120,166]}),k([122,96],6,[122,166],{footF:[138,140]})],{pts:x=>(x.foot[1]<150?{hand:A(x.sh,-35),handF:AF(x.sh,70)}:{hand:A(x.sh,70),handF:AF(x.sh,-35)}),knee:[180,90],elbow:[120,140],timing:{total:1,down:.45,hold:.05,up:.45}}),
  'bench-sprint':mk([k([124,100],8,[150,142],{footF:[116,168]}),k([126,100],8,[116,168],{footF:[150,142]})],{pts:x=>(x.foot[1]<150?{hand:A(x.sh,-35),handF:AF(x.sh,60)}:{hand:A(x.sh,60),handF:AF(x.sh,-35)}),knee:[180,100],kneeF:[180,100],elbow:[120,140],gear:[{id:'bench_flat',x0:136,x1:196,y:145}],timing:{total:1.2,down:.45,hold:.05,up:.45}}),
  'single-cone-sprint-drill':mk([k([110,112],38,[96,168],{footF:[140,160]}),k([130,104],24,[150,168],{footF:[112,150]})],{pts:x=>(x.foot[0]<120?{hand:A(x.sh,70),handF:AF(x.sh,-40)}:{hand:A(x.sh,-40),handF:AF(x.sh,70)}),knee:[180,110],kneeF:[180,110],elbow:[120,150],gaze:[1,.3],gear:[{id:'box',x0:184,x1:194,y:154}],timing:{total:1.4,down:.45,hold:.05,up:.45}}),
  'lunge-sprint':mk([k([106,132],10,[140,168],{footF:[72,166]}),k([136,100],26,[140,168],{footF:[104,150]})],{pts:x=>(x.hip[1]>120?{hand:A(x.sh,40),handF:AF(x.sh,-30)}:{hand:A(x.sh,-40),handF:AF(x.sh,70)}),knee:[178,110],kneeF:[150,200],elbow:[120,150],gaze:[1,.3],timing:{total:1.6,down:.4,hold:.06,up:.4}}),
  'alternate-leg-diagonal-bound':mk([k([110,100],12,[96,168],{footF:[140,132]}),k([130,92],14,[104,146],{footF:[160,140]}),k([150,104],10,[126,140],{footF:[158,168]})],{pts:x=>(x.hip[0]<140?{hand:A(x.sh,-35),handF:AF(x.sh,70)}:{hand:A(x.sh,70),handF:AF(x.sh,-35)}),knee:[160,110],kneeF:[180,90],elbow:[120,150],timing:JUMP}),
  'bench-jump':mk([k([68,126],34,[84,168]),k([120,92],14,[124,136],{footF:[118,136]}),k([144,126],30,[160,168])],{pts:x=>({hand:A(x.sh,x.hip[0]<100?-30:x.hip[0]<140?110:40)}),elbow:[110,150],gear:[{id:'bench_flat',x0:102,x1:146,y:150}],timing:JUMP}),
  'depth-jump-leap':mk([k([66,88],20,[72,148]),k([100,134],40,[120,168]),k([150,94],20,[140,142],{footF:[132,146]})],{pts:x=>({hand:A(x.sh,x.hip[0]<80?10:x.hip[0]<120?-30:120)}),elbow:[110,150],gear:[{id:'box',x0:30,x1:82,y:150}],timing:JUMP}),
  'linear-depth-jump':mk([k([70,90],14,[76,146]),k([100,132],36,[124,168]),k([122,90],4,[126,146],{footF:[120,148]})],{pts:x=>({hand:A(x.sh,x.hip[0]<80?6:x.hip[0]<110?-34:150)}),elbow:[110,150],gear:[{id:'box',x0:30,x1:84,y:148}],timing:JUMP}),
  'quick-leap':mk([k([80,136],44,[102,168]),k([120,92],14,[130,134]),k([130,110],30,[148,148])],{pts:x=>({hand:A(x.sh,x.hip[0]<100?-30:x.hip[1]<100?140:70)}),elbow:[110,150],gear:[{id:'box',x0:124,x1:180,y:150}],timing:JUMP}),
  'standing-long-jump':mk([k([78,126],40,[96,168]),k([118,100],30,[148,140],{footF:[142,142]}),k([148,132],40,[172,168])],{pts:x=>({hand:A(x.sh,x.hip[0]<100?-40:x.hip[0]<140?110:40)}),elbow:[110,150],timing:JUMP}),
  'side-standing-long-jump':mk([k([84,124],36,[98,168],{footF:[92,168]}),k([120,98],20,[136,146],{footF:[130,148]}),k([148,128],34,[162,168],{footF:[154,168]})],{pts:x=>({hand:A(x.sh,x.hip[0]<120?-20:60),handF:AF(x.sh,x.hip[0]<120?50:-10)}),elbow:[110,150],timing:JUMP}),
  'frog-hops':mk([k([74,140],60,[96,168],{hand:[114,166]}),k([108,110],30,[126,150]),k([130,140],60,[152,168],{hand:[170,166]})],{pts:x=>x.hand?{}:{hand:A(x.sh,110)},knee:[180,110],elbow:[150,170],gaze:[1,.4],timing:JUMP}),
  'front-cone-hops-or-hurdle-hops':mk([k([84,118],24,[92,168]),k([126,98],14,[130,136]),k([150,118],24,[158,168])],{pts:x=>({hand:A(x.sh,x.hip[0]<120?-20:x.hip[0]<140?100:40)}),elbow:[110,150],gear:[{id:'box',x0:120,x1:132,y:150}],timing:JUMP}),
  'rocket-jump':mk([k([104,132],36,[124,168]),k([120,96],0,[123,162])],{pts:x=>({hand:A(x.sh,x.hip[1]>120?-20:142)}),elbow:[90,10],timing:JUMP}),
  'star-jump':mk([k([110,124],26,[124,168],{footF:[120,168]}),k([120,94],2,[136,152],{footF:[106,150]})],{pts:x=>(x.hip[1]>110?{hand:A(x.sh,8),handF:AF(x.sh,-6)}:{hand:A(x.sh,140),handF:AF(x.sh,-150)}),elbow:[150,40],timing:JUMP}),
  'double-leg-butt-kick':mk([k([118,120],24,[124,168]),k([120,94],4,[102,112],{footF:[98,114]})],{pts:x=>({hand:A(x.sh,x.hip[1]>110?-30:122)}),knee:[150,190],elbow:[90,150],timing:JUMP}),
  'single-leg-butt-kick':mk([k([120,96],4,[124,166],{footF:[118,166]}),k([121,94],4,[104,110],{footF:[122,160]})],{pts:x=>(x.foot[1]>150?{hand:A(x.sh,40),handF:AF(x.sh,-30)}:{hand:A(x.sh,-30),handF:AF(x.sh,40)}),knee:[140,190],elbow:[110,150],timing:{total:1.2,down:.45,hold:.05,up:.45}}),
  'split-jump':mk([k([112,130],4,[144,168],{footF:[78,166]}),k([114,98],4,[132,150],{footF:[98,152]})],{pts:x=>({hand:A(x.sh,x.hip[1]>110?-20:130)}),knee:[150,150],kneeF:[150,150],elbow:[110,150],timing:JUMP}),
  'scissors-jump':mk([k([112,130],4,[144,168],{footF:[78,166]}),k([114,96],4,[124,152],{footF:[110,152]}),k([112,130],4,[80,166],{footF:[144,168]})],{pts:x=>(x.foot[0]>120?{hand:A(x.sh,-30),handF:AF(x.sh,60)}:x.foot[0]>100?{hand:A(x.sh,20)}:{hand:A(x.sh,60),handF:AF(x.sh,-30)}),knee:[150,150],kneeF:[150,150],elbow:[110,150],timing:JUMP}),
  'skating':mk([k([104,124],40,[124,168],{footF:[84,152]}),k([132,96],20,[136,148],{footF:[120,150]})],{pts:x=>(x.hip[1]>110?{hand:A(x.sh,60),handF:AF(x.sh,-40)}:{hand:A(x.sh,-30),handF:AF(x.sh,40)}),knee:[170,110],kneeF:[150,190],elbow:[120,150],timing:JUMP}),
  'single-leg-hop-progression':mk([k([84,118],26,[98,168],{footF:[76,140]}),k([116,96],18,[126,148],{footF:[102,136]}),k([148,118],26,[162,168],{footF:[140,140]})],{pts:x=>({hand:A(x.sh,x.hip[0]<100?-30:100)}),knee:[170,110],kneeF:[150,190],elbow:[110,150],timing:JUMP}),
  'single-leg-lateral-hop':mk([k([112,118],24,[126,168],{footF:[140,146]}),k([120,98],12,[128,150],{footF:[144,132]})],{pts:x=>({hand:A(x.sh,x.hip[1]>110?20:70),handF:AF(x.sh,x.hip[1]>110?-20:40)}),kneeF:[170,100],elbow:[110,150],timing:{total:1.6,down:.42,hold:.05,up:.4}}),
  'side-hop-sprint':mk([k([108,120],28,[120,168]),k([118,98],10,[124,150],{footF:[118,148]}),k([132,104],30,[150,168],{footF:[110,148]})],{pts:x=>(x.hip[0]<125?{hand:A(x.sh,x.hip[1]>110?-20:50)}:{hand:A(x.sh,-40),handF:AF(x.sh,70)}),kneeF:[160,180],elbow:[110,150],gear:[{id:'box',x0:96,x1:106,y:154}],timing:JUMP}),
  'single-leg-push-off':mk([k([120,104],10,[146,148],{footF:[110,168]}),k([136,90],8,[146,140],{footF:[130,152]})],{pts:x=>({hand:A(x.sh,x.hip[1]>100?-20:120),handF:AF(x.sh,x.hip[1]>100?40:120)}),knee:[180,100],elbow:[110,150],gear:[{id:'box',x0:130,x1:182,y:150}],timing:JUMP}),
  'single-leg-stride-jump':mk([k([118,104],12,[144,148],{footF:[106,168]}),k([132,90],10,[148,132],{footF:[116,146]}),k([120,104],12,[108,168],{footF:[146,148]})],{pts:x=>(x.foot[1]<150?{hand:A(x.sh,-30),handF:AF(x.sh,80)}:{hand:A(x.sh,80),handF:AF(x.sh,-30)}),knee:[180,100],kneeF:[180,100],elbow:[110,150],gear:[{id:'box',x0:130,x1:184,y:150}],timing:JUMP}),
  'side-to-side-box-shuffle':mk([k([122,102],8,[126,148],{footF:[118,168]}),k([124,92],6,[128,138],{footF:[120,140]}),k([122,102],8,[120,168],{footF:[126,148]})],{pts:x=>({hand:A(x.sh,x.hip[1]<100?60:20)}),knee:[180,100],kneeF:[180,100],elbow:[110,150],gear:[{id:'box',x0:100,x1:152,y:150}],timing:{total:1.4,down:.45,hold:.05,up:.45}}),
  'stride-jump-crossover':mk([k([112,104],10,[134,148],{footF:[102,168]}),k([130,92],8,[138,134],{footF:[124,136]}),k([152,104],10,[168,168],{footF:[136,148]})],{pts:x=>({hand:A(x.sh,x.hip[1]<100?150:-20)}),knee:[180,100],kneeF:[180,100],elbow:[110,150],gear:[{id:'box',x0:118,x1:156,y:150}],timing:JUMP}),
  'dumbbell-seated-box-jump':mk([k([92,126],4,[124,168]),k([124,90],10,[136,140]),k([140,104],30,[156,148])],{hold:'side',knee:[180,100],gear:[{id:'bench_flat',x0:56,x1:104,y:135},{id:'box',x0:130,x1:190,y:150},DBS],timing:JUMP}),
  'mountain-climbers':mk([k([106,136],71,[128,154],{footF:[40,160]}),k([106,136],71,[42,162],{footF:[126,154]})],{pts:()=>({hand:[148,166]}),knee:[150,140],kneeF:[150,140],elbow:[124,128],gaze:[1,1],footDir:[.3,1],timing:{total:1,down:.45,hold:.04,up:.45}}),
  'rope-jumping':mk([k([120,96],2,[123,166]),k([120,90],2,[123,158])],{pts:x=>({hand:add(x.sh,[14,x.hip[1]>93?40:36])}),elbow:[100,110],footDir:[1,.25],timing:{total:.8,down:.45,hold:.04,up:.45}}),
  // Bands, cables and leg raises
  'hip-flexion-with-band':mk([k([120,96],0,[118,166],{footF:[124,168]}),k([120,96],0,[138,128],{footF:[124,168]})],{hold:'hips',pts:x=>({ank:add(x.foot,[0,-6])}),knee:[180,70],gear:[{id:'band',from:[44,160],post:true,at:'ank'}]}),
  'cable-hip-adduction':mk([k([120,98],0,[100,162],{footF:[122,168]}),k([120,98],0,[140,164],{footF:[122,168]})],{pts:x=>({ank:add(x.foot,[0,-5]),hand:add(x.hip,[8,-8])}),knee:[150,60],elbow:[70,90],gear:[{id:'cable_stack',x:30,y:158,at:'ank'}]}),
  'rear-leg-raises':mk([k([96,124],90,[62,166],{footF:[60,166]}),k([96,124],88,[24,118],{footF:[60,166]})],{pts:()=>({hand:[140,166],handF:[134,166]}),knee:[96,190],kneeF:[96,190],elbow:[150,150],gaze:[1,.6],gear:[{id:'mat'}],timing:{total:3.2,down:.42,hold:.12,up:.34}}),
  // Stretches and holds
  'quad-stretch':mk([k([120,96],0,[100,124],{footF:[122,168],hand:[112,100]}),k([120,96],0,[107,104],{footF:[122,168],hand:[108,103]})],{pts:()=>({handF:[154,74]}),knee:[122,180],elbow:[150,110],elbowF:[140,110],gear:[{id:'rack',x:156,top:30,hook:200}],timing:ST}),
  'standing-elevated-quad-stretch':mk([k([116,100],0,[72,126],{footF:[122,168]}),k([120,104],-6,[72,126],{footF:[122,168]})],{hold:'hips',knee:[104,170],gear:[{id:'bench_flat',x0:26,x1:82,y:130}],timing:ST}),
  'standing-hip-flexors':mk([k([114,104],0,[146,168],{footF:[84,168],hold:'hips'}),k([120,108],-8,[146,168],{footF:[84,168],hand:[118,60]})],{pts:x=>({handF:add(x.hip,[2,-10])}),knee:[178,110],kneeF:[130,160],elbow:[150,40],timing:ST}),
  'kneeling-hip-flexor':split({hold:'hips',front:[150,168],back:[76,166],top:[112,124],tl:0,bot:[122,126],bl:-6,kneeF:[110,196],gear:[{id:'mat'}],timing:ST}),
  'intermediate-hip-flexor-and-quad-stretch':mk([k([110,124],0,[148,168],{footF:[74,166],hand:[136,124]}),k([116,126],-4,[148,168],{footF:[94,126],hand:[136,126],handF:[96,126]})],{knee:[178,110],kneeF:[104,200],elbowF:[80,100],gear:[{id:'mat'}],timing:ST}),
  'all-fours-quad-stretch':mk([k([96,124],90,[60,166],{footF:[60,166],hand:[140,166],handF:[136,166]}),k([96,124],88,[92,126],{footF:[60,166],hand:[94,124],handF:[136,166]})],{knee:[96,190],kneeF:[96,190],elbow:[116,140],gaze:[1,.5],gear:[{id:'mat'}],timing:ST}),
  'lying-prone-quadriceps':mk([k([100,158],82,[92,134],{footF:[28,164],hand:[94,134]}),k([100,158],84,[98,140],{footF:[28,164],hand:[100,139]})],{knee:[60,168],kneeF:[60,190],elbow:[120,120],gaze:[1,.3],gear:[{id:'mat'}],timing:ST}),
  'on-your-side-quad-stretch':mk([k([96,156],82,[80,136],{footF:[26,164],hand:[106,146]}),k([96,156],82,[92,128],{footF:[26,164],hand:[94,130]})],{pts:()=>({handF:[150,164]}),knee:[66,140],kneeF:[60,190],elbow:[120,120],elbowF:[130,170],gaze:[1,0],gear:[{id:'mat'}],timing:ST}),
  'one-half-locust':mk([k([100,158],88,[96,138],{footF:[28,164],hand:[98,137]}),k([100,158],72,[96,116],{footF:[28,164],hand:[98,116]})],{knee:[60,150],kneeF:[60,190],elbow:[120,110],gaze:[1,-.3],gear:[{id:'mat'}],timing:ST}),
  'iron-crosses-stretch':mk([k([100,158],90,[28,164],{footF:[28,164]}),k([100,158],90,[56,118],{footF:[28,164]})],{pts:()=>({hand:[176,166],handF:[170,166]}),knee:[70,100],kneeF:[60,190],elbow:[160,190],gaze:[1,.4],gear:[{id:'mat'}],timing:{total:4,down:.4,hold:.2,up:.3}}),
  'on-your-back-quad-stretch':mk([k([112,110],-90,[130,166],{footF:[128,92]}),k([112,110],-90,[108,150],{footF:[128,92]})],{pts:()=>({hand:[110,84]}),knee:[150,140],kneeF:[120,50],elbow:[90,60],gaze:[.2,-1],gear:[{id:'bench_flat',x0:40,x1:120,y:118}],timing:ST}),
  'looking-at-ceiling':mk([k([100,146],-40,[98,166],{hand:[64,164]}),k([110,138],-55,[98,166],{hand:[66,164]})],{knee:[150,180],elbow:[40,120],gaze:[-.4,-1],gear:[{id:'mat'}],timing:ST}),
  'quadriceps-smr':mk([k([100,142],79,[30,160],{hand:[164,166]}),k([112,142],79,[42,160],{hand:[176,166]})],{knee:[60,190],elbow:[140,180],gaze:[1,.5],gear:[{id:'foam_roller',at:[80,160],r:8}],timing:{total:3.2,down:.45,hold:.05,up:.45}}),
 };
 if(typeof module==='object'&&module.exports)module.exports=P;else root.FMZPoses=Object.assign(root.FMZPoses||{},P);
})(typeof globalThis!=='undefined'?globalThis:this);
