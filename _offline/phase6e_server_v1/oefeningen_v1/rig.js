'use strict';
// The moving mini-Youri for exercise animations: badge head (member_v1/kit.js), muscular body,
// elbows and knees solved from where hands, feet, hips and shoulders must be. A pose definition
// (def) lists 2-4 key positions; frame(def, p) draws the body at p (0 = first key, 1 = last).
// Spec: docs/superpowers/specs/2026-12-18-oefeninganimaties-design.md
(function(root,factory){
 const req=typeof require==='function';
 const api=factory(root.FMZMemberKit||(req?require('../member_v1/kit.js'):null),root.FMZGear||(req?require('./gear.js'):null));
 if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZRig=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(K,G){
 const SK='#F3C4A0',SH='#DE9F7B',OL='#3B2A21',TEE='#262D33',TEE2='#171C20',TEAL='#5BC0BE',SHORT='#23414F',SHOE='#F4F7F8';
 const L={thigh:38,shin:36,up:26,fore:24,torso:42};
 // The badge head with its staring eyes cut out; eyes() puts focused ones back.
 const HEAD=(()=>{const h=K.head,a=h.indexOf('<ellipse cx="28.2" cy="20.6"'),e='<circle cx="36.1" cy="20.3" r=".45" fill="#fff"/>',b=h.indexOf(e)+e.length;return h.slice(0,a)+'__EYES__'+h.slice(b);})();
 const r=n=>Math.round(n*10)/10;
 const lerp=(a,b,t)=>a+(b-a)*t,lp=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t)];
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],len=v=>Math.hypot(v[0],v[1]),off=(p,d)=>[p[0]+d[0],p[1]+d[1]];
 function ik(a,b,l1,l2,pole){
  const d0=sub(b,a),n0=len(d0)||1e-6,d=Math.min(Math.max(n0,Math.abs(l1-l2)+.5),l1+l2-.2);
  const u=[d0[0]/n0,d0[1]/n0],al=Math.acos(Math.max(-1,Math.min(1,(l1*l1+d*d-l2*l2)/(2*l1*d))));
  const c=[al,-al].map(s=>[a[0]+l1*(u[0]*Math.cos(s)-u[1]*Math.sin(s)),a[1]+l1*(u[0]*Math.sin(s)+u[1]*Math.cos(s))]);
  return len(sub(c[0],pole))<len(sub(c[1],pole))?c[0]:c[1];
 }
 const seg=(a,b,w,fill)=>`<path d="M${r(a[0])} ${r(a[1])}L${r(b[0])} ${r(b[1])}" stroke="${OL}" stroke-width="${w+2.4}" stroke-linecap="round"/><path d="M${r(a[0])} ${r(a[1])}L${r(b[0])} ${r(b[1])}" stroke="${fill}" stroke-width="${w}" stroke-linecap="round"/>`;
 function bulge(a,b,at,rx,ry,fill){const v=sub(b,a),l=len(v)||1e-6,u=[v[0]/l,v[1]/l],n=[-u[1],u[0]],c=[a[0]+v[0]*at,a[1]+v[1]*at],g=r(Math.atan2(u[1],u[0])*180/Math.PI),s=[c[0]-n[0]*ry*.35,c[1]-n[1]*ry*.35];
  return `<ellipse cx="${r(c[0])}" cy="${r(c[1])}" rx="${r(l*rx)}" ry="${ry}" transform="rotate(${g} ${r(c[0])} ${r(c[1])})" fill="${fill}" stroke="${OL}" stroke-width="1.1"/>`
   +`<ellipse cx="${r(s[0])}" cy="${r(s[1])}" rx="${r(l*rx*.55)}" ry="${r(ry*.28)}" transform="rotate(${g} ${r(s[0])} ${r(s[1])})" fill="#fff" opacity=".35"/>`;}
 const fist=(p,c)=>`<circle cx="${r(p[0])}" cy="${r(p[1])}" r="4.6" fill="${c}" stroke="${OL}" stroke-width="1.1"/>`;
 function shoe(f,dir){const a=Math.atan2(dir[1],dir[0])*180/Math.PI;return `<g transform="translate(${r(f[0])} ${r(f[1])}) rotate(${r(a)})"><path d="M-4 -5h9q8 0 8 6v2h-19z" fill="${SHOE}" stroke="${OL}" stroke-width="1.1" stroke-linejoin="round"/><path d="M-4 1.5h17" stroke="${TEAL}" stroke-width="1.6"/></g>`;}
 function leg(hip,foot,pole,skin,dir){const k=ik(hip,foot,L.thigh,L.shin,pole),m=lp(hip,k,.62);
  return seg(k,foot,10.5,skin)+bulge(k,foot,.36,.32,7.2,skin)+seg(hip,k,15,skin)+bulge(hip,k,.62,.34,9.2,skin)+seg(hip,m,18.5,SHORT)+shoe(foot,dir);}
 function arm(sh,hand,pole,skin){const e=ik(sh,hand,L.up,L.fore,pole);
  return seg(e,hand,9,skin)+bulge(e,hand,.4,.36,6.4,skin)+seg(sh,e,11.5,skin)+bulge(sh,e,.55,.4,8,skin)
   +`<circle cx="${r(sh[0])}" cy="${r(sh[1])}" r="8.6" fill="${skin}" stroke="${OL}" stroke-width="1.1"/>`+fist(hand,skin);}
 function torso(hip,sh){const v=sub(sh,hip),l=len(v)||1e-6,u=[v[0]/l,v[1]/l],n=[-u[1],u[0]];
  const p=(t,o)=>[r(hip[0]+v[0]*t+n[0]*o),r(hip[1]+v[1]*t+n[1]*o)];
  return seg(hip,lp(hip,sh,.5),24,TEE)+seg(lp(hip,sh,.45),sh,31,TEE)
   +`<path d="M${p(.62,4).join(' ')}Q${p(.8,9).join(' ')} ${p(.95,3).join(' ')}" stroke="${TEE2}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`
   +`<path d="M${p(.15,-4).join(' ')}L${p(.72,-4).join(' ')}" stroke="${TEAL}" stroke-width="2" stroke-linecap="round" opacity=".9"/>`;}
 // Focused, half-closed eyes; g is the gaze in head space.
 function eyes(g){const e=cx=>{const x=cx+g[0]*.75,y=20.8+g[1]*.6;
  return `<ellipse cx="${cx}" cy="20.8" rx="2.1" ry="1.9" fill="#fff" stroke="${OL}" stroke-width=".6"/><circle cx="${r(x)}" cy="${r(y)}" r="1.25" fill="#7D8F70"/><circle cx="${r(x)}" cy="${r(y)}" r=".65" fill="${OL}"/>`
   +`<path d="M${cx-2.5} 20.3Q${cx} 18.9 ${cx+2.5} 20.3L${cx+2.5} 18.2L${cx-2.5} 18.2z" fill="${SK}"/><path d="M${cx-2.4} 20.3Q${cx} 18.9 ${cx+2.4} 20.3" fill="none" stroke="${OL}" stroke-width=".9" stroke-linecap="round"/>`;};
  return e(28.2)+e(35.8);}
 function head(sh,hip,gaze){const v=sub(sh,hip),l=len(v)||1e-6,u=[v[0]/l,v[1]/l],nb=[sh[0]+u[0]*6,sh[1]+u[1]*6];
  const a=Math.atan2(u[1],u[0])*180/Math.PI+90,t=-a*Math.PI/180,gz=gaze||[1,0],g=[gz[0]*Math.cos(t)-gz[1]*Math.sin(t),gz[0]*Math.sin(t)+gz[1]*Math.cos(t)];
  return `<g transform="translate(${r(nb[0])} ${r(nb[1])}) rotate(${r(a)}) scale(1.05) translate(-32 -41)">${HEAD.replace('__EYES__',eyes(g))}</g>`;}
 const ground=`<ellipse cx="120" cy="171" rx="92" ry="5" fill="#C5D3D9" opacity=".7"/>`;
 // Points at p: keys are spread evenly over 0..1.
 function at(def,p){const k=def.keys,n=k.length;if(n===1)return {...k[0]};
  const x=Math.max(0,Math.min(1,p))*(n-1),i=Math.min(n-2,Math.floor(x)),t=x-i,o={},far=def.far||[-3,-2];
  // A point given in only some keys (say the far hand rising) starts from where it would be by default.
  const get=(key,name)=>key[name]||(name==='handF'?off(key.hand,far):name==='footF'?off(key.foot,[-6,0]):null);
  const a=k[i],b=k[i+1];for(const name of new Set([...Object.keys(a),...Object.keys(b)])){const va=get(a,name)||b[name],vb=get(b,name)||va;
   o[name]=Array.isArray(va)&&typeof va[0]==='number'?lp(va,vb,t).map(v=>Math.round(v*1000)/1000):va;}return o;}
 // One repetition: hard part slowly, short hold, back, short rest. Times in seconds.
 function phase(t,tm){const T=(tm&&tm.total)||3.4,d=(tm&&tm.down)||.42,h=(tm&&tm.hold)||.08,u=(tm&&tm.up)||.32,x=((t%T)+T)%T/T,e=s=>.5-.5*Math.cos(Math.PI*s);
  if(x<d)return e(x/d);if(x<d+h)return 1;if(x<d+h+u)return 1-e((x-d-h)/u);return 0;}
 function frame(def,p){
  const q=at(def,p),far=def.far||[-3,-2],poles=def.poles||{},fd=def.footDir||[1,0];
  const gear=(def.gear||[]).map(g=>G.draw(g,q)),L3=k=>gear.map(g=>g[k]).join('');
  const handF=q.handF||off(q.hand,far),footF=q.footF||off(q.foot,[-6,0]);
  let s=ground+L3('back');
  s+=leg(off(q.hip,far),footF,poles.kneeF||poles.knee||[q.hip[0]+40,q.hip[1]-30],SH,fd);
  s+=arm(off(q.sh,far),handF,poles.elbowF||poles.elbow||[q.sh[0],q.sh[1]+40],SH);
  s+=torso(q.hip,q.sh)+leg(q.hip,q.foot,poles.knee||[q.hip[0]+40,q.hip[1]-30],SK,fd)+L3('mid');
  const nearArm=arm(q.sh,q.hand,poles.elbow||[q.sh[0],q.sh[1]+40],SK),hd=head(q.sh,q.hip,q.gaze||def.gaze);
  s+=def.armBeforeHead?nearArm+hd:hd+nearArm;
  return s+L3('front');
 }
 // Problems that make a pose impossible; an empty list means fine.
 function check(def){const out=[];if(!Array.isArray(def.keys)||def.keys.length<1||def.keys.length>4)return ['keys: 1-4 nodig'];
  def.keys.forEach((k,i)=>{for(const n of ['hip','sh','hand','foot'])if(!Array.isArray(k[n]))out.push(`key ${i}: ${n} ontbreekt`);if(out.length)return;
   const t=len(sub(k.sh,k.hip));if(Math.abs(t-L.torso)>4)out.push(`key ${i}: romp ${r(t)} i.p.v. ${L.torso}`);
   for(const [h,s] of [['hand','sh'],['handF','sh']])if(k[h]&&len(sub(k[h],k[s]))>L.up+L.fore+1.5)out.push(`key ${i}: ${h} te ver van schouder (${r(len(sub(k[h],k[s])))})`);
   for(const f of ['foot','footF'])if(k[f]){if(len(sub(k[f],k.hip))>L.thigh+L.shin+1.5)out.push(`key ${i}: ${f} te ver van heup`);if(k[f][1]>172)out.push(`key ${i}: ${f} onder de vloer`);}
  });return out;}
 // The picture: normally 20 10 200 172; zooms out (same shape, floor stays at the bottom) when the head,
 // a hand or a weight would go above the top edge somewhere in the movement.
 function viewBox(def){
  let top=10;
  for(const k of def.keys||[]){
   const ys=[k.sh[1]-(k.sh[1]<k.hip[1]?52:30)];
   for(const n of ['hand','handF','bar'])if(k[n])ys.push(k[n][1]-(n==='bar'?21:8));
   for(const g of def.gear||[])if(g.at&&typeof g.at==='string'&&k[g.at]&&(g.id==='barbell'||g.id==='plate'||g.id==='medicine_ball'||g.id==='kettlebell'||g.id==='dumbbell'))ys.push(k[g.at][1]-(g.r??18)-4);
   top=Math.min(top,...ys);
  }
  if(top>=10)return '20 10 200 172';
  const r=n=>Math.round(n*10)/10,h=182-top,w=200*h/172;return `${r(120-w/2)} ${r(top)} ${r(w)} ${r(h)}`;
 }
 return Object.freeze({frame,at,phase,check,L,ground,viewBox});
});
