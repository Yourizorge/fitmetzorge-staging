'use strict';
// member_v1 exercise card: the moving mini-Youri, the exercise name, the equipment and an easy
// explanation (steps + "Let op") in the member's language. Names show in the member's language
// (oefeningen_v1/naam.js, klanten 2026-12-22); an exercise we do not know keeps the trainer's own text and shows no animation.
// Spec: docs/superpowers/specs/2026-12-18-oefeninganimaties-design.md
(function(root,factory){
 const req=typeof require==='function'&&typeof module==='object';
 const reg=req?require('../oefeningen_v1/poses/index.cjs'):null;
 const api=factory(
  root.FMZOefAliases||(req?require('../oefeningen_v1/aliases.js'):null),
  root.FMZOefNames||(req?require('../oefeningen_v1/names.js'):null),
  root.FMZRig||(req?require('../oefeningen_v1/rig.js'):null),
  reg?reg.poses:(root.FMZPoses||{}),reg?reg.texts:(root.FMZOefText||{}),
  root.FMZOefNaam||(req?require('../oefeningen_v1/naam.js'):null),
  ()=>root.FMZOefBekendheid||(req?require('../oefeningen_v1/bekendheid.js'):null),
  ()=>root.FMZOefZoek||(req?require('../oefeningen_v1/zoek.js'):null));
 if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberOefening=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(A,N,R,POSES,TEXTS,NM,BK,ZK){
 const T={
  how:['Zo doe je het','How to do it','So geht es'],play:['Afspelen','Play','Abspielen'],pause:['Pauze','Pause','Pause'],
  anim:['Animatie van {n}','Animation of {n}','Animation von {n}'],noText:['Vraag Youri hoe je deze oefening doet.','Ask Youri how to do this exercise.','Frag Youri, wie du diese Übung machst.'],
 };
 const GEAR={'Barbell':['Halterstang','Barbell','Langhantel'],'Dumbbell':['Dumbbells','Dumbbells','Kurzhanteln'],'Body Only':['Eigen lichaamsgewicht','Bodyweight','Eigengewicht'],
  'Cable':['Kabel','Cable','Kabelzug'],'Machine':['Machine','Machine','Maschine'],'Bands':['Elastiek','Bands','Widerstandsband'],'Kettlebells':['Kettlebell','Kettlebell','Kettlebell'],
  'E-z Curl Bar':['EZ-stang','EZ bar','SZ-Stange'],'Exercise Ball':['Fitnessbal','Exercise ball','Gymnastikball'],'Medicine Ball':['Medicijnbal','Medicine ball','Medizinball'],
  'Foam Roll':['Foamroller','Foam roller','Faszienrolle'],'Other':['Overig','Other','Sonstiges']};
 const tr=(k,lang,vars)=>{let s=(T[k]||[k])[lang]||(T[k]||[k])[0];for(const [a,b] of Object.entries(vars||{}))s=s.split('{'+a+'}').join(b);return s;};
 const has=(o,k)=>typeof k==='string'&&Object.prototype.hasOwnProperty.call(o,k);
 // e: an exercise from the member plan ({exercise, label}) or a bare slug.
 function info(e,lang){
  const ex=typeof e==='string'?{exercise:e}:(e||{});
  const slug=A.resolve(ex.exercise,ex.label);
  const own=Array.isArray(ex.label)?(ex.label[lang]||ex.label[0]):ex.label;
  const name=slug?(NM?NM.naam(slug,lang):N[slug][0]):String(own??ex.exercise??'');
  const t=slug&&has(TEXTS,slug)?TEXTS[slug]:null,text=t?(t[['nl','en','de'][lang]]||t.nl):null;
  return {slug,name,equipment:slug?N[slug][1]:null,pose:slug&&has(POSES,slug)?POSES[slug]:null,text};
 }
 const name=(e,lang)=>info(e,lang||0).name;
 // Draws phase p into the svg, but only touches the DOM when the animation step changes (rig.js caches 60 per cycle).
 function painter(pic,pose){let last=null;
  return p=>{if(!R.frameStep){pic.innerHTML=R.frame(pose,p);return;}const k=R.step(p);if(k===last)return;last=k;pic.innerHTML=R.frameStep(pose,p);};}
 // Builds the card. opts.reduced: respect "reduce motion" (start still, play on request); opts.win: window for timing.
 function card(c,e,opts={}){
  const {h}=c,lang=c.lang||0,i=info(e,lang),win=opts.win||(typeof window!=='undefined'?window:null);
  const reduced=opts.reduced??!!(win&&win.matchMedia&&win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let stage=null,btn=null;
  if(i.pose){
   const T0=(i.pose.timing&&i.pose.timing.total)||3.4,frame=p=>R.frame(i.pose,p);
   const pic=c.svg(frame(reduced?1:0),{viewBox:R.viewBox(i.pose),role:'img','aria-label':tr('anim',lang,{n:i.name}),class:'oef-anim'});
   let playing=!reduced,start=null,raf=null;const paint=painter(pic,i.pose);
   const tick=now=>{if(!playing)return;if(pic.isConnected===false&&start!==null){playing=false;return;}
    if(start===null)start=now;paint(R.phase(((now-start)/1000)%T0,i.pose.timing));raf=win.requestAnimationFrame(tick);};
   const set=on=>{playing=on;btn.setAttribute('aria-pressed',String(on));btn.textContent=tr(on?'pause':'play',lang);
    if(on&&win&&win.requestAnimationFrame){start=null;raf=win.requestAnimationFrame(tick);}else if(!on&&raf&&win)win.cancelAnimationFrame(raf);};
   btn=h('button',{type:'button',class:'oef-speel','aria-pressed':String(!reduced),on:{click:()=>set(!playing)}},tr(reduced?'play':'pause',lang));
   stage=h('div','oef-podium',pic,btn);
   if(playing&&win&&win.requestAnimationFrame)raf=win.requestAnimationFrame(tick);
  }
  const g=i.equipment&&GEAR[i.equipment]?GEAR[i.equipment][lang]:null;
  const body=i.text?[h('p','oef-kort',i.text.short),h('h3','oef-kop',tr('how',lang)),h('ol','oef-stappen',...i.text.steps.map(s=>h('li',null,s))),h('p','oef-let',i.text.tip)]
   :[h('p','oef-kort',tr('noText',lang))];
  return h('section',{class:'kaart oef-kaart','data-still':reduced&&i.pose?'1':undefined,lang:['nl','en','de'][lang]},
   stage,h('div','oef-tekst',h('h2',{class:'oef-naam'},i.name),g?h('span','pil',g):null,h('div',{lang:['nl','en','de'][lang]},...body)));
 }
 // Small always-running animation for the workout header. Returns null when the exercise has no animation.
 // Reduced motion: shows one still frame. opts.onClick: what a tap does (opens the explanation).
 function mini(c,e,opts={}){
  const {h}=c,lang=c.lang||0,i=info(e,lang),win=opts.win||(typeof window!=='undefined'?window:null);
  if(!i.pose)return null;
  const reduced=opts.reduced??!!(win&&win.matchMedia&&win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const T0=(i.pose.timing&&i.pose.timing.total)||3.4,frame=p=>R.frame(i.pose,p);
  const pic=c.svg(frame(reduced?1:0),{viewBox:R.viewBox(i.pose),'aria-hidden':'true',class:'oef-anim'});
  let start=null;const paint=painter(pic,i.pose);
  const tick=now=>{if(pic.isConnected===false&&start!==null)return;if(start===null)start=now;
   paint(R.phase(((now-start)/1000)%T0,i.pose.timing));win.requestAnimationFrame(tick);};
  if(!reduced&&win&&win.requestAnimationFrame)win.requestAnimationFrame(tick);
  return h('button',{type:'button',class:'oef-mini','aria-label':tr('anim',lang,{n:i.name})+(opts.label?' · '+opts.label:''),on:{click:()=>opts.onClick?.()}},pic);
 }
 // The picture in front of an exercise in the training list (Youri 2026-12-27): the moving animation, with a light tick over
 // it when the exercise is done (opts.done: the word for it). A week can hold dozens: only what is on screen moves, all on
 // one timer, and on the clock of the page, so a redraw goes on where the movement was. Null without an animation.
 const movers=new WeakMap();
 function mover(win){
  let m=movers.get(win);if(m)return m;
  const all=new WeakMap(),live=new Set();let on=false; // weak: a redraw throws the old pictures away
  const drop=pic=>{io.unobserve(pic);all.delete(pic);live.delete(pic);};
  const tick=now=>{on=false;for(const pic of live){if(pic.isConnected===false)drop(pic);else all.get(pic)(now);}wake();};
  const wake=()=>{if(!on&&live.size){on=true;win.requestAnimationFrame(tick);}};
  const io=new win.IntersectionObserver(l=>{for(const x of l){if(x.isIntersecting&&all.has(x.target))live.add(x.target);else{live.delete(x.target);if(x.target.isConnected===false)drop(x.target);}}wake();});
  m={add(pic,draw){all.set(pic,draw);io.observe(pic);}};movers.set(win,m);return m;
 }
 function thumb(c,e,opts={}){
  const {h}=c,i=info(e,c.lang||0),win=opts.win||(typeof window!=='undefined'?window:null);if(!i.pose)return null;
  const T0=(i.pose.timing&&i.pose.timing.total)||3.4,at=now=>R.phase((now/1000)%T0,i.pose.timing);
  const still=!win||!win.IntersectionObserver||!win.requestAnimationFrame||!!(win.matchMedia&&win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const pic=c.svg(R.frame(i.pose,still?1:at(win.performance?.now?.()??0)),{viewBox:R.viewBox(i.pose),'aria-hidden':'true',class:'oef-anim'});
  if(!still){const paint=painter(pic,i.pose);mover(win).add(pic,now=>paint(at(now)));}
  return h('span','oef-beeld'+(opts.done?' klaar':''),pic,opts.done?h('span','oef-klaar',c.icon('vink'),h('span','sr',opts.done)):null);
 }
 // The exercise picker (Youri 2026-12-22: a separate screen with the animations to choose from).
 const GROUPS=[{key:'borst',m:['chest'],t:['Borst','Chest','Brust']},{key:'rug',m:['back','lower-back','trapezius'],t:['Rug','Back','Rücken']},
  {key:'schouders',m:['shoulders','neck'],t:['Schouders','Shoulders','Schultern']},{key:'armen',m:['biceps','triceps','forearms'],t:['Armen','Arms','Arme']},
  {key:'benen',m:['quadriceps','hamstrings','glutes','calves','adductors','abductors'],t:['Benen & billen','Legs & glutes','Beine & Po']},{key:'buik',m:['core'],t:['Buik & core','Abs & core','Bauch & Core']}];
 const groupOf=m=>GROUPS.find(g=>g.m.includes(m))?.key||null;
 // Testronde 4: the same search as the owner's schema editor (oefeningen_v1/zoek.js): Dutch, English and German names,
 // muscle-group words ("borst" finds bench press), gym words ("roeien"), best match and best-known first. Equipment words too.
 function pickList(query,group,lang){
  const Z=ZK(),lines=Z?Z.zoek(query,{lang,min:0,filter:(slug,m)=>has(N||{},slug)&&(!group||groupOf(m)===group),
   extra:slug=>{const gear=N[slug][1];return gear+' '+(GEAR[gear]||[]).join(' ');}}):[];
  return lines.map(x=>{const gear=N[x.slug][1];return {slug:x.slug,name:NM?NM.naam(x.slug,lang):x.naam,gear,gearText:GEAR[gear]?.[lang]||gear,group:groupOf(x.groep)};});
 }
 // A still picture of the animation (no moving parts: a long list stays light).
 function still(slug){const pose=has(POSES,slug)?POSES[slug]:null;return pose?{viewBox:R.viewBox(pose),markup:R.frame(pose,1)}:null;}
 // Bodyweight exercise (library equipment 'Body Only'): the set screen shows no kg field (testklanten 2026-12-22).
 // Exercises you hold: the member logs seconds, not reps (testronde 4: the plank said "Reps"). Same list as Youri AI
 // (youri_coach_v1/rules.cjs TIMED), whose plans give these in seconds.
 const TIMED=new Set(['single-leg-balance','plank','high-plank','side-bridge','balance-board','wall-sit','downward-facing-balance','stomach-vacuum']);
 // Exercises on time in the current schema (sec:true, Youri 2026-12-27); set again with every drawing of the app.
 let onTime=new Set();
 function inSeconds(plan){onTime=new Set((plan?.days||[]).flatMap(d=>d.exercises.filter(e=>e.sec).map(e=>e.slug)));}
 function timed(e){const ex=typeof e==='string'?{exercise:e}:(e||{}),slug=A?.resolve(ex.exercise,ex.label)||ex.exercise;return TIMED.has(String(slug))||onTime.has(String(slug))||onTime.has(String(ex.exercise));}
 function bodyweight(e){const ex=typeof e==='string'?{exercise:e}:(e||{}),slug=A?.resolve(ex.exercise,ex.label);return !!slug&&has(N||{},slug)&&N[slug][1]==='Body Only';}
 // Core exercises and dips can be done with extra weight (Youri 2026-12-27): the kg field shows and may stay empty.
 function extraWeight(e){const ex=typeof e==='string'?{exercise:e}:(e||{}),slug=String(A?.resolve(ex.exercise,ex.label)||ex.exercise);
  return /(^|-)dips?(-|$)/.test(slug)||has(N||{},slug)&&N[slug][2]==='core'&&!/stretch|vacuum|wind-sprints/.test(slug);}
 return Object.freeze({info,name,card,mini,thumb,pickList,still,GROUPS,bodyweight,extraWeight,timed,inSeconds,TIMED});
});
