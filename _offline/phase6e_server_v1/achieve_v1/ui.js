'use strict';
// achieve_v1 in the browser: display + controller only. The server counts weeks,
// decides achievements and places notifications.
//  - today():    streak line + up to 3 new notifications (Vandaag)
//  - settings(): Mijn prestaties, Pauze, Meldingen (Instellingen)
//  - owner():    Streaks en prestaties per lid (Beheer)
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZAchieve=api;})(globalThis,()=>{
 const T={
  achievements:'Mijn prestaties',toEarn:'Nog te behalen',none:'Nog geen prestaties. Je eerste training telt meteen.',
  pause:'Pauze (vakantie of blessure)',pauseThis:'Pauze deze week',pauseNext:'Pauze volgende week',cancel:'Intrekken',
  pauseNote:'Ben je geblesseerd of ziek en staat dat in de app, dan staat je streak vanzelf stil.',
  pausedNow:'Pauze deze week: je streak staat stil.',healthNow:'Deze week telt als rustweek: je streak staat stil.',
  notes:'Meldingen',seen:'Gelezen',
  kinds:{prestatie:'Prestaties',streak:'Streak',beloning:'Beloningen',abonnement:'Abonnement'},push:'Ook als pushbericht op je telefoon',
  rule:'Nooit tussen 22:00 en 07:00, en hooguit 3 per dag.',saved:'Opgeslagen.',
  ownerTitle:'Streaks en prestaties',cols:['Lid','Streak','Langste','Laatste training','Prestaties'],noMembers:'Nog geen leden met trainingen.',
  failed:'Dat lukte niet. Probeer het opnieuw.',
  errors:{pause_past:'Een pauze kan alleen voor deze of een volgende week.',pause_limit:'Je hebt dit jaar al 4 pauzeweken gebruikt.',
   pause_exists:'Die week staat al op pauze.',pause_started:'Een week die al begonnen is kun je niet meer intrekken.',owner_only:'Alleen voor de eigenaar.'}
 };
 const MONTHS=['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
 const weeks=n=>n===1?'1 week':n+' weken';
 // Pure text builders (tested in node).
 const streakLine=s=>s.current>0?weeks(s.current)+' op rij getraind':'Train deze week om je streak te starten.';
 const bestLine=s=>'Langste: '+weeks(s.best);
 const pausesLeftLine=n=>`Nog ${n} van 4 pauzeweken dit jaar`;
 const errorText=code=>T.errors[code]||T.failed;
 const weekLabel=w=>{const [,m,d]=w.split('-').map(Number);return `week van ${d} ${MONTHS[m-1]}`;};
 const dateLabel=ms=>{const d=new Date(ms);return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;};

 function kit(document){
  const el=(tag,text,cls,parent)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  const btn=(text,cls,parent,fn)=>{const b=el('button',text,cls,parent);b.type='button';b.onclick=fn;return b;};
  return {el,btn};
 }
 function status(box,el){const s=el('p','','fac-status',box);s.setAttribute('role','status');s.setAttribute('aria-live','polite');return (text,kind='')=>{s.textContent=text;s.dataset.kind=kind;};}
 const ok=d=>d&&d.ok!==false;

 function today({document,host,request}){
  let alive=true;const {el,btn}=kit(document);
  const box=el('section',null,'fmz-achieve fac-today',host);box.dataset.achieve='today';
  async function load(d){
   if(!d){try{d=await request('achieve_read',{});}catch{d=null;}}
   if(!alive)return;box.replaceChildren();if(!ok(d))return;
   const card=el('div',null,'fac-card fac-streak',box);
   el('p',streakLine(d.streak),'fac-big',card);
   if(d.streak.best>0)el('p',bestLine(d.streak),'fac-note',card);
   if(d.streak.paused)el('p',T.pausedNow,'fac-note',card);else if(d.streak.health)el('p',T.healthNow,'fac-note',card);
   for(const n of d.notifications.filter(x=>x.status==='new').slice(0,3)){
    const c=el('div',null,'fac-card fac-news',box);c.dataset.category=n.category;
    el('p',n.title,'fac-title',c);el('p',n.body,null,c);
    btn(T.seen,'fac-secondary',c,async()=>{const r=await request('achieve_seen',{key:n.key}).catch(()=>null);if(alive)load(ok(r)?r:null);});
   }
  }
  load();
  return {destroy(){alive=false;host.replaceChildren();}};
 }

 function settings({document,host,request}){
  let alive=true;const {el,btn}=kit(document);
  const box=el('section',null,'fmz-achieve',host);box.dataset.achieve='settings';
  async function load(d,msg){
   if(!d){try{d=await request('achieve_read',{});}catch{d=null;}}
   if(!alive)return;box.replaceChildren();
   if(!ok(d)){if(d?.code!=='members_only')el('p',T.failed,'fac-note',box);return;}
   // Mijn prestaties
   const a=el('div',null,'fac-card',box);el('h3',T.achievements,'fac-h',a);
   if(!d.achievements.length)el('p',T.none,'fac-note',a);
   const got=el('ul',null,'fac-list',a);for(const x of d.achievements){const li=el('li',null,'fac-earned',got);el('span',x.title,null,li);el('span',' · '+dateLabel(x.at),'fac-note',li);}
   if(d.next.length){el('p',T.toEarn,'fac-sub',a);const todo=el('ul',null,'fac-list fac-todo',a);for(const x of d.next)el('li',x.title,null,todo);}
   // Pauze
   const p=el('div',null,'fac-card',box);el('h3',T.pause,'fac-h',p);
   el('p',streakLine(d.streak),'fac-progress',p);el('p',pausesLeftLine(d.pausesLeft),'fac-note',p);
   const say=status(box,el);
   const row=el('div',null,'fac-actions',p);
   const act=async(op,input)=>{const r=await request(op,input).catch(()=>null);if(!alive)return;if(ok(r))load(r,T.saved);else say(errorText(r?.code),'error');};
   btn(T.pauseThis,'fac-secondary',row,()=>act('achieve_pause',{week:'this'}));
   btn(T.pauseNext,'fac-secondary',row,()=>act('achieve_pause',{week:'next'}));
   if(d.pauses.length){const ul=el('ul',null,'fac-list',p);for(const w of d.pauses){const li=el('li',null,null,ul);el('span',weekLabel(w)+' ',null,li);
    if(w>d.thisWeek)btn(T.cancel,'fac-link',li,()=>act('achieve_pause_cancel',{week:w}));}}
   el('p',T.pauseNote,'fac-note',p);
   // Meldingen
   const m=el('div',null,'fac-card',box);el('h3',T.notes,'fac-h',m);
   const form=el('div',null,'fac-toggles',m),boxes={};
   for(const k of [...Object.keys(T.kinds),'push']){
    const lab=el('label',null,'fac-toggle',form),cb=el('input',null,null,lab);cb.type='checkbox';cb.checked=d.settings[k]===true;boxes[k]=cb;el('span',k==='push'?T.push:T.kinds[k],null,lab);
    cb.onchange=()=>act('achieve_settings',{settings:Object.fromEntries(Object.entries(boxes).map(([key,c])=>[key,c.checked]))});
   }
   el('p',T.rule,'fac-note',m);
   if(msg)say(msg,'ok');
  }
  load();
  return {destroy(){alive=false;host.replaceChildren();}};
 }

 function owner({document,host,request}){
  let alive=true;const {el}=kit(document);
  const box=el('section',null,'fmz-achieve',host);box.dataset.achieve='owner';
  (async()=>{
   let d;try{d=await request('achieve_owner_overview',{});}catch{d=null;}
   if(!alive)return;box.replaceChildren();el('h3',T.ownerTitle,'fac-h',box);
   if(!ok(d)){el('p',errorText(d?.code),'fac-note',box);return;}
   if(!d.members.length){el('p',T.noMembers,'fac-note',box);return;}
   const tb=el('table',null,'fac-table',box),hr=el('tr',null,null,el('thead',null,null,tb));for(const c of T.cols)el('th',c,null,hr);
   const body=el('tbody',null,null,tb);
   for(const r of d.members){const tr=el('tr',null,null,body);
    [r.name,weeks(r.current),weeks(r.best),r.lastTraining?r.lastTraining.split('-').reverse().join('-'):'—',String(r.achievements)].forEach((v,i)=>{el('td',v,null,tr).dataset.label=T.cols[i];});
    if(r.current===0)tr.dataset.attention='';}
  })();
  return {destroy(){alive=false;host.replaceChildren();}};
 }
 return Object.freeze({today,settings,owner,streakLine,bestLine,pausesLeftLine,errorText,weekLabel,T});
});
