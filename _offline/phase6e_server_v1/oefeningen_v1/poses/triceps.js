'use strict';
// Pose definitions (own work, FitMetZorge): triceps. Side view, mini-Youri faces right; lying on the back = head left.
// Most triceps work keeps the elbow still and swings only the forearm, so the builders place the elbow
// from an upper-arm angle and the hand from forearm angles (degrees: 0 = right, 90 = down, -90 = up).
(function(root){
 const R1=n=>Math.round(n*10)/10,RAD=Math.PI/180;
 const pol=(o,l,a)=>[R1(o[0]+l*Math.cos(a*RAD)),R1(o[1]+l*Math.sin(a*RAD))];
 const add=(p,d)=>[R1(p[0]+d[0]),R1(p[1]+d[1])];
 const ang=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0])/RAD;
 const elb=(sh,u)=>pol(sh,26,u),hnd=(sh,u,f)=>pol(elb(sh,u),24,f);
 // keep a hand within arm's reach of the shoulder
 const reach=(sh,h,m=50.5)=>{const v=[h[0]-sh[0],h[1]-sh[1]],l=Math.hypot(v[0],v[1]);return l<=m?h:[R1(sh[0]+v[0]*m/l),R1(sh[1]+v[1]*m/l)];};
 const STRETCH={total:5,down:.4,hold:.3,up:.2};
 // Bodies. Standing, standing low for overhead work (so the hands stay in the picture), seated.
 const BODY={
  stand:{hip:[118,98],sh:[118,56],foot:[126,168],footF:[110,168],knee:[170,110]},
  over:{hip:[116,108],sh:[116,66],foot:[142,168],footF:[90,168],knee:[170,110]},
  seat:{hip:[112,120],sh:[112,78],foot:[154,168],knee:[150,100]},
 };
 const lean=(b,deg)=>({...b,sh:pol(b.hip,42,-90+deg)});
 // Generic: a body plus a list of keys (hand points or objects).
 function pose(body,ks,o={}){
  const {knee,...b}=body,keys=ks.map(k=>{const x={...b,...(Array.isArray(k)?{hand:k}:k)};if(o.bar)x.bar=add(x.hand,o.bar);if(o.farHand)x.handF=x.handF||add(x.hand,o.far||[-3,-2]);if(x.handF)x.handF=reach(x.sh,x.handF);return x;});
  const d={gear:o.gear||[],keys,poles:{knee:o.knee||knee||[170,110],elbow:o.elbow||[b.sh[0],b.sh[1]+40]},gaze:o.gaze||[1,0]};
  for(const k of ['timing','far','footDir','armBeforeHead'])if(o[k]!==undefined)d[k]=o[k];
  return d;}
 // Elbow kept still: upper arm angle u, forearm angle per key. The pole is the elbow itself.
 function iso(body,u,fs,o={}){const sh=body.sh,e=elb(sh,u);
  const ks=fs.map((f,i)=>{const k={hand:hnd(sh,u,f)};if(o.F)k.handF=o.F[i]||o.F[0];if(o.extra)Object.assign(k,o.extra(i,k));return k;});
  return pose(body,ks,{...o,elbow:o.elbow||add(e,o.eo||[0,0])});}
 // Lying on a bench or the floor. n = the direction the chest faces.
 const BED={
  flat:{hip:[136,106],sh:[93,106],foot:[170,168],knee:[160,80],gear:[{id:'bench_flat'}],gaze:[0,-1]},
  incline:{hip:[132,111],sh:[98,87],foot:[180,168],knee:[175,95],gear:[{id:'bench_incline'}],gaze:[.3,-1]},
  decline:{hip:[146,98],sh:[106,111],foot:[178,104],knee:[170,70],gear:[{id:'bench_decline'}],gaze:[-.2,-1]},
  floor:{hip:[138,156],sh:[96,156],foot:[170,168],knee:[160,120],gear:[{id:'mat'}],gaze:[0,-1]},
 };
 const norm=b=>ang(b.hip,b.sh)+90,toHip=b=>ang(b.sh,b.hip);
 // Lying extension: upper arm tilted du from straight up, forearm from ft (top) to fb (bottom), relative to n.
 function ext(bed,o){const b=BED[bed],n=norm(b),fs=[n+o.ft,...(o.fm!==undefined?[n+o.fm]:[]),n+o.fb];
  return iso({hip:b.hip,sh:b.sh,foot:b.foot,knee:b.knee},n+o.du,fs,{...o,gear:[...(o.base===false?[]:b.gear),...(o.gear||[])],gaze:o.gaze||b.gaze});}
 // Lying press: top = arms straight up, bottom = touch point on the chest (along = towards hips, up = off the chest).
 function press(bed,o){const b=BED[bed],n=norm(b),th=toHip(b);
  const top=pol(b.sh,o.reach||48,n+(o.ta||4)),bot=add(pol(b.sh,o.along??10,th),pol([0,0],o.up??15,n));
  let ks=[top,bot];if(o.from==='bottom')ks=[bot,top];
  const body={hip:b.hip,sh:b.sh,foot:o.foot||b.foot,knee:b.knee};
  return pose(body,ks,{...o,gear:[...b.gear,...(o.gear||[])],gaze:b.gaze,elbow:o.elbow||add(b.sh,pol([0,0],32,th+38))});}
 // Push-up family: straight line from the feet through hip to shoulder.
 function pushup(o){const hy=o.handY??166,fy=o.footY??166,hx=o.handX??142,ty=o.topY??(hy-45);
  // Straight legs (Youri 2026-12-23): feet placed so feet to shoulders is torso plus full leg; lower, the shoulders swing forward.
  const LL=42+73.75,dy=fy-ty,foot=[Math.round(hx-(o.back||2)-Math.sqrt(Math.max(0,LL*LL-dy*dy))),fy];
  const at=shY=>{const sh=[Math.round((foot[0]+Math.sqrt(Math.max(0,LL*LL-(fy-shY)**2)))*10)/10,shY],v=[sh[0]-foot[0],sh[1]-foot[1]],l=Math.hypot(v[0],v[1]),t=1-42/l;return {hip:[R1(foot[0]+v[0]*t),R1(foot[1]+v[1]*t)],sh,hand:[hx,hy],foot};};
  return {gear:o.gear||[{id:'mat'}],keys:[at(ty),at(o.botY??(hy-18))],poles:{knee:[90,100],elbow:o.elbow},gaze:[1,1],footDir:[.3,1],far:o.far};}
 // Dips between bars or rings: hands stay, body sinks.
 function dip(o){const hand=o.hand||[124,98],a=(o.lean||0);
  const body=(hy,dx)=>{const sh=[hand[0]-2+dx,hy],hip=pol(sh,42,90+a);return {hip,sh,foot:add(hip,o.foot||[-24,30])};};
  const k0={...body(o.top??52,-a*.15),hand},k1={...body(o.bot??80,-a*.5),hand:add(hand,o.slide||[0,0])};
  return {gear:o.gear,keys:[k0,k1],poles:{knee:[150,150],elbow:[70,100]},gaze:[1,a>8?.4:.1],armBeforeHead:true,timing:o.timing};}
 // Bent-over kickback: upper arm along the body pointing back, forearm from hanging to straight back.
 function kick(body,o){const back=toHip(body)+(o.up||0);return iso(body,back,[90,back],{...o,eo:[0,-2]});}
 const P={
  // Presses lying down
  'bench-press-powerlifting':press('flat',{bar:[0,-1],along:12,up:16,foot:[150,168],far:[-5,-3],gear:[{id:'rack'},{id:'barbell',at:'bar'}]}),
  'bench-press-with-chains':press('flat',{bar:[0,-1],along:11,up:15,gear:[{id:'rack'},{id:'barbell',at:'bar',chains:34}]}),
  'board-press':press('flat',{bar:[0,-1],along:12,up:27,far:[-2,-1],gear:[{id:'rack'},{id:'pad',at:[105,88],len:22,th:8,layer:'front'},{id:'barbell',at:'bar'}]}),
  'close-grip-barbell-bench-press':press('flat',{bar:[0,-1],along:16,up:14,far:[-1,-1],elbow:[122,136],gear:[{id:'rack'},{id:'barbell',at:'bar'}]}),
  'close-grip-dumbbell-press':press('flat',{along:15,up:16,ta:6,far:[-1,-1],elbow:[124,134],gear:[{id:'dumbbell',side:true,angle:0}]}),
  'close-grip-ez-bar-press':press('flat',{bar:[0,-1],along:15,up:15,ta:2,far:[-2,-1],elbow:[120,136],gear:[{id:'ez_bar',at:'bar'}]}),
  'reverse-triceps-bench-press':press('flat',{bar:[0,-1],along:21,up:13,ta:8,far:[-2,-1],elbow:[128,130],gear:[{id:'rack'},{id:'barbell',at:'bar'}]}),
  'reverse-band-bench-press':press('flat',{bar:[0,-1],along:12,up:15,gear:[{id:'rack',top:20},{id:'band',from:[104,14],at:'bar'},{id:'barbell',at:'bar'}]}),
  'pin-presses':press('flat',{bar:[0,-1],from:'bottom',along:12,up:25,gear:[{id:'rack',x:84,hook:88,top:30},{id:'barbell',at:'bar'}]}),
  'smith-machine-close-grip-bench-press':press('flat',{bar:[0,-1],along:16,up:14,ta:0,far:[-1,-1],elbow:[122,136],gear:[{id:'smith',x:74},{id:'barbell',at:'bar',r:15}]}),
  'jm-press':{...pose({hip:[136,106],sh:[93,106],foot:[170,168]},[[95,58],[96,84]],{bar:[0,-1],gear:[{id:'bench_flat'},{id:'rack'},{id:'barbell',at:'bar'}],elbow:[134,92],knee:[160,80],gaze:[0,-1]})},
  'floor-press':press('floor',{bar:[0,-1],along:10,up:19,gear:[{id:'barbell',at:'bar'}]}),
  'floor-press-with-chains':press('floor',{bar:[0,-1],along:12,up:20,ta:2,far:[-4,-2],gear:[{id:'barbell',at:'bar',chains:28}]}),
  'one-arm-floor-press':(()=>{const d=press('floor',{bar:[0,-1],along:10,up:19,ta:6,gear:[{id:'barbell',at:'bar',r:12}]});for(const k of d.keys)k.handF=[116,150];return d;})(),
  'dumbbell-floor-press':press('floor',{along:9,up:18,ta:5,farHand:true,gear:[{id:'dumbbell',at:'handF',layer:'back'},{id:'dumbbell'}]}),
  'supine-chest-throw':(()=>{const b=BED.floor,c=[106,138],t=[99,110];return {gear:[{id:'mat'},{id:'medicine_ball',at:'bar'}],
   keys:[{hip:b.hip,sh:b.sh,foot:b.foot,hand:c,bar:add(c,[0,-8])},{hip:b.hip,sh:b.sh,foot:b.foot,hand:t,bar:add(t,[0,-9])},{hip:b.hip,sh:b.sh,foot:b.foot,hand:t,bar:add(t,[0,-40])}],
   poles:{knee:b.knee,elbow:[126,170]},gaze:[0,-1],timing:{total:2.6,down:.3,hold:.08,up:.4}};})(),
  'decline-close-grip-bench-to-skull-crusher':(()=>{const b=BED.decline,n=norm(b),top=pol(b.sh,48,n+3),chest=add(pol(b.sh,14,toHip(b)),pol([0,0],14,n)),skull=hnd(b.sh,n-10,n-108);
   return {gear:[{id:'bench_decline'},{id:'barbell',at:'bar',r:15}],keys:[top,chest,top,skull].map(h=>({hip:b.hip,sh:b.sh,foot:b.foot,hand:h,bar:add(h,[0,-1])})),poles:{knee:b.knee,elbow:[170,70]},gaze:b.gaze,far:[-1,-1],timing:{total:4.4,down:.45,hold:.05,up:.4}};})(),
  // Lying extensions (skull crushers and friends)
  'dumbbell-skullcrusher':ext('flat',{du:-8,ft:-4,fb:-110,farHand:true,far:[-2,-1],gear:[{id:'dumbbell',side:true,angle:90,at:'handF',layer:'back'},{id:'dumbbell',side:true,angle:90}]}),
  'ez-bar-skullcrusher':ext('flat',{du:-10,ft:-6,fb:-106,bar:[0,-1],gear:[{id:'ez_bar',at:'bar'}]}),
  'lying-triceps-press':ext('flat',{du:-16,ft:-20,fb:-112,bar:[0,-1],far:[-2,-1],gear:[{id:'ez_bar',at:'bar'}]}),
  'lying-close-grip-barbell-triceps-extension-behind-the-head':ext('flat',{du:-35,ft:-25,fb:-105,bar:[0,-1],far:[-1,-1],gear:[{id:'barbell',at:'bar',r:14}]}),
  'lying-close-grip-barbell-triceps-press-to-chin':ext('flat',{du:22,ft:8,fb:-118,bar:[0,-1],far:[-1,-1],gear:[{id:'ez_bar',at:'bar'}]}),
  'lying-dumbbell-tricep-extension':ext('flat',{du:-12,ft:-6,fb:-130,farHand:true,gear:[{id:'dumbbell',side:true,angle:0,at:'handF',layer:'back'},{id:'dumbbell',side:true,angle:0}]}),
  'dumbbell-tricep-extension-pronated-grip':ext('flat',{du:0,ft:0,fb:-96,farHand:true,far:[-4,-2],gear:[{id:'dumbbell',at:'handF',layer:'back'},{id:'dumbbell'}]}),
  'chain-handle-extension':ext('flat',{du:-6,ft:-2,fb:-102,gear:[{id:'barbell',at:'hand',r:7,chains:26}]}),
  'one-arm-pronated-dumbbell-triceps-extension':ext('flat',{du:0,ft:-2,fb:-133,F:[[120,96]],gear:[{id:'dumbbell'}]}),
  'one-arm-supinated-dumbbell-triceps-extension':ext('flat',{du:20,ft:12,fb:-150,F:[[120,96]],gear:[{id:'dumbbell'}]}),
  'tate-press':(()=>{const b=BED.flat;return pose({hip:b.hip,sh:b.sh,foot:b.foot,knee:b.knee},[pol(b.sh,48,-86),[107,90]],{farHand:true,far:[-2,-1],gear:[{id:'bench_flat'},{id:'dumbbell',at:'handF',layer:'back'},{id:'dumbbell'}],elbow:[100,52],gaze:[0,-1]});})(),
  'decline-dumbbell-triceps-extension':ext('decline',{du:-10,ft:-5,fb:-108,farHand:true,gear:[{id:'dumbbell',side:true,angle:70,at:'handF',layer:'back'},{id:'dumbbell',side:true,angle:70}]}),
  'decline-ez-bar-triceps-extension':ext('decline',{du:-16,ft:-10,fb:-112,bar:[0,-1],gear:[{id:'ez_bar',at:'bar'}]}),
  'incline-barbell-triceps-extension':ext('incline',{du:-25,ft:-15,fb:-112,bar:[0,-1],gear:[{id:'barbell',at:'bar',r:14}]}),
  'cable-incline-triceps-extension':ext('incline',{du:-20,ft:-10,fb:-116,gear:[{id:'cable_stack',x:26,y:150,at:'hand',handle:'bar'}]}),
  'cable-lying-triceps-extension':ext('flat',{du:-14,ft:-8,fb:-112,gear:[{id:'cable_stack',x:26,y:160,at:'hand',handle:'bar'}]}),
  'low-cable-triceps-extension':ext('flat',{du:-22,ft:-16,fb:-122,far:[-2,0],gear:[{id:'cable_stack',x:26,y:112,at:'hand',handle:'rope'}]}),
  'band-skull-crusher':ext('floor',{du:-10,ft:-5,fb:-110,gear:[{id:'band',from:[30,164],at:'hand'}]}),
  // Overhead extensions, standing and seated: elbows up by the head, hands drop behind the head
  'standing-dumbbell-triceps-extension':iso(BODY.over,-100,[-78,112],{far:[-1,-1],gear:[{id:'dumbbell',side:true,angle:0}],armBeforeHead:true}),
  'standing-one-arm-dumbbell-triceps-extension':iso(BODY.over,-96,[-84,122],{F:[[122,104]],gear:[{id:'dumbbell'}],armBeforeHead:true}),
  'standing-overhead-barbell-triceps-extension':iso(BODY.over,-104,[-64,104],{bar:[0,-1],far:[-6,-3],gear:[{id:'barbell',at:'bar',r:13}],armBeforeHead:true}),
  'seated-triceps-press':iso(BODY.seat,-98,[-82,112],{far:[-1,-1],gear:[{id:'seat',at:[108,128],back:[100,96,-90,56]},{id:'dumbbell',side:true,angle:0}],armBeforeHead:true}),
  'dumbbell-one-arm-triceps-extension':iso(BODY.seat,-94,[-88,126],{F:[[134,118]],gear:[{id:'seat',at:[108,128]},{id:'dumbbell'}],armBeforeHead:true}),
  'standing-low-pulley-one-arm-triceps-extension':iso(BODY.over,-98,[-82,118],{F:[[120,104]],gear:[{id:'cable_stack',x:26,y:160,at:'hand'}],armBeforeHead:true}),
  'triceps-overhead-extension-with-rope':iso(lean(BODY.over,10),-92,[-72,128],{far:[-1,0],gear:[{id:'cable_stack',x:26,y:160,at:'hand',handle:'rope'}],armBeforeHead:true}),
  'speed-band-overhead-triceps':iso(BODY.over,-102,[-86,108],{gear:[{id:'band',from:[64,168],at:'hand'}],armBeforeHead:true,timing:{total:1.8,down:.28,hold:.02,up:.28}}),
  'standing-towel-triceps-extension':iso(BODY.over,-100,[-82,110],{F:[[104,112]],gear:[{id:'band',from:[104,112],at:'hand'}],armBeforeHead:true}),
  // Facing away from the cable or sled, leaning forward, pressing forward and up from behind the head
  'overhead-triceps-extension':iso({hip:[104,104],sh:pol([104,104],42,-65),foot:[140,168],footF:[80,168],knee:[170,110]},-70,[140,-55],{far:[-1,0],gear:[{id:'cable_stack',x:26,y:62,at:'hand',handle:'rope'}],armBeforeHead:true}),
  'sled-overhead-triceps-extension':iso({hip:[112,106],sh:pol([112,106],42,-58),foot:[154,168],footF:[84,166],knee:[180,110]},-62,[150,-40],{far:[-2,-1],gear:[{id:'sled',x:24},{id:'straps',from:[52,150],at:'hand'}],armBeforeHead:true}),
  'kneeling-cable-triceps-extension':iso({hip:[96,130],sh:pol([96,130],42,-40),foot:[56,166],knee:[92,178]},-4,[-150,-6],{far:[-2,-1],gear:[{id:'bench_flat',x0:142,x1:204,y:112},{id:'cable_stack',x:26,y:28,at:'hand',handle:'bar'}],footDir:[-.2,1],gaze:[1,.2]}),
  // Pushdowns at the cable: elbows at the sides, forearm from chest height straight down
  'triceps-pushdown':iso(lean(BODY.stand,8),88,[-32,84],{gear:[{id:'cable_stack',x:192,y:28,at:'hand',handle:'bar'}],armBeforeHead:true}),
  'triceps-pushdown-rope-attachment':iso(lean(BODY.stand,10),90,[-26,102],{far:[-1,1],gear:[{id:'cable_stack',x:192,y:28,at:'hand',handle:'rope'}],armBeforeHead:true}),
  'triceps-pushdown-v-bar-attachment':iso(lean(BODY.stand,13),86,[-46,86],{far:[-1,-1],gear:[{id:'cable_stack',x:192,y:28,at:'hand'},{id:'bars',at:'hand'}],armBeforeHead:true}),
  'reverse-grip-triceps-pushdown':iso(lean(BODY.stand,4),92,[-14,80],{gear:[{id:'cable_stack',x:192,y:28,at:'hand',handle:'bar'}],armBeforeHead:true}),
  'cable-one-arm-tricep-extension':iso({...lean(BODY.stand,6),foot:[136,168],footF:[102,168]},90,[-40,90],{F:[[114,104]],gear:[{id:'cable_stack',x:192,y:28,at:'hand'}],armBeforeHead:true}),
  // Machines, seated
  'dip-machine':pose({...BODY.seat,sh:pol(BODY.seat.hip,42,-86)},[[118,96],[118,124]],{elbow:[80,100],gear:[{id:'seat',at:[108,128],back:[100,96,-88,56]},{id:'machine_press',at:'hand',pivot:[64,70],seat:[300,300]}],armBeforeHead:true}),
  'machine-triceps-extension':iso(BODY.seat,14,[-100,14],{eo:[0,4],gear:[{id:'seat',at:[108,128],back:[100,96,-90,56]},{id:'pad',at:[124,94],len:30,angle:14,leg:true},{id:'lever',pivot:elb(BODY.seat.sh,14),at:'hand',r:6}],armBeforeHead:true}),
  'press-triceps-machine':iso(lean(BODY.seat,8),55,[-84,52],{eo:[-2,2],gear:[{id:'seat',at:[108,128]},{id:'pad',at:[124,98],len:32,angle:55,leg:true},{id:'lever',pivot:elb(lean(BODY.seat,8).sh,55),at:'hand',r:6}],armBeforeHead:true}),
  // Dips
  'dips-triceps-version':dip({gear:[{id:'dip_bars',at:[124,98]}]}),
  'parallel-bar-dip':dip({lean:16,bot:84,foot:[-20,32],gear:[{id:'dip_bars',at:[124,98]}]}),
  'ring-dips':dip({lean:6,bot:82,slide:[-4,2],gear:[{id:'straps',from:[126,14],at:'hand'}]}),
  'bench-dips':{gear:[{id:'bench_flat',x0:36,x1:100,y:118}],keys:[{hip:[106,120],sh:[104,78],hand:[94,116],foot:[160,168]},{hip:[104,146],sh:[102,104],hand:[94,116],foot:[160,168]}],poles:{knee:[150,110],elbow:[66,100]},gaze:[1,0],armBeforeHead:true},
  'weighted-bench-dip':{gear:[{id:'bench_flat',x0:36,x1:100,y:118},{id:'bench_flat',x0:160,x1:212,y:118},{id:'plate',at:'lap',r:11}],keys:[{hip:[106,118],sh:[104,76],hand:[94,116],foot:[174,114],lap:[122,110]},{hip:[106,140],sh:[103,98],hand:[94,116],foot:[174,114],lap:[122,132]}],poles:{knee:[140,70],elbow:[66,100]},gaze:[1,0],footDir:[.3,-1],armBeforeHead:true},
  // Bodyweight presses
  'body-up':{gear:[{id:'mat'}],keys:[{hip:[96.6,153.3],sh:[138,146],hand:[158,165],foot:[24,166]},{hip:[92.7,139.2],sh:[131.9,124],hand:[158,165],foot:[24,166]}],poles:{knee:[90,100],elbow:[140,180]},gaze:[1,1],footDir:[.3,1]},
  'body-tricep-press':(()=>{const foot=[70,168],hand=[178,110],at=sh=>{const v=[sh[0]-foot[0],sh[1]-foot[1]],l=Math.hypot(v[0],v[1]),t=1-42/l;return {hip:[R1(foot[0]+v[0]*t),R1(foot[1]+v[1]*t)],sh,hand,foot};};
   return {gear:[{id:'smith',x:196},{id:'barbell',at:'hand',r:6}],keys:[at([148,82]),at([164,104])],poles:{knee:[110,120],elbow:[180,160]},gaze:[1,.6],footDir:[.3,1]};})(),
  'close-grip-push-up-off-of-a-dumbbell':pushup({handY:156,handX:140,back:4,elbow:[112,160],far:[-1,0],gear:[{id:'mat'},{id:'dumbbell',side:true,angle:0,at:[140,162]}]}),
  'incline-push-up-close-grip':pushup({handY:126,handX:150,footX:62,topY:90,botY:110,back:4,elbow:[118,130],far:[-1,0],gear:[{id:'bench_flat',x0:140,x1:200,y:130}]}),
  'push-ups-close-triceps-position':pushup({handX:142,back:3,elbow:[110,160],far:[-1,0]}),
  'tr-ceps-push-up':pushup({handX:136,back:-6,botY:150,elbow:[150,140],far:[0,0]}),
  // Kickbacks, bent over
  'standing-bent-over-two-arm-dumbbell-triceps-extension':kick({hip:[100,100],sh:pol([100,100],42,-15),foot:[112,168],footF:[96,168],knee:[170,120]},{farHand:true,gear:[{id:'dumbbell',at:'handF',layer:'back'},{id:'dumbbell'}],gaze:[1,.5]}),
  'standing-bent-over-one-arm-dumbbell-triceps-extension':kick({hip:[100,98],sh:pol([100,98],42,-25),foot:[116,168],footF:[96,168],knee:[170,120]},{up:-4,F:[[136,112]],gear:[{id:'dumbbell'}],gaze:[1,.5]}),
  'seated-bent-over-two-arm-dumbbell-triceps-extension':kick({hip:[100,120],sh:pol([100,120],42,-32),foot:[150,168],knee:[150,90]},{farHand:true,gear:[{id:'seat',at:[100,128],w:50},{id:'dumbbell',at:'handF',layer:'back'},{id:'dumbbell'}],gaze:[1,.6]}),
  'seated-bent-over-one-arm-dumbbell-triceps-extension':kick({hip:[100,120],sh:pol([100,120],42,-40),foot:[152,168],knee:[150,90]},{up:-6,F:[[138,118]],gear:[{id:'seat',at:[100,128],w:50},{id:'dumbbell'}],gaze:[1,.6]}),
  'tricep-dumbbell-kickback':kick({hip:[104,104],sh:pol([104,104],42,-5),foot:[100,168],footF:[72,112],knee:[130,140]},{F:[[150,114]],gear:[{id:'bench_flat',x0:66,x1:164,y:118},{id:'dumbbell'}],gaze:[1,.6]}),
  // Stretches
  'overhead-triceps':iso(BODY.over,-102,[-86,98],{far:[-1,-1],armBeforeHead:true,timing:STRETCH,gaze:[1,-.2]}),
  'triceps-stretch':iso(BODY.stand,-96,[-80,96],{F:[[124,100],add(elb(BODY.stand.sh,-96),[3,-1])],armBeforeHead:true,timing:STRETCH}),
  'tricep-side-stretch':pose(BODY.stand,[{hand:[150,82],handF:[120,96]},{hand:[128,62],handF:[146,70]}],{elbow:[160,60],timing:STRETCH,armBeforeHead:true}),
 };
 if(typeof module==='object'&&module.exports)module.exports=P;else root.FMZPoses=Object.assign(root.FMZPoses||{},P);
})(typeof globalThis!=='undefined'?globalThis:this);
