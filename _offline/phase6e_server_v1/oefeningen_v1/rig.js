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
 const SK='#F3C4A0',SH='#DE9F7B',SH2='#C98762',OL='#3B2A21',TEE='#262D33',TEE2='#171C20',TEAL='#5BC0BE',SHORT='#23414F',SHOE='#F4F7F8';
 const L={thigh:38,shin:36,up:26,fore:24,torso:42};
 // Front view: shoulder joints and hip joints this far from the middle (his right is on the left of the picture).
 const SW=[14,2],HW=9.5;
 // The badge head with its staring eyes cut out; eyes() puts focused ones back.
 const NECK0=/^<path d="M27\.5 33h9v9\.6q-4\.5 2\.4-9 0z"[^>]*\/>/,SIDE=K.headSide,NECK=/<!--nek-->[\s\S]*?<!--\/nek-->/;
 const HEAD=(()=>{const h=K.head,a=h.indexOf('<ellipse cx="28.2" cy="20.6"'),e='<circle cx="36.1" cy="20.3" r=".45" fill="#fff"/>',b=h.indexOf(e)+e.length;return h.slice(0,a)+'__EYES__'+h.slice(b);})();
 const r=n=>Math.round(n*10)/10;
 const lerp=(a,b,t)=>a+(b-a)*t,lp=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t)];
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],len=v=>Math.hypot(v[0],v[1]),off=(p,d)=>[p[0]+d[0],p[1]+d[1]];
 function ik(a,b,l1,l2,pole,side){
  const d0=sub(b,a),n0=len(d0)||1e-6,d=Math.min(Math.max(n0,Math.abs(l1-l2)+.5),l1+l2-.2);
  const u=[d0[0]/n0,d0[1]/n0],al=Math.acos(Math.max(-1,Math.min(1,(l1*l1+d*d-l2*l2)/(2*l1*d))));
  const c=[al,-al].map(s=>[a[0]+l1*(u[0]*Math.cos(s)-u[1]*Math.sin(s)),a[1]+l1*(u[0]*Math.sin(s)+u[1]*Math.cos(s))]);
  if(side)return side>0===al>=0?c[0]:c[1];
  return len(sub(c[0],pole))<len(sub(c[1],pole))?c[0]:c[1];
 }
 const unit=v=>{const l=len(v)||1e-6;return [v[0]/l,v[1]/l];},dot=(a,b)=>a[0]*b[0]+a[1]*b[1],P=p=>r(p[0])+' '+r(p[1]);
 const rot=(v,deg)=>{const t=deg*Math.PI/180;return [v[0]*Math.cos(t)-v[1]*Math.sin(t),v[0]*Math.sin(t)+v[1]*Math.cos(t)];};
 const deg=v=>Math.atan2(v[1],v[0])*180/Math.PI,wrap=x=>((x+540)%360)-180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 // Smooth curve through points (Catmull-Rom as cubic Béziers); closed: a round, seamless outline.
 function curve(pts,closed){const n=pts.length;let d='';const g=i=>closed?pts[(i+n)%n]:pts[Math.max(0,Math.min(n-1,i))];
  for(let i=0;i<(closed?n:n-1);i++){const p0=g(i-1),p1=g(i),p2=g(i+1),p3=g(i+2);
   d+='C'+P([p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6])+' '+P([p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6])+' '+P(p2);}return d;}
 const blob=(pts,fill,extra='')=>'<path d="M'+P(pts[0])+curve(pts,true)+'Z" fill="'+fill+'"'+extra+'/>';
 const outl=' stroke="'+OL+'" stroke-width="1.1" stroke-linejoin="round"';
 // A muscle between a and b: prof rows [t, out, in] give the half width on the outer (joint) side and the inner side.
 // capA/capB: how far the rounded ends reach past a and b. Returns the outline points.
 function shape(a,b,side,prof,capA,capB){const v=sub(b,a),u=unit(v),n=[-u[1]*side,u[0]*side],at=(t,w)=>[a[0]+v[0]*t+n[0]*w,a[1]+v[1]*t+n[1]*w];
  const o=prof.map(([t,w])=>at(t,w)),i=prof.map(([t,,w])=>at(t,-w)).reverse(),L=len(v)||1e-6;
  return [...o,at(1+capB/L,(prof[prof.length-1][1]-prof[prof.length-1][2])/2),...i,at(-capA/L,(prof[0][1]-prof[0][2])/2)];}
 // A band along the inner side (cel shading), same frame as shape().
 function band(a,b,side,prof,k){const v=sub(b,a),u=unit(v),n=[-u[1]*side,u[0]*side],at=(t,w)=>[a[0]+v[0]*t+n[0]*w,a[1]+v[1]*t+n[1]*w];
  const p=prof.slice(1,-1);return [...p.map(([t,,w])=>at(t,-w)),...p.map(([t,,w])=>at(t,-w*k)).reverse()];}
 const line=(pts,c,w,o=1)=>'<path d="M'+P(pts[0])+curve(pts,false)+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round"'+(o<1?' opacity="'+o+'"':'')+'/>';
 const along=(a,b,side)=>{const v=sub(b,a),u=unit(v),n=[-u[1]*side,u[0]*side];return (t,w)=>[a[0]+v[0]*t+n[0]*w,a[1]+v[1]*t+n[1]*w];};
 // Which side the joint sticks out to (elbow back, knee forward); a straight limb asks the pole.
 function sideOf(a,j,e,pole){const v=sub(e,a),L0=len(v)||1e-6,cj=(v[0]*(j[1]-a[1])-v[1]*(j[0]-a[0]))/L0,cp=v[0]*(pole[1]-a[1])-v[1]*(pole[0]-a[0]);return (Math.abs(cj)>.8?cj:cp)>=0?1:-1;}
 // Youri's build (photo 2026-12-22): big round shoulders, thick arms and forearms, deep chest.
 const UP=[[0,8.4,7.8],[.3,8.6,8.2],[.56,7.4,9.2],[.82,5.8,6.6],[1,5,5]],FORE=[[0,5.2,5],[.22,6.6,5.6],[.5,5.4,4.4],[.84,3.8,3.3],[1,3.5,3.2]];
 // Legs (Youri 2026-12-22 "fix de benen"): quad in front, hamstring and glute behind, a narrower knee; calf behind, slim ankle.
 const THIGH=[[0,9.8,10.8],[.25,10.6,10],[.5,10.2,8.8],[.75,8.3,7],[.92,6,5.6],[1,5.2,5]],SHIN=[[0,5.2,5],[.18,5,7.4],[.35,4.7,7.9],[.6,3.9,5.4],[.85,3.1,3.4],[1,2.9,3.1]];
 const SLEEVE=[[0,10.4,9.6],[.16,10.6,9.8],[.3,9.6,9.8]],SHORTS=[[0,11.6,12.6],[.25,12.2,11.6],[.56,11,10]];
 // Clothing edge: outline along both sides with a straight hem at the last row and a round top.
 function pieceD(a,b,side,prof,cap){const f=along(a,b,side),o=prof.map(([t,w])=>f(t,w)),i=prof.map(([t,,w])=>f(t,-w)).reverse(),top=f(-cap/(len(sub(b,a))||1),0);
  return 'M'+P(top)+curve([top,...o],false)+'L'+P(i[0])+curve([...i,top],false)+'Z';}
 function piece(a,b,side,prof,cap,fill,edge=outl){const f=along(a,b,side),o=prof.map(([t,w])=>f(t,w)),i=prof.map(([t,,w])=>f(t,-w)).reverse(),top=f(-cap/(len(sub(b,a))||1),0);
  const loop=[top,...o];return '<path d="M'+P(top)+curve(loop,false)+'L'+P(i[0])+curve([...i,top],false)+'Z" fill="'+fill+'"'+edge+'/>';}
 // The tattoo on Youri's right forearm: a pointed crown/fan, banded zigzag and arches, flame leaves at the wrist.
 function tattoo(e,hand,side){const f=along(e,hand,side),w=t=>{let o=0,i=0;for(let k=0;k<FORE.length-1;k++){const [t0,o0,i0]=FORE[k],[t1,o1,i1]=FORE[k+1];if(t>=t0&&t<=t1){const x=(t-t0)/(t1-t0);o=lerp(o0,o1,x);i=lerp(i0,i1,x);}}return [o,i];};
  const q=(t0,s)=>{const t=.2+t0*.78,[o,i]=w(t);return f(t,s>0?s*o*.86:s*i*.86);},poly=pts=>'M'+pts.map(([t,s])=>P(q(t,s))).join('L')+'Z',ink='#211B18';
  let d=poly([[.08,0],[.13,.26],[.18,0],[.13,-.26]])+poly([[.2,0],[.42,.2],[.42,-.2]])+poly([[.22,.34],[.42,.92],[.42,.5]])+poly([[.22,-.34],[.42,-.92],[.42,-.5]])+poly([[.3,.28],[.42,.42],[.42,.3]])+poly([[.3,-.28],[.42,-.42],[.42,-.3]]);
  const zig=[];for(let k=0;k<=8;k++)zig.push([k%2?.5:.56,-.92+k*.23]);
  let st='M'+P(q(.44,-.95))+'L'+P(q(.44,.95))+'M'+zig.map(([t,s])=>P(q(t,s))).join('L')+'M'+P(q(.58,-.95))+'L'+P(q(.58,.95))+'M'+P(q(.67,-.95))+'L'+P(q(.67,.95));
  for(const c of [-.6,0,.6])d+=poly([[.6,c-.22],[.66,c-.22],[.66,c+.22],[.6,c+.22],[.63,c]]);
  for(const [c,l] of [[-.6,.88],[-.28,.92],[0,.98],[.28,.92],[.6,.88]])d+=poly([[.71,c-.13],[l,c],[.71,c+.13],[.76,c]]);
  return '<g data-deel="tatoeage" opacity=".88"><path d="'+d+'" fill="'+ink+'"/><path d="'+st+'" fill="none" stroke="'+ink+'" stroke-width=".7" stroke-linecap="round"/></g>';}
 function fist(hand,dir,skin,shade){const a=r(deg(dir));
  return '<g transform="translate('+P(hand)+') rotate('+a+')"><path d="M-3.4 -4.6H2.4C5.6 -4.6 6.6 -2.4 6.6 0S5.6 4.6 2.4 4.6H-3.4C-4.6 4.6 -5 3.6 -5 2.4V-2.4C-5 -3.6 -4.6 -4.6 -3.4 -4.6Z" fill="'+skin+'"'+outl+'/>'
   +'<path d="M2.2 -2.2H5.4M2.2 0H5.8M2.2 2.2H5.4" stroke="'+shade+'" stroke-width=".8" stroke-linecap="round"/></g>';}
 function shoe(f,dir){const a=deg(dir);return '<g transform="translate('+P(f)+') rotate('+r(a)+')"><path d="M-5.5 -6.5H2.5C4.6 -6.5 5.6 -4.8 6.8 -3.4C9.6 -2.6 13.6 -1.6 13.6 1.4V3H-5.5Z" fill="'+SHOE+'"'+outl+'/><path d="M-5.5 1.2H13.6" stroke="'+TEAL+'" stroke-width="1.6"/><path d="M0 -6.2L3.4 -3" stroke="'+OL+'" stroke-width=".7" opacity=".5"/></g>';}
 function legSkin(hip,k,foot,pole,skin,shade,sz=1){const s=sideOf(hip,k,foot,pole),T=THIGH.map(([t,o,i])=>[t,o*sz,i*sz]),S=SHIN.map(([t,o,i])=>[t,o*sz,i*sz]);
  return blob(shape(k,foot,s,S,3,2.4),skin,outl)+blob(band(k,foot,s,S,.25),shade,' opacity=".5"')
   +blob(shape(hip,k,s,T,5,4),skin,outl)+line([along(hip,k,s)(.68,2),along(hip,k,s)(.8,1.4),along(hip,k,s)(.93,.6)],shade,1);}
 function leg(hip,k,foot,pole,skin,shade,dir){return '<g data-deel="been">'+legSkin(hip,k,foot,pole,skin,shade)+shoe(foot,dir)+'</g>';}
 // The shorts: one closed shape over both hips and the tops of both thighs. Every part is drawn first as a dark
 // outline, then all fills on top, so only the outer edge shows and nothing of the hips or legs shines through.
 function shorts(parts,pelvis){const out=parts.map(([d])=>'<path d="'+d+'" fill="'+OL+'" stroke="'+OL+'" stroke-width="2.2" stroke-linejoin="round"/>').join('')
  +'<path d="'+pelvis+'" fill="'+OL+'" stroke="'+OL+'" stroke-width="2.2" stroke-linejoin="round"/>';
  const fill=parts.map(([d,c])=>'<path d="'+d+'" fill="'+c+'"/>').join('')+'<path d="'+pelvis+'" fill="'+SHORT+'"/>';
  return '<g data-deel="broek">'+out+fill+parts.map(([,,hem])=>hem||'').join('')+'</g>';}
 function thighPart(hip,k,foot,pole,fill,hemC,sz=1,inner=1){const s=sideOf(hip,k,foot,pole),f=along(hip,k,s),S=SHORTS.map(([t,o,i])=>[t,o*sz,i*sz*inner]),e=S[S.length-1];
  return [pieceD(hip,k,s,S,5.5),fill,hemC?line([f(e[0]-.03,-e[2]+.8),f(e[0]-.03,e[1]-.8)],hemC,1.4):''];}
 function arm(sh,e,hand,pole,skin,shade,ink){const s=sideOf(sh,e,hand,pole),A=along(sh,e,s);
  return blob(shape(e,hand,s,FORE,3,1),skin,outl)+blob(band(e,hand,s,FORE,.3),shade,' opacity=".5"')+(ink?tattoo(e,hand,s):'')
   +blob(shape(sh,e,s,UP,4,3.4),skin,outl)+blob(band(sh,e,s,UP,.3),shade,' opacity=".5"')+line([A(.42,1.2),A(.62,.2),A(.8,-.4)],shade,.9)
   +piece(sh,e,s,SLEEVE,10,TEE)+fist(hand,sub(hand,e),skin,shade);}
 // Black FitMetZorge tee over a deep chest and wide back; f is the side he faces.
 const TORSO=[[.03,10,9.6],[.16,10.8,11.6],[.4,12.8,13.6],[.62,15.8,14.6],[.8,16,14.8],[.95,14.8,14],[1.06,12.6,12.6],[1.14,8,8.6]];
 function torso(hip,sh){const f=along(hip,sh,1),fr=TORSO.map(([t,w])=>f(t,w)),bk=TORSO.map(([t,,w])=>f(t,-w)).reverse(),top=f(1.2,-.4);
  return '<g data-deel="romp">'+blob([f(-.03,0),...fr,top,...bk],TEE,outl)
   +blob([...TORSO.slice(1,-1).map(([t,,w])=>f(t,-w)),...TORSO.slice(1,-1).map(([t,,w])=>f(t,-w*.55)).reverse()],TEE2,' opacity=".75"')
   +line([f(.56,13),f(.6,8),f(.66,3)],TEE2,1.4)+line([f(.1,-8),f(.13,0),f(.11,8)],TEE2,1,.7)
   +'<path d="M'+P(f(.7,4.6))+'L'+P(f(.7,8.8))+'L'+P(f(.77,8.8))+'L'+P(f(.77,4.6))+'Z" fill="'+TEAL+'" opacity=".95"/></g>';}
 // Where the head looks: profile along the body's front, turned up to 40° toward the gaze; the eye does the rest.
 // Looking clearly backwards mirrors the head.
 function look(def,p){return aim(at(def,p),def);}
 // The neck bends further (up to 60° more) when the head would otherwise sink into the floor (a bridge, shoulders down).
 function aim(q,def){const u=unit(sub(q.sh,q.hip)),fwd=[-u[1],u[0]],g=unit(q.gaze||def.gaze||[1,0]),flip=dot(g,fwd)<-.35,fe=flip?[-fwd[0],-fwd[1]]:fwd;
  const phi=wrap(deg(g)-deg(fe));let tilt=clamp(phi*.85,-40,40);const nb=[q.sh[0]-u[0]*.5,q.sh[1]-u[1]*.5],hc=t=>off(nb,rot([0,-22],deg(u)+90+t));
  if(hc(tilt)[1]>HEADY){let best=tilt;for(let x=1;x<=60;x++)for(const t of [tilt+x,tilt-x])if(hc(t)[1]<=HEADY&&best===tilt)best=t;tilt=best;}
  return {dir:rot(fe,tilt),tilt,flip,rest:phi-tilt,up:u,head:hc(tilt)};}
 const HEADY=164;
 // Profile eye in the style of the animation's front eyes: white, green iris, focused half-closed lid.
 function eyeSide(rest,flip){const dy=clamp(Math.sin(rest*Math.PI/180)*(flip?-1:1),-1,1)*.5;
  return '<path d="M37.6 20.9Q39.9 18.9 41.8 20.3Q41.2 22.6 37.6 20.9z" fill="#fff" stroke="'+OL+'" stroke-width=".6"/><circle cx="40.4" cy="'+r(20.9+dy)+'" r="1.2" fill="#7D8F70"/><circle cx="40.6" cy="'+r(20.9+dy)+'" r=".62" fill="'+OL+'"/>'
   +'<path d="M37.4 20.6Q39.9 18.5 42 20.1L42 18.4L37.4 18.4z" fill="'+SK+'"/><path d="M37.4 20.6Q39.9 18.5 42 20.1" fill="none" stroke="'+OL+'" stroke-width=".9" stroke-linecap="round"/>';}
 function eyes(g){const e=cx=>{const x=cx+g[0]*.75,y=20.8+g[1]*.6;
  return '<ellipse cx="'+cx+'" cy="20.8" rx="2.1" ry="1.9" fill="#fff" stroke="'+OL+'" stroke-width=".6"/><circle cx="'+r(x)+'" cy="'+r(y)+'" r="1.25" fill="#7D8F70"/><circle cx="'+r(x)+'" cy="'+r(y)+'" r=".65" fill="'+OL+'"/>'
   +'<path d="M'+r(cx-2.5)+' 20.3Q'+cx+' 18.9 '+r(cx+2.5)+' 20.3L'+r(cx+2.5)+' 18.2L'+r(cx-2.5)+' 18.2z" fill="'+SK+'"/><path d="M'+r(cx-2.4)+' 20.3Q'+cx+' 18.9 '+r(cx+2.4)+' 20.3" fill="none" stroke="'+OL+'" stroke-width=".9" stroke-linecap="round"/>';};
  return e(28.2)+e(35.8);}
 function head(q,def){const u=unit(sub(q.sh,q.hip)),nb=[q.sh[0]-u[0]*.5,q.sh[1]-u[1]*.5];
  if(def.view==='front'){const a=deg(u)+90,t=-a*Math.PI/180,gz=q.gaze||def.gaze||[0,0],g=[gz[0]*Math.cos(t)-gz[1]*Math.sin(t),gz[0]*Math.sin(t)+gz[1]*Math.cos(t)];
   return '<g data-deel="hoofd" data-zicht="voor" transform="translate('+P(nb)+') rotate('+r(a)+') scale(1.05) translate(-32 -41)">'+HEAD.replace(NECK0,'').replace('__EYES__',eyes(g))+'</g><!--/hoofd-->';}
  const l=aim(q,def),a=deg(u)+90+l.tilt,tf='translate('+P(nb)+') rotate('+r(a)+')'+(l.flip?' scale(-1.05 1.05)':' scale(1.05)')+' translate(-32 -41)';
  return '<g data-deel="hoofd" data-zicht="profiel" transform="'+tf+'">'+SIDE.replace(NECK,'').replace(/<!--oog-->[\s\S]*?<!--\/oog-->/,eyeSide(l.rest,l.flip))+'</g><!--/hoofd-->';}
 // The neck goes behind the tee's collar; same transform as the head.
 function neck(q,def){if(def.view==='front')return '';const u=unit(sub(q.sh,q.hip)),nb=[q.sh[0]-u[0]*.5,q.sh[1]-u[1]*.5],l=aim(q,def);
  return '<g transform="translate('+P(nb)+') rotate('+r(deg(u)+90+l.tilt)+')'+(l.flip?' scale(-1.05 1.05)':' scale(1.05)')+' translate(-32 -41)">'+(SIDE.match(NECK)||[''])[0]+'</g>';}
 const ground=`<ellipse cx="120" cy="171" rx="92" ry="5" fill="#C5D3D9" opacity=".7"/>`;
 // Points at p: keys are spread evenly over 0..1.
 function at(def,p){const k=def.keys,n=k.length;if(n===1)return {...k[0]};
  const x=Math.max(0,Math.min(1,p))*(n-1),i=Math.min(n-2,Math.floor(x)),t=x-i,o={},far=def.far||[-3,-2];
  // A point given in only some keys (say the far hand rising) starts from where it would be by default.
  const get=(key,name)=>key[name]||(name==='handF'?off(key.hand,far):name==='footF'?off(key.foot,[-6,0]):null);
  const a=k[i],b=k[i+1];for(const name of new Set([...Object.keys(a),...Object.keys(b)])){const va=get(a,name)||b[name],vb=get(b,name)||va;
   o[name]=Array.isArray(va)&&typeof va[0]==='number'?lp(va,vb,t):va;}
  const R3=v=>v.map(x=>Math.round(x*1000)/1000),BODY=new Set(['hip','sh','hand','handF','foot','footF','gaze']);
  // A planted foot with the leg as long in both keys (a push-up, a plank): the hip swings round the foot, so the leg
  // stays straight halfway instead of buckling on the short cut.
  if(a.foot&&b.foot&&len(sub(a.foot,b.foot))<.5){const ra=sub(a.hip,a.foot),rb=sub(b.hip,b.foot);if(len(sub(ra,rb))>1&&Math.abs(len(ra)-len(rb))<1)o.hip=off(a.foot,arc(ra,rb,t));}
  o.sh=off(o.hip,arc(sub(a.sh,a.hip),sub(b.sh,b.hip),t));
  for(const [h,d] of def.view==='front'?[['hand',[-SW[0],SW[1]]],['handF',SW]]:[['hand',[0,0]],['handF',far]]){const ha=get(a,h),hb=get(b,h);if(!ha||!hb||len(sub(ha,hb))<1.5)continue;
   const nh=off(off(o.sh,d),arc(sub(ha,off(a.sh,d)),sub(hb,off(b.sh,d)),t));
   for(const name of Object.keys(o)){if(BODY.has(name))continue;const pa=get(a,name)||b[name],pb=get(b,name)||pa;
    // Held things (a bar, a ball, a hammer head) keep their distance to the hand and turn with it.
    if(!Array.isArray(pa)||typeof pa[0]!=='number')continue;const da=len(sub(pa,ha)),db=len(sub(pb,hb));
    if(da<26&&db<26)o[name]=off(nh,lp(sub(pa,ha),sub(pb,hb),t));else if(da<70&&Math.abs(da-db)<10)o[name]=off(nh,arc(sub(pa,ha),sub(pb,hb),t));}
   o[h]=nh;}
  for(const name of Object.keys(o))if(Array.isArray(o[name])&&typeof o[name][0]==='number')o[name]=R3(o[name]);
  return o;}
 // Between two directions: turn and stretch instead of cutting the corner (keeps bones and torso their length).
 function arc(va,vb,t){const la=len(va),lb=len(vb);if(la<1e-6||lb<1e-6)return lp(va,vb,t);
  let A=Math.atan2(va[1],va[0]),B=Math.atan2(vb[1],vb[0]);if(B-A>Math.PI)B-=2*Math.PI;if(A-B>Math.PI)B+=2*Math.PI;
  const an=lerp(A,B,t),l=lerp(la,lb,t);return [Math.cos(an)*l,Math.sin(an)*l];}
 // The four limbs in one picture: root, end, pole and bone lengths.
 // A hand or foot past full reach is pulled in to it, so bones never stretch (Youri 2026-12-23); held gear stays put.
 function limbs(def,q){const m=limbs0(def,q);for(const k of Object.keys(m)){const [r0,e,,l1,l2]=m[k],v=sub(e,r0),d=len(v),mx=l1+l2-.2;if(d>mx)m[k][1]=off(r0,[v[0]*mx/d,v[1]*mx/d]);}
  // An empty hand or a foot low by the floor whose elbow or knee would go through it slides out until the joint stays
  // above (an arm or leg flat on the mat); never further down.
  if(def.view!=='front')for(const k of ['elbow','elbowF','knee','kneeF']){const [r0,e,,l1,l2]=m[k],h={elbow:'hand',elbowF:'handF',knee:'foot',kneeF:'footF'}[k],kn=k.startsWith('knee'),side=(def.bend&&def.bend[k])||(kn?-1:1),lim=kn?FLOORK:FLOORJ;
   if(e[1]<(kn?163:140)||(def.gear||[]).some(g=>g.at===h)||ik(r0,e,l1,l2,e,side)[1]<=lim)continue;
   const v=sub(e,r0),d=len(v)||1e-6,mx=l1+l2-.2,cap=kn?Math.max(e[1],168):Math.max(e[1],170),to=t=>{const p=off(r0,[v[0]*t/d,v[1]*t/d]);return [p[0],Math.min(p[1],cap)];};let lo=d,hi=mx*1.3;
   for(let i=0;i<24;i++){const mid=(lo+hi)/2;if(ik(r0,to(mid),l1,l2,e,side)[1]<=lim)hi=mid;else lo=mid;}const nw=to(hi);if(ik(r0,nw,l1,l2,e,side)[1]<=lim+.5){const w=sub(nw,r0),dw=len(w);m[k][1]=dw>mx?off(r0,[w[0]*mx/dw,w[1]*mx/dw]):nw;}}
  return m;}
 const FLOORJ=169,FLOORK=170;
 function limbs0(def,q){if(def.view==='front')return limbsFront(def,q);const far=def.far||[-3,-2],P0=def.poles||{},kp=P0.knee||[q.hip[0]+40,q.hip[1]-30],ep=P0.elbow||[q.sh[0],q.sh[1]+40];
  return {kneeF:[off(q.hip,far),q.footF||off(q.foot,[-6,0]),P0.kneeF||kp,L.thigh,L.shin],elbowF:[off(q.sh,far),q.handF||off(q.hand,far),P0.elbowF||ep,L.up,L.fore],
   knee:[q.hip,q.foot,kp,L.thigh,L.shin],elbow:[q.sh,q.hand,ep,L.up,L.fore]};}
 function limbsFront(def,q){const P0=def.poles||{},hF=q.handF||[2*q.sh[0]-q.hand[0],q.hand[1]],fF=q.footF||[2*q.hip[0]-q.foot[0],q.foot[1]],sR=off(q.sh,[-SW[0],SW[1]]),sL=off(q.sh,SW),hR=off(q.hip,[-HW,0]),hL=off(q.hip,[HW,0]);
  return {kneeF:[hL,fF,P0.kneeF||off(hL,[14,38]),L.thigh,L.shin],elbowF:[sL,hF,P0.elbowF||off(sL,[30,30]),L.up,L.fore],
   knee:[hR,q.foot,P0.knee||off(hR,[-14,38]),L.thigh,L.shin],elbow:[sR,q.hand,P0.elbow||off(sR,[-30,30]),L.up,L.fore]};}
 const bend=([a,e,pole,l1,l2])=>{const j=ik(a,e,l1,l2,pole),v=sub(e,a),w=sub(j,a);return v[0]*w[1]-v[1]*w[0]>=0?1:-1;};
 // Elbows and knees for picture p. Which way a joint bends is fixed for the whole movement (taken from the key where it
 // bends most), so it never snaps to the other side halfway. When keys bend clearly opposite ways the body decides:
 // an elbow folds the forearm forward, a knee folds the shin back (he faces right in every pose).
 function joints(def,p){const q=at(def,p),k=def.keys,n=k.length,lq=limbs(def,q),o={};
  const all=n>1?k.map((_,i)=>limbs(def,at(def,i/(n-1)))):[lq];
  for(const name of Object.keys(lq)){const info=all.map(l=>{const [a,e,,l1,l2]=l[name];return {side:bend(l[name]),slack:l1+l2-len(sub(e,a))};});
   const top=info.reduce((m,v)=>v.slack>m.slack?v:m),clash=info.some(v=>v.side!==top.side&&v.slack>8);
   // Side view (Youri 2026-12-23 "benen omgedraaid bij opdrukken"): the body always decides, whatever the pole says,
   // so a knee or elbow never bends backwards. def.bend[name] overrides it for an arm seen out to the side.
   const body=name.startsWith('elbow')?1:-1,side=def.view!=='front'?((def.bend&&def.bend[name])||body):clash?body:top.side;
   const [a,e,pole,l1,l2]=lq[name];o[name]=def.view==='front'&&Array.isArray(q[name])?q[name]
    // From the front a nearly straight leg stands straight: the knee on the hip-ankle line, not pushed sideways.
    :def.view==='front'&&name.startsWith('knee')&&l1+l2-len(sub(e,a))<6?lp(a,e,l1/(l1+l2)):ik(a,e,l1,l2,pole,side);}
  return o;}
 // Toes (Youri 2026-12-23): def.footDir as long as an ankle can do that with this shin; otherwise the nearest that can:
 // between pointed (along the shin, 0°) and 55° past a right angle in front of it (-145°). Never a foot backwards.
 const TOE=[-145,-5];
 function toe(k,foot,fd){const sh=sub(foot,k),a=deg(sh),f=wrap(deg(fd)-a);if(len(sh)<1e-6||f>=TOE[0]&&f<=TOE[1])return fd;
  const near=Math.abs(wrap(f-TOE[0]))<Math.abs(wrap(f-TOE[1]))?TOE[0]:TOE[1];return rot(unit(sh),near);}
 function toes(def,p){if(def.view==='front')return {};const j=joints(def,p),lm=limbs(def,at(def,p)),fd=def.footDir||[1,0];return {knee:toe(j.knee,lm.knee[1],fd),kneeF:toe(j.kneeF,lm.kneeF[1],fd)};}
 // One repetition: hard part slowly, short hold, back, short rest. Times in seconds.
 function phase(t,tm){const T=(tm&&tm.total)||3.4,d=(tm&&tm.down)||.42,h=(tm&&tm.hold)||.08,u=(tm&&tm.up)||.32,x=((t%T)+T)%T/T,e=s=>.5-.5*Math.cos(Math.PI*s);
  if(x<d)return e(x/d);if(x<d+h)return 1;if(x<d+h+u)return 1-e((x-d-h)/u);return 0;}
 // Front view: the same body seen from the front, the badge head looking at you.
 const TF=[[-.02,12.6],[.15,12.4],[.45,15.4],[.72,18.6],[.88,19.4],[.98,17.6],[1.08,11.5]];
 function torsoFront(hip,sh){const f=along(hip,sh,1),R=TF.map(([t,w])=>f(t,-w)),Lf=TF.map(([t,w])=>f(t,w)).reverse();
  return '<g data-deel="romp">'+blob([f(-.04,0),...R,f(1.15,0),...Lf],TEE,outl)+blob([...TF.slice(1,-1).map(([t,w])=>f(t,w)),...TF.slice(1,-1).map(([t,w])=>f(t,w*.78)).reverse()],TEE2,' opacity=".7"')
   +line([f(.58,-16),f(.57,-8),f(.63,-1.2)],TEE2,1.4)+line([f(.58,16),f(.57,8),f(.63,1.2)],TEE2,1.4)+line([f(.08,-11),f(.1,0),f(.08,11)],TEE2,1,.7)
   +line([f(1.08,-6.4),f(1.02,0),f(1.08,6.4)],TEE2,1.3)
   +'<path d="M'+P(f(.74,-3.4))+'L'+P(f(.74,3.4))+'M'+P(f(.7,-3.4))+'L'+P(f(.78,-3.4))+'M'+P(f(.7,3.4))+'L'+P(f(.78,3.4))+'" stroke="'+TEAL+'" stroke-width="1.5" stroke-linecap="round"/></g>';}
 const shoeFront=f=>'<g transform="translate('+P(f)+')"><path d="M-5.6 -5.4H5.6C7 -5.4 7.6 -3.8 7.8 -1.8L8.2 2.8H-8.2L-7.8 -1.8C-7.6 -3.8 -7 -5.4 -5.6 -5.4Z" fill="'+SHOE+'"'+outl+'/><path d="M-8 1.2H8" stroke="'+TEAL+'" stroke-width="1.6"/></g>';
 const NECKF='<path d="M25.4 30h13.2l1.6 13q-8.2 2.6-16.4 0z" fill="'+SH+'" stroke="'+OL+'" stroke-width=".9"/>';
 function frameFront(def,p){
  const q=at(def,p),j=joints(def,p),lm=limbs(def,q),u=unit(sub(q.sh,q.hip)),nb=[q.sh[0]-u[0]*.5,q.sh[1]-u[1]*.5];
  const gear=(def.gear||[]).map(g=>G.draw(g,q)),L3=k=>{const x=gear.map(g=>g[k]).join('')+(def.art&&def.art[k]||'');return x?'<g data-gear="'+k+'">'+x+'</g><!--/gear-->':'';};
  // From the front the legs show their full width (quads and inner thigh): a little fuller than from the side.
  const legF=n=>{const [a,e,po]=lm[n];return '<g data-deel="been">'+legSkin(a,j[n],e,po,SK,SH,1.05)+shoeFront(e)+'</g>';};
  const tp=n=>{const [a,e,po]=lm[n];return thighPart(a,j[n],e,po,SHORT,'#30566A',1.02,.7);},fh=along(q.hip,q.sh,1);
  const pel='M'+P(fh(.16,-14))+curve([fh(.16,-14),fh(-.02,-14.6),fh(-.12,-8),fh(-.15,0),fh(-.12,8),fh(-.02,14.6),fh(.16,14)],true)+'Z';
  const armF=(n,ink)=>{const [a,e,po]=lm[n];return arm(a,j[n],e,po,SK,SH,ink);};
  return ground+L3('back')+legF('knee')+legF('kneeF')+shorts([tp('knee'),tp('kneeF')],pel).replace(/<\/g>$/,line([fh(-.04,0),fh(-.16,0)],OL,1.1)+'</g>')
   +'<g transform="translate('+P(nb)+') rotate('+r(deg(u)+90)+') scale(1.05) translate(-32 -41)">'+NECKF+'</g>'
   +torsoFront(q.hip,q.sh)+L3('mid')+armF('elbowF',false)+armF('elbow',true)+head(q,def)+L3('front');
 }
 // Missing or empty keys (a pose still loading, a broken definition): an empty floor, never an error.
 const ok=def=>!!def&&Array.isArray(def.keys)&&def.keys.length>0;
 function frame(def,p){return ok(def)?draw(def,p):ground;}
 // Animation frames, cached per exercise: p rounded to STEPS steps per cycle (one drawing costs ~1.6 ms; a cycle
 // draws each step once). step(p) tells callers when the picture really changes, so they only then touch the DOM.
 const STEPS=60,CACHE=new WeakMap();
 const step=p=>Math.round(Math.max(0,Math.min(1,+p||0))*(STEPS-1));
 function frameStep(def,p){if(!ok(def))return ground;let m=CACHE.get(def);if(!m)CACHE.set(def,m=new Map());
  const k=step(p);let s=m.get(k);if(s===undefined)m.set(k,s=draw(def,k/(STEPS-1)));return s;}
 const cacheSize=def=>(def&&CACHE.get(def)?.size)||0;
 // def.art = {back|mid|front: svg} adds fixed drawings to a layer (the badges: bar, calendar, flame, crown).
 function draw(def,p){
  if(def.view==='front')return frameFront(def,p);
  const q=at(def,p),far=def.far||[-3,-2],poles=def.poles||{},fd=def.footDir||[1,0];
  const gear=(def.gear||[]).map(g=>G.draw(g,q)),L3=k=>{const x=gear.map(g=>g[k]).join('')+(def.art&&def.art[k]||'');return x?'<g data-gear="'+k+'">'+x+'</g><!--/gear-->':'';};
  const j=joints(def,p),lm=limbs(def,q),go=(n,f)=>f(lm[n][0],j[n],lm[n][1],lm[n][2]);
  let s=ground+L3('back');
  s+=go('kneeF',(a,k,e,po)=>leg(a,k,e,po,SH,SH2,toe(k,e,fd)));
  s+=go('elbowF',(a,k,e,po)=>arm(a,k,e,po,SH,SH2,false));
  const fh=along(q.hip,q.sh,1),pel='M'+P(fh(.2,11))+curve([fh(.2,11),fh(.05,11.6),fh(-.06,8),fh(-.1,0),fh(-.06,-8),fh(.05,-11.8),fh(.2,-11.4)],true)+'Z';
  s+=go('knee',(a,k,e,po)=>leg(a,k,e,po,SK,SH,toe(k,e,fd)))+shorts([go('kneeF',(a,k,e,po)=>thighPart(a,k,e,po,SHORT,'')),go('knee',(a,k,e,po)=>thighPart(a,k,e,po,SHORT,'#30566A'))],pel)+neck(q,def)+torso(q.hip,q.sh)+L3('mid');
  const nearArm=go('elbow',(a,k,e,po)=>arm(a,k,e,po,SK,SH,true)),hd=head(q,def);
  s+=def.armBeforeHead?nearArm+hd:hd+nearArm;
  return s+L3('front');
 }
 // Problems that make a pose impossible; an empty list means fine.
 function check(def){const out=[];if(!Array.isArray(def.keys)||def.keys.length<1||def.keys.length>4)return ['keys: 1-4 nodig'];
  def.keys.forEach((k,i)=>{for(const n of ['hip','sh','hand','foot'])if(!Array.isArray(k[n]))out.push(`key ${i}: ${n} ontbreekt`);if(out.length)return;
   const t=len(sub(k.sh,k.hip));if(Math.abs(t-L.torso)>4)out.push(`key ${i}: romp ${r(t)} i.p.v. ${L.torso}`);
   const fr=def.view==='front',S={hand:fr?off(k.sh,[-SW[0],SW[1]]):k.sh,handF:fr?off(k.sh,SW):k.sh},H={foot:fr?off(k.hip,[-HW,0]):k.hip,footF:fr?off(k.hip,[HW,0]):k.hip};
   for(const h of ['hand','handF'])if(k[h]&&len(sub(k[h],S[h]))>L.up+L.fore+1.5)out.push(`key ${i}: ${h} te ver van schouder (${r(len(sub(k[h],S[h])))})`);
   for(const f of ['foot','footF'])if(k[f]){if(len(sub(k[f],H[f]))>L.thigh+L.shin+1.5)out.push(`key ${i}: ${f} te ver van heup`);if(k[f][1]>172)out.push(`key ${i}: ${f} onder de vloer`);}
  });return out;}
 // The picture: normally 20 10 200 172; zooms out (same shape, floor stays at the bottom) when the head,
 // a hand or a weight would go above the top edge somewhere in the movement.
 // Where the figure itself reaches over the whole movement: torso, head, hands, feet, elbows and knees with their thickness.
 function extent(def){const n=(def.keys||[]).length,ps=n>1?Array.from({length:13},(_,i)=>i/12):[0];let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  const add=(p,m)=>{if(!p)return;x0=Math.min(x0,p[0]-m);y0=Math.min(y0,p[1]-m);x1=Math.max(x1,p[0]+m);y1=Math.max(y1,p[1]+m);};
  for(const p of ps){const q=at(def,p),j=joints(def,p),lm=limbs(def,q),u=unit(sub(q.sh,q.hip));
   add(q.hip,14);add(q.sh,15);add(off(q.sh,[u[0]*21,u[1]*21]),23);
   for(const k of Object.keys(lm)){add(j[k],9);add(lm[k][1],k.startsWith('knee')?10:7);}}
  return {x0,y0,x1,y1};}
 function viewBox(def){
  let top=10;
  const n=(def.keys||[]).length,steps=n>1?Array.from({length:13},(_,i)=>at(def,i/12)):(def.keys||[]);
  for(const k of steps){
   const ys=[k.sh[1]-(k.sh[1]<k.hip[1]?52:30)];
   for(const n of ['hand','handF','bar'])if(k[n])ys.push(k[n][1]-(n==='bar'?21:8));
   for(const g of def.gear||[])if(g.at&&typeof g.at==='string'&&k[g.at]&&(g.id==='barbell'||g.id==='plate'||g.id==='medicine_ball'||g.id==='kettlebell'||g.id==='dumbbell'))ys.push(k[g.at][1]-(g.r??18)-4);
   top=Math.min(top,...ys);
  }
  // Also zoom out (same shape) when the figure would leave the picture at a side or below the floor line.
  const e0=extent(def),e={...e0,x0:e0.x0-4,x1:e0.x1+4},bot=Math.max(182,e.y1+1);top=Math.min(top,e.y0-1);
  if(top>=10&&bot<=182&&e.x0>=20&&e.x1<=220)return '20 10 200 172';
  const r=n=>Math.round(n*10)/10;let h=bot-top,w=200*h/172;
  if(e.x1-e.x0+2>w){w=e.x1-e.x0+2;h=w*172/200;top=bot-h;}
  let x=120-w/2;if(x>e.x0-1)x=e.x0-1;if(x+w<e.x1+1)x=e.x1+1-w;return `${r(x)} ${r(top)} ${r(w)} ${r(h)}`;
 }
 return Object.freeze({frame,frameStep,step,STEPS,cacheSize,at,phase,check,L,ground,viewBox,extent,look,joints,limbs,toes});
});
