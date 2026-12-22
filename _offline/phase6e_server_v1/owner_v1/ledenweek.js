'use strict';
// owner_v1: "Je leden deze week" — Youri's Monday overview of his PT clients (owner_v1/ledenoverzicht.cjs).
// Traffic light per client, "Hier is je aandacht nodig" on top, the latest weekly check-in, and a
// "Stuur persoonlijk bericht" box: Youri's own words go into the client's chat as a message from Youri
// (member_chat_reply), with a notification in their bell. Members with only Youri AI never show here.
// PT-assistent (youri_coach_v1/assistent.cjs): "N concepten wachten" on top and per client the concepts the AI made
// for Youri: Versturen (as Youri), Aanpassen (edit, then send), Weggooien; for an adjustment Accepteren / Weggooien.
// Edited texts stay in page memory only (never in browser storage). Owner texts are Dutch, like the rest of the owner app.
// All text through textContent. Rendered by owner_v1/ui.js (page 'week').
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZOwnerLedenWeek=api;})(globalThis,()=>{
 // The 7 days the lights look at, as dates (testronde 3: "week 51" next to "deze week" in week 52 was confusing).
 const MAANDEN=['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
 function periode(today){
  if(typeof today!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(today))return '';
  const d=n=>{const x=new Date(Date.parse(today+'T00:00:00Z')+n*864e5);return {d:x.getUTCDate(),m:MAANDEN[x.getUTCMonth()]};};
  const a=d(-7),b=d(-1);return a.m===b.m?`${a.d} t/m ${b.d} ${b.m}`:`${a.d} ${a.m} t/m ${b.d} ${b.m}`;
 }
 const T={title:'Je leden deze week',lead:today=>`Je PT-klanten over de afgelopen 7 dagen${periode(today)?' ('+periode(today)+')':''}. Leden met alleen Youri AI staan hier niet: dat zijn niet jouw klanten.`,
  attention:'Hier is je aandacht nodig',allGood:'Iedereen is op koers. Mooi.',all:'Alle PT-klanten',none:'Nog geen PT-klanten.',
  color:{groen:'Op schema',oranje:'Let op',rood:'Aandacht nodig',grijs:'Geen toestemming'},
  trained:(a,b)=>b?`${a} van ${b} trainingen`:`${a} trainingen`,lastActive:d=>'Laatst actief: '+d,never:'Nog niets gelogd',
  checkin:w=>`Check-in week ${String(w).slice(6)}`,noCheckin:'Nog geen check-in ingevuld.',
  scores:[['energy','Energie'],['sleep','Slaap'],['stress','Stress'],['hunger','Honger'],['training','Training'],['adherence','Volgehouden']],
  note:'Notitie van je klant',message:'Stuur persoonlijk bericht',messageLabel:n=>`Bericht aan ${n} (komt in de chat als bericht van jou)`,
  send:'Versturen',sending:'Versturen…',sent:n=>`Verstuurd. ${n} krijgt een melding.`,cancel:'Annuleren',
  empty:'Schrijf eerst een bericht.',tooLong:'Maximaal 1000 tekens.',noRelation:'Dit lid is geen PT-klant meer.',
  monday:'Het is maandag: tijd voor je wekelijkse ronde.',
  // PT-assistent
  assistent:'Je assistent',waiting:n=>n===0?'Geen concepten die wachten':n===1?'1 concept wacht':n+' concepten wachten',
  assistentLead:'De AI zet voor je PT-klanten concepten klaar. Niets gaat naar je klant zonder jouw klik.',
  assistentOff:'De assistent staat uit.',noConsent:'Assistent staat uit: geen toestemming',
  oefen:'Oefen: maak concept voor Sanne Proef',oefenBusy:'Concept maken…',oefenNote:'Oefenmodus: geen echte Claude, geen echte klant.',
  kind:{checkin:w=>'Concept na check-in'+(w?' week '+String(w).slice(6):''),week:w=>'Concept weekupdate'+(w?' week '+String(w).slice(6):''),month:()=>'Concept maandterugblik',chat:()=>'Concept antwoord op een vraag in de chat',stil:()=>'Concept: het is even stil (7+ dagen niets gelogd)'},
  summary:'Samenvatting voor jou',draft:'Concept-bericht',noDraft:'Geen concept-bericht: schrijf zelf iets via "Stuur persoonlijk bericht".',
  adjust:'Voorstel aanpassing',adjustKind:{adjust_training:'Trainingsschema',adjust_nutrition:'Voedingsschema'},
  edit:'Aanpassen',discard:'Weggooien',accept:'Accepteren',sentDraft:'Verstuurd als bericht van jou.',discarded:'Weggegooid.',
  accepted:'Geaccepteerd: je klant ziet het als voorstel van jou en bevestigt het zelf in de app.',
  planChanged:'Het schema is intussen veranderd; deze aanpassing past niet meer.',proposalOpen:'Er staat al een voorstel open voor dit schema.'};
 const MONTHS=['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
 const dayText=d=>`${Number(d.slice(8,10))} ${MONTHS[Number(d.slice(5,7))-1]}`;
 // Wie haakt af + Proef loopt deze week af (owner_v1/afhakers.cjs, wens-meldingen 2026-12-22).
 const A={stil:'Wie haakt af',stilLead:'Leden en PT-klanten die 7 dagen of langer niets hebben gelogd of getraind.',stilNone:'Niemand is 7 dagen of langer stil. Mooi.',
  proef:'Proef loopt deze week af',proefNone:'Deze week loopt geen proefperiode af.',
  soort:{pt:'PT-klant',ai:'Youri AI',lid:'App-lid'},
  actie:{concept_klaar:'Concept-bericht staat klaar bij je klant hieronder',concept_volgt:'De assistent zet binnen een uur een concept-bericht voor je klaar',
   concept_verstuurd:'Je stuurde deze week al een bericht',geen_inzage:'Deelt geen gegevens met je: stuur zelf een bericht',
   geen_toestemming_pt:'Geen AI-toestemming: stuur zelf een bericht',geen_toestemming_ai:'Geen AI-toestemming: Youri AI stuurt geen duwtje',
   duwtje_volgt:'Youri AI stuurt zelf één vriendelijk duwtje',geen:'Geen PT-klant: geen automatische actie'}};
 const lastText=x=>x.lastActive?`Laatst actief: ${dayText(x.lastActive)} (${x.days} dagen geleden)`:`Nog niets gelogd (${x.days} dagen lid)`;
 function actieText(x){
  if(x.actie==='duwtje_verstuurd')return 'Youri AI stuurde op '+dayText(x.duwtje)+' een duwtje';
  if(x.actie==='geen_toestemming')return A.actie['geen_toestemming_'+(x.soort==='ai'?'ai':'pt')];
  return A.actie[x.actie]||A.actie.geen;
 }
 const proefText=x=>(x.daysLeft===1?'Proef eindigt morgen':`Proef eindigt over ${x.daysLeft} dagen`)+` (${dayText(x.end)})`;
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
  // PT-assistent ---------------------------------------------------------------
  const edits=new Map(); // edited concept texts, page memory only
  async function act(host,op,input,okText,box){
   try{await call(op,input);if(!alive)return;flash=okText;await rerender(host);}
   catch(e){if(!alive)return;const n=box.querySelector('p');const m=e?.code==='plan_changed'?T.planChanged:e?.code==='proposal_open'?T.proposalOpen:e?.code==='no_relation'?T.noRelation:errText(e);
    if(n&&n.className==='ow-msg')n.textContent=m;else{const x=el('p',m,'ow-msg',box);x.setAttribute('role','status');}}
  }
  let flash=null;
  function draftBox(host,parent,m,x){
   const box=el('div',null,'lw-concept',parent);
   el('p',(T.kind[x.kind]||T.kind.week)(x.week),'lw-kop',box);
   if(x.summary){el('p',T.summary,'lw-label',box);el('p',x.summary,'lw-samenvatting',box);}
   if(x.msg==='open'){
    el('p',T.draft,'lw-label',box);
    const shown=el('p',edits.get(x.id)??x.message,'lw-concept-tekst',box);
    const row=el('div',null,'ow-actions lw-knoppen',box);
    const send=el('button',T.send,'ow-primary ow-small',row);send.type='button';
    const edit=el('button',T.edit,'ow-ghost ow-small',row);edit.type='button';
    const gooi=el('button',T.discard,'ow-ghost ow-small lw-weg',row);gooi.type='button';
    send.addEventListener('click',async()=>{send.disabled=true;send.textContent=T.sending;await act(host,'assistent_send',{member:m.member,id:x.id,text:(edits.get(x.id)??x.message).trim()},T.sentDraft,box);if(alive){send.disabled=false;send.textContent=T.send;}});
    gooi.addEventListener('click',()=>act(host,'assistent_discard',{member:m.member,id:x.id,part:'msg',index:null},T.discarded,box));
    edit.addEventListener('click',()=>{
     if(box.querySelector('form'))return;shown.hidden=true;row.hidden=true;
     const form=el('form',null,'lw-form',box),id='lwc-'+x.id;
     const label=el('label',T.messageLabel(m.name),'ow-field',form);label.htmlFor=id;
     const ta=el('textarea',null,null,form);ta.id=id;ta.rows=5;ta.maxLength=1000;ta.value=edits.get(x.id)??x.message;
     ta.addEventListener('input',()=>{edits.set(x.id,ta.value);});
     const r2=el('div',null,'ow-actions',form);
     const ok=el('button',T.send,'ow-primary ow-small',r2);ok.type='submit';
     const cancel=el('button',T.cancel,'ow-ghost ow-small',r2);cancel.type='button';
     const note=el('p',null,'ow-msg',form);note.setAttribute('role','status');
     cancel.addEventListener('click',()=>{form.remove();shown.hidden=false;row.hidden=false;shown.textContent=edits.get(x.id)??x.message;edit.focus();});
     form.addEventListener('submit',async ev=>{ev.preventDefault();const bad=check(ta.value);if(bad){note.textContent=bad;ta.focus();return;}
      ok.disabled=true;ok.textContent=T.sending;await act(host,'assistent_send',{member:m.member,id:x.id,text:ta.value.trim()},T.sentDraft,form);if(alive){ok.disabled=false;ok.textContent=T.send;}});
     ta.focus();
    });
   }else if(x.msg==='none')el('p',T.noDraft,'ow-sub',box);
   for(const a of x.adjust||[]){
    if(a.state!=='open')continue;
    const ab=el('div',null,'lw-aanpassing',box);
    el('p',T.adjust+': '+(T.adjustKind[a.kind]||'')+(a.plan?' ('+a.plan+')':''),'lw-label',ab);
    el('p',a.text,null,ab);
    const row=el('div',null,'ow-actions lw-knoppen',ab);
    const yes=el('button',T.accept,'ow-primary ow-small',row);yes.type='button';
    const no=el('button',T.discard,'ow-ghost ow-small lw-weg',row);no.type='button';
    yes.addEventListener('click',()=>act(host,'assistent_accept',{member:m.member,id:x.id,index:a.index},T.accepted,ab));
    no.addEventListener('click',()=>act(host,'assistent_discard',{member:m.member,id:x.id,part:'adjust',index:a.index},T.discarded,ab));
   }
  }
  function assistentTop(host,a){
   const sec=el('section',null,'ow-card lw-assistent',host);sec.setAttribute('aria-label',T.assistent);
   el('h2',T.assistent,null,sec);
   if(!a.on){el('p',T.assistentOff,'ow-sub',sec);return;}
   const n=el('p',T.waiting(a.waiting),'lw-teller'+(a.waiting?' lw-teller-aan':''),sec);n.setAttribute('role','status');
   el('p',T.assistentLead,'ow-sub',sec);
   if(flash){const f=el('p',flash,'ow-msg lw-ok',sec);f.setAttribute('role','status');flash=null;}
   if(a.practice){
    const b=el('button',T.oefen,'ow-ghost ow-small',sec);b.type='button';el('p',T.oefenNote,'ow-sub',sec);
    b.addEventListener('click',async()=>{b.disabled=true;b.textContent=T.oefenBusy;await act(host,'assistent_oefen',{},null,sec);});
   }
  }
  function assistentCard(host,card,am){
   if(!am)return;
   if(am.state==='geen_toestemming'){el('p',T.noConsent,'ow-sub lw-uit',card);return;}
   for(const x of am.drafts||[])draftBox(host,card,am,x);
  }
  function afhakers(host,r,cards){
   const sec=el('section',null,'ow-card lw-afhakers',host);sec.setAttribute('aria-label',A.stil);
   el('h2',A.stil,null,sec);el('p',A.stilLead,'ow-sub',sec);
   if(!r.stil.length)el('p',A.stilNone,'ow-empty',sec);
   else{const ul=el('ul',null,'ow-list',sec);
    for(const x of r.stil){const li=el('li',null,'ow-row lw-rij lw-stil',ul);
     const top=el('p',null,null,li);el('strong',x.name,null,top);el('span',' · '+(A.soort[x.soort]||x.plan||''),'ow-sub',top);
     el('p',lastText(x),'ow-sub',li);
     if(x.actie==='concept_klaar'&&cards.has(x.member)){const l=el('a',actieText(x),'ow-rowlink',li);l.href='#lw-'+x.member+'-kaart';}else el('p',actieText(x),'lw-actie',li);}}
   const pr=el('section',null,'ow-card lw-proef',host);pr.setAttribute('aria-label',A.proef);
   el('h2',A.proef,null,pr);
   if(!r.proef.length){el('p',A.proefNone,'ow-empty',pr);return;}
   const ul=el('ul',null,'ow-list',pr);
   for(const x of r.proef){const li=el('li',null,'ow-row lw-rij',ul);el('strong',x.name,null,li);el('span',' — '+proefText(x),null,li);}
  }
  async function rerender(host){host.replaceChildren();await page(host);}
  async function page(host){
   const r=await call('owner_week_overview');if(!alive)return;
   let a=null;try{a=await call('assistent_read');}catch{a=null;} // an older server without the assistant: the page still works
   if(!alive)return;
   head(host,T.title,T.lead(r.today));
   if(a)assistentTop(host,a);
   let ah=null;try{ah=await call('owner_afhakers');}catch{ah=null;} // an older server without the list: the page still works
   if(!alive)return;
   if(Array.isArray(ah?.stil)&&Array.isArray(ah?.proef))afhakers(host,ah,new Set((a?.members||[]).map(x=>x.member)));
   const byMember=new Map((a?.members||[]).map(x=>[x.member,x]));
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
    assistentCard(host,card,byMember.get(m.member));
    messageBox(card,m);
   }
  }
  return {page,destroy(){alive=false;}};
 }
 return Object.freeze({T,A,task,check,create,actieText,lastText,proefText,periode});
});
