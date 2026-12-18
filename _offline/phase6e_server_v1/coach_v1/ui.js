'use strict';
// coach_v1 member card (Instellingen): "Gegevens delen met je trainer".
// Shown only to members with live Personal Coaching; the server decides.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZCoach=api;})(globalThis,()=>{
 const T={title:'Gegevens delen met je trainer',
  off:'Youri is je personal trainer. Sta je het toe, dan ziet hij je trainingen, je herstel, je voortgang en wanneer je de app voor het laatst gebruikte. Je kunt dit altijd weer stoppen.',
  on:'Youri ziet je trainingen, je herstel, je voortgang en wanneer je de app voor het laatst gebruikte. Stop je met delen, dan ziet hij dat meteen niet meer.',
  allow:'Toestaan',stop:'Stoppen met delen',allowed:'Je deelt je gegevens met Youri.',stopped:'Je deelt je gegevens niet meer.',failed:'Dat lukte niet. Probeer het opnieuw.'};
 function consent({document:doc,host,request}){
  let alive=true;host.hidden=true;
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  function draw(d,said){
   host.replaceChildren();if(!d?.ok||!d.active){host.hidden=true;return;}
   host.hidden=false;host.className='coach-consent';
   el('h2',T.title,null,host);el('p',d.consent?T.on:T.off,null,host);
   const b=el('button',d.consent?T.stop:T.allow,d.consent?null:'primary',host);b.type='button';
   const msg=el('p',said||'','small',host);msg.setAttribute('aria-live','polite');
   b.addEventListener('click',async()=>{b.disabled=true;
    try{const r=await request('coach_consent_set',{on:!d.consent});if(!alive)return;if(!r?.ok)throw Error();draw(r,r.consent?T.allowed:T.stopped);host.querySelector('button')?.focus();}
    catch{if(alive){b.disabled=false;msg.textContent=T.failed;}}});
  }
  request('coach_consent_read',{}).then(d=>{if(alive)draw(d);}).catch(()=>{});
  return {destroy(){alive=false;host.replaceChildren();}};
 }

 // ---- Fase 9B: "Van je coach" on the Training tab (members with live Personal Coaching) ----
 const M={title:'Van je coach',plan:(v,d)=>`Je schema van Youri · versie ${v} · ${d}`,noPlan:'Youri maakt je schema. Je ziet het hier zodra het klaar is.',
  training:'Training',nutrition:'Voeding',goal:(k,p)=>`Dagdoel: ${k??'—'} kcal en ${p??'—'} g eiwit`,
  exLine:x=>`${x.sets} × ${x.reps||'—'}${x.rest?`, rust ${x.rest} s`:''}${x.load?`, ${x.load}`:''}`,
  photos:'Foto’s voor Youri',photoLead:'Stuur een voortgangsfoto of een foto van je techniek. Alleen Youri ziet hem.',
  needConsent:'Om foto’s te sturen deel je eerst je gegevens met Youri (bij Instellingen).',
  pick:'Kies een foto',note:'Korte notitie (mag leeg)',send:'Foto sturen',sending:'Foto verkleinen en sturen…',sent:'Verstuurd. Youri bekijkt hem.',
  tooBig:'Deze foto is te groot, ook na verkleinen. Probeer een andere.',notImage:'Kies een foto (jpg, png of webp).',failed:'Dat lukte niet. Probeer het opnieuw.',
  yours:'Je foto’s',none:'Je hebt nog geen foto’s gestuurd.',status:{nieuw:'Nog niet bekeken',bekeken:'Bekeken door Youri'},reply:'Youri: ',alt:d=>`Je foto van ${d}`};
 const MONTHS=['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
 const dayText=ms=>{const d=new Date(ms);return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;};
 const MAX=90*1024;
 // Shrink in the browser so the upload stays small (server limit 90 KB).
 // iPhone/iPad (WebKit) cannot make WebP and silently returns PNG: then use JPEG.
 async function encode(c,q){const w=await new Promise(r=>c.toBlob(r,'image/webp',q));
  return w&&w.type==='image/webp'?w:await new Promise(r=>c.toBlob(r,'image/jpeg',q));}
 async function shrink(file){
  const img=await createImageBitmap(file);
  for(const side of [1280,1080,900,720,560])for(const q of [0.82,0.68,0.55]){
   const s=Math.min(1,side/Math.max(img.width,img.height)),c=Object.assign(globalThis.document.createElement('canvas'),{width:Math.round(img.width*s),height:Math.round(img.height*s)});
   c.getContext('2d').drawImage(img,0,0,c.width,c.height);
   const blob=await encode(c,q);
   if(blob&&blob.size<=MAX){const buf=new Uint8Array(await blob.arrayBuffer());let bin='';for(let i=0;i<buf.length;i+=0x8000)bin+=String.fromCharCode(...buf.subarray(i,i+0x8000));
    return {mime:blob.type,data:btoa(bin)};}
  }
  return null;
 }
 function member({document:doc,host,request}){
  let alive=true;const urls=[];host.hidden=true;
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  async function draw(said){
   const [p,c]=await Promise.all([request('coach_plan_mine',{}),request('coach_consent_read',{})]);
   if(!alive)return;host.replaceChildren();if(!p?.ok||!p.active){host.hidden=true;return;}
   host.hidden=false;host.className='coach-member';
   el('h2',M.title,null,host);
   const plan=p.plan;
   if(!plan)el('p',M.noPlan,'small',host);
   else{
    el('p',M.plan(plan.version,dayText(plan.at)),'coach-meta',host);
    if(plan.plan.note)el('p',plan.plan.note,'coach-note',host);
    if(plan.plan.training.days.length){el('h3',M.training,null,host);
     for(const d of plan.plan.training.days){const det=el('details',null,'coach-day',host);el('summary',d.name,null,det);
      const ol=el('ol',null,null,det);for(const x of d.exercises){const li=el('li',null,null,ol);el('strong',x.name,null,li);el('span',' — '+M.exLine(x),null,li);if(x.note)el('small',' ('+x.note+')',null,li);}}}
    const n=plan.plan.nutrition;
    if(n.meals.length||n.kcal){el('h3',M.nutrition,null,host);el('p',M.goal(n.kcal,n.protein),'small',host);
     for(const m of [...n.meals].sort((a,b)=>(a.time||'99')<(b.time||'99')?-1:1)){const det=el('details',null,'coach-day',host);el('summary',(m.time?m.time+' · ':'')+m.name,null,det);
      const ul=el('ul',null,null,det);for(const i of m.items)el('li',`${i.food}${i.amount?' — '+i.amount:''}${i.kcal!==null?`, ${i.kcal} kcal`:''}${i.protein!==null?`, ${i.protein} g eiwit`:''}`,null,ul);}}
   }
   el('h3',M.photos,null,host);
   if(!c?.consent){el('p',M.needConsent,'small',host);return;}
   el('p',M.photoLead,'small',host);
   const f=el('form',null,'coach-photo-form',host);
   const l1=el('label',null,null,f);el('span',M.pick,null,l1);const file=el('input',null,null,l1);file.type='file';file.accept='image/jpeg,image/png,image/webp';
   const l2=el('label',null,null,f);el('span',M.note,null,l2);const note=el('input',null,null,l2);note.maxLength=200;
   const b=el('button',M.send,'primary',f);b.type='submit';const msg=el('p',said||'','small',f);msg.setAttribute('aria-live','polite');
   f.addEventListener('submit',async e=>{e.preventDefault();const x=file.files?.[0];if(!x||!/^image\//.test(x.type)){msg.textContent=M.notImage;return;}
    b.disabled=true;msg.textContent=M.sending;
    try{const s=await shrink(x);if(!alive)return;if(!s){msg.textContent=M.tooBig;b.disabled=false;return;}
     const r=await request('coach_photo_put',{mime:s.mime,data:s.data,note:note.value});if(!alive)return;if(!r?.ok)throw Error();await draw(M.sent);}
    catch{if(alive){msg.textContent=M.failed;b.disabled=false;}}});
   const mine=await request('coach_photo_mine',{}).catch(()=>null);if(!alive)return;
   el('h3',M.yours,null,host);
   if(!mine?.photos?.length){el('p',M.none,'small',host);return;}
   const ul=el('ul',null,'coach-photos',host);
   for(const ph of mine.photos){const li=el('li',null,null,ul);const img=el('img',null,null,li);img.alt=M.alt(dayText(ph.at));
    el('p',M.status[ph.status],'small',li);if(ph.comment)el('p',M.reply+ph.comment,'coach-reply',li);
    request('coach_photo_mine_get',{id:ph.id}).then(g=>{if(!alive||!g?.ok)return;const bin=atob(g.data),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);
     const u=URL.createObjectURL(new Blob([a],{type:g.mime}));urls.push(u);img.src=u;}).catch(()=>{});}
  }
  draw().catch(()=>{});
  return {destroy(){alive=false;urls.forEach(u=>URL.revokeObjectURL(u));host.replaceChildren();}};
 }
 // 9C: "Je afspraken met Youri" on the member's Vandaag tab (no private note ever reaches this view).
 const A={title:'Je afspraken met Youri',cancelled:'Gaat niet door',today:'Vandaag',tomorrow:'Morgen',
  days:['zondag','maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag'],
  months:['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'],
  when(r,today){const ms=d=>Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10)),diff=Math.round((ms(r.date)-ms(today))/86400000);
   const day=diff===0?A.today:diff===1?A.tomorrow:`${A.days[new Date(ms(r.date)).getUTCDay()]} ${+r.date.slice(8,10)} ${A.months[+r.date.slice(5,7)-1]}`;return day+', '+r.time;}};
 const agendaUpcoming=(rows,today,time)=>rows.filter(r=>r.date>today||(r.date===today&&r.end>time))
  .sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).slice(0,5);
 function agenda({document:doc,host,request}){
  let alive=true;host.hidden=true;
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  (async()=>{
   const r=await request('agenda_mine',{}).catch(()=>null);if(!alive)return;
   const rows=r?.ok?agendaUpcoming(r.rows,r.today,r.time):[];
   if(!rows.length){host.hidden=true;return;}
   host.replaceChildren();host.hidden=false;host.className='coach-agenda';
   el('h2',A.title,null,host);
   const ul=el('ul',null,'coach-agenda-list',host);
   for(const x of rows){const li=el('li',null,'coach-appt'+(x.status==='cancelled'?' is-cancelled':''),ul);li.style.setProperty('--ag-c',x.color||'#30566A');
    el('strong',A.when(x,r.today),'coach-appt-when',li);
    el('span',x.type+(x.duration?' · '+x.duration+' min':'')+(x.location?' · '+x.location:''),'coach-appt-what',li);
    if(x.note)el('span',x.note,'coach-appt-note',li);
    if(x.status==='cancelled')el('span',A.cancelled,'coach-appt-state',li);}
  })().catch(()=>{});
  return {destroy(){alive=false;host.replaceChildren();}};
 }
 return Object.freeze({consent,member,agenda,agendaUpcoming,encode,T,M,A});
});
