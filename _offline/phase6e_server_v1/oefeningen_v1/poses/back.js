'use strict';
// Pose definitions (own work, FitMetZorge): back. Side view, mini-Youri faces right unless lying.
// Each exercise gets its own keys and equipment; builders only share the body set-up.
(function(root){
 const R=n=>Math.round(n*10)/10;
 const add=(p,d)=>[R(p[0]+d[0]),R(p[1]+d[1])];
 // Shoulder 42 from the hip at angle a (90 = upright, 0 = flat with the head right, 180 = head left).
 const up=(hip,a)=>[R(hip[0]+42*Math.cos(a*Math.PI/180)),R(hip[1]-42*Math.sin(a*Math.PI/180))];
 const withBar=(k,d=[0,-1])=>k.map(x=>({...x,bar:add(x.hand,d)}));
 const STRETCH={total:5,down:.4,hold:.3,up:.2};
 // Hip hinge, standing: torso at angle a, hands hang from the shoulders (h0) and row to the belly (h1).
 function bent(o){const hip=o.hip||[104,100],foot=o.foot||[124,168],sh=up(hip,o.a);
  const k=[{hip,sh,hand:add(sh,o.h0||[2,46]),foot},{hip,sh,hand:add(sh,o.h1),foot}];
  for(const x of k){if(o.footF)x.footF=o.footF;if(o.handF)x.handF=o.handF;}
  if(o.alt){k[0].handF=add(k[1].hand,[-3,-2]);k[1].handF=add(k[0].hand,[-3,-2]);}
  for(const x of k)if(!x.handF)x.handF=add(x.hand,[-3,-2]);
  return {gear:o.gear,keys:o.bar?withBar(k):k,poles:{knee:o.knee||[hip[0]+46,hip[1]+20],elbow:o.elbow||[sh[0]-34,sh[1]-26],...(o.kneeF?{kneeF:o.kneeF}:{})},gaze:o.gaze||[1,.7],timing:o.timing};}
 // Hanging from a high pull-up bar (y 0): b = arms long, t = chin over the bar. Knees bent behind, feet well off the floor.
 function hang(o){const y=o.y??0,hx=o.hx??126,hand=[hx,o.hy??y];
  const b={hip:[hx-4,y+90],sh:[hx-2,y+48],hand,foot:[hx-30,y+130],...(o.b||{})};
  const t={hip:[hx-10,y+58],sh:[hx-6,y+16],hand,foot:[hx-36,y+98],...(o.t||{})};
  return {gear:[{id:'pullup_bar',y},...(o.gear||[])],keys:o.keys?o.keys(b,t):[b,t],poles:{knee:o.knee||[hx+4,y+150],elbow:o.elbow||[hx-14,y+50]},
   gaze:o.gaze||[1,-.3],...(o.far?{far:o.far}:{}),timing:o.timing,armBeforeHead:o.armBeforeHead};}
 // Seated at the lat-pulldown: thighs under the roller, cable from the pulley above.
 function pulldown(o){const hip=[116,120],foot=[156,168],sh0=up(hip,o.a0),sh1=up(hip,o.a1);
  const k=[{hip,sh:sh0,hand:add(sh0,o.h0),foot},{hip,sh:sh1,hand:add(sh1,o.h1),foot}];
  if(o.handF)for(const x of k)x.handF=o.handF;
  return {gear:[{id:'seat',at:[114,128],w:36},{id:'roller',at:[144,114],r:7},{id:'cable_stack',x:186,from:[o.px??124,12],at:'hand',handle:o.handle??'bar'}],
   keys:k,poles:{knee:[150,96],elbow:o.elbow||[100,124]},gaze:o.gaze||[1,-.2],...(o.far?{far:o.far}:{}),armBeforeHead:o.armBeforeHead};}
 // Seated cable row on the low bench, feet against the plate, cable from the low pulley.
 function cableRow(o){const hip=o.hip||[92,140],foot=o.foot||[154,146],sh0=up(hip,o.a0),sh1=up(hip,o.a1);
  const k=[{hip,sh:sh0,hand:o.h0,foot},{hip,sh:sh1,hand:o.h1,foot}];
  if(o.handF)for(const x of k)x.handF=o.handF;
  return {gear:[...(o.base===false?[]:[{id:'seat',at:[100,148],w:64},{id:'pad',at:[164,140],len:34,angle:90}]),{id:'cable_stack',x:196,from:[192,o.cy??126],at:'hand',handle:o.handle},...(o.gear||[])],
   keys:k,poles:{knee:o.knee||[124,104],elbow:o.elbow||[56,108]},gaze:[1,0],footDir:o.footDir||[.2,-1],...(o.far?{far:o.far}:{})};}
 // Seated machine row: chest against the pad, handles pulled back.
 const MSEAT={hip:[116,120],foot:[152,168]};
 function mrow(hands,o){const sh=up(MSEAT.hip,o.a??88),k=hands.map(h=>({...MSEAT,sh,hand:h[0],...(h[1]?{handF:h[1]}:{})}));
  return {gear:[...(o.chest===false?[]:[{id:'pad',at:[138,96],len:34,angle:90}]),{id:'machine_press',at:'hand',pivot:o.pivot,seat:[110,128]},...(o.gear||[])],keys:k,poles:{knee:[150,100],elbow:o.elbow||[90,96]},gaze:[1,0]};}
 // Chest on an incline pad, face down, arms hanging.
 const PRONE={hip:[89,129],sh:[123,105],foot:[58,168]};
 function prone(hands,o={}){const k=hands.map(h=>({...PRONE,...(h[1]||{}),hand:h[0],handF:add(h[0],[-3,-2])}));
  return {gear:[{id:'pad',at:[118,122],len:84,angle:-35,leg:true},...(o.gear||[])],keys:o.bar?withBar(k):k,poles:{knee:[100,170],elbow:o.elbow||[96,80]},gaze:[1,1],timing:o.timing};}
 // Body straight from the heels: the hip sits on the line from the shoulder to the feet.
 function line(sh,foot){const v=[foot[0]-sh[0],foot[1]-sh[1]],l=Math.hypot(v[0],v[1]);return add(sh,[v[0]*42/l,v[1]*42/l]);}
 function lean(o){const k=o.keys.map(([sh,hand,x])=>({sh,hip:line(sh,o.foot),foot:o.foot,hand,...(x||{})}));
  return {gear:o.gear,keys:o.bar?withBar(k):k,poles:{knee:o.knee||[160,200],elbow:o.elbow||[60,140]},gaze:o.gaze||[.3,-1]};}
 const P={
 // Stretches en mobiliteit (Youri 2026-12-23): rustig de rek in, vasthouden, rustig terug.
  'thread-the-needle-stretch':{gear:[{id:'mat'}],keys:[{hip:[96,126],sh:[137.9,128.2],hand:[140,78],handF:[142,166],foot:[60,166],gaze:[0.3,-1]},{hip:[96,126],sh:[134.9,141.7],hand:[116,166],handF:[146,166],foot:[60,166],gaze:[-0.3,1]}],poles:{knee:[96,190],elbow:[160,100],elbowF:[160,150]},footDir:[-1,0],gaze:[1,0],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  'kneeling-lat-stretch':{gear:[{id:'mat',x0:40,x1:150},{id:'bench_flat',x0:150,x1:226,y:124}],keys:[{hip:[100,126],sh:[142,124.5],hand:[172,122],foot:[64,166]},{hip:[86,140],sh:[127.4,133],hand:[174,122],foot:[64,166]}],poles:{knee:[100,190],elbow:[150,170]},footDir:[-1,0],gaze:[0.2,1],timing:{total:6,down:0.3,hold:0.5,up:0.2}},
  // Testronde 4: at home without equipment, a towel around a door handle, leaning back and pulling in.
  'towel-door-row':{gear:[{id:'wall',x:196,handle:96},{id:'band',from:[194,96],at:'hand'}],keys:[{hip:[137.1,101.9],sh:[119.3,63.8],hand:[159.7,81.2],foot:[168,168]},{hip:[149.1,97.5],sh:[138.2,56.9],hand:[156,76],foot:[168,168]}],
   poles:{knee:[200,130],elbow:[130,100]},gaze:[1,.2],timing:{total:3,down:.4,hold:.1,up:.4}},
  // Barbell, dumbbell and kettlebell rows, bent over
  'bent-over-barbell-row':bent({a:28,h1:[-20,24],bar:true,gear:[{id:'barbell',at:'bar'}]}),
  'reverse-grip-bent-over-rows':bent({hip:[106,98],a:42,h1:[-22,26],bar:true,gear:[{id:'barbell',at:'bar'}],elbow:[100,70]}),
  'bent-over-two-dumbbell-row':bent({hip:[102,102],foot:[122,168],a:22,h0:[1,45],h1:[-20,20],gear:[{id:'dumbbell'},{id:'dumbbell',at:'handF',layer:'back'}],elbow:[108,40]}),
  'bent-over-two-dumbbell-row-with-palms-in':bent({hip:[104,104],a:18,h0:[0,46],h1:[-24,16],gear:[{id:'dumbbell',side:true},{id:'dumbbell',side:true,at:'handF',layer:'back'}],elbow:[100,72]}),
  'smith-machine-bent-over-row':bent({a:35,h0:[-6.4,45],h1:[-6.4,24],bar:true,gear:[{id:'smith',x:129},{id:'barbell',at:'bar',r:15}]}),
  'straight-bar-bench-mid-rows':bent({hip:[104,66],foot:[124,132],footF:[112,132],a:22,h0:[1,45],h1:[-21,22],bar:true,gear:[{id:'bench_flat',x0:70,x1:170,y:134},{id:'barbell',at:'bar',r:15}],knee:[150,86]}),
  'alternating-kettlebell-row':bent({hip:[104,102],a:32,h0:[1.4,44],h1:[-19.6,20],alt:true,gear:[{id:'kettlebell'},{id:'kettlebell',at:'handF',layer:'back'}]}),
  'two-arm-kettlebell-row':bent({hip:[100,106],foot:[122,168],a:36,h0:[2,44],h1:[-18,22],gear:[{id:'kettlebell'},{id:'kettlebell',at:'handF',layer:'back'}]}),
  'one-arm-kettlebell-row':bent({hip:[100,104],foot:[130,168],footF:[72,168],a:20,h0:[1.5,44.4],h1:[-21.5,18.4],handF:[128,124],gear:[{id:'kettlebell'}],kneeF:[110,140]}),
  'dumbbell-row':bent({hip:[96,102],foot:[122,168],footF:[70,168],a:12,h0:[1.9,44.7],h1:[-23,12.7],handF:[150,124],gear:[{id:'bench_flat',x0:146,x1:214,y:124},{id:'dumbbell'}],kneeF:[100,140]}),
  'one-arm-dumbbell-row':bent({hip:[92,100],foot:[104,168],footF:[53,136],a:5,h0:[2.2,45.7],h1:[-21.8,7.7],handF:[138,138],gear:[{id:'bench_flat',x0:40,x1:150,y:140},{id:'dumbbell'}],knee:[140,140],kneeF:[86,150],gaze:[1,.9]}),
  // Long bar (landmine) and T-bar rows: one end of the bar on the floor, plates at the hands
  'bent-over-two-arm-long-bar-row':bent({hip:[100,102],foot:[122,168],a:32,h0:[1.4,42.3],h1:[-15.6,20.3],gear:[{id:'lever',pivot:[30,166]},{id:'bars',at:'hand'}]}),
  't-bar-row-with-handle':bent({hip:[98,110],foot:[120,168],a:42,h0:[2.8,42],h1:[-13.2,20],gear:[{id:'lever',pivot:[26,166]},{id:'bars',at:'hand'}],knee:[150,120]}),
  'bent-over-one-arm-long-bar-row':bent({hip:[100,104],foot:[128,168],footF:[72,168],a:14,h0:[1.2,44.2],h1:[-20.8,16.2],handF:[130,128],gear:[{id:'lever',pivot:[24,166]}],kneeF:[110,140]}),
  'one-arm-long-bar-row':bent({hip:[104,100],foot:[126,168],footF:[92,168],a:30,h0:[2.6,45],h1:[-16.4,21],handF:[112,96],gear:[{id:'lever',pivot:[204,166]}],elbow:[100,56]}),
  // Plank on two kettlebells, one arm rows at a time
  'alternating-renegade-row':{gear:[{id:'kettlebell'},{id:'kettlebell',at:'handF',layer:'back'}],
   keys:[{hip:[109,129],sh:[144,106],hand:[146,148],handF:[143,148],foot:[50,168]},{hip:[109,129],sh:[144,106],hand:[128,118],handF:[143,148],foot:[50,168]},
    {hip:[109,129],sh:[144,106],hand:[146,148],handF:[143,148],foot:[50,168]},{hip:[109,129],sh:[144,106],hand:[146,148],handF:[126,116],foot:[50,168]}],
   poles:{knee:[90,110],elbow:[120,80]},gaze:[1,1],footDir:[.3,1],timing:{total:5}},
  // Chest-supported rows
  'dumbbell-incline-row':prone([[[126,150]],[[108,120]]],{gear:[{id:'dumbbell'},{id:'dumbbell',at:'handF',layer:'back'}]}),
  'incline-bench-pull':prone([[[125,150]],[[114,124]]],{bar:true,gear:[{id:'barbell',at:'bar',r:15}],elbow:[100,84]}),
  'middle-back-shrug':prone([[[126,152]],[[123,146],{sh:[120,101]}]],{gear:[{id:'dumbbell',side:true},{id:'dumbbell',side:true,at:'handF',layer:'back'}],elbow:[160,100],timing:{total:3.6,down:.35,hold:.2,up:.3}}),
  'lying-t-bar-row':prone([[[128,152]],[[112,122]]],{gear:[{id:'lever',pivot:[196,168]},{id:'bars',at:'hand'}],elbow:[92,84]}),
  'lying-cambered-barbell-row':{gear:[{id:'bench_flat',x0:40,x1:170,y:100},{id:'barbell',at:'bar'}],keys:withBar([{hip:[108,92],sh:[150,92],hand:[152,140],foot:[36,96]},{hip:[108,92],sh:[150,92],hand:[134,98],foot:[36,96]}]),
   poles:{knee:[70,60],elbow:[124,56]},gaze:[.3,1],footDir:[-.2,1]},
  // Seated machines
  'machine-row':mrow([[[160,90]],[[132,92]]],{pivot:[178,24]}),
  'leverage-iso-row':mrow([[[130,94],[159,90]],[[162,92],[159,90]],[[162,92],[127,92]]],{pivot:[196,150],gear:[{id:'lever',pivot:[196,150],at:'handF',r:4}]}),
  'leverage-high-row':mrow([[[152,46]],[[124,72]]],{a:92,chest:false,pivot:[196,64],elbow:[84,100]}),
  // Lat pulldowns
  'wide-grip-lat-pulldown':pulldown({a0:96,a1:102,h0:[8,-49],h1:[22,-4],far:[-10,-3],elbow:[96,120]}),
  'close-grip-front-lat-pulldown':pulldown({a0:98,a1:106,h0:[12,-47],h1:[22,4],far:[-2,-1],elbow:[124,132]}),
  'full-range-of-motion-lat-pulldown':pulldown({a0:84,a1:112,h0:[6,-50],h1:[24,2],px:128,elbow:[96,126]}),
  'underhand-cable-pulldowns':pulldown({a0:98,a1:104,h0:[10,-48],h1:[20,10],far:[-4,-2],elbow:[126,136]}),
  'v-bar-pulldown':pulldown({a0:100,a1:108,h0:[14,-46],h1:[24,8],handle:'v',far:[-1,-1],elbow:[118,134]}),
  'wide-grip-pulldown-behind-the-neck':pulldown({a0:92,a1:80,h0:[6,-49],h1:[-8,-12],far:[-10,-3],elbow:[120,120],gaze:[1,.6],armBeforeHead:true}),
  'one-arm-lat-pulldown':pulldown({a0:96,a1:100,h0:[10,-48],h1:[16,8],handle:'d',handF:[140,108],elbow:[104,128]}),
  // Pull-ups and chins on the bar
  'pull-up':hang({}),
  'pullups':hang({hx:130,far:[-8,-2],b:{foot:[96,126]},t:{foot:[90,94]},elbow:[116,52]}),
  'chin-up':hang({hx:124,elbow:[150,40],t:{sh:[119,17],hip:[112,58]},gaze:[1,-.5]}),
  'mixed-grip-chin':hang({hx:128,keys:(b,t)=>[{...b,handF:[116,0]},{...t,handF:[116,0]}],elbow:[136,56]}),
  'one-arm-chin-up':hang({hx:124,keys:(b,t)=>[{...b,handF:[128,22]},{...t,handF:[124,10]}],elbow:[148,44],timing:{total:4.2,down:.5,hold:.1,up:.3}}),
  'one-handed-hang':hang({keys:b=>[{...b,handF:[118,84]},{...b,sh:[124,49],hip:[118,91],foot:[94,131],handF:[114,86]}],timing:STRETCH}),
  'side-to-side-chins':hang({far:[-14,-2],keys:(b,t)=>[b,{...t,sh:[128,18],hip:[120,60],foot:[94,100]},{...t,sh:[114,18],hip:[110,60],foot:[84,100]}],timing:{total:5}}),
  'weighted-pull-ups':hang({keys:(b,t)=>[{...b,w:add(b.hip,[6,22])},{...t,w:add(t.hip,[6,22])}],gear:[{id:'plate',at:'w',r:11}]}),
  'wide-grip-rear-pull-up':hang({hx:118,far:[-12,-2],b:{sh:[120,47],hip:[118,89],foot:[92,129]},t:{sh:[128,18],hip:[124,60],foot:[98,100]},elbow:[126,54],gaze:[1,.5],armBeforeHead:true}),
  'rocky-pull-ups-pulldowns':hang({hx:124,far:[-10,-2],keys:(b,t)=>[{...t,sh:[118,16],hip:[114,58],foot:[88,98]},b,{...t,sh:[132,18],hip:[126,60],foot:[100,100]}],armBeforeHead:true,timing:{total:5}}),
  'v-bar-pullup':hang({hx:132,hy:10,b:{sh:[130,57],hip:[124,98],foot:[98,138]},t:{sh:[122,24],hip:[100,58],foot:[80,94]},gear:[{id:'bars',at:'hand'}],knee:[120,150],elbow:[150,60],gaze:[1,-.6]}),
  'gironda-sternum-chins':hang({hx:130,t:{sh:[116,14],hip:[144,46],foot:[128,86]},knee:[160,110],elbow:[150,34],gaze:[.4,-1]}),
  'band-assisted-pull-up':hang({gear:[{id:'band',from:[126,0],at:'foot'}]}),
  'muscle-up':{gear:[{id:'pullup_bar',y:20}],keys:[{hip:[120,110],sh:[124,68],hand:[126,20],foot:[96,146]},{hip:[112,46],sh:[136,14],hand:[128,20],foot:[96,84]},{hip:[124,22],sh:[128,-20],hand:[128,20],foot:[100,60]}],
   poles:{knee:[130,170],elbow:[100,10]},gaze:[1,0],timing:{total:4}},
  'kipping-muscle-up':{gear:[{id:'pullup_bar',y:20}],keys:[{hip:[116,110],sh:[124,68],hand:[126,20],foot:[86,140]},{hip:[132,106],sh:[122,66],hand:[126,20],foot:[150,138]},{hip:[112,46],sh:[136,14],hand:[128,20],foot:[96,84]},{hip:[124,22],sh:[128,-20],hand:[128,20],foot:[100,60]}],
   poles:{knee:[140,170],elbow:[100,10]},gaze:[1,0],timing:{total:4.2,down:.5,hold:.08,up:.3}},
  'one-arm-against-wall':{gear:[{id:'rack',x:176,top:20,hook:400}],keys:[{hip:[130,98],sh:[132,56],hand:[174,56],foot:[140,168],footF:[118,168]},{hip:[106,108],sh:up([106,108],50),hand:[174,56],foot:[140,168],footF:[118,168]}],
   poles:{knee:[170,120],elbow:[150,20]},gaze:[1,.4],timing:STRETCH},
  'overhead-lat':hang({far:[-12,-2],keys:b=>[{...b,sh:[124,47],hip:[122,89],foot:[96,129]},{...b,sh:[124,50],hip:[120,92],foot:[94,132]}],timing:STRETCH}),
  // Rope work
  'rope-climb':{gear:[{id:'straps',from:[132,12],at:[132,166]}],keys:[{hip:[122,118],sh:[126,76],hand:[132,30],handF:[131,48],foot:[134,148]},{hip:[124,92],sh:[128,50],hand:[132,30],handF:[131,48],foot:[132,160]}],
   poles:{knee:[160,120],elbow:[150,60]},gaze:[1,-.6],armBeforeHead:true},
  'london-bridges':{gear:[{id:'straps',from:[120,12],at:[120,160]}],keys:[{hip:line([92,124],[168,168]),sh:[92,124],hand:[120,84],handF:[120,104],foot:[168,168]},{hip:line([104,90],[168,168]),sh:[104,90],hand:[120,50],handF:[120,70],foot:[168,168]}],
   poles:{knee:[150,110],elbow:[90,40]},gaze:[.6,-1]},
  // Inverted and suspended rows: body straight from the heels
  'inverted-row':lean({foot:[208,166],keys:[[[96,144],[104,100]],[[102,116],[104,100]]],bar:true,gear:[{id:'rack',x:92,hook:103,top:60},{id:'barbell',at:'bar',r:12}],elbow:[70,150]}),
  'inverted-row-with-straps':lean({foot:[170,168],keys:[[[80,110],[108,71]],[[98,84],[114,70]]],gear:[{id:'straps',from:[150,14],at:'hand'}],elbow:[60,110]}),
  'suspended-row':lean({foot:[178,168],keys:[[[76,124],[108,89]],[[96,92],[112,82]]],gear:[{id:'straps',from:[176,14],at:'hand'}],elbow:[60,130]}),
  'bodyweight-mid-row':lean({foot:[150,168],keys:[[[98,76],[136,46]],[[112,64],[128,58]]],gear:[{id:'straps',from:[176,14],at:'hand'}],knee:[170,120],elbow:[70,90],gaze:[1,-.4]}),
  // Seated and kneeling cable rows
  'seated-cable-rows':cableRow({a0:66,a1:98,h0:[154,120],h1:[108,122]}),
  'cable-row':cableRow({a0:88,a1:92,h0:[140,118],h1:[112,118],handle:'bar'}),
  'seated-one-arm-cable-pulley-rows':cableRow({a0:74,a1:100,h0:[150,118],h1:[104,118],handF:[100,134],handle:'d'}),
  'elevated-cable-rows':cableRow({base:false,hip:[100,120],foot:[146,168],a0:66,a1:94,h0:[158,108],h1:[114,84],cy:158,footDir:[1,0],knee:[150,110],elbow:[70,66],gear:[{id:'box',x0:84,x1:120,y:128}]}),
  'kneeling-high-pulley-row':{gear:[{id:'mat'},{id:'cable_stack',x:196,from:[192,26],at:'hand',handle:'bar'}],keys:[{hip:[116,124],sh:up([116,124],88),hand:[154,50],foot:[78,166]},{hip:[116,124],sh:up([116,124],92),hand:[128,88],foot:[78,166]}],
   poles:{knee:[118,190],elbow:[96,112]},gaze:[1,-.3]},
  'kneeling-single-arm-high-pulley-row':{gear:[{id:'mat'},{id:'cable_stack',x:196,from:[192,26],at:'hand'}],keys:[{hip:[116,124],sh:up([116,124],80),hand:[156,48],handF:[138,120],foot:[150,168],footF:[78,166]},{hip:[116,124],sh:up([116,124],96),hand:[124,88],handF:[138,120],foot:[150,168],footF:[78,166]}],
   poles:{knee:[150,100],kneeF:[118,190],elbow:[90,110]},gaze:[1,-.3]},
  'shotgun-row':{gear:[{id:'cable_stack',x:196,from:[192,96],at:'hand'}],keys:[{hip:[114,100],sh:up([114,100],72),hand:[172,78],handF:[118,96],foot:[138,168],footF:[96,168]},{hip:[114,100],sh:up([114,100],76),hand:[110,86],handF:[118,96],foot:[138,168],footF:[96,168]}],
   poles:{knee:[170,110],elbow:[84,70]},gaze:[1,.2]},
  // Straight-arm pulldowns and pullovers
  'straight-arm-pulldown':{gear:[{id:'cable_stack',x:196,from:[192,26],at:'hand',handle:'bar'}],keys:[{hip:[116,98],sh:up([116,98],70),hand:[168,34],foot:[130,168],footF:[104,168]},{hip:[116,98],sh:up([116,98],70),hand:[134,104],foot:[130,168],footF:[104,168]}],
   poles:{knee:[170,110],elbow:[176,40]},gaze:[1,.3]},
  'rope-straight-arm-pulldown':{gear:[{id:'cable_stack',x:196,from:[192,26],at:'hand',handle:'rope'}],keys:[{hip:[112,100],sh:up([112,100],62),hand:[166,40],foot:[130,168],footF:[100,168]},{hip:[112,100],sh:up([112,100],62),hand:[120,106],foot:[130,168],footF:[100,168]}],
   poles:{knee:[170,110],elbow:[176,50]},gaze:[1,.4]},
  'cable-incline-pushdown':{gear:[{id:'bench_incline'},{id:'cable_stack',x:24,from:[38,36],at:'hand',handle:'bar'}],keys:[{hip:[132,111],sh:[98,87],hand:[70,52],foot:[180,168]},{hip:[132,111],sh:[98,87],hand:[138,100],foot:[180,168]}],
   poles:{knee:[175,95],elbow:[110,40]},gaze:[.3,-1]},
  'bent-arm-barbell-pullover':{gear:[{id:'bench_flat'},{id:'barbell',at:'bar',r:14}],keys:withBar([{hip:[136,106],sh:[93,106],hand:[104,72],foot:[170,168]},{hip:[136,106],sh:[93,106],hand:[56,96],foot:[170,168]}]),
   poles:{knee:[160,80],elbow:[86,56]},gaze:[-.3,-1]},
  // Sled and medicine ball
  'sled-row':{gear:[{id:'sled',x:168},{id:'straps',from:[174,150],at:'hand'}],keys:[{hip:[96,112],sh:up([96,112],100),hand:[134,90],foot:[124,168],footF:[110,168]},{hip:[96,112],sh:up([96,112],104),hand:[104,94],foot:[124,168],footF:[110,168]}],
   poles:{knee:[150,100],elbow:[60,100]},gaze:[1,.2]},
  'catch-and-overhead-throw':{gear:[{id:'medicine_ball',at:'hand'}],keys:[{hip:[118,98],sh:up([118,98],98),hand:[110,30],foot:[132,168],footF:[100,168]},{hip:[124,100],sh:up([124,100],76),hand:[170,44],foot:[150,168],footF:[104,168]}],
   poles:{knee:[170,110],elbow:[130,20]},gaze:[1,-.3],timing:{total:2.8,down:.3,hold:.06,up:.45}},
  'overhead-slam':{gear:[{id:'medicine_ball',at:'hand'}],keys:[{hip:[122,98],sh:[126,56],hand:[134,18],foot:[128,166],footF:[120,166]},{hip:[104,118],sh:up([104,118],40),hand:[150,136],foot:[128,168],footF:[120,168]}],
   poles:{knee:[160,110],elbow:[150,30]},gaze:[1,.4],timing:{total:2.6,down:.25,hold:.08,up:.5}},
  // Foam roller
  'latissimus-dorsi-smr':{gear:[{id:'foam_roller',at:[100,161]}],keys:[{hip:[140,156],sh:[98,150],hand:[52,154],foot:[200,166],footF:[176,166]},{hip:[150,156],sh:[108,149],hand:[62,152],foot:[210,166],footF:[186,166]}],
   poles:{knee:[180,140],kneeF:[170,130],elbow:[80,130]},gaze:[0,-1],timing:{total:4,down:.45,hold:.05,up:.45}},
  'rhomboids-smr':{gear:[{id:'foam_roller',at:[104,160],r:9}],keys:[{hip:[130,138],sh:[90,148],hand:[100,136],foot:[166,168]},{hip:[116,142],sh:[76,149],hand:[86,137],foot:[166,168]}],
   poles:{knee:[160,100],elbow:[80,110]},gaze:[0,-1],timing:{total:4,down:.45,hold:.05,up:.45}},
  // Stretches
  'chair-lower-back-stretch':{gear:[{id:'seat',at:[112,128],w:34,back:[94,100,-90,50]}],keys:[{hip:[116,120],sh:up([116,120],90),hand:[146,110],foot:[156,168]},{hip:[116,120],sh:up([116,120],20),hand:[156,156],foot:[156,168]}],
   poles:{knee:[150,96],elbow:[160,80]},gaze:[1,1],timing:STRETCH},
  'spinal-stretch':{gear:[{id:'mat'}],keys:[{hip:[96,160],sh:up([96,160],90),hand:[130,150],foot:[168,164]},{hip:[96,160],sh:up([96,160],40),hand:[166,156],foot:[168,164]}],
   poles:{knee:[130,100],elbow:[120,170]},gaze:[1,1],timing:STRETCH},
  'middle-back-stretch':{gear:[{id:'rack',x:170,top:40,hook:400}],keys:[{hip:[116,100],sh:up([116,100],70),hand:[166,94],foot:[116,168]},{hip:[80,114],sh:up([80,114],20),hand:[166,96],foot:[116,168]}],
   poles:{knee:[160,110],elbow:[150,50]},gaze:[1,.6],timing:STRETCH},
  'upper-back-stretch':{keys:[{hip:[120,98],sh:[124,56],hand:[170,66],foot:[128,168],footF:[112,168]},{hip:[114,102],sh:up([114,102],70),hand:[176,76],foot:[128,168],footF:[112,168]}],
   poles:{knee:[170,110],elbow:[150,30]},gaze:[1,.8],timing:STRETCH},
  'dynamic-back-stretch':{keys:[{hip:[120,98],sh:[124,56],hand:[166,72],foot:[128,168],footF:[112,168]},{hip:[120,98],sh:[124,56],hand:[136,16],foot:[128,168],footF:[112,168]},{hip:[120,98],sh:[122,56],hand:[92,80],foot:[128,168],footF:[112,168]}],
   poles:{knee:[170,110],elbow:[120,10]},gaze:[1,0],armBeforeHead:true,timing:{total:3,down:.42,hold:.06,up:.42}},
  'side-lying-floor-stretch':{gear:[{id:'mat'}],keys:[{hip:[138,156],sh:[96,156],hand:[130,160],foot:[210,162],footF:[170,160]},{hip:[138,156],sh:[96,156],hand:[100,108],foot:[210,162],footF:[170,160]},{hip:[138,156],sh:[96,156],hand:[48,160],foot:[210,162],footF:[170,160]}],
   poles:{knee:[175,140],kneeF:[158,118],elbow:[100,130]},gaze:[0,-1],timing:STRETCH},
 };
 if(typeof module==='object'&&module.exports)module.exports=P;else root.FMZPoses=Object.assign(root.FMZPoses||{},P);
})(typeof globalThis!=='undefined'?globalThis:this);
