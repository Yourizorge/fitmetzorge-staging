'use strict';
// owner_v1: verzetverzoeken van PT-klanten (coach_v1/verzet.cjs, wens-meldingen 2026-12-22), on top of the PT-klanten page.
// Per request: who, which appointment, the 1-3 proposed times and the message. "Accepteren" on one time moves the
// appointment (normal agenda update; the client gets "Afspraak verzet"); "Afwijzen" needs a reason that the client sees.
// All text through textContent. Owner texts are Dutch.
(function(root,factory){const api=factory();root.FMZOwnerVerzet=api;if(typeof module==='object'&&module.exports)module.exports=api;})(globalThis,()=>{
 const T={title:'Verzetverzoeken',lead:'Je PT-klanten vragen een andere tijd. Er verandert niets tot jij kiest.',
  current:'Nu gepland',options:'Voorgestelde tijden',note:'Bericht',accept:t=>'Accepteren: '+t,reject:'Afwijzen',
  reasonLabel:n=>`Waarom niet? ${n} ziet deze reden.`,send:'Afwijzing versturen',cancel:'Annuleren',busy:'Bezig…',
  accepted:(n,t)=>`Verzet naar ${t}. ${n} krijgt een melding.`,rejected:n=>`Afgewezen. ${n} krijgt een melding met je reden.`,
  changed:'Deze afspraak is intussen in de agenda veranderd. Wijs het verzoek af of pas de afspraak zelf aan.',
  errors:{appt_changed:'De afspraak is intussen veranderd. Kijk in de agenda.',option_past:'Die tijd is al voorbij. Kies een andere of wijs af.',reason_required:'Schrijf een korte reden.',not_found:'Dit verzoek is al afgehandeld.'}};
 const DAYS=['zo','ma','di','wo','do','vr','za'],MONTHS=['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
 const slot=o=>{const d=new Date(o.date+'T12:00:00Z');return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${o.time}`;};
 const task=r=>{const n=(r?.open||[]).length;return n?{kind:'verzet',key:null,text:n===1?'1 verzetverzoek wacht op je':n+' verzetverzoeken wachten op je'}:null;};
 function create({doc,call,errText}){
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  let alive=true,flash=null;
  const err=e=>T.errors[e?.code]||errText(e);
  async function render(host){
   let r;try{r=await call('verzet_lijst');}catch{return;} // older server: nothing to show
   if(!alive)return;
   const sec=el('section',null,'ow-card vz-lijst',host);sec.setAttribute('aria-label',T.title);
   if(!r.open.length&&!flash){sec.remove();return;}
   el('h2',T.title+(r.open.length?' ('+r.open.length+')':''),null,sec);el('p',T.lead,'ow-sub',sec);
   if(flash){const f=el('p',flash,'ow-msg lw-ok',sec);f.setAttribute('role','status');flash=null;}
   const again=async()=>{if(!alive)return;sec.remove();await render(host);};
   for(const x of r.open){
    const card=el('article',null,'vz-verzoek',sec);
    el('h3',x.name,null,card);
    el('p',T.current+': '+x.type+', '+slot(x),'ow-sub',card);
    if(x.note){el('p',T.note,'lw-label',card);el('p',x.note,'lw-note',card);}
    const msg=el('p',null,'ow-msg',card);msg.setAttribute('role','status');
    if(x.changed)el('p',T.changed,'ow-note',card);
    el('p',T.options,'lw-label',card);
    const row=el('div',null,'ow-actions vz-knoppen',card);
    x.options.forEach((o,i)=>{const b=el('button',T.accept(slot(o)),'ow-primary ow-small',row);b.type='button';b.disabled=x.changed;
     b.addEventListener('click',async()=>{row.querySelectorAll('button').forEach(y=>y.disabled=true);b.textContent=T.busy;
      try{await call('verzet_accepteer',{member:x.member,id:x.id,keuze:i});flash=T.accepted(x.name,slot(o));await again();}
      catch(e){if(!alive)return;msg.textContent=err(e);b.textContent=T.accept(slot(o));row.querySelectorAll('button').forEach(y=>y.disabled=false);}});});
    const no=el('button',T.reject,'ow-ghost ow-small lw-weg',row);no.type='button';
    no.addEventListener('click',()=>{
     if(card.querySelector('form'))return;row.hidden=true;
     const form=el('form',null,'lw-form',card),id='vz-'+x.id;
     const label=el('label',T.reasonLabel(x.name),'ow-field',form);label.htmlFor=id;
     const ta=el('textarea',null,null,form);ta.id=id;ta.rows=3;ta.maxLength=300;
     const r2=el('div',null,'ow-actions',form);
     const ok=el('button',T.send,'ow-primary ow-small',r2);ok.type='submit';
     const cancel=el('button',T.cancel,'ow-ghost ow-small',r2);cancel.type='button';
     cancel.addEventListener('click',()=>{form.remove();row.hidden=false;no.focus();});
     form.addEventListener('submit',async ev=>{ev.preventDefault();if(!ta.value.trim()){msg.textContent=T.errors.reason_required;ta.focus();return;}
      ok.disabled=true;ok.textContent=T.busy;
      try{await call('verzet_afwijzen',{member:x.member,id:x.id,reden:ta.value.trim()});flash=T.rejected(x.name);await again();}
      catch(e){if(!alive)return;msg.textContent=err(e);ok.disabled=false;ok.textContent=T.send;}});
     ta.focus();
    });
   }
  }
  return {render,destroy(){alive=false;}};
 }
 return Object.freeze({T,slot,task,create});
});
// "PT stoppen" on the PT-klant page (wens-meldingen 2026-12-22): the same confirm text and owner_revoke as Beheer/Abonnementen.
(function(root){
 const api=root.FMZOwnerVerzet;if(!api)return;
 function fill(s,v){return String(s||'').replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');}
 // The live Personal Coaching grant of this member in owner_overview, or null.
 const ptGrant=(overview,member)=>(overview?.members||[]).find(m=>m.actor===member)?.grants?.find(g=>g.kind==='personal_coaching')||null;
 function ptStop({doc,call,errText,host,member,name,done}){
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  const W=root.FMZBillingOwner?.words||{sure:{revokePt:'Personal Coaching van {name} stoppen? {name} is dan meteen geen PT-klant meer en verliest de Youri AI-toegang die erbij hoort.'},yes:{revokePt:'Ja, PT stoppen'},no:'Annuleren'};
  const box=el('div',null,'vz-stop',host);
  const b=el('button','PT stoppen','ow-ghost ow-small lw-weg',box);b.type='button';
  const msg=el('p',null,'ow-msg',box);msg.setAttribute('role','status');
  b.addEventListener('click',async()=>{
   if(box.querySelector('.vz-sure'))return;b.disabled=true;
   let g=null;try{g=ptGrant(await call('owner_overview'),member);}catch(e){msg.textContent=errText(e);b.disabled=false;return;}
   if(!g){msg.textContent='Geen Personal Coaching-toegang gevonden om te stoppen (bijvoorbeeld een betaald abonnement: stop dat bij Abonnementen).';b.disabled=false;return;}
   const sure=el('div',null,'vz-sure',box);sure.setAttribute('role','alertdialog');
   el('p',fill(W.sure.revokePt,{name}),null,sure);
   const row=el('div',null,'ow-actions',sure);
   const yes=el('button',W.yes.revokePt,'ow-ghost ow-small lw-weg',row);yes.type='button';
   const no=el('button',W.no,'ow-ghost ow-small',row);no.type='button';
   no.addEventListener('click',()=>{sure.remove();b.disabled=false;b.focus();});
   yes.addEventListener('click',async()=>{yes.disabled=true;
    try{await call('owner_revoke',{actor:member,grantId:g.id});sure.remove();done?.(name+' is geen PT-klant meer.');}
    catch(e){msg.textContent=errText(e);yes.disabled=false;}});
   yes.focus();
  });
  return box;
 }
 root.FMZOwnerVerzet=Object.freeze({...api,ptGrant,ptStop});
 if(typeof module==='object'&&module.exports)module.exports=root.FMZOwnerVerzet;
})(globalThis);
