'use strict';
// owner_v1: "Je leden deze week" — Youri's Monday overview of his PT clients (owner_v1/ledenoverzicht.cjs).
// Traffic light per client, "Hier is je aandacht nodig" on top, the latest weekly check-in, and a
// "Stuur persoonlijk bericht" box: Youri's own words go into the client's chat as a message from Youri
// (member_chat_reply), with a notification in their bell. Members with only Youri AI never show here.
// All text through textContent. Rendered by owner_v1/ui.js (page 'week').
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZOwnerLedenWeek=api;})(globalThis,()=>{
 const T={title:'Je leden deze week',lead:w=>`Je PT-klanten over de afgelopen 7 dagen (week ${String(w||'').slice(6)}). Leden met alleen Youri AI staan hier niet: dat zijn niet jouw klanten.`,
  attention:'Hier is je aandacht nodig',allGood:'Iedereen is op koers. Mooi.',all:'Alle PT-klanten',none:'Nog geen PT-klanten.',
  color:{groen:'Op schema',oranje:'Let op',rood:'Aandacht nodig',grijs:'Geen toestemming'},
  trained:(a,b)=>b?`${a} van ${b} trainingen`:`${a} trainingen`,lastActive:d=>'Laatst actief: '+d,never:'Nog niets gelogd',
  checkin:w=>`Check-in week ${String(w).slice(6)}`,noCheckin:'Nog geen check-in ingevuld.',
  scores:[['energy','Energie'],['sleep','Slaap'],['stress','Stress'],['hunger','Honger'],['training','Training'],['adherence','Volgehouden']],
  note:'Notitie van je klant',message:'Stuur persoonlijk bericht',messageLabel:n=>`Bericht aan ${n} (komt in de chat als bericht van jou)`,
  send:'Versturen',sending:'Versturen…',sent:n=>`Verstuurd. ${n} krijgt een melding.`,cancel:'Annuleren',
  empty:'Schrijf eerst een bericht.',tooLong:'Maximaal 1000 tekens.',noRelation:'Dit lid is geen PT-klant meer.',
  monday:'Het is maandag: tijd voor je wekelijkse ronde.'};
 const MONTHS=['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
 const dayText=d=>`${Number(d.slice(8,10))} ${MONTHS[Number(d.slice(5,7))-1]}`;
 // Monday task on the dashboard: how many clients need attention.
 function task(r){
  if(!r?.monday)return null;const n=(r.attention||[]).length;
  return {kind:'week',key:null,text:n===0?'Maandag-overzicht: al je PT-klanten zijn op koers':n===1?'Maandag-overzicht: 1 PT-klant vraagt je aandacht':`Maandag-overzicht: ${n} PT-klanten vragen je aandacht`};
 }
 function check(text){const t=String(text||'');if(!t.trim())return T.empty;if(t.length>1000)return T.tooLong;return null;}

 function create({doc,call,errText,head}){
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  let alive=true;const drafts=new Map();
  const dot=(color,parent)=>{const s=el('span',T.color[color],'lw-licht lw-'+color,parent);return s;};
  function messageBox(parent,m){
   const wrap=el('div',null,'lw-bericht',parent);
   const open=el('button',T.message,'ow-ghost ow-small',wrap);open.type='button';open.setAttribute('aria-expanded','false');
   open.addEventListener('click',()=>{
    if(wrap.querySelector('form'))return;open.setAttribute('aria-expanded','true');open.hidden=true;
    const form=el('form',null,'lw-form',wrap),id='lw-'+m.member;
    const label=el('label',T.messageLabel(m.name),'ow-field',form);label.htmlFor=id;
    const ta=el('textarea',null,null,form);ta.id=id;ta.rows=3;ta.maxLength=1000;ta.value=drafts.get(m.member)||'';
    ta.addEventListener('input',()=>{drafts.set(m.member,ta.value);});
    const row=el('div',null,'ow-actions',form);
    const send=el('button',T.send,'ow-primary ow-small',row);send.type='submit';
    const cancel=el('button',T.cancel,'ow-ghost ow-small',row);cancel.type='button';
    const note=el('p',null,'ow-msg',form);note.setAttribute('role','status');
    cancel.addEventListener('click',()=>{form.remove();open.hidden=false;open.setAttribute('aria-expanded','false');open.focus();});
    let busy=false;
    form.addEventListener('submit',async ev=>{
     ev.preventDefault();if(busy)return;const bad=check(ta.value);if(bad){note.textContent=bad;ta.focus();return;}
     busy=true;send.disabled=true;send.textContent=T.sending;
     try{await call('member_chat_reply',{member:m.member,text:ta.value.trim()});if(!alive)return;
      drafts.delete(m.member);form.remove();open.hidden=false;open.setAttribute('aria-expanded','false');
      const ok=el('p',T.sent(m.name),'ow-msg lw-ok',wrap);ok.setAttribute('role','status');open.focus();}
     catch(e){busy=false;if(!alive)return;send.disabled=false;send.textContent=T.send;note.textContent=e?.code==='no_relation'?T.noRelation:errText(e);}
    });
    ta.focus();
   });
  }
  function checkinBox(parent,c){
   const box=el('div',null,'lw-checkin',parent);
   if(!c){el('p',T.noCheckin,'ow-sub',box);return;}
   el('p',T.checkin(c.week),'lw-kop',box);
   const dl=el('dl',null,'lw-scores',box);
   for(const [k,label] of T.scores){const row=el('div',null,null,dl);el('dt',label,null,row);el('dd',c[k]===null||c[k]===undefined?'—':c[k]+'/5',null,row);}
   if(c.note){el('p',T.note,'lw-kop',box);el('p',c.note,'lw-note',box);}
  }
  async function page(host){
   const r=await call('owner_week_overview');if(!alive)return;
   head(host,T.title,T.lead(r.week));
   if(r.monday)el('p',T.monday,'ow-sub lw-maandag',host);
   const att=el('section',null,'ow-card lw-aandacht',host);att.setAttribute('aria-label',T.attention);
   el('h2',T.attention,null,att);
   if(!r.attention.length)el('p',T.allGood,'ow-empty',att);
   else{const ul=el('ul',null,'ow-list',att);
    for(const a of r.attention){const li=el('li',null,'ow-row lw-rij',ul);dot(a.color,li);const t=el('a',null,'ow-rowlink',li);t.href='#lw-'+a.member+'-kaart';
     el('strong',a.name,null,t);el('span',' — '+a.line,null,t);}}
   const all=el('section',null,'lw-lijst',host);el('h2',T.all,null,all);
   if(!r.members.length){el('p',T.none,'ow-empty',all);return;}
   for(const m of r.members){
    const card=el('article',null,'ow-card lw-kaart lw-rand-'+m.color,all);card.id='lw-'+m.member+'-kaart';
    const top=el('div',null,'lw-top',card);el('h3',m.name,null,top);dot(m.color,top);
    if(m.line)el('p',m.line,'lw-reden',card);
    if(m.consent){
     const facts=el('p',null,'ow-sub',card);
     facts.textContent=[m.trained!==null?T.trained(m.trained,m.planned):null,m.lastActive?T.lastActive(dayText(m.lastActive)):T.never].filter(Boolean).join(' · ');
     checkinBox(card,m.checkin);
    }
    messageBox(card,m);
   }
  }
  return {page,destroy(){alive=false;}};
 }
 return Object.freeze({T,task,check,create});
});
