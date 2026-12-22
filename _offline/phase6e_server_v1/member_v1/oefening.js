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
  ()=>root.FMZOefBekendheid||(req?require('../oefeningen_v1/bekendheid.js'):null));
 if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberOefening=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(A,N,R,POSES,TEXTS,NM,BK){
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
 // The exercise picker (Youri 2026-12-22: a separate screen with the animations to choose from).
 const GROUPS=[{key:'borst',m:['chest'],t:['Borst','Chest','Brust']},{key:'rug',m:['back','lower-back','trapezius'],t:['Rug','Back','Rücken']},
  {key:'schouders',m:['shoulders','neck'],t:['Schouders','Shoulders','Schultern']},{key:'armen',m:['biceps','triceps','forearms'],t:['Armen','Arms','Arme']},
  {key:'benen',m:['quadriceps','hamstrings','glutes','calves','adductors','abductors'],t:['Benen & billen','Legs & glutes','Beine & Po']},{key:'buik',m:['core'],t:['Buik & core','Abs & core','Bauch & Core']}];
 const groupOf=m=>GROUPS.find(g=>g.m.includes(m))?.key||null;
 function pickList(query,group,lang){
  const low=q=>NM?NM.plain(q):String(q||'').toLowerCase(),words=low(query).split(/\s+/).filter(Boolean),out=[];
  for(const [slug,[n,gear,m]] of Object.entries(N||{})){
   const g=groupOf(m);if(group&&g!==group)continue;
   // Search on the Dutch, English and German name (klanten 2026-12-22: "opdrukken" finds the push-ups); show the member's language.
   const hay=(NM?NM.zoekTekst(slug):'')+' '+low(slug+' '+n+' '+gear+' '+(GEAR[gear]?.[lang]||''));
   if(!words.every(w=>hay.includes(w)))continue;
   const name=NM?NM.naam(slug,lang):n,B=BK();
   // How well it matches: on the name in the member's language (0 exact, 1 start, 2 a word), else 3 when every
   // typed word starts a word in another language, else 4 (only inside a word).
   let rel=B?B.relevantie(name,query):3;
   if(rel===3&&!words.every(w=>(' '+hay).includes(' '+w)))rel=4;
   out.push({slug,name,gear,gearText:GEAR[gear]?.[lang]||gear,group:g,rel});
  }
  // Best match first, then the best-known exercises (oefeningen_v1/bekendheid.js, Youri 2026-12-22), then A-Z.
  const B=BK();
  const sorted=B?B.sorteer(out,query,{naam:x=>x.name,rel:x=>x.rel}):out.sort((a,b)=>a.name.localeCompare(b.name));
  return sorted.map(({rel,...x})=>x);
 }
 // A still picture of the animation (no moving parts: a long list stays light).
 function still(slug){const pose=has(POSES,slug)?POSES[slug]:null;return pose?{viewBox:R.viewBox(pose),markup:R.frame(pose,1)}:null;}
 // Bodyweight exercise (library equipment 'Body Only'): the set screen shows no kg field (testklanten 2026-12-22).
 function bodyweight(e){const ex=typeof e==='string'?{exercise:e}:(e||{}),slug=A?.resolve(ex.exercise,ex.label);return !!slug&&has(N||{},slug)&&N[slug][1]==='Body Only';}
 return Object.freeze({info,name,card,mini,pickList,still,GROUPS,bodyweight});
});
