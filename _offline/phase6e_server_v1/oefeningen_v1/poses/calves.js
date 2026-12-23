'use strict';
// Pose definitions (own work, FitMetZorge): calves. Side view, mini-Youri faces right.
// Calf raises: the ankle point rises only a few units and hip and shoulder rise with it.
(function(root){
 const R1=n=>Math.round(n*10)/10,add=(p,d)=>[R1(p[0]+d[0]),R1(p[1]+d[1])];
 const T=(hip,deg)=>{const a=deg*Math.PI/180;return [R1(hip[0]+42*Math.cos(a)),R1(hip[1]-42*Math.sin(a))];};
 const nape=(hip,deg)=>{const a=deg*Math.PI/180,s=T(hip,deg);return [R1(s[0]-Math.sin(a)*8-Math.cos(a)*2),R1(s[1]-Math.cos(a)*8+Math.sin(a)*2)];};
 // Knee from hip and ankle (same two-bone rule as the rig), to put a pad or bar on top of the knee.
 function knee(h,f,pole){const d=[f[0]-h[0],f[1]-h[1]],n=Math.hypot(d[0],d[1]),u=[d[0]/n,d[1]/n],a=Math.acos((38*38+n*n-36*36)/(2*38*n));
  const c=[a,-a].map(s=>[h[0]+38*(u[0]*Math.cos(s)-u[1]*Math.sin(s)),h[1]+38*(u[0]*Math.sin(s)+u[1]*Math.cos(s))]);
  const k=Math.hypot(c[0][0]-pole[0],c[0][1]-pole[1])<Math.hypot(c[1][0]-pole[0],c[1][1]-pole[1])?c[0]:c[1];return [R1(k[0]),R1(k[1])];}
 const SLOW={total:5,down:.4,hold:.3,up:.2},RAISE={total:2.8,down:.35,hold:.15,up:.35},KNEE=[175,120];
 const B=(hip,deg,hand,foot,x)=>({hip,sh:T(hip,deg),hand,foot,...(x||{})});
 // Standing calf raise: from heel down (drop) to high on the toes (lift). fy is the ankle on the floor or step;
 // on a step the knees give a little so the head stays in the picture.
 function raise(o){const fy=o.fy??168,lift=o.lift??5,drop=o.drop||0,deg=o.deg??88;
  const mk=u=>{const ay=fy-u,hip=[o.hipX??120,R1(96+(fy-168)*.75-u)],sh=T(hip,deg),x={hip,sh,foot:[(o.footX??124)+(u>0?1:0),ay]};
   if(o.grip==='back'){x.bar=nape(hip,deg);x.hand=add(x.bar,[3,3]);}
   else if(o.grip==='db')x.hand=add(sh,[2,46]);
   else if(o.grip==='band')x.hand=add(sh,[9,2]);
   else if(o.grip==='pads'){x.pad=add(sh,[-1,-7]);x.hand=add(sh,[10,-3]);}
   else x.hand=o.hand?add(o.hand,[0,-u]):add(sh,[14,30]);
   if(o.footF)x.footF=add(o.footF,[0,-u]);
   return x;};
  const k=[mk(-drop),mk(lift)];if(o.rock)k.unshift({...mk(0),hip:add(k[0].hip,[-5,0]),sh:T(add(k[0].hip,[-5,0]),deg+5)});
  if(o.rock&&o.grip==='back'){k[0].bar=nape(k[0].hip,deg+5);k[0].hand=add(k[0].bar,[3,3]);}
  return {gear:o.gear||[],keys:k,poles:{knee:KNEE,elbow:o.elbow||[100,110]},gaze:[1,.2],timing:o.timing||RAISE};}
 // Seated calf raise: thigh level, foot on a block, the knee (and what rests on it) rises.
 function seatRaise(o){const hip=o.hip||[100,118],fy=o.fy??156,lift=o.lift??5,pole=[150,80];
  const mk=u=>{const foot=[(o.footX??142)+(u?1:0),fy-u],kn=knee(hip,foot,pole),top=add(kn,[1,-10]),x={hip,sh:T(hip,o.deg??90),foot,top,hand:add(top,o.hand||[-3,3])};
   if(o.footF)x.footF=o.footF;return x;};
  return {gear:[{id:'seat',at:[hip[0],hip[1]+10],w:38},...(o.gear||[])],keys:[mk(0),mk(lift)],poles:{knee:pole,elbow:[110,130]},gaze:[1,.4],timing:RAISE};}
 const P={
 // Stretches en mobiliteit (Youri 2026-12-23): rustig de rek in, vasthouden, rustig terug.
  'knee-to-wall-ankle-stretch':{gear:[{id:'mat'},{id:'wall',x:186}],keys:[{hip:[110,128],sh:[111.5,86],hand:[144,124],foot:[160,166],footF:[72,166]},{hip:[118,128],sh:[120.9,86.1],hand:[152,124],foot:[160,166],footF:[72,166]}],poles:{knee:[170,110],kneeF:[110,190],elbow:[120,150]},footDir:[1,0],gaze:[1,0],timing:{total:3.4,down:0.4,hold:0.15,up:0.35}},
  'step-calf-stretch':{gear:[{id:'box',x0:108,x1:148,y:150},{id:'wall',x:154}],keys:[{hip:[114,78],sh:[114,36],hand:[150,62],foot:[112,145],footF:[124,145]},{hip:[113,84],sh:[113,42],hand:[150,66],foot:[110,154],footF:[124,145]}],poles:{knee:[170,110],kneeF:[170,110],elbow:[130,110]},footDir:[1,-0.5],gaze:[1,0],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  // Standing calf raises
  'standing-barbell-calf-raise':raise({grip:'back',gear:[{id:'barbell',at:'bar'}]}),
  'rocking-standing-calf-raise':raise({grip:'back',lift:6,rock:true,gear:[{id:'barbell',at:'bar',r:15}],timing:{total:3.4,down:.5,hold:.1,up:.3}}),
  'smith-machine-calf-raise':raise({grip:'back',fy:160,drop:3,gear:[{id:'smith',x:96},{id:'box',x0:110,x1:150,y:162},{id:'barbell',at:'bar',r:15}]}),
  'smith-machine-reverse-calf-raises':{gear:[{id:'smith',x:96},{id:'barbell',at:'bar',r:15}],keys:[{hip:[120,96],sh:T([120,96],88),bar:nape([120,96],88),hand:add(nape([120,96],88),[3,3]),foot:[124,168]},{hip:[114,97],sh:T([114,97],93),bar:nape([114,97],93),hand:add(nape([114,97],93),[3,3]),foot:[122,167]}],poles:{knee:KNEE,elbow:[100,110]},gaze:[1,.3],timing:RAISE},
  'standing-dumbbell-calf-raise':raise({grip:'db',fy:160,drop:4,lift:5,gear:[{id:'box',x0:112,x1:150,y:162},{id:'dumbbell',at:'hand',side:true}]}),
  'standing-calf-raises':raise({grip:'pads',fy:160,drop:4,lift:6,elbow:[130,110],gear:[{id:'rack',x:96,top:24,hook:200},{id:'box',x0:112,x1:152,y:162},{id:'pad',at:'pad',len:22,th:10,layer:'front'}]}),
  'calf-raises-with-bands':raise({grip:'band',lift:6,elbow:[130,100],gear:[{id:'band',from:[127,170],at:'hand'}]}),
  'calf-raise-on-a-dumbbell':raise({fy:160,drop:3,lift:5,hand:[154,74],footF:[102,148],gear:[{id:'rack',x:160,top:36,hook:200},{id:'dumbbell',at:[128,165],side:true}],elbow:[130,110]}),
  'donkey-calf-raises':{gear:[{id:'box',x0:150,x1:196,y:132}],keys:[B([112,96],2,[162,130],[118,168]),B([112,90],2,[162,130],[119,162])],poles:{knee:[175,100],elbow:[150,140]},gaze:[.4,1],timing:RAISE},
  // Seated calf raises and presses
  'seated-calf-raise':seatRaise({gear:[{id:'box',x0:128,x1:162,y:158},{id:'lever',pivot:[186,150],at:'top',r:4},{id:'pad',at:'top',len:26,th:9,layer:'front'}],hand:[2,-4]}),
  'barbell-seated-calf-raise':seatRaise({fy:154,lift:6,gear:[{id:'box',x0:126,x1:162,y:156},{id:'barbell',at:'top',r:15}]}),
  'dumbbell-seated-one-leg-calf-raise':seatRaise({hip:[98,118],footX:140,lift:6,footF:[126,168],gear:[{id:'plate',at:[143,162],r:7},{id:'dumbbell',at:'top',r:8}],hand:[-1,-2]}),
  'calf-press':{gear:[{id:'seat',at:[96,130],back:[76,100,-62,56]},{id:'leg_press',angle:-8}],keys:[{hip:[96,120],sh:T([96,120],118),hand:[104,122],foot:[164,114]},{hip:[96,120],sh:T([96,120],118),hand:[104,122],foot:[168,112]}],poles:{knee:[130,80],elbow:[100,150]},gaze:[1,.1],timing:RAISE},
  'calf-press-on-the-leg-press-machine':{gear:[{id:'leg_press',angle:-45,seat:[92,142],backAngle:-55}],keys:[{hip:[98,140],sh:T([98,140],152),hand:[96,134],foot:[146,92]},{hip:[98,140],sh:T([98,140],152),hand:[96,134],foot:[149,89]}],poles:{knee:[140,60],elbow:[90,160]},gaze:[1,-.4],timing:RAISE},
  // Mobility and balance
  // Testronde 4: standing balance without equipment, one knee lifted, a hand near the kitchen counter if needed.
  'single-leg-balance':{keys:[{hip:[122,96],sh:T([122,96],88),hand:[140,90],handF:[106,90],foot:[124,168],footF:[142,138]},{hip:[121,96],sh:T([121,96],90),hand:[146,84],handF:[100,84],foot:[124,168],footF:[144,132]}],
   poles:{knee:[180,120],kneeF:[170,100],elbow:[140,110],elbowF:[100,110]},gaze:[1,.2],timing:{total:5,down:.4,hold:.3,up:.2}},
  'ankle-circles':{gear:[{id:'seat',at:[100,128]}],keys:[B([100,118],90,[104,118],[168,128],{footF:[134,168]}),B([100,118],90,[104,118],[172,132],{footF:[134,168]}),B([100,118],90,[104,118],[168,136],{footF:[134,168]}),B([100,118],90,[104,118],[164,132],{footF:[134,168]})],poles:{knee:[140,90],kneeF:[150,110],elbow:[80,100]},gaze:[1,.6],timing:{total:4,down:.45,hold:0,up:.45}},
  'knee-circles':{keys:[110,114,118,114].map((y,i)=>{const hip=[[112,0],[108,0],[112,0],[116,0]][i][0],h=[hip,y],f=[126,168],kn=knee(h,f,[180,120]);return {hip:h,sh:T(h,42),hand:add(kn,[0,-6]),foot:f,knee:kn};}),poles:{knee:[180,120],elbow:[150,90]},gaze:[1,.6],timing:{total:4,down:.45,hold:0,up:.45}},
  'balance-board':{gear:[{id:'foam_roller',at:[124,166],r:5},{id:'pad',at:[124,160],len:56,th:5}],keys:[{hip:[124,88],sh:T([124,88],86),hand:[166,70],handF:[90,74],foot:[140,157],footF:[108,157]},{hip:[121,89],sh:T([121,89],92),hand:[156,60],handF:[96,82],foot:[140,157],footF:[108,157]}],poles:{knee:[180,100],kneeF:[150,100],elbow:[140,100],elbowF:[100,100]},gaze:[1,.2],timing:{total:3,down:.5,hold:0,up:.5}},
  'foot-smr':{gear:[{id:'foam_roller',at:[142,164],r:5}],keys:[{hip:[118,96],sh:T([118,96],89),hand:[126,94],foot:[134,158],footF:[116,168]},{hip:[118,96],sh:T([118,96],89),hand:[126,94],foot:[150,158],footF:[116,168]}],poles:{knee:[175,110],elbow:[96,80]},gaze:[1,1],timing:{total:3,down:.5,hold:0,up:.5}},
  // Foam rolling
  'calves-smr':{gear:[{id:'foam_roller',at:[164,160],r:7}],keys:[B([108,146],140,[76,166],[180,152],{footF:[176,140]}),B([96,146],140,[64,166],[168,152],{footF:[164,140]})],poles:{knee:[150,120],elbow:[90,150]},footDir:[0,-1],gaze:[1,.4],timing:{total:4,down:.45,hold:.05,up:.45}},
  'anterior-tibialis-smr':{gear:[{id:'foam_roller',at:[96,162],r:7}],keys:[{hip:[110,130],sh:[150,116],hand:[150,166],foot:[76,152]},{hip:[98,130],sh:[138,116],hand:[146,164],foot:[64,152]}],poles:{knee:[110,160],elbow:[170,140]},footDir:[-1,.3],gaze:[.4,1],timing:{total:4,down:.45,hold:.05,up:.45}},
  'peroneals-smr':{gear:[{id:'foam_roller',at:[162,160],r:7}],keys:[{hip:[110,156],sh:[74,140],hand:[80,166],foot:[180,151],footF:[176,164]},{hip:[122,156],sh:[86,140],hand:[92,166],foot:[192,151],footF:[188,164]}],poles:{knee:[150,130],elbow:[60,170]},footDir:[0,-1],gaze:[1,.4],timing:{total:4,down:.45,hold:.05,up:.45}},
  // Stretches
  'calf-stretch-hands-against-wall':{gear:[{id:'rack',x:172,top:20,hook:200}],keys:[B([104,108],62,[170,80],[66,168],{footF:[140,168]}),B([112,112],52,[170,80],[66,168],{footF:[140,168]})],poles:{knee:[100,60],kneeF:[190,100],elbow:[150,140]},gaze:[1,0],timing:SLOW},
  'calf-stretch-elbows-against-wall':{gear:[{id:'rack',x:172,top:20,hook:200}],keys:[B([104,110],62,[168,70],[62,168],{footF:[138,168]}),B([110,112],52,[168,66],[62,168],{footF:[138,168]})],poles:{knee:[100,60],kneeF:[190,100],elbow:[150,150]},gaze:[1,0],timing:SLOW},
  'standing-gastrocnemius-calf-stretch':{keys:[B([104,106],86,[122,104],[70,168],{footF:[140,168]}),B([112,110],70,[140,112],[70,168],{footF:[140,168]})],poles:{knee:[100,60],kneeF:[200,110],elbow:[100,110]},gaze:[1,.3],timing:SLOW},
  'standing-soleus-and-achilles-stretch':{keys:[B([110,100],88,[116,98],[80,168],{footF:[142,168]}),B([110,118],84,[120,114],[80,168],{footF:[142,168]})],poles:{knee:[180,100],kneeF:[200,110],elbow:[100,110]},gaze:[1,.3],timing:SLOW},
  'posterior-tibialis-stretch':{keys:[B([116,100],88,[134,104],[100,168],{footF:[142,168]}),B([122,122],80,[146,124],[100,168],{footF:[142,168]})],poles:{knee:[180,90],kneeF:[200,100],elbow:[120,110]},gaze:[1,.5],timing:SLOW},
  'seated-calf-stretch':{gear:[{id:'mat'}],keys:[B([96,160],80,[140,150],[168,162]),B([96,160],40,[168,152],[168,162])],poles:{knee:[130,120],elbow:[130,180]},footDir:[0,-1],gaze:[1,.4],timing:SLOW},
  'peroneals-stretch':{gear:[{id:'mat'}],keys:[B([100,160],70,[138,150],[138,158],{footF:[172,162]}),B([100,160],62,[136,144],[136,152],{footF:[172,162]})],poles:{knee:[130,100],kneeF:[130,120],elbow:[140,150]},gaze:[1,.6],timing:SLOW},
 };
 if(typeof module==='object'&&module.exports)module.exports=P;else root.FMZPoses=Object.assign(root.FMZPoses||{},P);
})(typeof globalThis!=='undefined'?globalThis:this);
