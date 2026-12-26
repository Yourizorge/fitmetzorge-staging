'use strict';
// owner_v1: "Melding bij nieuwe accounts" (owner_v1/eigenaar_meldingen.cjs, Youri 2026-12-22) on Eigenaar → Instellingen.
// Uit / Meteen bij elk account / Eén keer per dag een overzicht (time), push on THIS phone (his own yes), today's counts,
// the Youri AI members + AI cost line, and the latest events. Owner texts are Dutch; all text through textContent.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZOwnerMeldingen=api;})(globalThis,()=>{
 const T={title:'Melding bij nieuwe accounts',
  lead:'Een pushbericht op je telefoon bij een nieuw account, een gestarte proef of een betaald abonnement. Met het aantal leden met Youri AI en je AI-kosten, zodat je ziet wanneer je je Anthropic-tegoed moet verhogen. Bij 50%, 80% en 100% van je AI-plafond krijg je altijd een apart bericht.',
  mode:'Wanneer?',modes:{direct:'Meteen bij elk account',dag:'Eén keer per dag een overzicht',uit:'Uit'},tijd:'Hoe laat?',
  pushOn:'Pushberichten staan aan op je telefoon.',pushOff:'Pushberichten op deze telefoon aanzetten',pushStop:'Pushberichten uitzetten',pushRow:'Pushberichten op deze telefoon',pushRowSub:'Een melding op je telefoon bij nieuwe accounts',
  noKey:'Pushberichten zijn nog niet ingesteld op de server. Je ziet alles hieronder in de app.',denied:'Je telefoon staat geen meldingen toe. Zet het aan in de instellingen van je telefoon.',
  today:c=>`Vandaag: ${c.account} nieuwe accounts, ${c.proef} proef gestart, ${c.betaald} betaald.`,
  recent:'Laatst',none:'Nog niets nieuws sinds de melding aanstond.',saved:'Opgeslagen.',failed:'Opslaan lukte niet. Probeer het opnieuw.'};
 const DAYS=['zo','ma','di','wo','do','vr','za'],MONTHS=['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
 const when=ms=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Amsterdam',weekday:'short',day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));
  const wd={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6}[p.weekday];return `${DAYS[wd]} ${p.day} ${MONTHS[Number(p.month)-1]} ${p.hour}:${p.minute}`;};
 const eventText=e=>e.label+(e.name?': '+e.name:'');
 // R6 push (2026-12-23): turning push on via pwa_v1/push_client.js (worker on scope '/', permission first in the tap, a
 // clear reason when it fails, prefs.push only after the server stored this phone) and "Stuur testmelding".
 function create({doc,call,errText,win:winIn=null,pushClient=null}){
  const PC=()=>pushClient||globalThis.FMZPushClient||(typeof require==='function'?require('../pwa_v1/push_client.js'):null);
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  let alive=true;
  async function render(host,said){
   let r;try{r=await call('eigenaar_meldingen_read');}catch{return;}
   if(!alive)return;
   const sec=el('section',null,'ow-card om-meldingen',host);sec.setAttribute('aria-labelledby','om-titel');
   const h=el('h2',T.title,null,sec);h.id='om-titel';el('p',T.lead,'ow-sub',sec);
   const msg=el('p',said||null,'ow-msg',sec);msg.setAttribute('role','status');
   const again=async text=>{if(!alive)return;sec.remove();await render(host,text);};
   const save=async change=>{try{await call('eigenaar_meldingen_set',{...r.prefs,...change});await again(T.saved);}catch(e){if(alive)msg.textContent=errText(e)||T.failed;}};
   const f=el('div',null,'om-velden',sec);
   const l1=el('label',null,'ow-field',f);el('span',T.mode,null,l1);const s1=el('select',null,null,l1);
   for(const k of ['direct','dag','uit']){const o=el('option',T.modes[k],null,s1);o.value=k;o.selected=r.prefs.mode===k;}
   s1.addEventListener('change',()=>save({mode:s1.value}));
   if(r.prefs.mode==='dag'){const l2=el('label',null,'ow-field',f);el('span',T.tijd,null,l2);const s2=el('select',null,null,l2);
    for(const t of r.times){const o=el('option',t,null,s2);o.value=t;o.selected=r.prefs.tijd===t;}s2.addEventListener('change',()=>save({tijd:s2.value}));}
   // Push on this phone: his own permission, then the device subscription (same route as the members' weekupdate push).
   const win=winIn||doc.defaultView||globalThis,P=PC();
   const fail=text=>{msg.textContent=text;msg.classList?.add('ow-error');};let tmsg=null;
   if(!r.push.key)el('p',T.noKey,'ow-sub',sec);
   else{
    // 2026-12-23 Youri: a switch (like a phone setting) instead of a loose button that did not stand out.
    const on=!!(r.prefs.push&&r.push.devices>0)&&P.appSub?.(win)!==null, // iPhone app: on only when THIS phone is on
     why=on?null:P.check(win);
    const rij=el('div',null,'om-push',sec),t0=el('span',null,'om-push-t',rij);
    const lab=el('b',T.pushRow,null,t0);lab.id='om-push';el('span',on?T.pushOn:T.pushRowSub,'ow-sub',t0);
    const k=el('button',null,'om-switch',rij);k.type='button';k.setAttribute('role','switch');k.setAttribute('aria-checked',String(on));k.setAttribute('aria-labelledby','om-push');
    if(why){k.disabled=true;el('p',P.errorText(why,0),'ow-sub om-uitleg',sec).setAttribute('role','note');}
    if(on){k.addEventListener('click',()=>{k.disabled=true;return save({push:false});});
     const row=el('div',null,'om-knoppen',sec);
     const t=el('button',P.W.button[0],'ow-primary ow-small',row);t.type='button';
     t.addEventListener('click',async()=>{const msg=tmsg;t.disabled=true;msg.classList?.remove('ow-error');msg.textContent=P.W.sending[0];
      let res;try{res=await call('push_test',{lang:'nl'});}catch(e){res={ok:false,code:e?.code||'server'};}
      if(!alive)return;t.disabled=false;
      if(res?.ok){msg.textContent=P.testText(res,0);if(!P.testOk(res))msg.classList?.add('ow-error');if(res.removed)await again(msg.textContent);}
      else{msg.textContent=P.errorText(res?.code,0);msg.classList?.add('ow-error');}});
     tmsg=el('p',null,'ow-msg om-test',sec);tmsg.setAttribute('role','status');tmsg.setAttribute('aria-live','polite');}
    else if(!why)k.addEventListener('click',()=>{
     const job=P.enable({win,key:r.push.key,save:sub=>call('weekupdate_push',{subscription:sub}).catch(e=>({ok:false,code:e?.code}))}); // inside the tap (iOS)
     k.disabled=true;k.setAttribute('aria-busy','true');msg.classList?.remove('ow-error');msg.textContent='';
     return job.then(async res=>{if(!alive)return;if(res.ok)await save({push:true});else{fail(P.errorText(res.code,0));k.disabled=false;k.removeAttribute?.('aria-busy');}});});
   }
   el('p',T.today(r.today),'om-vandaag',sec);
   el('p',r.stats.line,'ow-sub',sec);
   el('h3',T.recent,null,sec);
   if(!r.log.length){el('p',T.none,'ow-empty',sec);return;}
   const ul=el('ul',null,'ow-list ow-plain',sec);
   for(const e of r.log){const li=el('li',null,'ow-row',ul);el('span',eventText(e),null,li);el('span',when(e.at),'ow-sub',li);}
  }
  return {render,destroy(){alive=false;}};
 }
 return Object.freeze({T,eventText,when,create});
});
