'use strict';
// Pose definitions (own work, FitMetZorge): biceps. Side view, mini-Youri faces right; lying on the back = head left.
// In a curl the elbow stays put and the forearm swings up to the shoulder, so the builders place the elbow
// from an upper-arm angle u and the hand from forearm angles (degrees: 0 = right, 90 = down, -90 = up).
// Three keys per curl (down, forearm level, up) give the round hand path around the elbow.
(function(root){
 const R1=n=>Math.round(n*10)/10,RAD=Math.PI/180;
 const pol=(o,l,a)=>[R1(o[0]+l*Math.cos(a*RAD)),R1(o[1]+l*Math.sin(a*RAD))];
 const add=(p,d)=>[R1(p[0]+d[0]),R1(p[1]+d[1])];
 const mid=(a,b)=>[R1((a[0]+b[0])/2),R1((a[1]+b[1])/2)];
 const elb=(sh,u)=>pol(sh,26,u),hnd=(sh,u,f)=>pol(elb(sh,u),24,f);
 const reach=(sh,h,m=50.5)=>{const v=[h[0]-sh[0],h[1]-sh[1]],l=Math.hypot(v[0],v[1]);return l<=m?h:[R1(sh[0]+v[0]*m/l),R1(sh[1]+v[1]*m/l)];};
 const STRETCH={total:5,down:.4,hold:.3,up:.2};
 const STAND={hip:[118,98],sh:[118,56],foot:[126,168],footF:[110,168],knee:[170,110]};
 const SEAT={hip:[112,120],sh:[112,78],foot:[154,168],knee:[150,100]};
 const lean=(b,deg)=>({...b,sh:pol(b.hip,42,-90+deg)});
 const DB=[{id:'dumbbell',at:'handF',layer:'back'},{id:'dumbbell'}],HAM=[{id:'dumbbell',side:true,angle:90,at:'handF',layer:'back'},{id:'dumbbell',side:true,angle:90}];
 function pose(body,ks,o={}){
  const {knee,...b}=body,keys=ks.map(k=>{const x={...b,...(Array.isArray(k)?{hand:k}:k)};if(o.bar)x.bar=add(x.hand,o.bar);if(o.farHand)x.handF=x.handF||add(x.hand,o.far||[-3,-2]);if(x.handF)x.handF=reach(x.sh,x.handF);return x;});
  const d={gear:o.gear||[],keys,poles:{knee:o.knee||knee||[170,110],elbow:o.elbow||[b.sh[0],b.sh[1]+40]},gaze:o.gaze||[1,.3]};
  for(const k of ['timing','far','footDir','armBeforeHead'])if(o[k]!==undefined)d[k]=o[k];
  return d;}
 // Curl with the elbow kept still. o.F: far hand per key; o.alt: far arm curls the other way (alternating).
 function curl(body,u,fs,o={}){const sh=body.sh,e=elb(sh,u),far=o.far||[-3,-2],shF=add(sh,far);
  const ks=fs.map((f,i)=>{const k={hand:hnd(sh,u,f)};if(o.alt)k.handF=hnd(shF,u,fs[fs.length-1-i]);else if(o.F)k.handF=o.F[i]||o.F[0];if(o.extra)Object.assign(k,o.extra(i,k));return k;});
  return pose(body,ks,{...o,elbow:o.elbow||e});}
 // Lying back on an incline bench, arms hanging straight down.
 const INC={hip:[128,113],sh:pol([128,113],42,-125),foot:[174,168],knee:[172,100]};
 const incGear=[{id:'bench_incline',angle:55,pivot:[121,130],len:90}];
 // Chest on a sloped pad, arms hanging over its top edge.
 function prone(o){const hip=o.hip||[100,120],sh=pol(hip,42,-90+o.lean),t=o.edge||.6;
  const top=add(add(hip,[(sh[0]-hip[0])*t,(sh[1]-hip[1])*t]),pol([0,0],12,o.lean)),c=add(top,pol([0,0],o.len/2,90+o.lean));
  const body={hip,sh,foot:o.foot,footF:o.footF,knee:o.knee};
  return curl(body,90,o.fs,{...o,gear:[{id:'pad',at:c,len:o.len,angle:o.lean-90,leg:true},...o.gear],gaze:[1,.8]});}
 // Preacher bench: seated, upper arm down the slanted pad.
 function preacher(u,fs,o={}){const b=lean(SEAT,o.lean??10),e=elb(b.sh,u),c=add(mid(b.sh,e),pol([0,0],9,u+90));
  return curl({...b,foot:[156,168]},u,fs,{...o,gear:[{id:'seat',at:[106,128]},{id:'pad',at:c,len:38,angle:u,leg:true},...(o.gear||[])],gaze:[1,.5]});}
 const CABLE_LOW={id:'cable_stack',x:192,y:160,at:'hand'};
 const P={
  // Standing barbell and EZ-bar curls
  'barbell-curl':curl(STAND,92,[86,0,-62],{gear:[{id:'barbell',at:'hand',r:15}],armBeforeHead:true}),
  'close-grip-standing-barbell-curl':curl(STAND,90,[88,-5,-72],{far:[-1,-1],gear:[{id:'barbell',at:'hand',r:15}],armBeforeHead:true}),
  'wide-grip-standing-barbell-curl':curl(STAND,97,[84,6,-50],{far:[-8,-4],gear:[{id:'barbell',at:'hand',r:15}],armBeforeHead:true}),
  'close-grip-ez-bar-curl':curl(STAND,90,[86,-4,-68],{far:[-1,-1],gear:[{id:'ez_bar',at:'hand'}],armBeforeHead:true}),
  'close-grip-ez-bar-curl-with-band':curl(STAND,90,[88,-2,-64],{far:[-1,-1],gear:[{id:'band',from:[124,170],at:'hand'},{id:'ez_bar',at:'hand'}],armBeforeHead:true}),
  'ez-bar-curl':curl(STAND,93,[86,2,-60],{gear:[{id:'ez_bar',at:'hand'}],armBeforeHead:true}),
  'reverse-barbell-curl':curl(STAND,88,[84,10,-40],{gear:[{id:'barbell',at:'hand',r:14}],armBeforeHead:true}),
  'drag-curl':pose(STAND,[[127,104],[130,86],[129,67]],{elbow:[92,84],gear:[{id:'barbell',at:'hand',r:15}],armBeforeHead:true}),
  'reverse-plate-curls':curl(STAND,88,[86,6,-46],{far:[-1,-1],gear:[{id:'plate',at:'hand',r:12}],armBeforeHead:true}),
  // Standing dumbbell curls
  'dumbbell-bicep-curl':curl(STAND,92,[88,0,-64],{farHand:true,gear:DB,armBeforeHead:true}),
  'dumbbell-alternate-bicep-curl':curl(STAND,92,[88,0,-64],{alt:true,gear:DB,armBeforeHead:true}),
  'alternate-hammer-curl':curl(STAND,90,[90,-4,-70],{alt:true,gear:HAM,armBeforeHead:true}),
  'hammer-curls':curl(STAND,90,[88,-2,-68],{farHand:true,gear:HAM,armBeforeHead:true}),
  'cross-body-hammer-curl':curl(STAND,94,[88,-12,-84],{F:[[118,106]],gear:[{id:'dumbbell',side:true,angle:60}],armBeforeHead:true}),
  'standing-dumbbell-reverse-curl':curl(STAND,90,[86,8,-44],{farHand:true,gear:DB,armBeforeHead:true}),
  'standing-inner-biceps-curl':curl(STAND,98,[84,-2,-58],{farHand:true,far:[-7,-3],gear:DB,armBeforeHead:true}),
  'zottman-curl':curl(STAND,92,[88,-66,-46],{farHand:true,gear:DB,armBeforeHead:true,timing:{total:3.8,down:.45,hold:.08,up:.4}}),
  // Standing cable curls
  'standing-biceps-cable-curl':curl(STAND,92,[86,0,-60],{gear:[{...CABLE_LOW,handle:'bar'}],armBeforeHead:true}),
  'standing-one-arm-cable-curl':curl({...STAND,foot:[134,168],footF:[104,168]},94,[88,4,-56],{F:[[116,104]],gear:[CABLE_LOW],armBeforeHead:true}),
  'reverse-cable-curl':curl(STAND,88,[84,12,-42],{gear:[{...CABLE_LOW,handle:'bar'}],armBeforeHead:true}),
  'cable-hammer-curls-rope-attachment':curl(lean(STAND,3),90,[90,-4,-66],{far:[-1,1],gear:[{...CABLE_LOW,handle:'rope'}],armBeforeHead:true}),
  'high-cable-curls':curl(STAND,-5,[-5,-80,-150],{gear:[{id:'cable_stack',x:196,y:52,at:'hand'}],gaze:[1,-.2]}),
  'overhead-cable-curl':curl(STAND,-25,[-25,-100,-165],{gear:[{id:'cable_stack',x:196,y:24,at:'hand',handle:'bar'}],gaze:[1,-.4]}),
  // Bent over or braced curls
  'standing-concentration-curl':curl({hip:[104,100],sh:pol([104,100],42,-20),foot:[118,168],footF:[100,168],knee:[180,110]},92,[90,0,-100],{F:[[150,128]],gear:[{id:'dumbbell'}],gaze:[1,.6]}),
  'standing-one-arm-dumbbell-curl-over-incline-bench':curl({hip:[96,100],sh:pol([96,100],42,-60),foot:[104,168],footF:[88,168],knee:[170,110]},45,[45,-30,-100],{F:[[128,84]],gear:[{id:'bench_incline',angle:45,pivot:[134.6,92.6],len:40,seat:4},{id:'dumbbell'}],gaze:[1,.4]}),
  'concentration-curls':curl({hip:[110,122],sh:pol([110,122],42,-55),foot:[150,168],knee:[150,100]},70,[95,10,-100],{F:[[150,116]],gear:[{id:'seat',at:[104,130],w:50},{id:'dumbbell'}],gaze:[1,.6]}),
  'seated-close-grip-concentration-barbell-curl':curl({hip:[110,122],sh:pol([110,122],42,-50),foot:[152,168],knee:[150,100]},92,[90,0,-95],{far:[-1,-1],gear:[{id:'seat',at:[104,130],w:50},{id:'barbell',at:'hand',r:14}],gaze:[1,.7]}),
  // Seated
  'seated-dumbbell-curl':curl(SEAT,92,[86,-2,-62],{farHand:true,gear:[{id:'seat',at:[108,128]},...DB],armBeforeHead:true}),
  'seated-dumbbell-inner-biceps-curl':curl(SEAT,98,[84,0,-56],{farHand:true,far:[-7,-3],gear:[{id:'seat',at:[108,128]},...DB],armBeforeHead:true}),
  // Incline bench, arms hanging behind the body
  'incline-dumbbell-curl':curl(INC,90,[90,0,-66],{farHand:true,gear:[...incGear,...DB],gaze:[1,.4]}),
  'alternate-incline-dumbbell-curl':curl(INC,90,[90,0,-66],{alt:true,gear:[...incGear,...DB],gaze:[1,.4]}),
  'incline-hammer-curls':curl(INC,90,[90,-6,-72],{farHand:true,gear:[...incGear,...HAM],gaze:[1,.4]}),
  'incline-inner-biceps-curl':curl(INC,100,[92,-4,-60],{farHand:true,far:[-7,-3],gear:[...incGear,...DB],gaze:[1,.4]}),
  'flexor-incline-dumbbell-curls':curl(INC,94,[92,4,-50],{farHand:true,gear:[...incGear,{id:'dumbbell',side:true,angle:30,at:'handF',layer:'back'},{id:'dumbbell',side:true,angle:30}],gaze:[1,.4]}),
  // Chest on a pad
  'dumbbell-prone-incline-curl':prone({lean:45,len:60,foot:[56,166],knee:[80,180],fs:[90,0,-80],farHand:true,gear:DB,footDir:[0,1]}),
  'barbell-curls-lying-against-an-incline':prone({lean:52,len:64,hip:[96,122],foot:[54,166],knee:[80,180],fs:[90,4,-74],gear:[{id:'barbell',at:'hand',r:14}],footDir:[0,1]}),
  'spider-curl':prone({lean:38,len:40,edge:.7,hip:[104,104],foot:[110,168],footF:[96,168],knee:[170,120],fs:[92,-6,-88],gear:[{id:'ez_bar',at:'hand'}]}),
  // Preacher bench
  'preacher-curl':preacher(42,[60,-10,-80],{gear:[{id:'barbell',at:'hand',r:14}]}),
  'reverse-barbell-preacher-curls':preacher(42,[58,0,-55],{gear:[{id:'ez_bar',at:'hand'}]}),
  'dumbbell-preacher-curls':preacher(46,[64,-8,-78],{farHand:true,gear:DB}),
  'two-arm-dumbbell-preacher-curl':preacher(38,[56,-14,-84],{farHand:true,far:[-5,-2],gear:DB}),
  'one-arm-dumbbell-preacher-curl':preacher(50,[66,-4,-76],{F:[[132,92]],gear:[{id:'dumbbell'}]}),
  'preacher-hammer-dumbbell-curl':preacher(44,[62,-8,-82],{farHand:true,gear:HAM}),
  'zottman-preacher-curl':preacher(44,[62,-80,-56],{F:[[132,92]],gear:[{id:'dumbbell'}],timing:{total:3.8,down:.45,hold:.08,up:.4}}),
  'cable-preacher-curl':preacher(40,[58,-12,-82],{gear:[{id:'cable_stack',x:200,y:150,at:'hand',handle:'bar'}]}),
  'machine-preacher-curls':preacher(48,[62,-10,-80],{lean:6,gear:[{id:'lever',pivot:elb(lean(SEAT,6).sh,48),at:'hand',r:6}]}),
  'machine-bicep-curl':curl(lean(SEAT,4),22,[22,-50,-120],{gear:[{id:'seat',at:[108,128],back:[100,96,-88,56]},{id:'pad',at:[128,98],len:32,angle:22,leg:true},{id:'lever',pivot:elb(lean(SEAT,4).sh,22),at:'hand',r:6}],gaze:[1,.2]}),
  // Lying curls
  'lying-cable-curl':curl({hip:[138,156],sh:[96,156],foot:[188,166],knee:[170,120]},0,[4,-60,-125],{gear:[{id:'mat'},{id:'cable_stack',x:204,y:160,at:'hand',handle:'bar'}],gaze:[0,-1]}),
  'lying-close-grip-bar-curl-on-high-pulley':curl({hip:[138,156],sh:[96,156],foot:[170,168],knee:[160,120]},-115,[-115,-170,150],{far:[-1,-1],gear:[{id:'mat'},{id:'cable_stack',x:34,y:24,at:'hand',handle:'bar'}],gaze:[-.3,-1]}),
  'lying-high-bench-barbell-curl':curl({hip:[100,94],sh:[142,94],foot:[32,98],knee:[64,60]},90,[90,10,-70],{gear:[{id:'bench_flat',x0:28,x1:132,y:104},{id:'barbell',at:'hand',r:13}],gaze:[.3,1],footDir:[0,1]}),
  'lying-supine-dumbbell-curl':curl({hip:[136,106],sh:[93,106],foot:[170,168],knee:[160,80]},95,[90,0,-60],{gear:[{id:'bench_flat'},{id:'dumbbell'}],gaze:[0,-1]}),
  // Rolling and stretching
  'brachialis-smr':{gear:[{id:'mat'},{id:'foam_roller',at:[150,160],r:8}],keys:[{hip:[90,152],sh:[132,152],hand:[180,150],foot:[24,164]},{hip:[100,152],sh:[142,152],hand:[190,150],foot:[34,164]}],poles:{knee:[60,120],elbow:[160,130]},gaze:[.4,1],footDir:[0,1],timing:{total:4,down:.45,hold:.05,up:.45}},
  'seated-biceps':{gear:[{id:'mat'}],keys:[{hip:[116,156],sh:pol([116,156],42,-112),hand:[84,165],foot:[186,164]},{hip:[126,156],sh:pol([126,156],42,-122),hand:[84,165],foot:[196,164]}],poles:{knee:[160,120],elbow:[120,150]},gaze:[1,0],timing:STRETCH},
  'standing-biceps-stretch':{gear:[{id:'rack',x:70,hook:200,top:20}],keys:[{hip:STAND.hip,sh:STAND.sh,foot:STAND.foot,footF:STAND.footF,hand:[82,64]},{hip:[126,98],sh:[127,56],foot:[136,168],footF:[116,168],hand:[82,64]}],poles:{knee:[170,110],elbow:[100,100]},gaze:[1,0],timing:STRETCH},
 };
 if(typeof module==='object'&&module.exports)module.exports=P;else root.FMZPoses=Object.assign(root.FMZPoses||{},P);
})(typeof globalThis!=='undefined'?globalThis:this);
