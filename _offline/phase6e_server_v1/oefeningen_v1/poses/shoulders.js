'use strict';
// Pose definitions (own work, FitMetZorge): shoulders. Side view, mini-Youri faces right unless lying.
// Hands are given relative to the shoulder (far hand relative to the far shoulder), so every
// exercise is written as "where are the hands compared to the shoulder" in each key.
// Arms out to the sides (lateral raise, reverse fly, T-hold) are drawn as a slight three-quarter
// view: the near arm swings to the front of the picture, the far arm to the back.
(function(root){
 const r1=n=>Math.round(n*10)/10,A=(p,d)=>[r1(p[0]+d[0]),r1(p[1]+d[1])],FAR=[-3,-2];
 // Bodies. Feet at y 170 for standing work so an arm straight overhead still fits in the picture.
 const B={
  st:{hip:[120,98],sh:[121,56],foot:[126,170],footF:[118,170]},      // standing tall
  sp:{hip:[120,100],sh:[123,58],foot:[142,170],footF:[98,170]},      // staggered stance
  dip:{hip:[114,110],sh:[119,69],foot:[128,170],footF:[120,170]},    // knee dip (push press)
  sq:{hip:[108,138],sh:[124,99],foot:[132,170],footF:[126,170]},     // deep squat
  hi:{hip:[100,100],sh:[141,92],foot:[112,170],footF:[106,170]},     // hip hinge, chest over the floor
  se:{hip:[112,120],sh:[113,78],foot:[150,168]},                     // seated upright on a bench
  sf:{hip:[112,158],sh:[114,116],foot:[182,166]},                    // seated on the floor, legs long
  kn:{hip:[120,120],sh:[122,78],foot:[86,168],footF:[80,168]},       // tall kneeling
  inc:{hip:[132,111],sh:[98,87],foot:[180,168]},                     // face up on an incline bench
  pr:{hip:[96,90],sh:[138,90],foot:[26,96],footF:[24,98]},           // face down on a flat bench
  pi:{hip:[92,118],sh:[127,95],foot:[44,168],footF:[40,168]},        // face down on an incline pad
  sl:{hip:[136,146],sh:[94,146],foot:[204,156],footF:[206,164]},     // lying on the side on the floor
 };
 const SEAT={id:'seat',at:[112,127],w:40},SEATB={...SEAT,back:[97,90,-88,70]};
 const PRONE=[{id:'bench_flat',x0:44,x1:150,y:98}],PINC=[{id:'pad',at:[118,122],len:96,angle:-34,leg:true}];
 // One key: body name, near hand (from the shoulder), far hand (from the far shoulder), extras.
 function k(b,h,hF,x={}){const o={...B[b],...(x.body||{})},key={hip:o.hip,sh:o.sh,foot:o.foot};if(o.footF)key.footF=o.footF;
  key.hand=A(o.sh,h);if(hF)key.handF=A(A(o.sh,FAR),hF);for(const n in x.pts||{})key[n]=x.pts[n];return key;}
 // Def: keys, gear and options (elbow / far elbow / knee poles relative to the first key's shoulder).
 function D(keys,gear,o={}){if((gear||[]).some(g=>g.at==='handF'))for(const x of keys)if(!x.handF)x.handF=A(x.hand,FAR);const s=keys[0].sh,d={gear:gear||[],keys,poles:{knee:o.knee||A(keys[0].hip,[40,-30]),elbow:A(s,o.el||[6,40])},gaze:o.gaze||[1,0]};
  if(o.elF)d.poles.elbowF=A(s,o.elF);if(o.kneeF)d.poles.kneeF=o.kneeF;if(o.timing)d.timing=o.timing;if(o.abh!==undefined)d.armBeforeHead=o.abh;
  if(o.fd)d.footDir=o.fd;if(o.far)d.far=o.far;return d;}
 const HOLD={total:5,down:.4,hold:.3,up:.2},SLOW={total:4.2,down:.45,hold:.1,up:.35},FAST={total:2.2,down:.3,hold:.05,up:.35};
 // Shared hand spots (from the shoulder).
 const RACK=[13,0],TOP=[3,-44],EAR=[-3,-15],HANG=[3,46],THIGH=[9,45],TN=[44,6],TF=[-44,6];
 const db=(x={})=>({id:'dumbbell',...x}),kb=(x={})=>({id:'kettlebell',...x}),bb=(x={})=>({id:'barbell',r:13,...x});
 const kbF={id:'kettlebell',at:'handF'},dbF=(x={})=>({id:'dumbbell',at:'handF',...x});
 // Press: bottom and top hand spots, with the body per key.
 const press=(bodies,spots,gear,o={})=>D(bodies.map((b,i)=>k(b,spots[i],o.far&&o.far[i])),gear,{el:[24,34],...o,far:undefined});
 // Laterals and flyes: near and far hands per key.
 const fly=(b,pairs,gear,o)=>D(pairs.map(([h,f,x])=>k(b,h,f,x)),gear,o);
 const lie=(b,pairs,gear,o)=>D(pairs.map(([h,f,x])=>k(b,h,f,x)),gear,{gaze:[0,-1],...o});

 const P={
 // Stretches en mobiliteit (Youri 2026-12-23): rustig de rek in, vasthouden, rustig terug.
  'puppy-stretch':{gear:[{id:'mat'}],keys:[{hip:[96,126],sh:[138,127.5],hand:[142,165],foot:[60,166]},{hip:[96,126],sh:[135.5,140.4],hand:[160,164],foot:[60,166]},{hip:[96,126],sh:[128.2,153],hand:[176,164],foot:[60,166]}],poles:{knee:[96,190],elbow:[150,190]},footDir:[-1,0],gaze:[0.4,1],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  'wall-angels':{view:'front',keys:[{hip:[120,98],sh:[120,56],hand:[86,38],handF:[154,38],foot:[112,170],footF:[128,170]},{hip:[120,98],sh:[120,56],hand:[96,12],handF:[144,12],foot:[112,170],footF:[128,170]}],poles:{elbow:[70,70],elbowF:[170,70]},gaze:[0,0],timing:{total:3.6,down:0.45,hold:0.1,up:0.45}},
  // ---------- Barbell overhead presses ----------
  'standing-military-press':press(['st','st'],[RACK,TOP],[bb({at:'hand'})],{gaze:[1,-.2]}),
  'barbell-shoulder-press':press(['se','se'],[[12,2],[2,-46]],[SEATB,{id:'rack',x:136,hook:74,top:40},bb({at:'hand',r:14})],{gaze:[1,-.2]}),
  'seated-barbell-military-press':press(['se','se'],[[13,-9],[4,-46]],[SEAT,bb({at:'hand',r:12})],{gaze:[1,-.1],el:[20,36]}),
  'standing-barbell-press-behind-neck':press(['st','st'],[[-7,-9],[-1,-45]],[bb({at:'hand',r:12})],{gaze:[1,.35],el:[-12,36]}),
  'push-press':press(['st','dip','st'],[RACK,RACK,TOP],[bb({at:'hand'})],{timing:FAST}),
  'push-press-behind-the-neck':press(['st','dip','st'],[[-7,-9],[-7,-9],[-1,-45]],[bb({at:'hand',r:12})],{gaze:[1,.35],el:[-12,36],timing:FAST}),
  'bradford-rocky-presses':press(['se','se','se'],[[13,-6],[3,-34],[-7,-9]],[SEAT,bb({at:'hand',r:12})],{el:[4,40],timing:SLOW}),
  'standing-bradford-press':press(['st','st','st'],[[13,-5],[2,-33],[-7,-9]],[bb({at:'hand',r:12})],{el:[4,40],timing:SLOW}),
  'clean-and-press':D([
   k('st',[1,47],null,{body:{hip:[96,126],sh:[132,106],foot:[124,170],footF:[118,170]}}),
   k('st',THIGH),k('dip',RACK),k('st',TOP)],[bb({at:'hand',r:16})],{el:[20,38],gaze:[1,.2]}),
  'clean-and-jerk':D([
   k('st',[1,47],null,{body:{hip:[96,126],sh:[132,106],foot:[124,170],footF:[118,170]}}),
   k('st',RACK),k('dip',RACK),k('st',TOP,null,{body:{hip:[116,108],sh:[117,66],foot:[150,170],footF:[80,166]}})],[bb({at:'hand',r:16})],{el:[20,38],timing:{total:4,down:.55,hold:.1,up:.3}}),
  'jerk-balance':D([k('st',RACK,null,{body:{hip:[116,100],sh:[118,58],foot:[130,170],footF:[96,170]}}),
   k('st',TOP,null,{body:{hip:[118,110],sh:[119,68],foot:[158,170],footF:[96,170]}})],[bb({at:'hand'})],{el:[20,36],knee:[170,90]}),
  'rack-delivery':D([k('st',[8,12]),k('dip',[14,-2])],[bb({at:'hand',r:15})],{el:[-14,-24],timing:FAST}),
  'upright-barbell-row':D([k('st',[10,44]),k('st',[12,8])],[bb({at:'hand',r:15})],{el:[-16,-30]}),
  'upright-row':D([k('st',[7,45]),k('st',[10,-5])],[bb({at:'hand',r:12})],{el:[-12,-36],gaze:[1,.2]}),
  'barbell-rear-delt-row':D([k('hi',[2,46]),k('hi',[6,10])],[bb({at:'hand',r:15})],{el:[-6,-40],gaze:[1,1]}),
  'anti-gravity-press':lie('pi',[[[26,14]],[[44,-26]]],[...PINC,bb({at:'hand',r:12})],{el:[20,30],gaze:[1,.2]}),
  'straight-raises-on-incline-bench':lie('pi',[[[-6,46]],[[44,-20]]],[...PINC,bb({at:'hand',r:12})],{el:[30,40],gaze:[1,.3]}),
  'barbell-incline-shoulder-raise':lie('inc',[[[0,-47]],[[0,-47],null,{body:{sh:[101.5,82.1]}}]],[{id:'bench_incline'},bb({at:'hand',r:14})],{el:[30,-10],gaze:[.2,-1],knee:[175,95]}),
  'smith-incline-shoulder-raise':lie('inc',[[[3,-47]],[[3,-47],null,{body:{sh:[101.5,82.1]}}]],[{id:'bench_incline'},{id:'smith',x:99},bb({at:'hand',r:14})],{el:[30,-10],gaze:[.2,-1],knee:[175,95]}),
  'dumbbell-incline-shoulder-raise':lie('inc',[[[-3,-46]],[[-3,-46],null,{body:{sh:[101.5,82.1]}}]],[{id:'bench_incline'},db({at:'hand'})],{el:[30,-10],gaze:[.2,-1],knee:[175,95]}),
  // Landmine jammers: bar end at the shoulder, pivot on the floor in front.
  'landmine-linear-jammer':D([k('dip',[14,2],[14,4]),k('st',[40,-26],[40,-24])],[{id:'lever',pivot:[214,168],at:'hand',r:12}],{el:[20,40],timing:FAST}),
  'single-arm-linear-jammer':D([k('sp',[14,2],[6,30],{body:{hip:[116,108],sh:[124,69],foot:[142,170],footF:[90,170]}}),k('sp',[40,-28],[6,30])],[{id:'lever',pivot:[214,168],at:'hand',r:12}],{el:[20,40],timing:FAST}),
  // ---------- Dumbbell and kettlebell presses ----------
  'dumbbell-shoulder-press':press(['se','se'],[EAR,[2,-46]],[SEATB,db({at:'hand'})],{el:[10,40]}),
  'seated-dumbbell-press':press(['se','se'],[[6,-6],[6,-45]],[SEAT,db({at:'hand',r:8})],{el:[14,40]}),
  'standing-dumbbell-press':press(['st','st'],[EAR,TOP],[db({at:'hand'})],{el:[10,40]}),
  'dumbbell-one-arm-shoulder-press':D([k('st',EAR,[4,36]),k('st',TOP,[4,36])],[db({at:'hand'})],{el:[10,40],elF:[-10,20]}),
  'standing-palms-in-dumbbell-press':press(['st','st'],[[11,-8],[6,-45]],[db({at:'hand',side:true})],{el:[30,30]}),
  'standing-palm-in-one-arm-dumbbell-press':D([k('sp',[11,-8],[2,44]),k('sp',[6,-45],[2,44])],[db({at:'hand',side:true})],{el:[30,30]}),
  'standing-alternating-dumbbell-press':D([k('st',EAR,EAR),k('st',TOP,EAR),k('st',EAR,TOP)],[db({at:'hand'}),dbF()],{el:[10,40],abh:true}),
  'see-saw-press-alternating-side-press':D([k('st',TOP,EAR,{body:{sh:[121,59]}}),k('st',EAR,TOP,{body:{sh:[121,58],hip:[120,98]}})].map((x,i)=>i?{...x,sh:[119,58]}:x),[db({at:'hand'}),dbF()],{el:[10,40],timing:SLOW}),
  'arnold-dumbbell-press':press(['se','se','se'],[[18,-10],[8,-24],[2,-46]],[SEATB,db({at:'hand',side:true,angle:90})],{el:[30,30],timing:SLOW}),
  'kettlebell-arnold-press':press(['sp','sp','sp'],[[18,-10],[8,-24],[2,-46]],[kb({at:'hand'})],{el:[30,30],timing:SLOW}),
  'two-arm-kettlebell-military-press':press(['st','st'],[[12,2],[2,-45]],[kb({at:'hand'})],{el:[26,30]}),
  'alternating-kettlebell-press':D([k('st',[12,2],[12,2]),k('st',[2,-45],[12,2]),k('st',[12,2],[2,-45])],[kb({at:'hand'}),kbF],{el:[26,30],abh:true}),
  'kettlebell-seesaw-press':D([k('sp',[2,-45],[12,2]),k('sp',[12,2],[2,-45])],[kb({at:'hand'}),kbF],{el:[26,30],abh:true}),
  'one-arm-kettlebell-military-press-to-the-side':D([k('st',[12,2],[6,36]),k('st',[4,-45],[6,36],{body:{sh:[118,59]}})],[kb({at:'hand'})],{el:[26,30],gaze:[1,-.3]}),
  'one-arm-kettlebell-para-press':D([k('st',[9,-22],[4,40]),k('st',[3,-45],[4,40])],[kb({at:'hand'})],{el:[30,4]}),
  'kettlebell-seated-press':D([k('sf',[12,2],[30,40]),k('sf',[3,-45],[30,40])],[{id:'mat'},kb({at:'hand'})],{el:[26,30],knee:[150,120]}),
  'double-kettlebell-push-press':press(['st','dip','st'],[[12,2],[12,2],TOP],[kb({at:'hand'}),kbF],{el:[26,30],timing:FAST}),
  'double-kettlebell-jerk':D([k('st',[12,2]),k('dip',[12,2]),k('st',[12,2],null,{body:{foot:[126,164],footF:[118,164],hip:[120,92],sh:[121,50]}}),k('dip',TOP)],[kb({at:'hand'}),kbF],{el:[26,30],timing:FAST}),
  'two-arm-kettlebell-jerk':D([k('st',[12,2]),k('dip',[12,2]),k('sq',[3,-44],null,{body:{hip:[112,124],sh:[122,84],foot:[130,170],footF:[124,170]}}),k('st',TOP)],[kb({at:'hand'}),kbF],{el:[26,30],timing:FAST}),
  'one-arm-kettlebell-push-press':D([k('st',[12,2],[4,40]),k('dip',[12,2],[4,40]),k('st',TOP,[4,40])],[kb({at:'hand'})],{el:[26,30],timing:FAST}),
  'one-arm-kettlebell-jerk':D([k('st',[12,2],[20,-30]),k('dip',[12,2],[20,-30]),k('dip',[3,-44],[24,-30]),k('st',TOP,[20,-30])],[kb({at:'hand'})],{el:[26,30],timing:FAST}),
  'one-arm-kettlebell-split-jerk':D([k('st',[12,2],[30,0]),k('dip',[12,2],[30,0]),k('st',[3,-44],[-40,10],{body:{hip:[116,108],sh:[117,66],foot:[150,170],footF:[80,166]}})],[kb({at:'hand'})],{el:[26,30],timing:FAST}),
  'one-arm-kettlebell-clean-and-jerk':D([k('hi',[-16,44],[6,40]),k('st',[12,2],[6,40]),k('dip',[12,2],[6,40]),k('st',TOP,[6,40])],[kb({at:'hand'})],{el:[26,30],timing:{total:3.6,down:.5,hold:.1,up:.3}}),
  'kettlebell-thruster':D([k('sq',[12,2]),k('st',TOP)],[kb({at:'hand'}),kbF],{el:[26,30],knee:[170,110]}),
  'shoulder-press-with-bands':press(['st','st'],[[10,-4],[3,-45]],[{id:'band',from:[124,170],at:'hand'}],{el:[22,34]}),
  'leverage-shoulder-press':press(['se','se'],[[16,-6],[8,-45]],[{id:'machine_press',at:'hand',pivot:[176,150],seat:[100,127],back:[97,90,-88]}],{el:[26,30]}),
  'machine-shoulder-military-press':press(['se','se'],[[8,-12],[2,-46]],[{id:'machine_press',at:'hand',pivot:[60,24],seat:[100,127],back:[97,90,-88]}],{el:[14,40]}),
  'smith-machine-overhead-shoulder-press':press(['se','se'],[[12,-6],[12,-45]],[SEATB,{id:'smith',x:123},bb({at:'hand',r:14})],{el:[22,36]}),
  'cable-shoulder-press':press(['sp','sp'],[[6,-12],[3,-45]],[{id:'cable_stack',x:60,y:162,at:'hand'}],{el:[14,40]}),
  'seated-cable-shoulder-press':press(['se','se'],[[4,-14],[2,-46]],[SEATB,{id:'cable_stack',x:66,y:160,at:'hand'}],{el:[10,40]}),
  'alternating-cable-shoulder-press':D([k('sp',[5,-13],[5,-13]),k('sp',[3,-45],[5,-13]),k('sp',[5,-13],[3,-45])],[{id:'cable_stack',x:60,y:162,at:'hand'}],{el:[12,40],abh:true}),
  // ---------- Front raises ----------
  'front-dumbbell-raise':D([k('st',THIGH,THIGH),k('st',[47,-4],THIGH),k('st',THIGH,[47,-4])],[db({at:'hand'}),dbF()],{el:[10,46]}),
  'front-two-dumbbell-raise':D([k('st',THIGH),k('st',[47,-6])],[db({at:'hand'})],{el:[10,46]}),
  'front-plate-raise':D([k('st',[12,44]),k('st',[44,-18])],[{id:'plate',at:'hand',r:14}],{el:[10,46]}),
  'front-cable-raise':D([k('sp',[6,45]),k('sp',[47,-2])],[{id:'cable_stack',x:66,y:162,at:'hand'}],{el:[10,46]}),
  'single-dumbbell-raise':D([k('st',[12,44]),k('st',[42,-22])],[db({at:'hand',side:true,angle:90})],{el:[10,46],gaze:[1,-.3]}),
  'dumbbell-raise':D([k('st',[14,26]),k('st',[42,-10])],[db({at:'hand',side:true,angle:90})],{el:[-4,46]}),
  'standing-dumbbell-straight-arm-front-delt-raise-above-head':D([k('st',THIGH),k('st',[47,-6]),k('st',[10,-45])],[db({at:'hand'})],{el:[10,46],gaze:[1,-.4],timing:SLOW}),
  'standing-front-barbell-raise-over-head':D([k('st',[10,44]),k('st',[46,-10]),k('st',[12,-44])],[bb({at:'hand',r:12})],{el:[14,46],gaze:[1,-.4],timing:SLOW}),
  'front-incline-dumbbell-raise':lie('inc',[[[12,46]],[[-2,-47]]],[{id:'bench_incline'},db({at:'hand'})],{el:[-30,20],knee:[175,95]}),
  'dumbbell-scaption':fly('st',[[THIGH,[4,46]],[[42,-18],[30,-34]]],[db({at:'hand',side:true,angle:-60}),dbF({side:true,angle:-60})],{el:[20,40],elF:[0,40]}),
  // ---------- Lateral raises (arms out to the side) ----------
  'lateral-raise':fly('st',[[[4,46],[-2,46]],[TN,TF]],[db({at:'hand'}),dbF()],{el:[22,-30],elF:[-26,-30]}),
  // Seen from the front (Youri 2026-12-22): both arms rise out to the sides, elbows leading, looking at you.
  'side-lateral-raise':{view:'front',gear:[db({at:'hand',r:7}),dbF({r:7})],gaze:[0,0],poles:{elbow:[84,20],elbowF:[156,20]},
   keys:[{hip:[120,98],sh:[120,56],hand:[98,107],handF:[142,107],foot:[109,170],footF:[131,170]},{hip:[120,98],sh:[120,56],hand:[61,57],handF:[179,57],foot:[109,170],footF:[131,170]}]},
  'seated-side-lateral-raise':fly('se',[[[2,40],[-4,40]],[TN,TF]],[SEAT,db({at:'hand'}),dbF()],{el:[22,-30],elF:[-26,-30]}),
  'alternating-deltoid-raise':fly('st',[[[4,46],[-2,46]],[TN,[-2,46]],[[4,46],TF]],[db({at:'hand'}),dbF()],{el:[22,-30],elF:[-26,-30]}),
  'one-arm-side-laterals':D([k('st',[4,46],[30,8],{body:{sh:[123,57]}}),k('st',TN,[30,8],{body:{sh:[123,57]}})],[{id:'rack',x:150,hook:200,top:30},db({at:'hand'})],{el:[22,-30],elF:[20,30]}),
  'power-partials':fly('st',[[[26,38],[-24,38]],[TN,TF]],[db({at:'hand'}),dbF()],{el:[22,-30],elF:[-26,-30],timing:FAST}),
  'cable-lateral-raise':D([k('st',[2,46],[24,30]),k('st',TN,[24,30])],[{id:'cable_stack',x:70,y:164,at:'hand'}],{el:[22,-30],elF:[10,30]}),
  'cable-seated-lateral-raise':D([k('se',[2,40],[30,40]),k('se',TN,[30,40])],[SEAT,{id:'cable_stack',x:60,y:150,at:'hand'}],{el:[22,-30],elF:[16,30]}),
  'standing-low-pulley-deltoid-raise':D([k('sp',[14,40],[20,30]),k('sp',[42,-14],[20,30])],[{id:'cable_stack',x:70,y:164,at:'hand'}],{el:[22,-30],elF:[16,30]}),
  'lateral-raise-with-bands':fly('st',[[[4,46],[-2,46]],[TN,TF]],[{id:'band',from:[127,170],at:'hand'},{id:'band',from:[117,170],at:'handF'}],{el:[22,-30],elF:[-26,-30]}),
  'side-laterals-to-front-raise':fly('st',[[[4,46],[-2,46]],[TN,TF],[[47,-4],[47,-4]]],[db({at:'hand'}),dbF()],{el:[22,-30],elF:[-26,-30],timing:SLOW}),
  'iron-cross':D([k('st',[4,46],[-2,46]),k('sq',[47,0],[47,0]),k('sq',TN,TF)],[db({at:'hand'}),dbF()],{el:[22,-30],elF:[-26,-30],knee:[170,110],timing:SLOW}),
  'crucifix':fly('st',[[[30,30],[-30,30]],[[46,2],[-46,2]]],[{id:'plate',at:'hand',r:12},{id:'plate',at:'handF',r:12}],{el:[22,-30],elF:[-26,-30],timing:HOLD}),
  'cuban-press':D([k('st',[10,40]),k('st',[10,4]),k('st',[4,-22]),k('st',TOP)],[db({at:'hand'})],{el:[-14,-30],timing:SLOW}),
  'dumbbell-one-arm-upright-row':D([k('st',[8,44],[2,44]),k('st',[12,-2],[2,44])],[db({at:'hand',side:true})],{el:[-14,-34]}),
  'smith-machine-one-arm-upright-row':D([k('st',[14,43],[4,40]),k('st',[14,-2],[4,40])],[{id:'smith',x:133},bb({at:'hand',r:14})],{el:[-12,-34]}),
  'lying-one-arm-lateral-raise':lie('sl',[[[40,10],[30,-4]],[[2,-46],[30,-4]]],[{id:'mat'},db({at:'hand'})],{el:[10,-40],timing:SLOW}),
  'one-arm-incline-lateral-raise':lie('inc',[[[40,16],[30,0]],[[-8,-46],[30,0]]],[{id:'bench_incline',angle:45},db({at:'hand'})],{el:[0,-40],knee:[175,95]}),
  // ---------- Rotator cuff: the forearm turns around a still elbow ----------
  'external-rotation':lie('sl',[[[26,24],[30,-4]],[[26,-24],[30,-4]]],[{id:'mat'},db({at:'hand'})],{el:[50,0],timing:SLOW}),
  'external-rotation-with-band':D([k('st',[26,24],[2,44]),k('st',[26,-24],[2,44])],[{id:'band',from:[176,170],post:false,at:'hand'}],{el:[50,0]}),
  'external-rotation-with-cable':D([k('sp',[26,22],[4,40]),k('sp',[26,-26],[4,40])],[{id:'cable_stack',x:196,y:150,at:'hand'}],{el:[50,0]}),
  'internal-rotation-with-band':D([k('st',[26,-24],[2,44]),k('st',[26,24],[2,44])],[{id:'band',from:[200,30],post:true,at:'hand'}],{el:[50,0]}),
  'cable-internal-rotation':D([k('sp',[26,-26],[4,40]),k('sp',[26,22],[4,40])],[{id:'cable_stack',x:196,y:28,at:'hand'}],{el:[50,0]}),
  // ---------- Rear delts ----------
  'reverse-flyes':fly('hi',[[[2,46],[-2,46]],[[44,-10],[-44,-10]]],[db({at:'hand'}),dbF()],{el:[20,-40],elF:[-24,-40],gaze:[1,1]}),
  'reverse-flyes-with-external-rotation':fly('hi',[[[2,46],[-2,46]],[[40,0],[-40,0]],[[30,-30],[-30,-30]]],[db({at:'hand'}),dbF()],{el:[30,30],elF:[-30,30],gaze:[1,1],timing:SLOW}),
  'bent-over-dumbbell-rear-delt-raise-with-head-on-bench':fly('hi',[[[0,46],[-2,46]],[[42,-14],[-42,-14]]].map(([h,f])=>[h,f,{body:{hip:[98,102],sh:[138,90]}}]),[{id:'pad',at:[172,104],len:30,angle:-20,leg:true},db({at:'hand'}),dbF()],{el:[20,-40],elF:[-24,-40],gaze:[0,1]}),
  'seated-bent-over-rear-delt-raise':fly('se',[[[0,40],[-2,40]],[[40,-12],[-40,-12]]].map(([h,f])=>[h,f,{body:{hip:[112,120],sh:[148,98]}}]),[SEAT,db({at:'hand'}),dbF()],{el:[20,-40],elF:[-24,-40],gaze:[1,1]}),
  'bent-over-low-pulley-side-lateral':D([k('hi',[-4,44],[20,30]),k('hi',[40,-14],[20,30])],[{id:'cable_stack',x:60,y:164,at:'hand'}],{el:[20,-40],elF:[20,30],gaze:[1,1]}),
  'dumbbell-reverse-fly':lie('pi',[[[0,46],[-2,46]],[[40,-6],[-40,-6]]],[...PINC,db({at:'hand'}),dbF()],{el:[20,-40],elF:[-24,-40],gaze:[1,.4]}),
  'dumbbell-lying-rear-lateral-raise':lie('pr',[[[2,46],[-2,46]],[[42,-4],[-42,-4]]],[...PRONE,db({at:'hand'}),dbF()],{el:[20,-40],elF:[-24,-40],gaze:[1,.3],fd:[-1,0]}),
  'lying-rear-delt-raise':lie('pr',[[[2,46],[-2,46]],[[30,-6],[-30,-6]]],[...PRONE,db({at:'hand',side:true,angle:90}),dbF({side:true,angle:90})],{el:[0,-40],elF:[-4,-40],gaze:[1,.3],fd:[-1,0]}),
  'dumbbell-lying-one-arm-rear-lateral-raise':lie('sl',[[[10,22],[30,-4]],[[-6,-46],[30,-4]]],[{id:'bench_flat',x0:60,x1:176,y:152},db({at:'hand'})].map(g=>g.id==='bench_flat'?g:g),{el:[20,-30],timing:SLOW}),
  'reverse-machine-flyes':fly('se',[[[46,-2],[46,-2]],[TN,TF]].map(([h,f])=>[h,f,{body:{sh:[119,78]}}]),[SEAT,{id:'pad',at:[142,96],len:46,angle:-86},{id:'roller',at:'hand',r:6},{id:'roller',at:'handF',r:6}],{el:[22,-30],elF:[-26,-30]}),
  'cable-rear-delt-fly':fly('st',[[[46,-2],[46,-2]],[[40,4],[-44,4]]],[{id:'cable_stack',x:196,y:56,at:'hand'}],{el:[22,-30],elF:[-26,-30]}),
  'back-flyes-with-bands':fly('sp',[[[47,0],[47,0]],[[38,4],[-44,4]]],[{id:'band',from:[200,58],post:true,at:'hand'},{id:'band',from:[200,58],at:'handF'}],{el:[22,-30],elF:[-26,-30]}),
  'band-pull-apart':fly('st',[[[47,2],[47,2]],[[40,4],[-44,4]]],[{id:'band',from:[143,62],at:'hand'},{id:'band',from:[143,62],at:'handF'}],{el:[22,-30],elF:[-26,-30]}),
  'face-pull':D([k('sp',[47,-8]),k('sp',[12,-12])],[{id:'cable_stack',x:196,y:40,at:'hand',handle:'rope'}],{el:[-10,-40],gaze:[1,-.2]}),
  'cable-rope-rear-delt-rows':D([k('sp',[47,4]),k('sp',[14,2])],[{id:'cable_stack',x:196,y:62,at:'hand',handle:'rope'}],{el:[-14,-30]}),
  'low-pulley-row-to-neck':D([k('sf',[46,18]),k('sf',[12,-4])],[{id:'box',x0:184,x1:196,y:150},{id:'cable_stack',x:204,y:160,at:'hand',handle:'rope'}],{el:[-14,-30],knee:[150,130]}),
  'sled-reverse-flye':fly('sp',[[[47,6],[47,6]],[[40,6],[-44,6]]],[{id:'sled',x:170},{id:'straps',from:[190,150],at:'hand'}],{el:[22,-30],elF:[-26,-30]}),
  // ---------- Kettlebell ballistics ----------
  'two-arm-kettlebell-clean':D([k('hi',[-16,44]),k('st',[12,2])],[kb({at:'hand'}),kbF],{el:[26,30],timing:FAST}),
  'one-arm-kettlebell-snatch':D([k('hi',[-16,44],[4,40]),k('st',[26,4],[4,40]),k('st',TOP,[4,40])],[kb({at:'hand'})],{el:[20,40],timing:FAST}),
  'one-arm-kettlebell-split-snatch':D([k('hi',[-16,44],[4,40]),k('st',[26,4],[4,40]),k('st',TOP,[30,10],{body:{hip:[116,108],sh:[117,66],foot:[150,170],footF:[80,166]}})],[kb({at:'hand'})],{el:[20,40],timing:FAST}),
  'double-kettlebell-snatch':D([k('hi',[-16,44],null,{body:{hip:[96,108],sh:[137,98],foot:[112,170],footF:[106,170]}}),k('st',[12,8]),k('st',TOP)],[kb({at:'hand'}),kbF],{el:[-6,-30],timing:FAST}),
  'kettlebell-pirate-ships':D([k('sp',[30,34]),k('sp',[44,-16]),k('sp',[34,30],null,{body:{sh:[121,59]}})],[kb({at:'hand'})],{el:[20,50],timing:SLOW}),
  'kettlebell-turkish-get-up-lunge-style':D([
   {hip:[126,156],sh:[84,154],hand:[86,108],handF:[60,168],foot:[156,168],footF:[196,164]},
   {hip:[126,158],sh:[96,128],hand:[100,80],handF:[78,166],foot:[156,168],footF:[196,166]},
   {hip:[120,118],sh:[122,76],hand:[124,30],handF:[104,118],foot:[152,170],footF:[84,168]},
   k('st',TOP,[2,44])],[{id:'mat'},kb({at:'hand'})],{el:[20,-30],knee:[150,100],gaze:[0,-1],timing:{total:7,down:.45,hold:.1,up:.35}}),
  'kettlebell-turkish-get-up-squat-style':D([
   {hip:[126,156],sh:[84,154],hand:[86,108],handF:[60,168],foot:[156,168],footF:[196,164]},
   {hip:[126,158],sh:[96,128],hand:[100,80],handF:[78,166],foot:[156,168],footF:[196,166]},
   k('sq',[4,-46],[30,30]),k('st',TOP,[2,44])],[{id:'mat'},kb({at:'hand'})],{el:[20,-30],knee:[170,100],gaze:[0,-1],timing:{total:7,down:.45,hold:.1,up:.35}}),
  // ---------- Strongman and odd objects ----------
  'log-lift':D([k('st',[6,42],null,{body:{hip:[100,122],sh:[134,98],foot:[124,170],footF:[118,170]}}),k('dip',[16,4]),k('st',[8,-44])],[{id:'medicine_ball',at:'hand',r:13}],{el:[20,40],timing:{total:4,down:.5,hold:.1,up:.35}}),
  'circus-bell':D([k('st',[10,4],[30,-4]),k('dip',[10,4],[26,0]),k('st',TOP,[24,40])],[db({at:'hand',r:12})],{el:[26,30]}),
  'car-drivers':D([k('st',[46,0],[46,-4],{pts:{bar:[167,58]}}),k('st',[44,-10],[46,6],{pts:{bar:[167,56]}}),k('st',[46,6],[44,-10],{pts:{bar:[167,58]}})],[{id:'barbell',at:'bar',r:15,layer:'front'}],{el:[10,46]}),
  'battling-ropes':D([k('sp',[26,22],[24,40],{body:{hip:[114,112],sh:[126,72]}}),k('sp',[24,40],[26,20],{body:{hip:[114,112],sh:[126,72]}})],[{id:'band',from:[216,168],at:'hand'},{id:'band',from:[214,168],at:'handF'}],{el:[0,40],timing:{total:1,down:.45,hold:0,up:.45}}),
  'sled-overhead-backward-walk':D([{hip:[110,100],sh:[106,59],hand:[112,14],foot:[128,170],footF:[90,166]},{hip:[104,100],sh:[100,59],hand:[106,14],foot:[90,170],footF:[124,166]}],[{id:'sled',x:170},{id:'straps',from:[176,150],at:'hand'}],{el:[20,0],gaze:[1,-.3]}),
  // ---------- Medicine ball power ----------
  'backward-medicine-ball-throw':D([k('sq',[10,40]),k('st',[-12,-44],null,{body:{foot:[126,166],footF:[118,166],hip:[118,94],sh:[114,53]}})],[{id:'medicine_ball',at:'hand'}],{el:[20,40],gaze:[0,-1],timing:FAST}),
  'medicine-ball-scoop-throw':D([k('sp',[-14,40],null,{body:{hip:[110,112],sh:[118,71]}}),k('sp',[44,-20],null,{body:{hip:[124,98],sh:[132,57],footF:[104,170]}})],[{id:'medicine_ball',at:'hand'}],{el:[-20,40],gaze:[1,-.2],timing:FAST}),
  'standing-two-arm-overhead-throw':D([k('sp',[-12,-30],null,{body:{hip:[116,100],sh:[114,58]}}),k('sp',[46,-12],null,{body:{hip:[124,100],sh:[134,60]}})],[{id:'medicine_ball',at:'hand'}],{el:[10,-40],gaze:[1,-.2],timing:FAST}),
  'return-push-from-stance':D([k('sp',[14,8],null,{body:{hip:[112,110],sh:[132,72]}}),k('sp',[46,-4],null,{body:{hip:[124,102],sh:[142,64]}})],[{id:'medicine_ball',at:'hand'}],{el:[10,40],timing:FAST}),
  // ---------- Bodyweight ----------
  'handstand-push-ups':D([{hip:[136,76],sh:[134,118],hand:[130,168],foot:[116,36],footF:[118,42]},{hip:[136,86],sh:[134,128],hand:[130,168],foot:[116,46],footF:[118,52]}],[{id:'rack',x:108,top:10,hook:400},{id:'mat',x0:110}],{el:[110,140],knee:[166,50],gaze:[0,1],fd:[-.3,-1]}),
  'kneeling-arm-drill':D([k('kn',[22,12],[-24,22]),k('kn',[-24,24],[22,10])],[{id:'mat'}],{el:[-4,40],elF:[-4,40],knee:[124,190],timing:{total:1.2,down:.45,hold:0,up:.45}}),
  'arm-circles':fly('st',[[0,0],[3,-5],[6,0],[3,5]].map(([x,y])=>[[40+x,y],[-40-x,y]]),[],{el:[22,-30],elF:[-26,-30],timing:{total:1.6,down:.45,hold:0,up:.45}}),
  'elbow-circles':D([k('st',[8,-6],[8,-6]),k('st',[4,-12],[4,-12]),k('st',[-2,-6],[-2,-6]),k('st',[4,0],[4,0])],[],{el:[30,16],elF:[30,16],timing:{total:2.4,down:.45,hold:0,up:.45}}),
  'shoulder-circles':D([k('st',HANG),k('st',HANG,null,{body:{sh:[124,54]}}),k('st',HANG,null,{body:{sh:[121,53]}}),k('st',HANG,null,{body:{sh:[118,55]}})],[],{el:[-6,40],timing:{total:2.4,down:.45,hold:0,up:.45}}),
  'shoulder-raise':D([k('st',[6,44]),k('st',[6,44],null,{body:{sh:[121,53]}})],[{id:'mat'}],{el:[-6,40],timing:{total:3.4,down:.4,hold:.2,up:.3}}),
  // ---------- Stretches ----------
  'shoulder-stretch':D([k('st',[20,10],[24,2]),k('st',[14,12],[30,0])],[],{el:[40,-4],elF:[30,30],timing:HOLD}),
  'upward-stretch':D([k('st',[6,40],[2,40]),k('st',[2,-46],[0,-46],{body:{foot:[126,166],footF:[118,166],hip:[120,94],sh:[121,52]}})],[],{el:[-10,40],gaze:[1,-.4],timing:HOLD,fd:[1,.3]}),
  'side-wrist-pull':D([k('st',[2,-44],[8,-40]),k('st',[8,-44],[14,-38],{body:{sh:[123,59]}})],[],{el:[-14,-10],elF:[20,-10],timing:HOLD}),
  'seated-front-deltoid':D([{hip:[128,158],sh:[112,119],hand:[104,166],foot:[190,166]},{hip:[136,159],sh:[122,120],hand:[104,166],foot:[198,166]}],[{id:'mat'}],{el:[0,10],knee:[160,130],gaze:[1,0],timing:HOLD}),
  'chair-upper-body-stretch':D([k('se',[-24,40],[-24,40]),k('se',[-28,40],[-28,40],{body:{hip:[112,120],sh:[140,90]}})],[{id:'seat',at:[106,127],w:44}],{el:[10,20],gaze:[1,.4],timing:HOLD}),
  'round-the-world-shoulder-stretch':D([k('st',[20,42]),k('st',[4,-46]),k('st',[-30,30])],[],{el:[-30,10],timing:{total:5,down:.45,hold:.15,up:.3}}),
 };
 if(typeof module==='object'&&module.exports)module.exports=P;else root.FMZPoses=Object.assign(root.FMZPoses||{},P);
})(typeof globalThis!=='undefined'?globalThis:this);
