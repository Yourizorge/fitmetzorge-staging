'use strict';
// owner_v1: the Eigenaar-menu, a full-screen console for Youri over the member app.
// Display + controller only; the server (coach_v1, billing_v1, geld_v1, growth_v1,
// achieve_v1) decides everything. Routes live in the hash: #eigenaar/<page>[/<lid>/<tab>].
// Spec: docs/superpowers/specs/2026-12-17-eigenaar-menu-design.md
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZOwner=api;})(globalThis,()=>{
 const MENU=Object.freeze([
  {id:'dashboard',label:'Dashboard',icon:'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z'},
  {id:'inbox',label:'Youri AI',icon:'M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z'},
  {id:'berichten',label:'Berichten',icon:'M4 5h16v11H9l-5 4zM8 9h8M8 12h5'},
  {id:'agenda',label:'Agenda',icon:'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 14h3M8 17h3'},
  {id:'pt',label:'PT-klanten',icon:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a7 7 0 0 1 12-4.9M15 17l2.5 2.5L22 15'},
  {id:'week',label:'Leden deze week',icon:'M3 5h18M3 12h18M3 19h18M6.5 5v0M6.5 12v0M6.5 19v0'}, // owner_v1/ledenweek.js: maandag-overzicht PT-klanten
  {id:'leden',label:'App-leden',icon:'M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM1 21v-1a7 7 0 0 1 14 0v1M16 3.5a4 4 0 0 1 0 7M23 21v-1a7 7 0 0 0-5-6.7'},
  {id:'geld',label:'Geld',icon:'M18 6.5A7 7 0 1 0 18 17.5M3 10h10M3 14h10'},
  {id:'cijfers',label:'Cijfers',icon:'M4 20V11M10 20V5M16 20v-7M21 20H3'},
  {id:'instroom',label:'Instroom',icon:'M3 4h18l-7 8.5V19l-4 2v-8.5z'}, // owner_v1/instroom.js: van link tot betaling (r10 meting)
  {id:'abonnementen',label:'Abonnementen',icon:'M2 5h20v14H2zM2 10h20M6 15h4'},
  {id:'groei',label:'Groei',icon:'M3 17l6-6 4 4 8-8M15 7h6v6'},
  {id:'instellingen',label:'Instellingen',icon:'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4'}]);
 const TABS=Object.freeze([{id:'overzicht',label:'Overzicht'},{id:'schema',label:'Schema maken'},{id:'youri',label:'Youri AI'},{id:'fotos',label:'Foto’s'},{id:'agenda',label:'Agenda'},
  {id:'training',label:'Training'},{id:'voeding',label:'Voeding'},
  {id:'voortgang',label:'Voortgang & herstel'},{id:'notities',label:'Notities'},{id:'historie',label:'Historie'}]);
 const WORK=Object.freeze(['schema','youri','fotos']); // full-width dossier tabs (fase 9B)
 const KEY=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
 const T={
  back:'← Naar de app',menu:'Eigenaar-menu',open:'Eigenaar',go:'Ga naar',
  cards:{tasks:'Te doen',attention:'Aandacht PT-klanten',counts:'Leden in cijfers',money:'Geld deze maand',today:'Vandaag'},
  noTasks:'Alles is bijgewerkt. Niets dat nu op je wacht.',noAttention:'Alle PT-klanten zijn op koers.',later:'Later',laterFor:'Morgen weer tonen: ',
  members:'leden',tiers:[['free','Free'],['pro','Pro'],['ai','Youri AI'],['pt','Personal Coaching']],
  countRows:[['trial','Youri AI in proef'],['new_month','Nieuw deze maand'],['cancelled_month','Opgezegd, loopt af']],
  aiDef:'Youri AI = AI-toegang: betaald, in proef of gratis van jou. PT-klanten tellen apart.',
  moneyIn:'Binnen deze maand',moneyPrev:'Vorige maand',open:'Openstaand',late:'Te laat betaald',vatNone:'Geen btw-aangifte binnenkort.',
  moneyNone:'Het geldoverzicht is nu niet te laden.',
  ptTitle:'PT-klanten',ptLead:'Je Personal Coaching-klanten. Gegevens zie je alleen als de klant dat toestaat.',
  ptAdd:'PT-klant uitnodigen',ptMember:'Lid',ptStart:'Uitnodiging sturen',ptPick:'Kies een lid',
  ptSure:n=>`${n} uitnodigen voor Personal Coaching? ${n} krijgt een melding in de app en kiest zelf. Pas na een ja staat ${n} hier als PT-klant.`,
  ptYes:'Ja, uitnodiging sturen',ptNo:'Annuleren',ptAdded:n=>`Uitnodiging verstuurd. Zodra ${n} ja zegt, staat ${n} hier als PT-klant.`,
  ptNone:'Nog geen PT-klanten. Nodig een lid uit hierboven of maak een PT-code bij Abonnementen.',
  ptCols:['Naam','Status','Volgende afspraak','Laatste training','Reeks','Deze maand'],
  toAgenda:'Naar de agenda',with:(t,n)=>`${t} met ${n}`,
  status:{attention:'Aandacht',wait:'Wacht op toestemming',active:'Op koers'},
  allClients:'← Alle PT-klanten',since:'PT sinds ',ended:'Personal Coaching is gestopt. Je ziet alleen nog je notities en de historie.',
  noConsent:n=>`${n} heeft nog geen toestemming gegeven om gegevens te delen.`,
  unavailable:'De gegevens zijn nu niet te laden. Probeer het later opnieuw.',missing:'Nog niet in de nieuwe app',
  pickClient:'Kies links een klant om het dossier te openen.',
  streak:'Reeks (weken op rij getraind)',best:'langste ',weeks8:'Trainingen per week',lastNote:'Laatste notitie',noNotes:'Nog geen notities.',
  plan:'Schema',planVersion:v=>'Versie '+v,review:'Beoordeling',reviews:{ready:'Klaar om te beoordelen',none:'Geen open beoordeling'},
  workouts:'Laatste trainingen',sets:n=>n===1?'1 set':n+' sets',noWorkouts:'Nog geen trainingen afgerond.',
  health:'Blessure of ziekte',healthYes:'Gemeld',healthNo:'Niets gemeld',recovery:'Herstel (laatste check-in)',achievements:'Prestaties',noAch:'Nog geen prestaties.',
  noteLabel:'Nieuwe notitie (alleen voor jou)',noteSave:'Notitie opslaan',edit:'Bewerken',del:'Verwijderen',sure:'Zeker weten?',save:'Opslaan',cancel:'Annuleren',
  noteSaved:'Notitie opgeslagen.',noteTooLong:'Een notitie mag hooguit 4000 tekens zijn.',edited:'bewerkt',
  noHistory:'Nog niets gebeurd.',
  sleep:'Slaap per nacht',sleepAvg:h=>'Gemiddeld '+h+' per nacht',avgLine:'gemiddelde',noSleep:'Nog geen slaap ingevuld.',
  scores:'Herstelgevoel (1 tot 10)',noScores:'Nog geen herstelgevoel ingevuld.',
  weight:'Gewicht, metingen en stappen',weightLater:'Nog niet in de nieuwe app. Komt mee bij de overstap van appfmz.',
  plan:'Voedingsplan per dag',planText:(k,p)=>`${k} kcal en ${p} g eiwit`,today:'Vandaag gegeten',todayText:(a,b)=>`${a} van ${b} onderdelen afgevinkt`,
  closedDays:'Afgesloten dagen',dayCols:['Dag','Afgevinkt','Energie','Eiwit'],noDays:'Nog geen dag afgesloten.',noPlan:'Nog geen voedingsplan.',
  ledenTitle:'App-leden',ledenLead:'Wie welk pakket gebruikt. Youri AI = AI-toegang: betaald, in proef of gratis van jou; PT-klanten staan bij Personal Coaching. Gezondheidsgegevens staan hier nooit.',all:'Alle',search:'Zoek op naam',
  ledenCols:['Naam','Pakket','Sinds','Proef tot','Stopt op','Laatst getraind','Reeks','Prestaties','Beloningen'],noLeden:'Geen leden gevonden.',
  geldLead:'Facturen, uitgaven en btw.',abboLead:'Abonnementen, proefperiodes, gratis toegang, PT-aanvragen en cadeaucodes.',
  groeiLead:'Loyaliteit, uitnodigingen, reeksen en prestaties.',
  settingsLead:'Bedrijfsgegevens, btw-periode en factuurnummers stel je in bij Geld. Prijzen, PT-codes en cadeaucodes staan bij Abonnementen.',
  failed:'Dat lukte niet. Probeer het opnieuw.',loading:'Laden…'};
 const ERR={owner_only:'Alleen voor de eigenaar.',not_found:'Niet gevonden.',request_invalid:'Controleer wat je invulde.',store_capacity:'De lijst is vol.',
  store_conflict:'Dit is intussen gewijzigd. Probeer het opnieuw.'};
 const SHORT=['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
 const LONG=['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
 const amsDay=ms=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);
 const asDay=v=>typeof v==='number'?amsDay(v):v;

 // Pure helpers (tested in node).
 function route(hash){
  if(typeof hash!=='string'||!/^#eigenaar(\/|$)/.test(hash))return null;
  const [,page,member,tab]=hash.slice(1).split('/');
  if(!MENU.some(m=>m.id===page))return {page:'dashboard',member:null,tab:null};
  if(page==='pt'&&KEY.test(member||''))return {page,member,tab:TABS.some(t=>t.id===tab)?tab:'overzicht'};
  return {page,member:null,tab:null};
 }
 const href=(page,member,tab)=>'#eigenaar/'+page+(member?'/'+member+'/'+(tab||'overzicht'):'');
 const taskHref=t=>href(t.target?.page||'dashboard',t.target?.member||null,t.target?.tab||null);
 function euro(c){const n=Math.abs(Math.round(c||0)),whole=String(Math.floor(n/100)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
  return (c<0?'−':'')+'€ '+whole+','+String(n%100).padStart(2,'0');}
 const dayText=v=>{if(v===null||v===undefined)return '—';const d=asDay(v);return `${Number(d.slice(8,10))} ${SHORT[Number(d.slice(5,7))-1]} ${d.slice(0,4)}`;};
 const longDay=v=>{const d=asDay(v);return `${Number(d.slice(8,10))} ${LONG[Number(d.slice(5,7))-1]} ${d.slice(0,4)}`;};
 const weeksText=n=>n===1?'1 week':n+' weken';
 const EVENTS={pt_start:'Personal Coaching gestart',pt_end:'Personal Coaching gestopt',consent_on:'Gaf toestemming om gegevens te delen',
  consent_off:'Stopte met het delen van gegevens',note:'Notitie',payment:'Betaling',achievement:'Prestatie behaald'};
 const eventText=k=>EVENTS[k]||k;
 const WD=['zo','ma','di','wo','do','vr','za'];
 const FMZOwnerAgendaText=n=>{const d=n.date,w=new Date(Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10))).getUTCDay();return `${WD[w]} ${+d.slice(8,10)} ${SHORT[+d.slice(5,7)-1]}, ${n.time}`;};
 function headline({tasks,attention}){
  const t=tasks===0?'Niets te doen':tasks===1?'1 ding te doen':tasks+' dingen te doen';
  const a=attention===0?'niemand vraagt extra aandacht':attention===1?'1 klant vraagt aandacht':attention+' klanten vragen aandacht';
  return t+', '+a+'.';
 }
 const hoursText=m=>String(Math.round(m/6)/10).replace('.',',')+' uur';
 const average=(list,key)=>list.length?list.reduce((a,x)=>a+x[key],0)/list.length:null;
 const recoveryText=v=>({low:'Matig',okay:'Goed'})[v]||null;
 const vatText=v=>`Btw ${v.period.kind==='quarter'?'Q'+v.period.n+' ':v.period.kind==='month'?LONG[v.period.n-1]+' ':''}${v.period.year} indienen vóór ${longDay(v.deadline)}`;

 // Testronde 4: the first Agenda load met a 503 (the server could not open a database connection for a moment).
 // A read that fails in transport ('unavailable': no answer from the app itself) is asked once more after a
 // short pause. Only reads from this list: a write is never repeated automatically (it could happen twice).
 const READS=Object.freeze(new Set(['agenda_types','agenda_people','agenda_list','coach_members','coach_pt_list','owner_overview',
  'owner_week_overview','owner_afhakers','owner_ai_meldingen','owner_coach_waiting','owner_coach_plans','verzet_lijst','assistent_read',
  'eigenaar_meldingen_read','instroom_read','member_chat_list','member_chat_thread','coach_plan_read','coach_spar_read','billing_read','owner_mode','owner_pt_codes']));
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 async function ask(request,op,input={},wait=pause){
  let r;
  try{r=await request(op,input);}
  catch(e){if(!READS.has(op)||e?.message!=='unavailable'||e?.code)throw e;await wait(600);r=await request(op,input);}
  if(!r||r.ok===false)throw Object.assign(Error(r?.code||'failed'),{code:r?.code,problems:r?.problems});
  return r;
 }
 // Browser controller.
 // The bar at the top of every owner page: test mode or live (real money), plus the AI month limit from 80%.
 function modeText(info){
  if(!info||!['sim','sandbox','live'].includes(info.payments))return null;
  const live=info.payments==='live',a=info.aiTotal;
  return {kind:live?'live':'test',
   text:live?'Live — echte betalingen. Wat je doet met abonnementen raakt echt geld van leden.':'Testmodus — er wordt niet echt betaald'+(info.payments==='sim'?' (nagebootste betalingen).':' (Stripe-testomgeving).'),
   ai:a&&a.warn?(a.reached?'AI-hulp van leden is gepauzeerd: de maandgrens voor AI-kosten is bereikt. Zie Abonnementen.':'AI-kosten van alle leden: '+Math.round(100*(a.pct||0))+'% van je maandgrens gebruikt. Zie Abonnementen.'):null};
 }
 function create({document:doc,request,mounts={}}){
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  const SVG='http://www.w3.org/2000/svg';
  const icon=(d,parent)=>{const s=doc.createElementNS(SVG,'svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');s.setAttribute('class','ow-icon');
   const p=doc.createElementNS(SVG,'path');p.setAttribute('d',d);s.append(p);parent.append(s);return s;};
  const call=(op,input={})=>ask(request,op,input);
  const errText=e=>ERR[e?.code]||T.failed;
  const win=doc.defaultView;
  let modeInfo=null;let alive=true,token=0,child=[],current=null,lastFocusPage=null,lists=null,flash=null,work=null;const agendaState={view:'dag',anchor:null}; // lists: PT page lists, kept while only the dossier/tab changes

  // Shell
  const shell=el('div',null,'ow-shell');shell.hidden=true;shell.setAttribute('role','region');shell.setAttribute('aria-label',T.menu);
  const nav=el('nav',null,'ow-nav',shell);nav.setAttribute('aria-label',T.menu);
  const brand=el('div',null,'ow-brand',nav),logo=el('img',null,'ow-logo',brand);logo.src='/owner_v1/logo-sneeuw.png';logo.alt='Fit Met Zorge – '+T.menu;
  const list=el('ul',null,'ow-menu',nav);
  const links={};
  for(const m of MENU){const li=el('li',null,null,list),a=el('a',null,'ow-link',li);a.href=href(m.id);icon(m.icon,a);el('span',m.label,'ow-label',a);a.title=m.label;links[m.id]=a;}
  const out=el('a',null,'ow-link ow-out',nav);out.href='#';icon('M15 18l-6-6 6-6',out);el('span',T.back.replace('← ',''),'ow-label',out);out.title=T.back;
  const bar=el('div',null,'ow-bar',shell);
  const pick=el('label',null,'ow-pick',bar);el('span',T.go,'ow-sr',pick);const select=el('select',null,null,pick);
  for(const m of MENU){const o=el('option',m.label,null,select);o.value=m.id;}
  const barOut=el('a',T.back,'ow-barout',bar);barOut.href='#';
  const main=el('main',null,'ow-main',shell);main.tabIndex=-1;
  doc.body.append(shell);
  // Entry button in the app header.
  const entry=el('button',null,'ow-entry');entry.type='button';icon(MENU[0].icon,entry);el('span',T.open,null,entry);
  (doc.querySelector('header .brand')||doc.querySelector('header'))?.after?.(entry);
  entry.addEventListener('click',()=>{win.location.hash='#eigenaar/dashboard';});
  select.addEventListener('change',()=>{win.location.hash=href(select.value);});
  const leave=e=>{e.preventDefault();win.history.pushState('', doc.title,win.location.pathname+win.location.search);sync();};
  out.addEventListener('click',leave);barOut.addEventListener('click',leave);
  shell.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.target.closest('textarea,input,select,dialog'))leave(e);});

  function drop(){work=null;child.splice(0).forEach(c=>{try{c.destroy();}catch{}});}
  function sync(){
   if(!alive)return;
   const r=route(win.location.hash);
   if(!r){if(!shell.hidden){shell.hidden=true;doc.body.classList.remove('ow-open');drop();main.replaceChildren();current=null;entry.focus();}return;}
   shell.hidden=false;doc.body.classList.add('ow-open');
   for(const m of MENU){if(m.id===r.page)links[m.id].setAttribute('aria-current','page');else links[m.id].removeAttribute('aria-current');}
   select.value=r.page;
   const same=current&&current.page===r.page&&current.member===r.member&&current.tab===r.tab;
   if(same)return;
   // Unsaved schema work: ask before leaving; on 'no' put the old address back (that hashchange is then 'same').
   if(work?.dirty?.()&&typeof win.confirm==='function'&&!win.confirm(FMZOwnerWork.T.leave)){win.location.hash=href(current.page,current.member,current.tab);return;}
   const pageChanged=!current||current.page!==r.page;
   current=r;void show(r,pageChanged);
  }
  async function show(r,pageChanged){
   const my=++token;drop();if(pageChanged){lists=null;const w=el('p',T.loading,'ow-empty ow-loading');w.setAttribute('role','status');main.replaceChildren(w);}
   const page=el('div',null,'ow-page');
   try{
    if(r.page==='dashboard')await dashboard(page,my);
    else if(r.page==='pt')await pt(page,r,my,!pageChanged);
    else if(r.page==='leden')await leden(page,my);
    else if(r.page==='agenda'){const a=agenda();if(a)await a.page(page);else{head(page,'Agenda',null);el('p',T.failed,'ow-error',page);}}
    else if(r.page==='berichten'){const b=chat();if(b)await b.page(page);else{head(page,'Berichten',null);el('p',T.failed,'ow-error',page);}}
    else if(r.page==='cijfers'){const c=cijfers();if(c)await c.page(page);else{head(page,'Cijfers',null);el('p',T.failed,'ow-error',page);}}
    else if(r.page==='instroom'){const n=instroom();if(n)await n.page(page);else{head(page,'Instroom',null);el('p',T.failed,'ow-error',page);}}
    else if(r.page==='week'){const w=week();if(w)await w.page(page);else{head(page,'Leden deze week',null);el('p',T.failed,'ow-error',page);}}
    else if(r.page==='inbox'){const m=inbox();if(m){await m.page(page);
      if(typeof FMZOwnerAiMeldingen==='object'){const am=FMZOwnerAiMeldingen.create({doc,call});child.push(am);const host=el('div',null);page.children[0]?page.children[0].after(host):page.append(host);await am.render(host);}} // gemelde AI-antwoorden, direct onder de kop
     else{head(page,'Youri AI',null);el('p',T.failed,'ow-error',page);}}
    else if(r.page==='instellingen'){head(page,'Instellingen',T.settingsLead);
     // Settings live where they are used; give a clear way there.
     const box=el('div',null,'ow-card ow-settings',page);
     for(const [p,title,sub] of [['geld','Geld','Bedrijfsgegevens, btw-periode en factuurnummers'],['abonnementen','Abonnementen','Prijzen, PT-codes, cadeaucodes en test- of live-stand']]){
      const a=el('a',null,'ow-settings-row',box);a.href=href(p);el('b',title,null,a);el('span',sub,null,a);}
     // Melding bij nieuwe accounts (owner_v1/meldingen_ui.js, owner_v1/eigenaar_meldingen.cjs).
     if(typeof FMZOwnerMeldingen==='object'){const m=FMZOwnerMeldingen.create({doc,call,errText});child.push(m);await m.render(page);}}
    else{const m=MENU.find(x=>x.id===r.page);head(page,m.label,{geld:T.geldLead,abonnementen:T.abboLead,groei:T.groeiLead}[r.page]);
     for(const fn of [].concat(mounts[r.page]||[])){const host=el('section',null,'ow-embed',page);child.push(fn(host));}}
   }catch(e){if(my!==token)return;if(!e?.code)console.error('owner_v1',e?.message); // local diagnostics: unexpected errors only
    page.replaceChildren();head(page,MENU.find(x=>x.id===r.page)?.label||'',null);el('p',errText(e),'ow-error',page).setAttribute('role','alert');}
   if(my!==token||!alive)return;
   // Test or live, always visible at the top (owner_mode; a failed read shows no bar rather than a guess).
   if(pageChanged||!modeInfo)modeInfo=await Promise.resolve().then(()=>request('owner_mode',{})).catch(()=>null);
   if(my!==token||!alive)return;
   const mt=modeText(modeInfo&&modeInfo.ok!==false?modeInfo:null);
   if(mt){const mb=el('div',null,'ow-mode ow-mode-'+mt.kind);mb.setAttribute('role','note');mb.dataset.owMode=mt.kind;el('p',mt.text,null,mb);if(mt.ai)el('p',mt.ai,'ow-mode-ai',mb);page.prepend(mb);}
   main.replaceChildren(page);
   if(pageChanged&&lastFocusPage!==r.page){lastFocusPage=r.page;page.querySelector('h1')?.focus();}
  }
  function head(parent,title,lead){ // fjord band with the website's sloped 'piste' underneath
   const band=el('header',null,'ow-head',parent),h=el('h1',title,null,band);h.tabIndex=-1;if(lead)el('p',lead,'ow-lead',band);return h;}
  const rerender=said=>{lists=null;flash=typeof said==='string'?said:null;if(alive&&current)void show(current,false);};
  const go=(tab,said)=>{flash=said||null;win.location.hash=href('pt',current.member,tab);};
  const agenda=()=>{if(typeof FMZOwnerAgenda!=='object')return null;const a=FMZOwnerAgenda.create({doc,call,errText,href,head,state:agendaState,rerender});child.push(a);return a;};
  // Berichten met PT-klanten (owner_v1/berichten.js, member_v1 chat).
  const chat=()=>{if(typeof FMZOwnerChat!=='object')return null;const b=FMZOwnerChat.create({doc,call,errText,head});child.push(b);return b;};
  // Fase 11: Cijfers (owner_v1/cijfers.js, cijfers_v1).
  const cijfers=()=>{if(typeof FMZOwnerCijfers!=='object')return null;const c=FMZOwnerCijfers.create({doc,call,errText,head,href:()=>href('pt')});child.push(c);return c;};
  // Instroom: van link tot betaling (owner_v1/instroom.js, instroom_v1).
  const instroom=()=>{if(typeof FMZOwnerInstroom!=='object')return null;const n=FMZOwnerInstroom.create({doc,call,errText,head});child.push(n);return n;};
  // Maandag-overzicht van de PT-klanten (owner_v1/ledenweek.js, owner_v1/ledenoverzicht.cjs).
  const week=()=>{if(typeof FMZOwnerLedenWeek!=='object')return null;const w=FMZOwnerLedenWeek.create({doc,call,errText,head});child.push(w);return w;};
  // Fase 10: Youri AI-inbox (owner_v1/inbox.js).
  const inbox=()=>{if(typeof FMZOwnerInbox!=='object')return null;
   const m=FMZOwnerInbox.create({doc,call,errText,href,head,go:(pg,mem,tab,said)=>{flash=said||null;win.location.hash=href(pg,mem,tab);},
    setAgenda:a=>{agendaState.prefill=a;agendaState.view='dag';agendaState.anchor=a.date;}});child.push(m);return m;};
  const card=(parent,title,cls)=>{const s=el('section',null,'ow-card '+(cls||''),parent);const h=el('h2',title,null,s);s.setAttribute('aria-label',title);return {s,h};};

  // Small SVG line chart: fjord line, dashed average; values also in text for screen readers.
  function lineChart(parent,points,{label,fmt,min=0,max}){
   const W=560,H=150,P=24,n=points.length,hi=max??Math.max(...points.map(p=>p.v))*1.15,lo=min;
   const x=i=>P+(n<2?0:(W-2*P)*i/(n-1)),y=v=>H-P-(H-2*P)*((v-lo)/((hi-lo)||1));
   const s=doc.createElementNS(SVG,'svg');s.setAttribute('viewBox',`0 0 ${W} ${H}`);s.setAttribute('class','ow-chart');s.setAttribute('role','img');
   s.setAttribute('aria-label',label+': '+points.map(p=>dayText(p.day)+' '+fmt(p.v)).join(', '));
   const mk=(tag,attrs)=>{const e=doc.createElementNS(SVG,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));s.append(e);return e;};
   const avg=average(points,'v');
   mk('line',{x1:P,x2:W-P,y1:y(avg),y2:y(avg),class:'ow-avg'});
   mk('text',{x:W-P,y:y(avg)-6,'text-anchor':'end',class:'ow-avgtext'}).textContent=T.avgLine+' '+fmt(avg);
   mk('polyline',{points:points.map((p,i)=>x(i)+','+y(p.v)).join(' '),class:'ow-line'});
   points.forEach((p,i)=>{mk('circle',{cx:x(i),cy:y(p.v),r:3.5,class:'ow-dot'});});
   [0,n-1].filter((v,i,a)=>a.indexOf(v)===i).forEach(i=>{mk('text',{x:x(i),y:H-4,'text-anchor':i?'end':'start',class:'ow-axis'}).textContent=dayText(points[i].day).replace(/ \d{4}$/,'');});
   parent.append(s);return s;
  }
  async function dashboard(page,my){
   const d=await call('coach_dashboard');if(my!==token)return;
   // New AI schemas of PT clients that wait for Youri: shown first in "Te doen", linked to the inbox.
   try{const w=await call('owner_coach_waiting');const n=(w?.items||[]).length;if(my!==token)return;
    if(n)d.tasks=[{kind:'ai_waiting',key:null,text:n===1?'1 nieuw schema van Youri AI wacht op je goedkeuring':n+' nieuwe schema\'s van Youri AI wachten op je goedkeuring'},...d.tasks];}catch{}
   // Anthropic month limit: the month is expected to pass it (or already has). Links to Cijfers.
   try{const a=(await call('cijfers_ai_alert'))?.alert;if(my!==token)return;
    if(a){const e=c=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(c/100);
     d.tasks=[{kind:'ai_limit',key:null,text:a.level==='reached'?'Je AI-limiet bij Anthropic ('+e(a.limit)+') is bereikt. Verhoog hem in de Anthropic Console.'
      :a.level==='over'?'AI-kosten worden deze maand ongeveer '+e(a.forecast)+', boven je limiet van '+e(a.limit)+'. Verhoog je limiet bij Anthropic.'
      :'AI-kosten zitten al op '+e(a.sofar)+' van je limiet van '+e(a.limit)+'.'},...d.tasks];}}catch{}
   // Database almost full (70% / 90% of the plan's limit): time to upgrade Supabase. Links to Cijfers.
   try{const b=(await call('cijfers_db_alert'))?.alert;if(my!==token)return;
    if(b)d.tasks=[{kind:'db_full',key:null,text:b.level==='urgent'?'Je database is bijna vol ('+b.pct+'%). Zet Supabase nu op het betaalde plan.'
     :'Je database is voor '+b.pct+'% vol. Tijd om Supabase op te schalen naar het betaalde plan.'},...d.tasks];}catch{}
   // Mondays: the weekly overview of the PT clients comes first (owner_v1/ledenweek.js).
   try{if(typeof FMZOwnerLedenWeek==='object'){const tk=FMZOwnerLedenWeek.task(await call('owner_week_overview'));if(my!==token)return;if(tk)d.tasks=[tk,...d.tasks];}}catch{}
   // PT-assistent: concepts waiting for Youri's click (owner_v1/ledenweek.js, youri_coach_v1/assistent.cjs).
   try{if(typeof FMZOwnerLedenWeek==='object'){const a=await call('assistent_read');if(my!==token)return;if(a?.on&&a.waiting)d.tasks=[{kind:'week',key:null,text:'Assistent: '+FMZOwnerLedenWeek.T.waiting(a.waiting)},...d.tasks];}}catch{}
   // Verzetverzoeken van PT-klanten wachten op Youri (owner_v1/verzet.js).
   try{if(typeof FMZOwnerVerzet==='object'){const tk=FMZOwnerVerzet.task(await call('verzet_lijst'));if(my!==token)return;if(tk)d.tasks=[tk,...d.tasks];}}catch{}
   // Gemelde AI-antwoorden (owner_v1/ai_meldingen.js, youri_coach_v1/melden.cjs).
   try{if(typeof FMZOwnerAiMeldingen==='object'){const tk=FMZOwnerAiMeldingen.task(await call('owner_ai_meldingen'));if(my!==token)return;if(tk)d.tasks=[tk,...d.tasks];}}catch{}
   const who=new Set(d.attention.map(a=>a.member));
   head(page,'Dashboard',headline({tasks:d.tasks.length,attention:who.size}));
   const grid=el('div',null,'ow-grid',page);
   // Te doen
   const t=card(grid,T.cards.tasks,'ow-tasks');
   if(!d.tasks.length)el('p',T.noTasks,'ow-empty',t.s);
   else{const ul=el('ul',null,'ow-list',t.s);
    for(const x of d.tasks){const li=el('li',null,'ow-row',ul);li.dataset.kind=x.kind;const a=el('a',x.text,'ow-rowlink',li);a.href=x.kind==='week'?href('week'):x.kind==='verzet'?href('pt'):x.kind==='ai_waiting'||x.kind==='ai_melding'?href('inbox'):x.kind==='ai_limit'||x.kind==='db_full'?href('cijfers'):taskHref(x);
     if(x.kind==='ai_melding'||x.kind==='ai_waiting'||x.kind==='ai_limit'||x.kind==='db_full'||x.kind==='week'||x.kind==='verzet')continue;
     const b=el('button',T.later,'ow-quiet',li);b.type='button';b.setAttribute('aria-label',T.laterFor+x.text);
     b.addEventListener('click',async()=>{b.disabled=true;try{await call('coach_snooze',{key:x.key});li.remove();if(!ul.children.length){ul.remove();el('p',T.noTasks,'ow-empty',t.s);}}catch(e){b.disabled=false;b.textContent=errText(e);}});}}
   // Aandacht
   const a=card(grid,T.cards.attention,'ow-attn');
   if(!d.attention.length)el('p',T.noAttention,'ow-empty',a.s);
   else{const ul=el('ul',null,'ow-list',a.s);const by=new Map();
    for(const x of d.attention){if(!by.has(x.member))by.set(x.member,{name:x.name,items:[]});by.get(x.member).items.push(x);}
    for(const [member,g] of by){const li=el('li',null,'ow-row',ul),link=el('a',null,'ow-rowlink',li);link.href=href('pt',member);
     el('strong',g.name,null,link);const tags=el('span',null,'ow-tags',link);
     for(const i of g.items){const tag=el('span',i.text,'ow-tag',tags);if(i.reason==='health')tag.classList.add('ow-alert');}}}
   // Leden in cijfers
   const c=card(grid,T.cards.counts,'ow-counts');const n=d.counts;
   const big=el('p',null,'ow-big',c.s);el('strong',String(n.total),null,big);el('span',' '+T.members,null,big);
   if(n.total>0){const meter=el('div',null,'ow-meter',c.s);meter.setAttribute('aria-hidden','true');
    for(const [k] of T.tiers){const seg=el('span',null,'ow-seg ow-seg-'+k,meter);seg.style.flexGrow=String(n[k]);}}
   const legend=el('dl',null,'ow-legend',c.s);
   for(const [k,label] of T.tiers){const row=el('div',null,'ow-leg ow-leg-'+k,legend);el('dt',label,null,row);el('dd',String(n[k]),null,row);}
   const facts=el('dl',null,'ow-facts',c.s);
   for(const [k,label] of T.countRows){const row=el('div',null,null,facts);el('dt',label,null,row);el('dd',String(n[k]),null,row);}
   el('p',T.aiDef,'ow-sub ow-def',c.s);
   // Geld
   const g=card(grid,T.cards.money,'ow-money');const m=d.money;
   if(!m)el('p',T.moneyNone,'ow-empty',g.s);
   else{const big2=el('p',null,'ow-big',g.s);el('strong',euro(m.month),null,big2);el('span',' '+T.moneyIn.toLowerCase(),null,big2);
    const dl=el('dl',null,'ow-facts',g.s);
    const row=(label,value,warn)=>{const r=el('div',null,warn?'ow-warnrow':null,dl);el('dt',label,null,r);el('dd',value,null,r);};
    row(T.moneyPrev,euro(m.prev));row(T.open,euro(m.open));row(T.late,euro(m.late),m.late>0);
    const vat=el('p',m.vat?vatText(m.vat):T.vatNone,'ow-vat',g.s);if(m.vat){vat.classList.add('ow-due');}
    const go=el('a','Naar Geld','ow-more',g.s);go.href=href('geld');}
   // Vandaag
   const v=card(grid,T.cards.today,'ow-today');
   if(!d.today.rows?.length)el('p',d.today.text,'ow-empty',v.s);
   else{const ul=el('ul',null,'ow-todaylist',v.s);
    for(const x of d.today.rows){const li=el('li',null,null,ul),a=el('a',null,'ow-todayrow',li);a.href=href('agenda');a.style.setProperty('--ag-c',x.color);
     el('span',x.time+'–'+x.end,'ow-todaytime',a);el('span',T.with(x.type,x.name),null,a);if(x.location)el('span',x.location,'ow-sub',a);}}
  }

  async function pt(page,r,my,reuse){
   if(!reuse||!lists)lists=await Promise.all([call('coach_pt_list'),call('coach_members').catch(()=>({members:[]}))]);if(my!==token)return;
   const [l,mem]=lists;
   head(page,T.ptTitle,T.ptLead);
   // Verzetverzoeken van PT-klanten (owner_v1/verzet.js, coach_v1/verzet.cjs): first, they wait for Youri.
   if(typeof FMZOwnerVerzet==='object'&&!r.member){const v=FMZOwnerVerzet.create({doc,call,errText});child.push(v);await v.render(page);if(my!==token)return;}
   const wrap=el('div',null,'ow-split'+(r.member?' ow-has-detail':'')+(r.member&&WORK.includes(r.tab)?' ow-work':''),page);
   const left=el('div',null,'ow-split-list',wrap);
   // Add form
   const others=mem.members.filter(x=>x.plan!=='Personal Coaching');
   if(others.length){const f=el('form',null,'ow-add',left);const lab=el('label',null,null,f);el('span',T.ptAdd,null,lab);
    const s=el('select',null,null,lab);const o0=el('option',T.ptPick,null,s);o0.value='';for(const x of others){const o=el('option',x.name,null,s);o.value=x.member;}
    const b=el('button',T.ptStart,'ow-primary',f);b.type='submit';const msg=el('p',null,'ow-msg',f);msg.setAttribute('aria-live','polite');
    // Only the member's own yes makes a PT client: Youri sends an invitation, after a clear question.
    f.addEventListener('submit',e=>{e.preventDefault();if(!s.value)return;const who=others.find(x=>x.member===s.value)?.name||'Dit lid',actor=s.value;
     f.querySelector('.ow-sure')?.remove();const sure=el('div',null,'ow-sure',f);sure.setAttribute('role','alertdialog');el('p',T.ptSure(who),null,sure);
     const yes=el('button',T.ptYes,'ow-primary',sure);yes.type='button';const no=el('button',T.ptNo,null,sure);no.type='button';
     no.addEventListener('click',()=>sure.remove());yes.focus?.();
     yes.addEventListener('click',async()=>{yes.disabled=true;b.disabled=true;msg.textContent='';
      try{const res=await request('owner_pt_invite',{actor});if(!res||res.ok===false)throw Object.assign(Error('x'),{code:res?.code});
       sure.remove();msg.textContent=T.ptAdded(who);s.value='';b.disabled=false;}catch(err){sure.remove();msg.textContent=errText(err);b.disabled=false;}});});}
   if(!l.clients.length)el('p',T.ptNone,'ow-empty',left);
   else{const table=el('table',null,'ow-table',left),thead=el('thead',null,null,table),hr=el('tr',null,null,thead);
    for(const c of T.ptCols)el('th',c,null,hr).scope='col';
    const body=el('tbody',null,null,table);
    for(const c of l.clients){const tr=el('tr',null,c.member===r.member?'ow-sel':null,body);
     const td=el('td',null,null,tr);td.dataset.label=T.ptCols[0];const a=el('a',c.name,null,td);a.href=href('pt',c.member,r.tab&&c.member!==r.member?r.tab:null);
     if(c.member===r.member)a.setAttribute('aria-current','true');
     const st=el('td',null,null,tr);st.dataset.label=T.ptCols[1];const pill=el('span',T.status[c.status],'ow-pill ow-pill-'+c.status,st);
     if(c.status==='attention'&&c.attention.length)pill.title=c.attention.join(', ');
     const nx=c.next?FMZOwnerAgendaText(c.next):'—';
     [nx,dayText(c.last_training),weeksText(c.streak),String(c.month_trainings)].forEach((v,i)=>{el('td',v,null,tr).dataset.label=T.ptCols[i+2];});}}
   const right=el('div',null,'ow-split-detail',wrap);
   if(!r.member){el('p',T.pickClient,'ow-empty ow-hint',right);return;}
   await dossier(right,r,my);
  }

  async function dossier(box,r,my){
   const d=await call('coach_dossier',{member:r.member});if(my!==token)return;
   const back=el('a',T.allClients,'ow-backlink',box);back.href=href('pt');
   const h=el('h2',d.name,'ow-dname',box);h.tabIndex=-1;
   el('p',d.since?T.since+longDay(d.since):'','ow-sub',box);
   if(!d.active)el('p',T.ended,'ow-note',box);
   const tabs=el('div',null,'ow-tabs',box);tabs.setAttribute('role','list');
   for(const t of TABS){const a=el('a',t.label,'ow-tab',tabs);a.setAttribute('role','listitem');a.href=href('pt',r.member,t.id);if(t.id===r.tab)a.setAttribute('aria-current','page');}
   const panel=el('section',null,'ow-panel',box);panel.setAttribute('aria-label',TABS.find(t=>t.id===r.tab).label);
   if(flash){const f=el('p',flash,'ow-flash',panel);f.setAttribute('role','status');flash=null;}
   // PT stoppen, under every tab (same confirm and owner_revoke as Abonnementen; owner_v1/verzet.js).
   if(d.active&&typeof FMZOwnerVerzet==='object'&&FMZOwnerVerzet.ptStop)FMZOwnerVerzet.ptStop({doc,call,errText,host:box,member:r.member,name:d.name,done:said=>rerender(said)});
   const own=r.tab==='notities'||r.tab==='historie'||r.tab==='schema'||r.tab==='youri'||r.tab==='agenda';
   if(!own){
    if(!d.active)return;
    if(!d.consent){el('p',T.noConsent(d.name),'ow-consent',panel);return;}
    if(d.unavailable){el('p',T.unavailable,'ow-error',panel);return;}
   }
   const dl=()=>el('dl',null,'ow-facts',panel);
   const row=(list,label,value)=>{const x=el('div',null,null,list);el('dt',label,null,x);el('dd',value,null,x);};
   if(r.tab==='overzicht'){
    const o=d.overview;
    if(o.attention.length){const tags=el('p',null,'ow-tags',panel);for(const t of o.attention)el('span',t,'ow-tag'+(t==='blessure gemeld'?' ow-alert':''),tags);}
    const f=dl();row(f,T.streak,weeksText(o.streak.current)+' ('+T.best+weeksText(o.streak.best)+')');
    el('h3',T.weeks8,null,panel);
    const max=Math.max(1,...o.weeks.map(w=>w.trainings));const chart=el('ol',null,'ow-weeks',panel);
    for(const w of o.weeks){const li=el('li',null,null,chart);const b=el('span',null,'ow-bar',li);b.style.blockSize=Math.round(100*w.trainings/max)+'%';b.setAttribute('aria-hidden','true');
     el('span',String(w.trainings),'ow-n',li);el('span',dayText(w.week).replace(/ \d{4}$/,''),'ow-wk',li);
     li.setAttribute('aria-label',`week van ${dayText(w.week)}: ${w.trainings} trainingen`);}
    el('h3',T.lastNote,null,panel);
    el('p',o.last_note?o.last_note.text:T.noNotes,'ow-quote',panel);
   }else if(r.tab==='training'){
    const tr=d.training,f=dl();
    row(f,T.plan,tr.plan_version?T.planVersion(tr.plan_version):T.missing);
    row(f,T.review,T.reviews[tr.review]||T.missing);
    el('h3',T.workouts,null,panel);
    if(!tr.workouts.length)el('p',T.noWorkouts,'ow-empty',panel);
    else{const ul=el('ul',null,'ow-list ow-plain',panel);for(const w of [...tr.workouts].reverse().slice(0,12)){const li=el('li',null,'ow-row',ul);el('span',longDay(w.at),null,li);el('span',T.sets(w.sets),'ow-sub',li);}}
   }else if(r.tab==='voeding'){
    const n=d.nutrition;
    if(!n){el('p',T.missing,'ow-empty',panel);}
    else{const f=dl();
     row(f,T.plan,n.target?T.planText(n.target.kcal,n.target.protein):T.noPlan);
     row(f,T.today,n.today.total?T.todayText(n.today.eaten,n.today.total):T.missing);
     el('h3',T.closedDays,null,panel);
     if(!n.days.length)el('p',T.noDays,'ow-empty',panel);
     else{const table=el('table',null,'ow-table ow-compact',panel),hr=el('tr',null,null,el('thead',null,null,table));
      for(const c of T.dayCols)el('th',c,null,hr).scope='col';const body=el('tbody',null,null,table);
      n.days.forEach((x,i)=>{const tr=el('tr',null,null,body);
       [String(i+1),x.total?`${x.recorded} van ${x.total}`:'—',x.kcal!==null?x.kcal+' kcal':'—',x.protein!==null?x.protein+' g':'—']
        .forEach((v,j)=>{el('td',v,null,tr).dataset.label=T.dayCols[j];});});}}
   }else if(r.tab==='voortgang'){
    const p=d.progress,f=dl();
    const hv=el('div',null,p.health?'ow-warnrow':null,f);el('dt',T.health,null,hv);el('dd',p.health?T.healthYes:T.healthNo,null,hv);
    row(f,T.recovery,recoveryText(p.recovery?.reported)||T.missing);
    el('h3',T.sleep,null,panel);
    if(!p.sleep.length)el('p',T.noSleep,'ow-empty',panel);
    else{el('p',T.sleepAvg(hoursText(average(p.sleep,'minutes'))),'ow-sub',panel);
     lineChart(panel,p.sleep.map(s=>({day:s.day,v:s.minutes})),{label:T.sleep,fmt:hoursText,max:Math.max(600,...p.sleep.map(s=>s.minutes))});}
    el('h3',T.scores,null,panel);
    if(!p.scores.length)el('p',T.noScores,'ow-empty',panel);
    else lineChart(panel,p.scores.map(s=>({day:s.day,v:s.score})),{label:T.scores,fmt:v=>String(Math.round(v*10)/10).replace('.',','),min:0,max:10});
    el('h3',T.weight,null,panel);el('p',T.weightLater,'ow-empty',panel);
    el('h3',T.achievements,null,panel);
    if(!p.achievements.length)el('p',T.noAch,'ow-empty',panel);
    else{const ul=el('ul',null,'ow-list ow-plain',panel);for(const a of p.achievements){const li=el('li',null,'ow-row',ul);el('span',a.title||a.id,null,li);el('span',dayText(a.at),'ow-sub',li);}}
   }else if(r.tab==='youri'&&typeof FMZOwnerAppSchema==='object'){
    if(!d.active)return;
    FMZOwnerAppSchema.mount(panel,{call,member:r.member,name:d.name,errText});
   }else if(WORK.includes(r.tab)){
    if(!d.active)return;
    if(typeof FMZOwnerWork!=='object'){el('p',T.failed,'ow-error',panel);return;}
    work=FMZOwnerWork.create({doc,call,errText,longDay,member:r.member,name:d.name,rerender,go});child.push(work);
    await work[r.tab](panel);
   }else if(r.tab==='agenda'){const a=agenda();if(!a){el('p',T.failed,'ow-error',panel);return;}await a.dossier(panel,{...d,member:r.member});
   }else if(r.tab==='notities')notes(panel,d,r);
   else{
    if(!d.events.length)el('p',T.noHistory,'ow-empty',panel);
    else{const ol=el('ol',null,'ow-list ow-plain ow-history',panel);for(const e of [...d.events].reverse()){const li=el('li',null,'ow-row',ol);el('span',eventText(e.kind)+(e.text?': '+e.text:''),null,li);el('span',longDay(e.at),'ow-sub',li);}}
   }
  }
  function notes(panel,d,r){
   const f=el('form',null,'ow-noteform',panel);const lab=el('label',null,null,f);el('span',T.noteLabel,null,lab);
   const ta=el('textarea',null,null,lab);ta.maxLength=4000;ta.rows=4;
   const b=el('button',T.noteSave,'ow-primary',f);b.type='submit';const msg=el('p',null,'ow-msg',f);msg.setAttribute('aria-live','polite');
   f.addEventListener('submit',async e=>{e.preventDefault();if(!ta.value.trim())return;if(ta.value.length>4000){msg.textContent=T.noteTooLong;return;}
    b.disabled=true;try{await call('coach_note_add',{member:r.member,text:ta.value});msg.textContent=T.noteSaved;rerender();}catch(err){msg.textContent=errText(err);b.disabled=false;}});
   if(!d.notes.length){el('p',T.noNotes,'ow-empty',panel);return;}
   const ul=el('ul',null,'ow-notes',panel);
   for(const n of d.notes){const li=el('li',null,'ow-notecard',ul);
    const meta=el('p',longDay(n.at)+(n.edited_at?' · '+T.edited:''),'ow-sub',li);meta.dataset.meta='';
    const text=el('p',n.text,'ow-notetext',li);
    const acts=el('div',null,'ow-acts',li);
    const eb=el('button',T.edit,'ow-quiet',acts);eb.type='button';const db=el('button',T.del,'ow-quiet ow-danger',acts);db.type='button';
    eb.setAttribute('aria-label',T.edit+': '+longDay(n.at));db.setAttribute('aria-label',T.del+': '+longDay(n.at));
    eb.addEventListener('click',()=>{const ef=el('form',null,'ow-noteform');const l2=el('label',null,null,ef);el('span',T.edit,'ow-sr',l2);
     const t2=el('textarea',null,null,l2);t2.value=n.text;t2.maxLength=4000;t2.rows=4;
     const sb=el('button',T.save,'ow-primary',ef);sb.type='submit';const cb=el('button',T.cancel,'ow-quiet',ef);cb.type='button';
     text.replaceWith(ef);acts.hidden=true;t2.focus();
     cb.addEventListener('click',()=>{ef.replaceWith(text);acts.hidden=false;eb.focus();});
     ef.addEventListener('submit',async e=>{e.preventDefault();if(!t2.value.trim())return;sb.disabled=true;try{await call('coach_note_edit',{member:r.member,id:n.id,text:t2.value});rerender();}catch(err){sb.disabled=false;}});});
    let armed=false;
    db.addEventListener('click',async()=>{if(!armed){armed=true;db.textContent=T.sure;db.setAttribute('aria-label',T.sure+' '+T.del+': '+longDay(n.at));return;}db.disabled=true;try{await call('coach_note_delete',{member:r.member,id:n.id});rerender();}catch{db.disabled=false;}});
    db.addEventListener('blur',()=>{if(armed&&!db.disabled){armed=false;db.textContent=T.del;db.setAttribute('aria-label',T.del+': '+longDay(n.at));}});}
  }

  async function leden(page,my){
   const d=await call('coach_members');if(my!==token)return;
   head(page,T.ledenTitle,T.ledenLead);
   const tools=el('div',null,'ow-tools',page);
   const chips=el('div',null,'ow-chips',tools);chips.setAttribute('role','group');chips.setAttribute('aria-label','Pakket');
   const plans=[T.all,'Free','Pro','Youri AI','Personal Coaching'];let plan=T.all,q='';
   const chipEls=plans.map(p=>{const n=p===T.all?d.members.length:d.members.filter(m=>m.plan===p).length;
    const b=el('button',`${p} (${n})`,'ow-chip',chips);b.type='button';b.setAttribute('aria-pressed',String(p===plan));
    b.addEventListener('click',()=>{plan=p;chipEls.forEach((c,i)=>c.setAttribute('aria-pressed',String(plans[i]===plan)));fill();});return b;});
   const sl=el('label',null,'ow-search',tools);el('span',T.search,null,sl);const input=el('input',null,null,sl);input.type='search';input.autocomplete='off';
   input.addEventListener('input',()=>{q=input.value.trim().toLowerCase();fill();});
   const table=el('table',null,'ow-table ow-wide',page),hr=el('tr',null,null,el('thead',null,null,table));
   for(const c of T.ledenCols)el('th',c,null,hr).scope='col';
   const body=el('tbody',null,null,table);const empty=el('p',T.noLeden,'ow-empty',page);
   function fill(){body.replaceChildren();
    const rows=d.members.filter(m=>(plan===T.all||m.plan===plan)&&(!q||m.name.toLowerCase().includes(q)));
    empty.hidden=rows.length>0;table.hidden=!rows.length;
    for(const m of rows){const tr=el('tr',null,null,body);
     const td=el('td',null,null,tr);td.dataset.label=T.ledenCols[0];
     if(m.plan==='Personal Coaching'){const a=el('a',m.name,null,td);a.href=href('pt',m.member);}else td.textContent=m.name;
     const pc=el('td',null,null,tr);pc.dataset.label=T.ledenCols[1];el('span',m.plan,'ow-plan ow-plan-'+({Free:'free',Pro:'pro','Youri AI':'ai'}[m.plan]||'pt'),pc);
     [dayText(m.since),dayText(m.trial_end),dayText(m.cancel_at),dayText(m.last_active),weeksText(m.streak),String(m.achievements),String(m.rewards)]
      .forEach((v,i)=>{el('td',v,null,tr).dataset.label=T.ledenCols[i+2];});}}
   fill();
   // Privacyverzoek (AVG, R7 wissen): download or delete one member's account (owner_v1/privacy.js).
   if(typeof FMZOwnerPrivacy==='object'){const p=FMZOwnerPrivacy.create({doc,call,members:d.members.map(m=>({member:m.member,name:m.name,plan:m.plan})),
    onDeleted:id=>{d.members=d.members.filter(m=>m.member!==id);fill();}});child.push(p);await p.render(page);}
  }

  win.addEventListener('hashchange',sync);
  sync();
  return {open(page='dashboard'){win.location.hash=href(page);},refresh(){if(current)rerender();},
   destroy(){alive=false;token++;drop();win.removeEventListener('hashchange',sync);shell.remove();entry.remove();doc.body.classList.remove('ow-open');}};
 }
 return Object.freeze({create,ask,READS,modeText,route,taskHref,euro,dayText,weeksText,eventText,nextText:FMZOwnerAgendaText,headline,hoursText,average,recoveryText,MENU,TABS,T});
});
