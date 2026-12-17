'use strict';
// owner_v1 fase 9C: Agenda — week, day and list view, appointment form and detail,
// plus the dossier's Agenda tab. Rendered by owner_v1/ui.js; the server (coach_v1 agenda_*)
// checks everything again. All text through textContent.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZOwnerAgenda=api;})(globalThis,()=>{
 const T={
  title:'Agenda',lead:'Je afspraken met klanten. Je klant ziet de afspraak en de notitie voor de klant in de app, je privé-notitie nooit.',
  views:[['week','Week'],['dag','Dag'],['lijst','Lijst']],prev:'Vorige periode',next:'Volgende periode',today:'Vandaag',add:'Nieuwe afspraak',
  empty:'Geen afspraken in deze periode. Plan er een met Nieuwe afspraak.',noDay:'Geen afspraken.',
  newTitle:'Nieuwe afspraak',editTitle:'Afspraak wijzigen',member:'Klant',pick:'Kies een klant',pt:'PT-klanten',app:'App-leden',type:'Soort afspraak',date:'Datum',time:'Begintijd',
  duration:'Duur',location:'Locatie',repeat:'Herhalen',reminder:'Herinnering voor je klant',note:'Notitie voor je klant',noteHint:'Je klant ziet dit in de app.',
  private:'Privé-notitie',privateHint:'Alleen voor jou. Je klant ziet dit nooit.',save:'Afspraak opslaan',saveEdit:'Wijziging opslaan',close:'Sluiten',
  repeats:[['','Niet herhalen'],['weekly','Elke week (12 keer)'],['biweekly','Elke 2 weken (12 keer)'],['monthly','Elke maand (12 keer)']],
  reminders:[[1440,'1 dag van tevoren'],[60,'1 uur van tevoren'],[0,'Geen herinnering']],
  minutes:m=>m<60?m+' min':m%60?`${Math.floor(m/60)} uur ${m%60} min`:`${m/60} uur`,
  overlap:list=>'Let op: overlapt met '+list.join(' en ')+'. Je kunt toch opslaan.',
  created:(n,o)=>(n>1?`${n} afspraken gepland.`:'Afspraak gepland.')+(o?` Let op: overlapt met ${o===1?'1 andere afspraak':o+' andere afspraken'}.`:'')+' Je klant krijgt een melding.',
  saved:'Wijziging opgeslagen.',cancelled:n=>n>1?`${n} afspraken geannuleerd. Je klant krijgt één melding.`:'Afspraak geannuleerd. Je klant krijgt een melding.',
  when:'Wanneer',where:'Locatie',series:'Herhaalt',seriesYes:'Ja, deel van een reeks',edit:'Wijzigen',cancel:'Afspraak annuleren',
  cancelThis:'Alleen deze annuleren',cancelFollow:'Deze en volgende annuleren',cancelAsk:'Annuleren? Je klant krijgt een melding.',keep:'Niet annuleren',
  attendance:'Aanwezigheid',cancelledShort:'Geannuleerd',isCancelled:'Deze afspraak is geannuleerd.',dossier:'Dossier openen',
  att:{attended:'Aanwezig',no_show:'Niet gekomen',excused:'Afgemeld'},attNone:'Nog niet ingevuld',
  conflict:'Deze afspraak is intussen gewijzigd. Sluit dit venster en open de afspraak opnieuw.',
  upcoming:'Komende afspraken',noUpcoming:'Nog geen afspraken gepland.',past:'Eerder deze maand',month:'Deze maand',
  monthRows:m=>[['Aanwezig',m.attended],['Niet gekomen',m.no_show],['Afgemeld',m.excused],['Geannuleerd',m.cancelled]],
  newFor:n=>'Nieuwe afspraak met '+n,with:(t,n)=>`${t} met ${n}`,
  dayViews:[['dag','Dag'],['week','Week']],free:(a,b)=>`Vrij ${a}–${b}`,planHere:'Plan hier',allFree:'Geen afspraken. De hele dag is vrij.',
  nowLine:t=>'Nu '+t,count:n=>n===0?'geen afspraken':n===1?'1 afspraak':n+' afspraken',
  todo:'Aanwezigheid invullen',todoNone:'Alles is ingevuld.',week:'Deze week',weekRows:(n,h,c)=>[['Afspraken',String(n)],['Uren',h],['Geannuleerd',String(c)]],
  youri:'Youri AI plant voor je',sayLabel:'Zeg of typ je afspraak',sayHint:'Bijvoorbeeld: “Morgen om 10 uur personal training met Anna” of “Dinsdag half 7 intake met Bas, elke week”.',
  plan:'Plannen',mic:'Inspreken',micStop:'Stop met luisteren',listening:'Youri AI luistert…',heard:'Gehoord: ',
  noSpeech:'Spraak werkt niet in deze browser. Typ het, of gebruik de microfoon op het toetsenbord van je telefoon.',
  keyboardTip:'Inspreken kan met de microfoon op het toetsenbord van je telefoon.',micDenied:'De browser mag de microfoon niet gebruiken. Sta de microfoon toe, of typ je afspraak.',
  speechPrivacy:'Je spraak wordt door je browser omgezet in tekst (Chrome via Google, iPhone via Apple). Youri AI zelf stuurt niets weg.',
  proposal:'Youri AI: zo zet ik hem erin',who:'Met wie?',whoPick:'Kies de klant',whenAsk:'Hoe laat?',confirm:'Inplannen',adjust:'Aanpassen',discard:'Weg',
  notUnderstood:'Youri AI begreep niet wat je wilt plannen. Noem een dag, een tijd en de klant.',
  planned:(s,n)=>'Ingepland: '+s+(n>1?` (${n} keer)`:'')+'. Je klant krijgt een melding.',repeatText:{'':'Niet herhalen',weekly:'Elke week (12 keer)',biweekly:'Elke 2 weken (12 keer)',monthly:'Elke maand (12 keer)'}};
 const DAYS=['zondag','maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag'],SD=['zo','ma','di','wo','do','vr','za'];
 const MONTHS=['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
 const SM=['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
 const DAY=86400000,HOUR_PX=72;

 // Pure helpers (tested in node). Calendar days as 'YYYY-MM-DD', computed in UTC so DST never shifts them.
 const ms=d=>Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10));
 const iso=t=>new Date(t).toISOString().slice(0,10);
 const addDays=(d,n)=>iso(ms(d)+n*DAY);
 const weekday=d=>new Date(ms(d)).getUTCDay();
 const weekStart=d=>addDays(d,-((weekday(d)+6)%7));
 const dayLong=d=>`${DAYS[weekday(d)]} ${+d.slice(8,10)} ${MONTHS[+d.slice(5,7)-1]}`;
 const dayShort=d=>`${SD[weekday(d)]} ${+d.slice(8,10)} ${SM[+d.slice(5,7)-1]}`;
 const full=d=>`${+d.slice(8,10)} ${MONTHS[+d.slice(5,7)-1]} ${d.slice(0,4)}`;
 function rangeText(a,b){
  if(a===b)return dayLong(a)+' '+a.slice(0,4);
  if(a.slice(0,7)===b.slice(0,7))return `${+a.slice(8,10)} – ${full(b)}`;
  if(a.slice(0,4)===b.slice(0,4))return `${+a.slice(8,10)} ${MONTHS[+a.slice(5,7)-1]} – ${full(b)}`;
  return `${full(a)} – ${full(b)}`;
 }
 const mins=t=>+t.slice(0,2)*60+ +t.slice(3,5);
 const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 const endOf=r=>mins(r.time)+r.duration;
 // Side-by-side lanes for overlapping appointments of one day: Map id -> {lane, of}.
 function lanes(rows){
  const out=new Map(),list=[...rows].sort((a,b)=>mins(a.time)-mins(b.time)||b.duration-a.duration);
  let cluster=[],end=-1;
  const close=()=>{const of=Math.max(0,...cluster.map(x=>out.get(x.id).lane))+1;for(const x of cluster)out.get(x.id).of=of;cluster=[];};
  for(const r of list){
   if(cluster.length&&mins(r.time)>=end)close();
   const busy=new Set(cluster.filter(x=>endOf(x)>mins(r.time)).map(x=>out.get(x.id).lane));
   let lane=0;while(busy.has(lane))lane++;
   out.set(r.id,{lane,of:1});cluster.push(r);end=Math.max(end,endOf(r));
  }
  if(cluster.length)close();
  return out;
 }
 function hours(rows){
  let lo=7*60,hi=21*60;
  for(const r of rows){lo=Math.min(lo,Math.floor(mins(r.time)/60)*60);hi=Math.max(hi,Math.min(24*60,Math.ceil(endOf(r)/60)*60));}
  return {lo,hi};
 }
 // Free time inside the working window (default 07:00-21:00) between planned appointments, at least 30 minutes.
 function gaps(rows,{lo='07:00',hi='21:00',from=null,min=30}={}){
  let start=Math.max(mins(lo),from?mins(from):0);const end=mins(hi),out=[];
  for(const r of [...rows].filter(x=>x.status==='planned').sort((a,b)=>mins(a.time)-mins(b.time))){
   const a=mins(r.time),b=endOf(r);if(a-start>=min&&a<=end)out.push([clock(start),clock(Math.min(a,end))]);start=Math.max(start,b);}
  if(end-start>=min)out.push([clock(start),clock(end)]);
  return out;
 }
 // Planned appointments on the same day that overlap the given slot (skip = the one being edited).
 const clash=(a,rows,skip)=>rows.filter(r=>r.id!==skip&&r.status==='planned'&&r.date===a.date&&mins(r.time)<mins(a.time)+a.duration&&mins(a.time)<endOf(r));

 // Browser controller. state ({view, anchor}) is kept by ui.js between renders.
 function create({doc,call,errText,href,head,state,rerender}){
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  const win=doc.defaultView;
  let meta=null,people=null,alive=true,dialog=null,flash=null,inDossier=false;
  const narrow=()=>!!win?.matchMedia?.('(max-width:767px)').matches;
  // The people list needs the member overview (slow-ish): load it only when a form needs it.
  async function ensure(withPeople){
   if(!meta)meta=await call('agenda_types');
   if(withPeople&&!people)people=(await call('agenda_people')).people;
  }
  const nameOf=m=>people?.find(p=>p.member===m)?.name||'';
  const typeColor=t=>meta?.types.find(x=>x.name===t)?.color||'#30566A';
  const range=()=>{const s=weekStart(state.anchor);return [s,addDays(s,6)];};
  const started=r=>r.date<meta.today||(r.date===meta.today&&r.time<=meta.time);

  // ---- page: Youri AI bar, week strip, day timeline (or week grid), side panel ----
  async function page(host){
   await ensure(false);if(!alive)return;
   if(!state.anchor)state.anchor=meta.today;
   if(state.view!=='week')state.view='dag';
   head(host,T.title,T.lead);
   youri(host);
   const msg=el('p',null,'ow-flash ag-flash',host);msg.setAttribute('role','status');msg.hidden=true;
   const tools=el('div',null,'ag-tools',host);
   const nav=el('div',null,'ag-nav',tools);
   const prev=el('button',null,'ow-quiet ag-step',nav);prev.type='button';prev.setAttribute('aria-label',T.prev);prev.textContent='‹';
   const strip=el('div',null,'ag-strip',nav);strip.setAttribute('role','group');strip.setAttribute('aria-label','Dagen van deze week');
   const next=el('button',null,'ow-quiet ag-step',nav);next.type='button';next.setAttribute('aria-label',T.next);next.textContent='›';
   const side=el('div',null,'ag-toolside',tools);
   const now=el('button',T.today,'ow-chip',side);now.type='button';
   const views=el('div',null,'ow-chips ag-views',side);views.setAttribute('role','group');views.setAttribute('aria-label','Weergave');
   const vb=T.dayViews.map(([id,text])=>{const b=el('button',text,'ow-chip',views);b.type='button';
    b.addEventListener('click',()=>{state.view=id;void draw();});return b;});
   const add=el('button',T.add,'ow-primary ag-add',side);add.type='button';
   add.addEventListener('click',()=>form({date:state.anchor<meta.today?meta.today:state.anchor}));
   const layout=el('div',null,'ag-layout',host),board=el('div',null,'ag-board',layout),aside=el('aside',null,'ag-aside',layout);
   aside.setAttribute('aria-label','Overzicht');
   const step=n=>{state.anchor=addDays(state.anchor,state.view==='dag'?n:7*n);void draw();};
   prev.addEventListener('click',()=>step(-1));next.addEventListener('click',()=>step(1));
   now.addEventListener('click',()=>{state.anchor=meta.today;void draw();});
   let token=0;
   async function draw(){
    const my=++token,[a,b]=range();
    vb.forEach((x,i)=>x.setAttribute('aria-pressed',String(T.dayViews[i][0]===state.view)));
    prev.setAttribute('aria-label',state.view==='dag'?'Vorige dag':'Vorige week');next.setAttribute('aria-label',state.view==='dag'?'Volgende dag':'Volgende week');
    msg.hidden=!flash;msg.textContent=flash||'';flash=null;
    let rows,open;
    try{[rows,open]=await Promise.all([call('agenda_list',{from:a,to:b}).then(r=>r.rows),call('agenda_list',{from:addDays(meta.today,-14),to:meta.today}).then(r=>r.rows)]);}
    catch(e){if(my!==token)return;board.replaceChildren();el('p',errText(e),'ow-error',board).setAttribute('role','alert');return;}
    if(my!==token||!alive)return;
    // Week strip: day buttons with a dot per planned appointment.
    strip.replaceChildren();
    for(let i=0;i<7;i++){const d=addDays(a,i),n=rows.filter(r=>r.date===d&&r.status==='planned').length;
     const sb=el('button',null,'ag-sday'+(d===meta.today?' ag-now':''),strip);sb.type='button';
     if(state.view==='dag'&&d===state.anchor)sb.setAttribute('aria-current','date');
     el('span',SD[weekday(d)],'ag-wd',sb);el('span',String(+d.slice(8,10)),'ag-dn',sb);
     const dots=el('span',null,'ag-dots',sb);dots.setAttribute('aria-hidden','true');for(let k=0;k<Math.min(n,4);k++)el('i',null,null,dots);if(n>4)el('b','+'+(n-4),null,dots);
     sb.setAttribute('aria-label',`${dayLong(d)}${d===meta.today?', vandaag':''}: ${T.count(n)}`);
     sb.addEventListener('click',()=>{state.anchor=d;state.view='dag';void draw();});}
    board.replaceChildren();layout.classList.toggle('ag-wide',state.view==='week');
    if(state.view==='dag')day(board,rows.filter(r=>r.date===state.anchor),state.anchor);
    else if(narrow())list(board,rows,a,b,true);
    else{el('h2',rangeText(a,b),'ag-range',board);grid(board,rows,Array.from({length:7},(_,i)=>addDays(a,i)));}
    sidePanel(aside,rows,open.filter(r=>r.status==='planned'&&!r.attendance&&started(r)&&endOf(r)+0<=(r.date<meta.today?1e9:mins(meta.time))));
   }
   pageDraw=draw;
   // Fase 10: an appointment proposal from the Youri AI-inbox opens the form already filled in (taken once, also if drawing fails).
   const pf=state.prefill;state.prefill=null;
   await draw();
   if(pf&&alive)void form(pf);
  }
  // Day timeline: cards in time order, free time in between (click to plan there), a 'now' marker today.
  function day(board,rows,d){
   const h=el('div',null,'ag-dayhead2',board);el('h2',dayLong(d)+(d===meta.today?' · vandaag':''),null,h);
   const planned=rows.filter(r=>r.status==='planned');
   el('p',T.count(planned.length)+(planned.length?', '+T.minutes(planned.reduce((s,r)=>s+r.duration,0)):''),'ow-sub',h);
   const list=el('ol',null,'ag-day',board);
   const items=rows.map(r=>({at:mins(r.time),kind:'appt',r}));
   const free=gaps(rows,{from:d===meta.today?clock(Math.ceil(mins(meta.time)/15)*15):null});
   if(d<meta.today)free.length=0;
   for(const [x,y] of free)items.push({at:mins(x),kind:'free',x,y});
   if(d===meta.today)items.push({at:mins(meta.time),kind:'now'});
   items.sort((p,q)=>p.at-q.at||(p.kind==='now'?-1:q.kind==='now'?1:0));
   if(!rows.length&&!free.length)el('p',T.allFree,'ow-empty',board);
   for(const it of items){
    const li=el('li',null,'ag-item ag-i-'+it.kind,list);
    if(it.kind==='now'){li.setAttribute('aria-label',T.nowLine(meta.time));el('span',meta.time,null,li);continue;}
    if(it.kind==='free'){const b=el('button',null,'ag-free',li);b.type='button';el('span',T.free(it.x,it.y),null,b);el('span',T.planHere,'ag-freeplan',b);
     b.addEventListener('click',()=>form({date:d,time:it.x}));continue;}
    card(li,it.r);
   }
  }
  function card(li,r){
   const c=el('div',null,'ag-card'+(r.status==='cancelled'?' ag-cancelled':''),li);c.style.setProperty('--ag-c',r.color||typeColor(r.type));
   const tm=el('div',null,'ag-cardtime',c);el('strong',r.time,null,tm);el('span',r.end,null,tm);
   const body=el('button',null,'ag-cardbody',c);body.type='button';
   el('span',r.name,'ag-who',body);el('span',[r.type,T.minutes(r.duration),r.location].filter(Boolean).join(' · '),'ag-type',body);
   if(r.note)el('span',r.note,'ag-note',body);
   const st=r.status==='cancelled'?T.cancelledShort:r.attendance?T.att[r.attendance]:'';
   if(st)el('span',st,'ag-state'+(r.attendance==='no_show'||r.status==='cancelled'?' ag-bad':''),body);
   body.setAttribute('aria-label',`${r.time} tot ${r.end}: ${T.with(r.type,r.name)}${r.location?', '+r.location:''}${st?'. '+st:''}. Openen`);
   body.addEventListener('click',()=>detail(r));
   if(r.status==='planned'&&!r.attendance&&started(r))attButtons(c,r);
  }
  function attButtons(parent,r){
   const g=el('div',null,'ag-quickatt',parent);g.setAttribute('role','group');g.setAttribute('aria-label',T.attendance+': '+T.with(r.type,r.name)+' '+r.time);
   for(const k of Object.keys(T.att)){const b=el('button',T.att[k],'ow-chip ag-att-'+k,g);b.type='button';
    b.addEventListener('click',async()=>{g.querySelectorAll('button').forEach(x=>{x.disabled=true;});
     try{await call('agenda_attendance',{id:r.id,revision:r.revision,attendance:k});done(T.att[k]+': '+T.with(r.type,r.name)+'.');}
     catch(e){g.querySelectorAll('button').forEach(x=>{x.disabled=false;});flash=e?.code==='store_conflict'?T.conflict:errText(e);if(pageDraw)void pageDraw();}});}
  }
  function sidePanel(aside,rows,open){
   aside.replaceChildren();
   const t=el('section',null,'ag-panel',aside);el('h2',T.todo,null,t);
   if(!open.length)el('p',T.todoNone,'ow-sub',t);
   else{const ul=el('ul',null,'ag-todo',t);for(const r of open.slice(0,8)){const li=el('li',null,null,ul);li.style.setProperty('--ag-c',r.color||typeColor(r.type));
    el('strong',`${dayShort(r.date)}, ${r.time}`,null,li);el('span',T.with(r.type,r.name),null,li);attButtons(li,r);}}
   const w=el('section',null,'ag-panel',aside);el('h2',T.week,null,w);
   const pl=rows.filter(r=>r.status==='planned'),mn=pl.reduce((s,r)=>s+r.duration,0);
   const dl=el('dl',null,'ow-facts',w);for(const [k,v] of T.weekRows(pl.length,T.minutes(mn||0).replace('0 min','0 uur'),rows.length-pl.length)){const x=el('div',null,null,dl);el('dt',k,null,x);el('dd',v,null,x);}
  }

  // ---- Youri AI: speak or type, see the proposal, confirm ----
  function youri(host){
   const box=el('section',null,'ag-youri',host);box.setAttribute('aria-label',T.youri);
   const top=el('div',null,'ag-ytop',box);el('h2',T.youri,null,top);
   const f=el('form',null,'ag-say',box);
   const SR=win?.SpeechRecognition||win?.webkitSpeechRecognition;
   const mic=el('button',null,'ag-mic',f);mic.type='button';mic.setAttribute('aria-label',T.mic);mic.setAttribute('aria-pressed','false');
   const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
   const path=doc.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d','M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3M8 21h8');svg.append(path);mic.append(svg);
   if(!SR)mic.hidden=true;
   const lab=el('label',null,'ag-sayfield',f);el('span',T.sayLabel,null,lab);const input=el('input',null,null,lab);input.type='text';input.autocomplete='off';input.maxLength=300;
   const go=el('button',T.plan,'ow-primary',f);go.type='submit';
   const status=el('p',SR?T.sayHint:T.sayHint+' '+T.keyboardTip,'ag-sayhint',box);status.setAttribute('aria-live','polite');
   if(SR)el('p',T.speechPrivacy,'ag-privacy',box);
   const out=el('div',null,'ag-proposal-host',box);
   let rec=null;
   mic.addEventListener('click',()=>{
    if(rec){rec.stop();return;}
    try{rec=new SR();}catch{status.textContent=T.noSpeech;mic.hidden=true;return;}
    rec.lang='nl-NL';rec.interimResults=true;rec.maxAlternatives=1;rec.continuous=false;
    let text='',failed=false;
    box.classList.add('ag-listening');mic.setAttribute('aria-pressed','true');mic.setAttribute('aria-label',T.micStop);status.textContent=T.listening;
    rec.onresult=e=>{text=[...e.results].map(x=>x[0].transcript).join(' ');input.value=text;status.textContent=T.heard+text;};
    rec.onerror=e=>{failed=true;status.textContent=e.error==='not-allowed'?T.micDenied:e.error==='no-speech'||e.error==='aborted'?T.sayHint:T.noSpeech;};
    rec.onend=()=>{rec=null;box.classList.remove('ag-listening');mic.setAttribute('aria-pressed','false');mic.setAttribute('aria-label',T.mic);
     if(!failed&&text.trim())void propose(text);};
    try{rec.start();}catch{rec=null;box.classList.remove('ag-listening');status.textContent=T.noSpeech;}
   });
   f.addEventListener('submit',e=>{e.preventDefault();if(input.value.trim())void propose(input.value);});
   async function propose(text){
    out.replaceChildren();go.disabled=true;
    try{await ensure(true);}catch(e){status.textContent=errText(e);go.disabled=false;return;}
    go.disabled=false;
    const res=FMZAgendaSay.parse(text,{today:meta.today,now:meta.time,people,types:meta.types});
    if(!res){status.textContent=T.notUnderstood;return;}
    const dr=res.draft;
    const c=el('div',null,'ag-proposal',out);c.style.setProperty('--ag-c',typeColor(dr.type));
    el('h3',T.proposal,null,c);
    const big=el('p',null,'ag-pbig',c);const timeEl=el('strong',null,null,big);const whatEl=el('span',null,null,big);
    const dl=el('dl',null,'ow-facts',c);const row=(k)=>{const x=el('div',null,null,dl);el('dt',k,null,x);return el('dd',null,null,x);};
    const whenDd=row(T.when),whereDd=row(T.where),repDd=row(T.repeat),remDd=row(T.reminder);
    let noteDd=null;if(dr.note)noteDd=row(T.note);
    const ask=el('div',null,'ag-ask',c);
    let whoSel=null,timeIn=null;
    if(!dr.member){const l=el('label',null,'ag-field',ask);el('span',T.who,null,l);whoSel=el('select',null,null,l);el('option',T.whoPick,null,whoSel).value='';
     const first=res.choices.length?res.choices:[];for(const p of first){el('option',p.name,null,whoSel).value=p.member;}
     if(first.length){const og=el('optgroup',null,null,whoSel);og.label='Alle klanten';for(const p of people.filter(x=>!first.some(y=>y.member===x.member))){el('option',p.name,null,og).value=p.member;}}
     else for(const p of people){el('option',p.name,null,whoSel).value=p.member;}
     whoSel.addEventListener('change',()=>{dr.member=whoSel.value||null;paint();});}
    if(!dr.time){const l=el('label',null,'ag-field',ask);el('span',T.whenAsk,null,l);timeIn=el('input',null,null,l);timeIn.type='time';timeIn.step=300;
     timeIn.addEventListener('change',()=>{dr.time=/^\d{2}:\d{2}$/.test(timeIn.value)?timeIn.value:null;paint();});}
    if(!ask.children.length)ask.remove();
    const warn=el('p',null,'ag-warn',c);warn.setAttribute('role','status');warn.hidden=true;
    const acts=el('div',null,'ag-acts',c);
    const ok=el('button',T.confirm,'ow-primary',acts);ok.type='button';
    const adj=el('button',T.adjust,'ow-ghost',acts);adj.type='button';
    const no=el('button',T.discard,'ow-quiet',acts);no.type='button';
    const m2=el('p',null,'ow-msg',c);m2.setAttribute('aria-live','polite');
    let ct=0;
    async function paint(){
     const who=people.find(p=>p.member===dr.member)?.name;
     timeEl.textContent=dr.time?dr.time+'–'+FMZAgendaSay.endTime(dr.time,dr.duration):'Tijd?';
     whatEl.textContent=T.with(dr.type,who||'…');
     whenDd.textContent=`${dayLong(dr.date)} ${dr.date.slice(0,4)}, ${T.minutes(dr.duration)}`;whereDd.textContent=dr.location||'—';
     repDd.textContent=T.repeatText[dr.repeat];remDd.textContent=T.reminders.find(x=>x[0]===dr.reminder)?.[1]||'';if(noteDd)noteDd.textContent=dr.note;
     ok.disabled=!dr.member||!dr.time;
     const my=++ct;warn.hidden=true;
     if(dr.time){try{const rows=(await call('agenda_list',{from:dr.date,to:dr.date})).rows;if(my!==ct)return;
      const hit=clash({date:dr.date,time:dr.time,duration:dr.duration},rows,null);warn.hidden=!hit.length;warn.textContent=hit.length?T.overlap(hit.map(r=>`${r.time} ${T.with(r.type,r.name)}`)):'';}catch{}}
    }
    void paint();
    ok.addEventListener('click',async()=>{ok.disabled=true;m2.textContent='';
     try{const r=await call('agenda_create',{...dr,private_note:''});const said=FMZAgendaSay.summary(dr,{people});
      out.replaceChildren();input.value='';status.textContent=T.sayHint;state.anchor=dr.date;state.view='dag';
      done(T.planned(said,r.created)+(r.overlaps?' Let op: overlapt met een andere afspraak.':''));}
     catch(e){ok.disabled=false;m2.textContent=errText(e);}});
    adj.addEventListener('click',()=>{out.replaceChildren();void form({...dr,private_note:''});});
    no.addEventListener('click',()=>{out.replaceChildren();input.focus();});
    (whoSel||timeIn||ok).focus();
   }
  }
  let pageDraw=null;
  const done=said=>{flash=said;if(pageDraw)void pageDraw();else rerender(said);};

  function block(r,parent,cls){
   const b=el('button',null,'ag-appt '+(cls||''),parent);b.type='button';
   b.style.setProperty('--ag-c',r.color||typeColor(r.type));
   if(r.status==='cancelled')b.classList.add('ag-cancelled');
   if(r.attendance)b.dataset.att=r.attendance;
   el('span',r.time+'–'+r.end,'ag-time',b);el('span',r.name,'ag-who',b);el('span',r.type,'ag-type',b);
   const state2=r.status==='cancelled'?T.cancelledShort:r.attendance?T.att[r.attendance]:'';
   if(state2)el('span',state2,'ag-state',b);
   b.setAttribute('aria-label',`${dayLong(r.date)} ${r.time} tot ${r.end}: ${T.with(r.type,r.name)}${r.location?', '+r.location:''}${state2?'. '+state2:''}`);
   b.addEventListener('click',e=>{e.stopPropagation();detail(r);});
   return b;
  }
  function grid(board,rows,days){
   const {lo,hi}=hours(rows.filter(r=>days.includes(r.date)));
   const g=el('div',null,'ag-grid',board);g.style.setProperty('--ag-days',String(days.length));g.style.setProperty('--ag-hour',HOUR_PX+'px');
   el('div',null,'ag-corner',g);
   for(const d of days){const h=el('div',null,'ag-dayhead'+(d===meta.today?' ag-now':''),g);
    const a=el('button',null,'ag-daylink',h);a.type='button';el('span',SD[weekday(d)],'ag-wd',a);el('span',String(+d.slice(8,10)),'ag-dn',a);
    a.setAttribute('aria-label',dayLong(d)+(d===meta.today?', vandaag':''));
    a.addEventListener('click',()=>{state.view='dag';state.anchor=d;rerender(null);});}
   const gut=el('div',null,'ag-gutter',g);gut.style.height=((hi-lo)/60*HOUR_PX)+'px';
   for(let m=lo;m<hi;m+=60)el('span',clock(m),'ag-hourlabel',gut).style.top=((m-lo)/60*HOUR_PX)+'px';
   for(const d of days){
    const col=el('div',null,'ag-col'+(d===meta.today?' ag-now':''),g);col.style.height=((hi-lo)/60*HOUR_PX)+'px';
    col.setAttribute('aria-label',dayLong(d));
    const mine=rows.filter(r=>r.date===d),ln=lanes(mine);
    for(const r of mine){const p=ln.get(r.id),b=block(r,col);
     b.style.top=((mins(r.time)-lo)/60*HOUR_PX)+'px';b.style.height=Math.max(22,r.duration/60*HOUR_PX-2)+'px';
     b.style.left=`calc(${p.lane*100/p.of}% + 2px)`;b.style.width=`calc(${100/p.of}% - 4px)`;
     if(r.duration<60){b.classList.add('ag-short');b.querySelector('.ag-time').textContent=r.time;}}
    if(d===meta.today&&meta.time){const t=mins(meta.time);if(t>=lo&&t<=hi){const line=el('div',null,'ag-nowline',col);line.style.top=((t-lo)/60*HOUR_PX)+'px';line.setAttribute('aria-hidden','true');}}
    // Click an empty spot to plan there (rounded to the half hour); the button above does the same by keyboard.
    col.addEventListener('click',e=>{if(e.target!==col)return;const y=e.offsetY,m=lo+Math.floor(y/HOUR_PX*2)*30;form({date:d,time:clock(Math.min(m,23*60+30))});});
   }
   if(!rows.length)el('p',T.empty,'ow-empty ag-gridempty',board);
  }
  function list(board,rows,a,b,week){
   if(!rows.length){el('p',T.empty,'ow-empty',board);return;}
   const ol=el('ol',null,'ag-list',board);
   for(let d=a;d<=b;d=addDays(d,1)){
    const mine=rows.filter(r=>r.date===d);if(!mine.length&&!week)continue;
    const li=el('li',null,'ag-listday'+(d===meta.today?' ag-now':''),ol);el('h3',dayLong(d)+(d===meta.today?' · vandaag':''),null,li);
    if(!mine.length){el('p',T.noDay,'ow-sub',li);continue;}
    const ul=el('ul',null,'ag-listrows',li);for(const r of mine)block(r,el('li',null,null,ul),'ag-row');
   }
  }

  // ---- dialogs ----
  function open(title){
   dialog?.close?.();dialog?.remove();
   const host=doc.querySelector('.ow-shell')||doc.body;
   const d=el('dialog',null,'ag-dialog',host);d.setAttribute('aria-label',title);
   const top=el('div',null,'ag-dtop',d);el('h2',title,null,top);
   const x=el('button',T.close,'ow-quiet',top);x.type='button';x.addEventListener('click',()=>d.close());
   d.addEventListener('close',()=>{d.remove();if(dialog===d)dialog=null;});
   dialog=d;if(typeof d.showModal==='function')d.showModal();else d.setAttribute('open','');
   return d;
  }
  function detail(r){
   const d=open(T.with(r.type,r.name));d.style.setProperty('--ag-c',r.color||typeColor(r.type));d.classList.add('ag-detail');
   if(r.status==='cancelled')el('p',T.isCancelled,'ow-note',d);
   const dl=el('dl',null,'ow-facts',d);const row=(k,v)=>{if(!v)return;const x=el('div',null,null,dl);el('dt',k,null,x);el('dd',v,null,x);};
   row(T.when,`${dayLong(r.date)} ${r.date.slice(0,4)}, ${r.time}–${r.end} (${T.minutes(r.duration)})`);
   row(T.where,r.location);row(T.note,r.note);row(T.reminder,T.reminders.find(x=>x[0]===r.reminder)?.[1]);
   if(r.series)row(T.series,T.seriesYes);
   if(r.private_note){const p=el('div',null,'ag-private',d);el('strong',T.private,null,p);el('p',r.private_note,null,p);}
   const msg=el('p',null,'ow-msg',d);msg.setAttribute('aria-live','polite');
   const fail=e=>{msg.textContent=e?.code==='store_conflict'?T.conflict:errText(e);};
   if(r.status==='planned'){
    if(started(r)){
     const g=el('fieldset',null,'ag-att',d);el('legend',T.attendance,null,g);
     for(const k of Object.keys(T.att)){const b=el('button',T.att[k],'ow-chip',g);b.type='button';b.setAttribute('aria-pressed',String(r.attendance===k));
      b.addEventListener('click',async()=>{b.disabled=true;try{const u=await call('agenda_attendance',{id:r.id,revision:r.revision,attendance:r.attendance===k?null:k});
       d.close();done(u.row.attendance?T.att[k]+': '+T.with(u.row.type,u.row.name)+'.':T.saved);}catch(e){b.disabled=false;fail(e);}});}
    }
    const acts=el('div',null,'ag-acts',d);
    const eb=el('button',T.edit,'ow-primary',acts);eb.type='button';eb.addEventListener('click',()=>form(r));
    const cb=el('button',T.cancel,'ow-quiet ow-danger',acts);cb.type='button';
    cb.addEventListener('click',()=>{acts.hidden=true;const c=el('div',null,'ag-confirm',d);el('p',T.cancelAsk,null,c);
     const go=async following=>{c.querySelectorAll('button').forEach(b=>{b.disabled=true;});
      try{const res=await call('agenda_cancel',{id:r.id,revision:r.revision,following});d.close();done(T.cancelled(res.cancelled));}catch(e){fail(e);c.querySelectorAll('button').forEach(b=>{b.disabled=false;});}};
     const one=el('button',r.series?T.cancelThis:T.cancel,'ow-primary ag-danger',c);one.type='button';one.addEventListener('click',()=>go(false));
     if(r.series){const all=el('button',T.cancelFollow,'ow-quiet ow-danger',c);all.type='button';all.addEventListener('click',()=>go(true));}
     const keep=el('button',T.keep,'ow-quiet',c);keep.type='button';keep.addEventListener('click',()=>{c.remove();acts.hidden=false;cb.focus();});one.focus();});
   }
   if(r.pt===true&&!inDossier){const a=el('a',T.dossier,'ow-more',d);a.href=href('pt',r.member,'agenda');a.addEventListener('click',()=>d.close());}
  }
  async function form(base){
   if(!base.id){try{await ensure(true);}catch(e){flash=errText(e);if(pageDraw)void pageDraw();return;}}
   if(!alive)return;
   const edit=!!base.id,d=open(edit?T.editTitle:T.newTitle);
   const f=el('form',null,'ag-form',d);f.noValidate=false;
   const field=(label,input,hint,wide)=>{const l=el('label',null,'ag-field'+(wide?' ag-wide':''),f);el('span',label,null,l);l.append(input);if(hint)el('small',hint,null,l);return input;};
   const mk=(tag,attrs={})=>{const n=doc.createElement(tag);for(const [k,v] of Object.entries(attrs))n[k]=v;return n;};
   const who=field(T.member,mk('select',{required:true}),null,true);
   if(edit){const o=el('option',base.name,null,who);o.value=base.member;who.disabled=true;}
   else{el('option',T.pick,null,who).value='';
    for(const [label,pt] of [[T.pt,true],[T.app,false]]){const list=people.filter(p=>p.pt===pt);if(!list.length)continue;const og=el('optgroup',null,null,who);og.label=label;
     for(const p of list){const o=el('option',p.name,null,og);o.value=p.member;}}
    if(base.member)who.value=base.member;}
   const type=field(T.type,mk('select',{required:true}));for(const t of meta.types){el('option',t.name,null,type).value=t.name;}
   if(base.type&&!meta.types.some(t=>t.name===base.type))el('option',base.type,null,type).value=base.type;
   type.value=base.type||'Personal training';
   const date=field(T.date,mk('input',{type:'date',required:true,value:base.date||meta.today}));
   const time=field(T.time,mk('input',{type:'time',required:true,step:300,value:base.time||'09:00'}));
   const dur=field(T.duration,mk('select',{required:true}));
   const durs=[15,20,30,45,60,75,90,120,150,180,240];if(base.duration&&!durs.includes(base.duration))durs.push(base.duration);
   for(const m of durs.sort((a,b)=>a-b))el('option',T.minutes(m),null,dur).value=String(m);
   const typeOf=()=>meta.types.find(t=>t.name===type.value),defDur=()=>typeOf()?.duration||60;dur.value=String(base.duration||defDur());
   let durTouched=edit;dur.addEventListener('change',()=>{durTouched=true;});type.addEventListener('change',()=>{if(!durTouched)dur.value=String(defDur());if(!locTouched)loc.value=typeOf()?.location||'';check();});
   const loc=field(T.location,mk('input',{maxLength:80,value:base.location??typeOf()?.location??''}),null,true);loc.placeholder='Bijvoorbeeld Hoogerheide of online';
   let locTouched=edit;loc.addEventListener('input',()=>{locTouched=true;});
   let rep=null;if(!edit){rep=field(T.repeat,mk('select'));for(const [v,t] of T.repeats)el('option',t,null,rep).value=v;rep.value=base.repeat||'';}
   const rem=field(T.reminder,mk('select'));for(const [v,t] of T.reminders)el('option',t,null,rem).value=String(v);rem.value=String(base.reminder??1440);
   const note=field(T.note,mk('textarea',{maxLength:500,rows:2,value:base.note??''}),T.noteHint,true);
   const priv=field(T.private,mk('textarea',{maxLength:1000,rows:2,value:base.private_note??''}),T.privateHint,true);priv.closest('label').classList.add('ag-privatefield');
   const warn=el('p',null,'ag-warn');warn.setAttribute('role','status');warn.hidden=true;dur.closest('label').after(warn);
   const acts=el('div',null,'ag-acts',f);const sb=el('button',edit?T.saveEdit:T.save,'ow-primary',acts);sb.type='submit';
   const msg=el('p',null,'ow-msg',f);msg.setAttribute('aria-live','polite');
   const cache=new Map();let ct=0;
   async function check(){
    const my=++ct,v={date:date.value,time:time.value,duration:+dur.value};
    if(!/^\d{4}-\d{2}-\d{2}$/.test(v.date)||!/^\d{2}:\d{2}$/.test(v.time)){warn.hidden=true;return;}
    try{if(!cache.has(v.date))cache.set(v.date,(await call('agenda_list',{from:v.date,to:v.date})).rows);}catch{return;}
    if(my!==ct)return;
    const hit=clash(v,cache.get(v.date),base.id||null);
    warn.hidden=!hit.length;warn.textContent=hit.length?T.overlap(hit.map(r=>`${r.time} ${T.with(r.type,r.name)}`)):'';
   }
   for(const i of [date,time,dur])i.addEventListener('change',check);void check();
   f.addEventListener('submit',async e=>{
    e.preventDefault();msg.textContent='';
    if(!f.reportValidity?.()&&f.reportValidity)return;
    const v={date:date.value,time:time.value,duration:+dur.value,type:type.value,location:loc.value.trim(),note:note.value.trim(),private_note:priv.value.trim(),reminder:+rem.value};
    sb.disabled=true;
    try{
     if(edit){const set={};for(const [k,x] of Object.entries(v))if(x!==base[k])set[k]=x;
      if(!Object.keys(set).length){d.close();return;}
      await call('agenda_update',{id:base.id,revision:base.revision,...set});d.close();done(T.saved);}
     else{const res=await call('agenda_create',{member:who.value,...v,repeat:rep.value});d.close();done(T.created(res.created,res.overlaps));}
    }catch(err){sb.disabled=false;msg.textContent=err?.code==='store_conflict'?T.conflict:errText(err);}
   });
   (edit?type:who).focus();
  }

  // ---- dossier tab ----
  async function dossier(panel,d){
   await ensure(false);if(!alive)return;inDossier=true;
   const ag=d.agenda;
   if(d.active){const b=el('button',T.newFor(d.name),'ow-primary ag-add',panel);b.type='button';b.addEventListener('click',()=>form({member:d.member,date:meta.today}));}
   if(!ag){el('p',errText(null),'ow-error',panel);return;}
   el('h3',T.upcoming,null,panel);
   if(!ag.upcoming.length)el('p',T.noUpcoming,'ow-empty',panel);
   else{const ul=el('ul',null,'ag-listrows',panel);for(const r of ag.upcoming)block(r,el('li',null,null,ul),'ag-row ag-withdate').prepend(el('span',dayShort(r.date),'ag-date'));}
   el('h3',T.month,null,panel);
   const dl=el('dl',null,'ow-facts ag-month',panel);for(const [k,v] of T.monthRows(ag.month)){const x=el('div',null,null,dl);el('dt',k,null,x);el('dd',String(v),null,x);}
   if(ag.past.length){el('h3',T.past,null,panel);const ul=el('ul',null,'ag-listrows',panel);
    for(const r of ag.past)block(r,el('li',null,null,ul),'ag-row ag-withdate').prepend(el('span',dayShort(r.date),'ag-date'));}
  }

  return {page,dossier,destroy(){alive=false;dialog?.close?.();dialog?.remove();}};
 }
 return Object.freeze({create,T,weekStart,addDays,dayLong,dayShort,rangeText,lanes,hours,clash,gaps,mins,clock});
});
