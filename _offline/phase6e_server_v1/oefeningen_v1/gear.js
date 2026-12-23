'use strict';
// Exercise equipment for the mini-Youri animations (side view, viewBox 20 10 200 172, floor y≈170).
// draw(item, pts) -> {back, mid, front}: back is behind the body, mid between the near leg and the
// near arm, front over everything. pts are the current points of the pose (hip, sh, hand, bar, ...).
// Spec: docs/superpowers/specs/2026-12-18-oefeninganimaties-design.md
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZGear=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const OL='#3B2A21',STEEL='#8A949C',STEEL2='#B7C0C6',PLATE='#30566A',RIM='#4A7A91',PAD='#23414F',FRAME='#93A4AE',BAND='#2E8A7E',BALL='#C9DAE1',MED='#B86E3C',BELL='#3A4247',WOOD='#C9A27A';
 const r=n=>Math.round(n*10)/10,P=p=>`${r(p[0])} ${r(p[1])}`;
 const rect=(x,y,w,h,f,rx=2)=>`<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" rx="${rx}" fill="${f}" stroke="${OL}" stroke-width="1.1"/>`;
 const line=(a,b,c,w)=>`<path d="M${P(a)}L${P(b)}" stroke="${OL}" stroke-width="${w+2}" stroke-linecap="round"/><path d="M${P(a)}L${P(b)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
 const thin=(a,b,c,w=1.6)=>`<path d="M${P(a)}L${P(b)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
 const disc=(c,R,fill,ring)=>`<circle cx="${r(c[0])}" cy="${r(c[1])}" r="${R}" fill="${fill}" stroke="${OL}" stroke-width="1.3"/>`+(ring&&R>7?`<circle cx="${r(c[0])}" cy="${r(c[1])}" r="${R-5}" fill="none" stroke="${ring}" stroke-width="2"/>`:'')+`<circle cx="${r(c[0])}" cy="${r(c[1])}" r="3" fill="${STEEL}" stroke="${OL}" stroke-width="1"/>`;
 const pad=(cx,cy,len,ang,th=12)=>`<g transform="translate(${r(cx)} ${r(cy)}) rotate(${r(ang)})"><rect x="${r(-len/2)}" y="${r(-th/2)}" width="${r(len)}" height="${th}" rx="5" fill="${PAD}" stroke="${OL}" stroke-width="1.2"/></g>`;
 const pt=(item,pts)=>Array.isArray(item.at)?item.at:pts[item.at||'hand'];
 const out=(layer,s)=>({back:layer==='back'?s:'',mid:layer==='mid'?s:'',front:layer==='front'?s:''});
 const D={
  // Benches and racks
  bench_flat:i=>{const x0=i.x0??52,x1=i.x1??174,y=i.y??117;return out('back',rect(x0+14,y+10,5,170-y-10,FRAME,1)+rect(x1-14,y+10,5,170-y-10,FRAME,1)+rect(x0,y,x1-x0,12,PAD,5));},
  bench_incline:i=>{const a=i.angle??35,pv=i.pivot??[127,123],len=i.len??96,rad=a*Math.PI/180,mid=[pv[0]-Math.cos(rad)*len/2,pv[1]-Math.sin(rad)*len/2];
   return out('back',`<path d="M${P([pv[0]-30,pv[1]-12])}L${P([pv[0]-44,170])}M${P([pv[0]+20,pv[1]+8])}V170M${P([pv[0]-38,160])}H${r(pv[0]+28)}" stroke="${FRAME}" stroke-width="5" stroke-linecap="round" fill="none"/>`
    +pad(mid[0],mid[1],len,a)+rect(pv[0]-6,pv[1]-1,i.seat??42,12,PAD,5));},
  bench_decline:i=>{const a=i.angle??-18,pv=i.pivot??[150,112],len=i.len??110,rad=a*Math.PI/180,mid=[pv[0]-Math.cos(rad)*len/2,pv[1]-Math.sin(rad)*len/2];
   return out('back',`<path d="M${P([pv[0]-70,pv[1]+28])}V170M${P([pv[0]-4,pv[1]+4])}V170M${P([pv[0]+4,pv[1]-2])}L${P([pv[0]+22,pv[1]-14])}" stroke="${FRAME}" stroke-width="5" stroke-linecap="round" fill="none"/>`
    +pad(mid[0],mid[1],len,a)+disc([pv[0]+24,pv[1]-16],5,PAD));},
  rack:i=>{const x=i.x??72,y=i.hook??64;return out('back',rect(x,i.top??36,5,170-(i.top??36),FRAME,2)+`<path d="M${x+5} ${y-2}h8v5h-8" fill="${FRAME}" stroke="${OL}" stroke-width="1"/>`);},
  smith:i=>{const x=i.x??72;return out('back',rect(x,24,5,146,FRAME,2)+rect(x-6,20,17,6,FRAME,2));},
  dip_bars:i=>{const c=i.at;return out('back',`<path d="M${P([c[0]-6,c[1]+2])}V170M${P([c[0]+16,c[1]+2])}V170" stroke="${FRAME}" stroke-width="5"/>`+rect(c[0]-14,c[1]-1,40,6,STEEL,3));},
  pullup_bar:i=>{const y=i.y??26;return out('back',`<path d="M40 ${y}V170M200 ${y}V170" stroke="${FRAME}" stroke-width="5"/>`+rect(34,y-3,172,6,STEEL,3));},
  box:i=>out('back',rect(i.x0??140,i.y??140,(i.x1??190)-(i.x0??140),170-(i.y??140),WOOD,3)),
  // A wall or a door seen from the side (testronde 4: push-ups and rows at home without equipment).
  wall:i=>out('back',rect(i.x??198,i.top??14,10,170-(i.top??14),'#D9D4CC',1)+(i.handle?rect((i.x??198)-6,i.handle-2,8,4,STEEL,1):'')),
  mat:i=>out('back',rect(i.x0??44,166,(i.x1??196)-(i.x0??44),5,'#7CA6B5',2)),
  swiss_ball:i=>{const c=i.c??[150,150],R=i.r??20;return out(i.layer||'back',`<circle cx="${c[0]}" cy="${c[1]}" r="${R}" fill="${BALL}" stroke="${OL}" stroke-width="1.3"/><path d="M${c[0]-R*.6} ${c[1]-R*.4}q${R*.4} -${R*.4} ${R*.9} -${R*.35}" stroke="#fff" stroke-width="2" fill="none" opacity=".7"/>`);},
  heavy_bag:i=>{const x=i.x??176;return out('back',`<path d="M${x} 14V40" stroke="${STEEL}" stroke-width="2"/>`+rect(x-13,40,26,86,'#7A2E2E',10));},
  sled:i=>{const x=i.x??150;return out('back',rect(x,150,46,14,FRAME,3)+`<path d="M${x-4} 168H${x+52}" stroke="${OL}" stroke-width="3"/>`+disc([x+23,140],12,PLATE,RIM));},
  // Free weights, at a pose point
  barbell:(i,p)=>out(i.layer||'front',disc(pt(i,p),i.r??17,PLATE,RIM)+(i.chains?`<path d="M${P(pt(i,p))}v${i.chains}" stroke="${STEEL}" stroke-width="3" stroke-dasharray="3 2"/>`:'')),
  // A barbell seen from the front: the bar across, a plate standing at each end.
  barbell_front:(i,p)=>{const c=pt(i,p),w=(i.w??112)/2;return out(i.layer||'front',line([c[0]-w-6,c[1]],[c[0]+w+6,c[1]],STEEL,3)+rect(c[0]-w-4,c[1]-(i.r??17),8,2*(i.r??17),PLATE,3)+rect(c[0]+w-4,c[1]-(i.r??17),8,2*(i.r??17),PLATE,3));},
  ez_bar:(i,p)=>out(i.layer||'front',disc(pt(i,p),14,'#5F707A',STEEL2)),
  // A dumbbell head at the 'ham' point is a sledgehammer: it gets a wooden handle to the hand.
  dumbbell:(i,p)=>{const c=pt(i,p);if(i.at==='ham'&&p.hand){const o=D.dumbbell({...i,at:undefined},{hand:c});return {...o,[i.layer||'front']:line(p.hand,c,WOOD,2.4)+o[i.layer||'front']};}if(i.side){const a=i.angle??0;return out(i.layer||'front',`<g transform="translate(${P(c)}) rotate(${a})">${rect(-11,-2,22,4,STEEL,1)}${rect(-17,-7,7,14,BELL,2)}${rect(10,-7,7,14,BELL,2)}</g>`);}
   return out(i.layer||'front',`<circle cx="${r(c[0])}" cy="${r(c[1])}" r="${i.r??9}" fill="${BELL}" stroke="${OL}" stroke-width="1.2"/><circle cx="${r(c[0])}" cy="${r(c[1])}" r="${(i.r??9)-4}" fill="none" stroke="#5F6A70" stroke-width="1.5"/>`);},
  kettlebell:(i,p)=>{const c=pt(i,p),u=i.up?-1:1;return out(i.layer||'front',`<path d="M${r(c[0]-5)} ${r(c[1])}q5 ${-6*u} 10 0" fill="none" stroke="${OL}" stroke-width="3.4"/><circle cx="${r(c[0])}" cy="${r(c[1]+11*u)}" r="10" fill="${BELL}" stroke="${OL}" stroke-width="1.2"/>`);},
  medicine_ball:(i,p)=>{const c=pt(i,p);return out(i.layer||'front',`<circle cx="${r(c[0])}" cy="${r(c[1])}" r="${i.r??11}" fill="${MED}" stroke="${OL}" stroke-width="1.2"/><path d="M${r(c[0]-11)} ${r(c[1])}h22" stroke="${OL}" stroke-width=".9"/>`);},
  plate:(i,p)=>out(i.layer||'front',disc(pt(i,p),i.r??13,PLATE,RIM)),
  foam_roller:(i,p)=>{const c=Array.isArray(i.at)?i.at:p[i.at||'hip'];return out(i.layer||'back',`<circle cx="${r(c[0])}" cy="${r(c[1])}" r="${i.r??8}" fill="#2E8A7E" stroke="${OL}" stroke-width="1.2"/>`);},
  // Cables, bands and straps: a line from an anchor to a pose point
  cable_stack:(i,p)=>{const x=i.x??196,from=i.from??[x-4,i.y??40],to=pt(i,p);
   return {back:rect(x-2,20,12,150,FRAME,2)+rect(x,96,8,40,PLATE,1)+disc(from,4,STEEL2),mid:'',front:thin(from,to,'#2A3238',1.4)+(i.handle==='rope'?`<path d="M${P(to)}l-3 7M${P(to)}l3 7" stroke="${WOOD}" stroke-width="3" stroke-linecap="round"/>`:i.handle==='bar'?thin([to[0]-9,to[1]],[to[0]+9,to[1]],STEEL,3):'')};},
  band:(i,p)=>{const from=i.from??[200,120],to=pt(i,p);return {back:i.post?rect(from[0]-2,from[1]-6,6,176-from[1],FRAME,2):'',mid:'',front:thin(from,to,BAND,2.6)};},
  straps:(i,p)=>{const from=i.from??[120,14],to=pt(i,p);return {back:'',mid:'',front:thin(from,to,'#2A3238',2)+rect(to[0]-4,to[1]-2,8,6,'#E0AE1E',1)};},
  // Machines
  machine_press:(i,p)=>{const pv=i.pivot??[170,40],h=pt(i,p),seat=i.seat??[110,126],back=i.back;
   return {back:rect(seat[0]-6,seat[1],44,12,PAD,5)+(back?pad(back[0],back[1],70,back[2]??-80):'')+`<path d="M${seat[0]+10} ${seat[1]+12}V170M${pv[0]+6} ${pv[1]}V170" stroke="${FRAME}" stroke-width="5"/>`,mid:'',front:line(pv,h,STEEL,4)+disc(h,4,PAD)};},
  pec_deck:(i,p)=>{const h=pt(i,p),seat=i.seat??[110,126];return {back:rect(seat[0]-6,seat[1],44,12,PAD,5)+pad(seat[0]-4,seat[1]-38,70,-82)+`<path d="M${seat[0]+10} ${seat[1]+12}V170M${seat[0]-18} 28V170" stroke="${FRAME}" stroke-width="5"/>`,mid:'',front:rect(h[0]-6,h[1]-16,12,32,PAD,5)};},
  lever:(i,p)=>{const pv=i.pivot??[60,150],h=pt(i,p);return {back:'',mid:'',front:line(pv,h,STEEL,4)+disc(h,i.r??13,PLATE,RIM)};},
  bars:(i,p)=>out(i.layer||'front',rect(pt(i,p)[0]-14,pt(i,p)[1]-3,28,6,STEEL,3)),
  // Generic machine parts for legs and back
  seat:i=>{const c=i.at??[110,126],w=i.w??40;return out('back',rect(c[0]-w/2,c[1],w,12,PAD,5)+`<path d="M${r(c[0])} ${r(c[1]+12)}V170" stroke="${FRAME}" stroke-width="5"/>`+(i.back?pad(i.back[0],i.back[1],i.back[3]??70,i.back[2]??-80):''));},
  pad:(i,p)=>{const c=pt(i,p);return out(i.layer||'back',pad(c[0],c[1],i.len??44,i.angle??0,i.th??12)+(i.leg?`<path d="M${r(c[0])} ${r(c[1]+6)}V170" stroke="${FRAME}" stroke-width="5"/>`:''));},
  roller:(i,p)=>{const c=pt(i,p),pv=i.pivot;return {back:'',mid:'',front:(pv?line(pv,c,STEEL,4)+disc(pv,4,STEEL2):'')+`<circle cx="${r(c[0])}" cy="${r(c[1])}" r="${i.r??6}" fill="${PAD}" stroke="${OL}" stroke-width="1.2"/>`};},
  leg_press:(i,p)=>{const f=pt(i,{...p,hand:p.foot}),a=i.angle??-45,rad=a*Math.PI/180,dx=Math.cos(rad)*60,dy=Math.sin(rad)*60;
   return {back:`<path d="M${P([f[0]-dx,f[1]-dy])}L${P([f[0]+dx*.6,f[1]+dy*.6])}" stroke="${FRAME}" stroke-width="5" stroke-linecap="round"/>`+(i.seat?rect(i.seat[0]-20,i.seat[1],40,12,PAD,5)+pad(i.seat[0]-22,i.seat[1]-22,56,i.backAngle??-55):''),mid:'',
    front:`<g transform="translate(${P(f)}) rotate(${r(a+90)})">${rect(-14,-2,28,6,STEEL,2)}</g>`+disc([f[0]+dx*.35,f[1]+dy*.35+14],11,PLATE,RIM)};},
 };
 const MAP={'Bands':['band'],'Barbell':['barbell'],'Body Only':['mat'],'Cable':['cable_stack'],'Dumbbell':['dumbbell'],'E-z Curl Bar':['ez_bar'],'Exercise Ball':['swiss_ball'],'Foam Roll':['foam_roller'],'Kettlebells':['kettlebell'],'Machine':['machine_press'],'Medicine Ball':['medicine_ball'],'Other':['plate']};
 function draw(item,pts){const f=D[item.id];if(!f)throw Error('unknown gear: '+item.id);const o=f(item,pts||{});return {back:o.back||'',mid:o.mid||'',front:o.front||''};}
 return Object.freeze({draw,ids:()=>Object.keys(D),forEquipment:e=>MAP[e]||[]});
});
