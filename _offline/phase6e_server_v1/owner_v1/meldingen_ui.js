'use strict';
// owner_v1: "Melding bij nieuwe accounts" (owner_v1/eigenaar_meldingen.cjs, Youri 2026-12-22) on Eigenaar → Instellingen.
// Uit / Meteen bij elk account / Eén keer per dag een overzicht (time), push on THIS phone (his own yes), today's counts,
// the Youri AI members + AI cost line, and the latest events. Owner texts are Dutch; all text through textContent.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZOwnerMeldingen=api;})(globalThis,()=>{
 const T={title:'Melding bij nieuwe accounts',
  lead:'Een pushbericht op je telefoon bij een nieuw account, een gestarte proef of een betaald abonnement. Met het aantal leden met Youri AI en je AI-kosten, zodat je ziet wanneer je je Anthropic-tegoed moet verhogen. Bij 50%, 80% en 100% van je AI-plafond krijg je altijd een apart bericht.',
  mode:'Wanneer?',modes:{direct:'Meteen bij elk account',dag:'Eén keer per dag een overzicht',uit:'Uit'},tijd:'Hoe laat?',
  pushOn:'Pushberichten staan aan op je telefoon.',pushOff:'Pushberichten op deze telefoon aanzetten',pushStop:'Pushberichten uitzetten',
  noKey:'Pushberichten zijn nog niet ingesteld op de server. Je ziet alles hieronder in de app.',denied:'Je telefoon staat geen meldingen toe. Zet het aan in de instellingen van je telefoon.',
  today:c=>`Vandaag: ${c.account} nieuwe accounts, ${c.proef} proef gestart, ${c.betaald} betaald.`,
  recent:'Laatst',none:'Nog niets nieuws sinds de melding aanstond.',saved:'Opgeslagen.',failed:'Opslaan lukte niet. Probeer het opnieuw.'};
 const DAYS=['zo','ma','di','wo','do','vr','za'],MONTHS=['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
 const when=ms=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Amsterdam',weekday:'short',day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));
  const wd={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6}[p.weekday];return `${DAYS[wd]} ${p.day} ${MONTHS[Number(p.month)-1]} ${p.hour}:${p.minute}`;};
 const eventText=e=>e.label+(e.name?': '+e.name:'');
 const keyBytes=k=>{const s=atob(k.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-k.length%4)%4));return Uint8Array.from(s,ch=>ch.charCodeAt(0));};
 function create({doc,call,errText}){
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
   const win=doc.defaultView||globalThis,canPush=!!r.push.key&&typeof win.Notification==='function'&&'serviceWorker' in (win.navigator||{});
   if(!r.push.key)el('p',T.noKey,'ow-sub',sec);
   else if(r.prefs.push&&r.push.devices>0){el('p',T.pushOn,'ow-sub',sec);const b=el('button',T.pushStop,'ow-ghost ow-small',sec);b.type='button';b.addEventListener('click',()=>save({push:false}));}
   else if(canPush){const b=el('button',T.pushOff,'ow-primary ow-small',sec);b.type='button';
    b.addEventListener('click',async()=>{b.disabled=true;let p='denied';try{p=await win.Notification.requestPermission();}catch{}
     if(p!=='granted'){msg.textContent=T.denied;b.disabled=false;return;}
     try{const reg=await win.navigator.serviceWorker.ready;let sub=await reg.pushManager.getSubscription();
      if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(r.push.key)});
      const j=sub.toJSON();await call('weekupdate_push',{subscription:{endpoint:j.endpoint,keys:{p256dh:j.keys.p256dh,auth:j.keys.auth}}});}catch{}
     await save({push:true});});}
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
