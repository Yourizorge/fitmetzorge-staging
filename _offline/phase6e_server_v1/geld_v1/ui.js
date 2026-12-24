'use strict';
// Beheer -> Geld (owner = Youri only). Display + controller: the server computes
// every number. App / PT / Alles, periods, own entries with receipt photo, PT
// invoices, kilometers, btw help per quarter and downloads.
(function(root,factory){const api=factory(root.FMZGeldModel||(typeof require==='function'?require('./model.js'):null));if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZGeld=api;})(globalThis,M=>{
 const T={
  title:'Geld',loading:'Geld laden…',
  sides:[['app','App'],['pt','PT'],['all','Alles']],kinds:[['quarter','Kwartaal'],['month','Maand'],['year','Jaar']],
  prev:'Vorige periode',next:'Volgende periode',
  in:'Binnen',out:'Uit',vatPay:'Btw betalen',vatBack:'Btw terug',left:'Over voor jou',
  km:'Kilometers: {km} km · {amount} aftrek',ai:'Geschatte AI-kosten: {amount} (voer de echte rekening in als kost)',
  addIn:'Geld binnen',addOut:'Geld uit',addInvoice:'Factuur maken',addTrip:'Kilometers',
  amount:'Bedrag (inclusief btw)',amountNet:'Bedrag op de rekening',date:'Datum',what:'Waarvoor',text:'Omschrijving (voor jezelf)',vatLink:'Btw aanpassen',vat:'Btw',
  receipt:'Bon (foto of PDF)',part:'Hoort bij',parts:{app:'App',pt:'PT',shared:'Gedeeld'},shareApp:'Deel app (%)',
  save:'Opslaan',cancel:'Annuleren',remove:'Verwijderen',sure:'Weet je het zeker?',
  rows:'Regels',noRows:'Nog niets in deze periode. Voeg iets toe met Geld binnen of Geld uit.',auto:'Automatisch uit de app',fromInvoice:'Uit factuur',
  showReceipt:'Bon bekijken',
  invoices:'Facturen',tabs:[['open','Open'],['paid','Betaald'],['draft','Concepten']],noInvoices:'Geen facturen hier.',
  state:{concept:'Concept',open:'Open',te_laat:'Te laat',betaald:'Betaald',gecrediteerd:'Gecrediteerd'},
  send:'Definitief maken',sentNote:'Factuur is definitief en heeft een nummer. Hij is nog niet per e-mail verstuurd: open hem met Bekijken / PDF om op te slaan of te printen, of kopieer de tekst, en stuur hem zelf.',copyText:'Tekst kopiëren',copied:'Tekst gekopieerd. Plak hem in je e-mail.',paid:'Betaald',refunded:'Terugbetaald',unpaid:'Toch niet betaald',unpaidSure:'De betaling wordt weggehaald, zodat je de juiste datum kunt invullen. Doorgaan?',paidOn:'Betaald op',view:'Bekijken / PDF',credit:'Corrigeren',creditSure:'Er wordt een creditfactuur gemaakt die deze factuur ongedaan maakt (hij wordt niet per e-mail verstuurd; stuur hem zelf). Doorgaan?',
  client:'Klant',newClient:'Nieuwe klant…',member:'lid',name:'Naam',address:'Adres',email:'E-mail',
  pkg:'Vast pakket (er staat dan vanzelf een nieuwe factuur klaar)',pkgText:'Omschrijving pakket',pkgPrice:'Bedrag per keer (incl. btw)',pkgCycle:'Hoe vaak',
  cycles:[['4w','Elke 4 weken'],['month','Elke maand']],pkgNext:'Eerste factuur op',
  clientsTitle:'Klanten',editClient:'Aanpassen',clientsNone:'Nog geen klanten. Een klant maak je aan bij Factuur maken.',noEmail:'geen e-mailadres',pkgNextEdit:'Volgende factuur op',
  clientSaved:'Klant opgeslagen. Open concepten zijn bijgewerkt.',
  line:'Regel',qty:'Aantal',price:'Prijs per stuk (incl. btw)',addLine:'Regel toevoegen',removeLine:'Regel weghalen',edit:'Aanpassen',editTitle:'Concept aanpassen',discount:'Korting',addDiscount:'Korting toevoegen',discKind:'Soort korting',discKinds:[['eur','Vast bedrag (€)'],['pct','Percentage (%)']],discValue:'Korting',discTooBig:'Vul een korting in die kleiner is dan het totaal van de factuur.',saveDraft:'Opslaan als concept',saveSend:'Opslaan en definitief maken',
  trips:'Kilometers',from:'Van',to:'Naar',kmField:'Aantal km',noTrips:'Nog geen ritten in deze periode.',
  vatHelp:'Btw-hulp',vatIntro:'Zo vul je de btw-aangifte in (hele euro\'s, afgerond in jouw voordeel):',
  box:{r1a:'Vakje 1a – omzet 21%',r1b:'Vakje 1b – omzet 9%',r1e:'Vakje 1e – omzet zonder btw',r4a:'Vakje 4a – diensten van buiten de EU (bijv. AI-kosten)',
   r4b:'Vakje 4b – diensten uit EU-landen',r5b:'Vakje 5b – btw die je terugkrijgt over je kosten'},
  omzet:'omzet',btw:'btw',toPay:'Te betalen',toGet:'Terug te krijgen',before:'Uiterlijk {date} indienen.',
  close:'Kwartaal afsluiten',reopen:'Weer openen',closed:'Dit kwartaal is afgesloten.',adviser:'Controleer de eerste keer met een adviseur.',
  noticeText:'Btw-aangifte {period}: uiterlijk {date} indienen.',noticeBtn:'Btw-hulp bekijken',
  csv:'Download Excel',pdf:'Download PDF',
  settings:'Instellingen',company:'Bedrijfsnaam',kvk:'KvK-nummer',vatNumber:'Btw-nummer',iban:'IBAN',startNumber:'Eerste factuurnummer',
  kmRate:'Kilometervergoeding (cent per km)',ptVat:'Btw op PT',payDays:'Betaaltermijn (dagen)',shareDefault:'Standaard deel app bij gedeeld (%)',
  outbox:'Berichten (Nog niet per e-mail verstuurd — kopieer ze en stuur ze zelf)',
  done:'Gelukt.',failed:'Dat lukte niet. Er is niets gewijzigd.',badAmount:'Vul een bedrag in, bijvoorbeeld 12,50.',badKm:'Vul het aantal km in (1 tot 2000).',badShare:'Vul bij Gedeeld in welk deel bij de app hoort (0 tot 100%).',
  errors:{period_closed:'Dit kwartaal is afgesloten. Open het eerst weer.',settings_missing:'Vul eerst je bedrijfsgegevens in bij Instellingen (naam, KvK en IBAN).',
   invoice_sent:'Een verstuurde factuur kun je niet wijzigen. Gebruik Corrigeren.',file_invalid:'Alleen foto of PDF tot 5 MB.',owner_only:'Alleen voor de eigenaar.',
   request_invalid:'Controleer de invoer.',not_found:'Niet gevonden; ververs de pagina.'}
 };
 Object.assign(T,{
  views:[['overzicht','Overzicht'],['bank','Bank'],['facturen','Facturen'],['bezittingen','Bezittingen'],['jaar','Jaar'],['btw','Btw'],['instellingen','Instellingen']],
  ask:{title:'Vraag het Youri AI',label:'Je vraag',placeholder:'Typ of zeg je vraag',send:'Vraag',you:'Jij',ai:'Youri AI',
   mic:'Vraag met je stem',micStop:'Stop met luisteren',listening:'Ik luister…',noSpeech:'Spraak werkt niet in deze browser. Typ je vraag.',micDenied:'De microfoon mag niet. Typ je vraag, of geef toestemming in je browser.',
   privacy:'Youri AI kijkt alleen naar je geld in deze app en stuurt niets weg. Spraak zet je browser om in tekst (Chrome via Google, iPhone via Apple).',clear:'Wissen'},
  heroLabel:'Over voor jou',months:'Binnen en uit per maand',todo:'Te doen',todoNone:'Alles is bij. Mooi zo.',
  todoText:{bank:n=>n===1?'1 bankregel afvinken':n+' bankregels afvinken',late:n=>n===1?'1 factuur is te laat betaald':n+' facturen zijn te laat betaald',
   vat:(p,dl)=>`Btw-aangifte ${p} uiterlijk ${dl}`,receipt:n=>n===1?'1 uitgave zonder bon':n+' uitgaven zonder bon',drafts:n=>n===1?'1 factuur klaarzetten om te versturen':n+' facturen klaar om te versturen'},
  bankTitle:'Bank afvinken',bankLead:'Download bij je bank een CSV-bestand (ING, Rabobank, ABN AMRO, bunq of een ander) en zet het hier neer. Youri AI zoekt bij elke regel wat het is; jij tikt alleen op Klopt.',
  bankFile:'Bankbestand (CSV)',bankRead:'Inlezen',bankAdded:(n,k,f)=>`${f}: ${n} nieuwe regels${k?`, ${k} stonden er al`:''}.`,bankOpen:'Nog afvinken',bankDone:'Klaar',bankNone:'Geen bankregels in deze periode. Lees een bankbestand in.',bankAllDone:'Alles in deze periode is afgevinkt.',
  ok:'Klopt',other:'Iets anders',privé:'Privé',transfer:'Al geteld',remember:'Onthoud dit voor ',undo:'Ongedaan maken',newAs:'Nieuwe regel: ',
  status:{private:'Privé – telt niet mee',transfer:'Al geteld (Stripe-uitbetaling)'},
  errorsBank:{bank_format:'Dit bestand ken ik niet. Er moet een kolom met datum, bedrag en naam in staan, en bij bedragen zonder min een kolom Af/Bij.',bank_too_big:'Te groot: maximaal 3000 regels per keer.',
   asset_small:'Onder € 450 zonder btw is het geen bezitting. Kies een gewone soort, bijvoorbeeld Materiaal.',request_size:'Dit bestand is te groot. Download een kortere periode bij je bank.'},
  assetsTitle:'Bezittingen',assetsLead:'Grote aankopen vanaf € 450 zonder btw (zoals apparatuur) schrijf je af over 5 jaar of langer. De app rekent het per jaar uit.',
  assetName:'Wat',assetDate:'Gekocht op',assetPrice:'Prijs zonder btw',assetYears:'Jaren',assetRest:'Restwaarde (wat het aan het eind nog waard is)',assetGone:'Verkocht of weg op (leeg laten als je het nog hebt)',
  assetAdd:'Bezitting toevoegen',assetNone:'Nog geen bezittingen.',assetDep:'Afschrijving {year}',assetValue:'Waarde eind {year}',assetSmall:'Onder € 450 zonder btw is het gewoon een uitgave. Zet het bij Geld uit.',
  yearTitle:'Jaaroverzicht {year}',yearLead:'Hulp voor je aangifte inkomstenbelasting. De aangifte doe je zelf; controleer de eerste keer met een adviseur.',
  yr:{omzet:'Omzet zonder btw',kosten:'Kosten zonder btw',afschrijving:'Afschrijving bezittingen',kmAftrek:'Kilometers ({km} km)',winst:'Winst'},
  have:'Wat je hebt en wat je nog moet',bal:{receivable:'Nog te ontvangen (open facturen)',assets:'Waarde bezittingen',vat:'Btw nog af te dragen (hele euro’s, zoals op de aangifte)'},
  invest:'Je hebt dit jaar geïnvesteerd ({amount}). Vraag na of je investeringsaftrek krijgt.',yearCsv:'Download jaaroverzicht (Excel)'
 });
 const MODE={nl21:'21%',nl9:'9%',none:'Geen btw',eu_reverse:'Verlegd (EU)',noneu_reverse:'Verlegd (buiten EU)'};
 const fill=(s,v)=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]);
 const whole=c=>(c<0?'−':'')+'€ '+String(Math.floor(Math.abs(c)/100)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const editAmount=c=>(c/100).toFixed(2).replace('.',',');
 const readFile=(document,file)=>new Promise((resolve,reject)=>{const r=new (document.defaultView.FileReader)();r.onload=()=>resolve(String(r.result).split(',')[1]||'');r.onerror=reject;r.readAsDataURL(file);});

 function create({document,host,request}){
  const win=document.defaultView;
  let alive=true,busy=false,d=null,yd=null,chat=[],lastError=null,askFocus=false,view='overzicht',bankTab='open',side='all',period=M.periodFor(M.today(),'quarter'),panel=null,editing=null,tab='open';
  const el=(tag,text,cls,parent)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  const btn=(text,cls,parent,fn)=>{const b=el('button',text,cls,parent);b.type='button';b.onclick=fn;return b;};
  const field=(parent,label,type='text',value)=>{const l=el('label',label,'fb-field',parent),i=el(type==='select'?'select':type==='textarea'?'textarea':'input',null,null,l);
   if(type!=='select'&&type!=='textarea')i.type=type;if(value!==undefined&&value!==null)i.value=value;return i;};
  const opt=(sel,value,label,selected)=>{const o=el('option',label,null,sel);o.value=value;if(selected)o.selected=true;return o;};
  const box=el('section',null,'fmz-billing fmz-geld',host);box.dataset.geld='';
  const say=(text,kind)=>{let s=box.querySelector('[data-fg-status]');if(!s){s=el('p','','fb-status',null);s.dataset.fgStatus='';s.setAttribute('role','status');s.setAttribute('aria-live','polite');box.prepend(s);}s.textContent=text;if(kind==='error')lastError=text;s.dataset.kind=kind||'';};
  const lock=on=>box.querySelectorAll('button,input,select,textarea').forEach(b=>{b.disabled=on;});
  async function call(op,input,{keepPanel=false}={}){
   if(busy||!alive)return null;busy=true;lock(true);
   try{const r=await request(op,input);if(!alive)return null;
    if(!r||r.ok===false){try{await load();}catch{}if(alive)say(T.errors[r?.code]||T.errorsBank[r?.code]||T.failed,'error');return null;}
    if(!keepPanel){panel=null;editing=null;}await load();if(alive)say(T.done,'ok');return r;}
   catch{if(alive){lock(false);say(T.failed,'error');}return null;}
   finally{busy=false;}
  }

  function header(){
   if(d.notice){const n=el('div',null,'fb-warn fg-notice',box);n.dataset.fgNotice='';
    el('p',fill(T.noticeText,{period:M.periodLabel(d.notice.period),date:M.longDate(d.notice.deadline)}),null,n);
    btn(T.noticeBtn,'fb-small',n,()=>{period=d.notice.period;panel='vat';load();});}
   const bar=el('div',null,'fg-bar',box);
   const tg=el('div',null,'fb-toggle',bar);tg.setAttribute('role','group');tg.setAttribute('aria-label','Deel');
   for(const [v,l] of T.sides){const b=btn(l,v===side?'fb-on':'',tg,()=>{side=v;load();});b.dataset.fgSide=v;b.setAttribute('aria-pressed',String(v===side));}
   const per=el('div',null,'fg-period',bar);
   btn('◀','fb-small',per,()=>{period=M.shiftPeriod(period,-1);load();}).setAttribute('aria-label',T.prev);
   el('strong',M.periodLabel(period),'fg-period-label',per).dataset.fgPeriod='';
   btn('▶','fb-small',per,()=>{period=M.shiftPeriod(period,1);load();}).setAttribute('aria-label',T.next);
   const kind=el('select',null,'fg-kind',per);kind.setAttribute('aria-label','Periode');
   for(const [v,l] of T.kinds)opt(kind,v,l,v===period.kind);
   kind.onchange=()=>{view=M.viewForKind(view,kind.value);period=M.periodSwitch(period,kind.value,M.today());load();};
  }
  function numbers(){
   const s=d.summary,g=el('div',null,'fg-numbers',box);g.dataset.fgNumbers='';
   const n=(label,value,key,cls)=>{const c=el('div',null,'fg-number '+(cls||''),g);c.dataset.fgNumber=key;el('span',label,'fg-label',c);el('strong',M.euro(value),'fg-value',c);};
   n(T.in,s.in,'in');n(T.out,s.out,'out');n(s.vat<0?T.vatBack:T.vatPay,Math.abs(s.vat),'vat');n(T.left,s.left,'left','fg-left');
   if(d.trips.km)el('p',fill(T.km,{km:d.trips.km,amount:M.euro(d.trips.amount)}),'fb-note',box).dataset.fgKm='';
   if(d.aiEstimate)el('p',fill(T.ai,{amount:M.euro(d.aiEstimate)}),'fb-note',box);
   if(d.closed)el('p',T.closed,'fb-warn',box).dataset.fgClosed='';
  }
  function actions(){
   const row=el('div',null,'fb-actions fg-add',box);
   for(const [key,label] of [['in',T.addIn],['out',T.addOut],['invoice',T.addInvoice],['trip',T.addTrip]])
    btn(label,panel===key?'fb-primary':'',row,()=>{panel=panel===key?null:key;editing=null;render();}).dataset.fgAdd=key;
   if(panel==='in'||panel==='out')entryForm(panel);
   if(panel==='invoice')invoiceForm(editing?.kind==='draft'?editing.inv:null);
   if(panel==='trip')tripForm();
  }
  // ---- 9D: hero with the main number, month bars and Te doen ----
  function hero(){
   const s=d.summary,h=el('div',null,'fg-hero',box);h.dataset.fgHero='';
   const main=el('div',null,'fg-heromain',h);
   el('span',T.heroLabel+' · '+M.periodLabel(period),'fg-herolabel',main);
   el('strong',M.euro(s.left),'fg-heronum',main).dataset.fgNumber='left';
   const small=el('dl',null,'fg-herosmall',main);
   for(const [k,label,v] of [['in',T.in,s.in],['out',T.out,s.out],['vat',s.vat<0?T.vatBack:T.vatPay,Math.abs(s.vat)]]){const x=el('div',null,null,small);x.dataset.fgNumber=k;el('dt',label,null,x);el('dd',M.euro(v),null,x);}
   if(d.months?.length){const top=Math.max(1,...d.months.flatMap(m=>[m.in,m.out]));
    const g=el('figure',null,'fg-bars',main);el('figcaption',T.months,null,g);const row=el('div',null,'fg-barrow',g);
    for(const m of d.months){const c=el('div',null,'fg-barcol',row);
     c.setAttribute('aria-label',`${M.MONTHS[+m.ym.slice(5)-1]}: ${T.in.toLowerCase()} ${M.euro(m.in)}, ${T.out.toLowerCase()} ${M.euro(m.out)}`);c.setAttribute('role','img');
     const bars=el('div',null,'fg-barpair',c);const a=el('i',null,'fg-bin',bars),b=el('i',null,'fg-bout',bars);
     a.style.height=Math.round(m.in/top*100)+'%';b.style.height=Math.round(m.out/top*100)+'%';
     el('span',M.SHORT[+m.ym.slice(5)-1],null,c);}
    const key=el('p',null,'fg-barkey',g);el('i',null,'fg-bin',key);el('span',T.in,null,key);el('i',null,'fg-bout',key);el('span',T.out,null,key);}
   const td=el('section',null,'fg-todo',h);el('h3',T.todo,null,td);
   if(!d.todo.length)el('p',T.todoNone,'fg-todonone',td);
   const ul=el('ul',null,null,td);
   const go={bank:'bank',late:'facturen',vat:'btw',receipt:'overzicht',drafts:'facturen'};
   for(const t of d.todo){const li=el('li',null,'fg-todo-'+t.kind,ul);
    const text=t.kind==='vat'?T.todoText.vat(M.periodLabel(t.period),M.longDate(t.deadline)):T.todoText[t.kind](t.count);
    btn(text,'fg-todobtn',li,()=>{if(t.kind==='vat')period=t.period;view=go[t.kind];if(t.kind==='bank')bankTab='open';load();}).dataset.fgTodo=t.kind;}
  }
  // ---- Youri AI: ask about your money (fixed rules in the browser, nothing leaves the computer) ----
  function askBar(){
   if(typeof FMZGeldAsk!=='object')return;
   const A=T.ask,sec=el('section',null,'fg-ask',box);sec.setAttribute('aria-label',A.title);sec.dataset.fgAsk='';
   const head=el('div',null,'fg-askhead',sec);el('span','Y','fg-avatar',head).setAttribute('aria-hidden','true');el('h3',A.title,null,head);
   if(chat.length)btn(A.clear,'fg-askclear',head,()=>{chat=[];render();});
   const log=el('div',null,'fg-asklog',sec);log.setAttribute('aria-live','polite');
   for(const c of chat){
    const q=el('p',null,'fg-q',log);el('span',A.you+': ',null,q).className='fg-who';q.append(c.q);
    const a=el('div',null,'fg-a',log);el('p',c.res.text,null,a);
    const acts=el('div',null,'fg-aacts',a);
    for(const x of c.res.actions)btn(x.label,'fb-small fg-gobtn',acts,()=>goTo(x.go)).dataset.fgAskGo=x.go.view;
    if(c.res.examples)for(const e of c.res.examples)btn(e,'fb-small fg-chip',acts,()=>ask(e));
   }
   const f=el('form',null,'fg-askform',sec);
   const SR=win?.SpeechRecognition||win?.webkitSpeechRecognition;
   const mic=el('button',null,'fg-mic',f);mic.type='button';mic.setAttribute('aria-label',A.mic);mic.setAttribute('aria-pressed','false');
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
   const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d','M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3M8 21h8');svg.append(path);mic.append(svg);
   if(!SR)mic.hidden=true;
   const lab=el('label',null,'fg-askfield',f);el('span',A.label,'fg-sr',lab);const input=el('input',null,null,lab);
   input.type='text';input.autocomplete='off';input.maxLength=300;input.placeholder=A.placeholder;input.dataset.fgAskInput='';
   const send=el('button',A.send,'fb-primary',f);send.type='submit';
   const status=el('p','','fg-askstatus',sec);status.setAttribute('aria-live','polite');
   if(!chat.length){const ex=el('div',null,'fg-aacts fg-examples',sec);for(const e of FMZGeldAsk.EXAMPLES.slice(0,4))btn(e,'fb-small fg-chip',ex,()=>ask(e)).dataset.fgExample='';}
   el('p',A.privacy,'fg-askprivacy',sec);
   f.onsubmit=ev=>{ev.preventDefault();if(input.value.trim())ask(input.value);};
   let rec=null;
   mic.onclick=()=>{
    if(rec){rec.stop();return;}
    try{rec=new SR();}catch{status.textContent=A.noSpeech;mic.hidden=true;return;}
    rec.lang='nl-NL';rec.interimResults=true;rec.maxAlternatives=1;rec.continuous=false;
    let text='',failed=false;
    sec.classList.add('fg-listening');mic.setAttribute('aria-pressed','true');mic.setAttribute('aria-label',A.micStop);status.textContent=A.listening;
    rec.onresult=e=>{text=[...e.results].map(x=>x[0].transcript).join(' ');input.value=text;};
    rec.onerror=e=>{failed=true;status.textContent=e.error==='not-allowed'?A.micDenied:e.error==='no-speech'||e.error==='aborted'?'':A.noSpeech;};
    rec.onend=()=>{rec=null;sec.classList.remove('fg-listening');mic.setAttribute('aria-pressed','false');mic.setAttribute('aria-label',A.mic);
     if(!failed&&text.trim())ask(text);else if(!failed)status.textContent='';};
    try{rec.start();}catch{rec=null;sec.classList.remove('fg-listening');status.textContent=A.noSpeech;}
   };
   if(askFocus){askFocus=false;input.focus({preventScroll:true});}
  }
  function ask(q){
   const res=FMZGeldAsk.answer(q,{d,M,lastError});
   chat.push({q:String(q).trim().slice(0,300),res});if(chat.length>4)chat=chat.slice(-4);
   askFocus=true;render();
  }
  function goTo(g){
   if(g.period)period=g.period;view=g.view;panel=g.panel||null;editing=null;if(view==='bank')bankTab='open';
   load().then(()=>{const t=g.panel?box.querySelector('[data-fg-form],[data-fg-assetform]')||box.querySelector('.fg-tabs'):box.querySelector('.fg-tabs');t?.scrollIntoView({block:'start',behavior:'smooth'});});
  }
  function tabs(){
   const nav=el('nav',null,'fg-tabs',box);nav.setAttribute('aria-label','Onderdelen van Geld');
   for(const [v,l] of T.views){const b=btn(l+(v==='bank'&&d.bank.open?` (${d.bank.open})`:''),v===view?'fg-tab fg-tabon':'fg-tab',nav,()=>{view=v;load();});
    if(v===view)b.setAttribute('aria-current','page');b.dataset.fgView=v;}
  }
  function bankView(){
   const sec=el('section',null,'fb-block fg-bank',box);el('h3',T.bankTitle,null,sec);el('p',T.bankLead,'fb-note',sec);
   const f=el('form',null,'fg-bankfile',sec);const inp=field(f,T.bankFile,'file');inp.accept='.csv,.txt,text/csv,text/plain';
   const go=el('button',T.bankRead,'fb-primary',f);go.type='submit';
   f.onsubmit=async ev=>{ev.preventDefault();const file=inp.files?.[0];if(!file)return;
    const text=await file.text();const r=await call('geld_bank_import',{text},{keepPanel:true});
    if(r)say(T.bankAdded(r.added,r.skipped,r.format),'ok');};
   const tg=el('div',null,'fb-toggle',sec);
   const open=d.bank.rows.filter(x=>x.status==='open'),done=d.bank.rows.filter(x=>x.status!=='open');
   for(const [v,l,n] of [['open',T.bankOpen,open.length],['done',T.bankDone,done.length]]){const b=btn(`${l} (${n})`,v===bankTab?'fb-on':'',tg,()=>{bankTab=v;render();});b.setAttribute('aria-pressed',String(v===bankTab));}
   const list=bankTab==='open'?open:done;
   if(!d.bank.rows.length){el('p',T.bankNone,'fb-note',sec);return;}
   if(!list.length){el('p',bankTab==='open'?T.bankAllDone:T.bankNone,'fb-note',sec);return;}
   const ul=el('ul',null,'fg-banklist',sec);
   for(const r of list){const li=el('li',null,'fg-bankrow'+(r.status==='open'?'':' fg-bankdone'),ul);li.dataset.fgBank=r.id;
    const top=el('div',null,'fg-banktop',li);el('span',M.shortDate(r.date),'fg-date',top);
    const t=el('span',null,'fg-text',top);el('strong',r.name||r.text,null,t);if(r.text&&r.name)el('small',r.text,null,t);
    el('span',M.euro(r.amount),'fg-amount '+(r.amount<0?'fg-neg':'fg-pos'),top);
    if(r.status!=='open'){const st=el('div',null,'fg-bankstate',li);el('span','✓ '+(r.linkText||T.status[r.status]),null,st);
     btn(T.undo,'fb-small',st,()=>call('geld_bank_undo',{id:r.id},{keepPanel:true})).dataset.fgUndo='';continue;}
    const first=r.suggest[0],act=el('div',null,'fg-bankact',li);
    const okb=btn(`${T.ok}: ${first.kind==='new'?T.newAs+first.label:first.label}`,'fb-small fb-primary fg-okbtn'+(first.strong?' fg-strong':''),act,()=>link(r,first));okb.dataset.fgOk='';
    const more=el('details',null,'fg-more',act);el('summary',T.other,null,more);
    const f2=el('div',null,'fg-morebody',more);
    for(const sg of r.suggest.slice(1).filter(x=>x.kind!=='new'))btn(sg.label,'fb-small',f2,()=>link(r,sg));
    const cats=Object.entries(d.categories).filter(([k,c])=>c.dir===(r.amount>0?'in':'out')&&!['app_abonnement','stripe'].includes(k));
    const sel=field(f2,T.what,'select');for(const [k,c] of cats)opt(sel,k,c.label,k===r.suggest.at(-1).category);
    const pp=el('div',null,null,f2),get=partPicker(pp,r.suggest.at(-1).part||'shared');
    let rem=null;if(r.amount<0&&r.name){const l=el('label',null,'fg-remember',f2);rem=el('input',null,null,l);rem.type='checkbox';el('span',T.remember+'“'+r.name+'”',null,l);}
    btn(T.save,'fb-small fb-primary',f2,()=>{const p=get();if(!p)return;call('geld_bank_link',{id:r.id,action:'new',category:sel.value,part:p.part,share_app:p.share_app,remember:!!rem?.checked},{keepPanel:true});});
    const q=el('div',null,'fg-quick',f2);
    btn(T.privé,'fb-small',q,()=>call('geld_bank_link',{id:r.id,action:'private'},{keepPanel:true})).dataset.fgPrivate='';
    if(r.amount>0)btn(T.transfer,'fb-small',q,()=>call('geld_bank_link',{id:r.id,action:'transfer'},{keepPanel:true}));
   }
  }
  function link(r,sg){
   const body=sg.kind==='new'?{id:r.id,action:'new',category:sg.category,part:sg.part}:sg.kind==='transfer'||sg.kind==='private'?{id:r.id,action:sg.kind}:{id:r.id,action:sg.kind,target:sg.id};
   return call('geld_bank_link',body,{keepPanel:true});
  }
  function assetsView(){
   const sec=el('section',null,'fb-block fg-assets',box);el('h3',T.assetsTitle,null,sec);el('p',T.assetsLead,'fb-note',sec);
   if(!yd){el('p',T.loading,'fb-note',sec);return;}
   const year=period.year;
   if(!yd.assets.length)el('p',T.assetNone,'fb-note',sec);
   const ul=el('ul',null,'fg-rows',sec);
   for(const a of yd.assets){const li=el('li',null,'fg-row',ul);li.dataset.fgAsset=a.id;
    const main=el('div',null,'fg-rowmain fg-assetrow',li);
    const t=el('span',null,'fg-text',main);el('strong',a.name,null,t);
    el('small',`Gekocht ${M.longDate(a.date)} · ${M.euro(a.price)} · ${a.years} jaar · ${T.parts[a.part]}`+(a.gone?` · weg ${M.longDate(a.gone)}`:''),null,t);
    const v=el('span',null,'fg-assetnums',main);el('span',fill(T.assetDep,{year})+': '+M.euro(a.depreciation),null,v);el('strong',fill(T.assetValue,{year})+': '+M.euro(a.value),null,v);
    const act=el('div',null,'fg-rowact',li);
    btn('Bewerken','fb-small',act,()=>{editing=a;panel='asset';render();box.querySelector('[data-fg-assetform]')?.scrollIntoView({block:'center'});});
    btn(T.remove,'fb-small fb-danger-outline',act,()=>{if(win.confirm(T.sure))call('geld_asset_delete',{id:a.id});});}
   if(panel!=='asset'){btn(T.assetAdd,'fb-primary',sec,()=>{panel='asset';editing=null;render();}).dataset.fgAssetAdd='';return;}
   const a=editing||{},f=el('form',null,'fb-form fg-form fb-grid',sec);f.dataset.fgAssetform='';
   const name=field(f,T.assetName,'text',a.name),dt=field(f,T.assetDate,'date',a.date||M.today()),price=field(f,T.assetPrice,'text',a.price?editAmount(a.price):''),
    yrs=field(f,T.assetYears,'select'),rest=field(f,T.assetRest,'text',a.rest?editAmount(a.rest):'0'),gone=field(f,T.assetGone,'date',a.gone||'');
   price.inputMode='decimal';rest.inputMode='decimal';for(let y=5;y<=10;y++)opt(yrs,y,y+' jaar',y===(a.years||5));
   const pp=el('div',null,null,f),get=partPicker(pp,a.part||'pt',a.share_app);
   const row=el('div',null,'fb-actions',f);const sv=el('button',T.save,'fb-primary',row);sv.type='submit';btn(T.cancel,null,row,()=>{panel=null;editing=null;render();});
   f.onsubmit=ev=>{ev.preventDefault();const pr=M.parseEuro(price.value),rs=rest.value.trim()===''||rest.value.trim()==='0'?{ok:true,cents:0}:M.parseEuro(rest.value);
    if(!pr.ok||!rs.ok){say(T.badAmount,'error');return;}if(pr.cents<45000){say(T.assetSmall,'error');return;}
    const p=get();if(!p)return;
    call('geld_asset_save',{record:{id:a.id,name:name.value,date:dt.value,price:pr.cents,years:Number(yrs.value),rest:rs.cents,gone:gone.value||null,...p}});};
  }
  // Klanten: naam, adres, e-mail en vast pakket aanpassen. Open concepten nemen het mee; verstuurde facturen niet.
  function clientsView(){
   const sec=el('section',null,'fb-block fg-clients',box);el('h3',T.clientsTitle,null,sec);
   if(!d.clients.length){el('p',T.clientsNone,'fb-note',sec);return;}
   const cyc=v=>(T.cycles.find(x=>x[0]===v)||[v,v])[1];
   const ul=el('ul',null,'fg-rows',sec);
   for(const c of d.clients){const li=el('li',null,'fg-row',ul);li.dataset.fgClient=c.id;
    const main=el('div',null,'fg-rowmain fg-assetrow',li),t=el('span',null,'fg-text',main);el('strong',c.name,null,t);
    el('small',[c.email||T.noEmail,c.package?`${c.package.text} · ${M.euro(c.package.price)} · ${cyc(c.package.cycle)}`:''].filter(Boolean).join(' · '),null,t);
    if(!(panel==='client'&&editing&&editing.id===c.id)){const act=el('div',null,'fg-rowact',li);
     btn(T.editClient,'fb-small',act,()=>{panel='client';editing=c;render();box.querySelector('[data-fg-clientform]')?.scrollIntoView({block:'center'});}).dataset.fgClientEdit='';continue;}
    const f=el('form',null,'fb-form fg-form fb-grid',li);f.dataset.fgClientform='';
    const name=field(f,T.name,'text',c.name),addr=field(f,T.address,'text',c.address),mail=field(f,T.email,'email',c.email);
    name.maxLength=80;name.required=true;addr.maxLength=200;mail.maxLength=120;
    const pk=el('label',null,'fb-check',f),pkOn=el('input',null,null,pk);pkOn.type='checkbox';pkOn.checked=!!c.package;el('span',T.pkg,null,pk);
    const pkBox=el('div',null,'fg-sub',f),p=c.package||{};
    const pText=field(pkBox,T.pkgText,'text',p.text||'Personal training'),pPrice=field(pkBox,T.pkgPrice,'text',p.price?editAmount(p.price):'');pPrice.inputMode='decimal';pPrice.placeholder='242,00';
    const pCycle=field(pkBox,T.pkgCycle,'select');for(const [v,l] of T.cycles)opt(pCycle,v,l,v===(p.cycle||'4w'));
    const pNext=field(pkBox,c.package?T.pkgNextEdit:T.pkgNext,'date',p.next||M.today());
    const sync=()=>{pkBox.hidden=!pkOn.checked;};pkOn.onchange=sync;sync();
    const row=el('div',null,'fb-actions',f);const sv=el('button',T.save,'fb-primary',row);sv.type='submit';btn(T.cancel,null,row,()=>{panel=null;editing=null;render();});
    f.onsubmit=async ev=>{ev.preventDefault();if(!name.value.trim()){name.focus();return;}
     let pkg=null;if(pkOn.checked){const pp=M.parseEuro(pPrice.value);if(!pp.ok){say(T.badAmount,'error');pPrice.focus();return;}pkg={text:pText.value,price:pp.cents,cycle:pCycle.value,next:pNext.value};}
     if(await call('geld_client_save',{record:{id:c.id,name:name.value,address:addr.value,email:mail.value.trim(),package:pkg}}))say(T.clientSaved,'ok');};
   }
  }
  function yearView(){
   const sec=el('section',null,'fb-block fg-year',box);const year=period.year;
   el('h3',fill(T.yearTitle,{year}),null,sec);el('p',T.yearLead,'fb-note',sec);
   if(!yd){el('p',T.loading,'fb-note',sec);return;}
   const r=yd.report,dl=el('dl',null,'fg-yearlist',sec);
   const line=(k,v,cls)=>{const x=el('div',null,cls||'',dl);x.dataset.fgYear=k;el('dt',k==='kmAftrek'?fill(T.yr.kmAftrek,{km:r.km}):T.yr[k],null,x);el('dd',(['kosten','afschrijving','kmAftrek'].includes(k)?'− ':'')+M.euro(v),null,x);};
   line('omzet',r.omzet);line('kosten',r.kosten);line('afschrijving',r.afschrijving);if(r.km)line('kmAftrek',r.kmAftrek);line('winst',r.winst,'fg-winst');
   if(r.invested)el('p',fill(T.invest,{amount:M.euro(r.invested)}),'fb-warn',sec);
   el('h3',T.have,null,sec);const b=el('dl',null,'fg-yearlist',sec);
   for(const k of ['receivable','assets','vat']){const x=el('div',null,null,b);x.dataset.fgBal=k;el('dt',T.bal[k],null,x);el('dd',M.euro(yd.balance[k]),null,x);}
   const row=el('div',null,'fb-actions',sec);
   btn(T.yearCsv,null,row,async()=>{const x=await call('geld_year_export',{year,side},{keepPanel:true});if(!x)return;
    const url=win.URL.createObjectURL(new win.Blob([x.text],{type:'text/csv;charset=utf-8'}));const a=el('a',null,null,box);a.href=url;a.download=x.filename;a.click();a.remove();setTimeout(()=>win.URL.revokeObjectURL(url),5000);}).dataset.fgYearCsv='';
  }
  function partPicker(f,current,share){
   const fs=el('fieldset',null,'fb-days',f);el('legend',T.part,null,fs);
   const name='fg_part_'+Math.random().toString(36).slice(2);
   for(const v of ['app','pt','shared']){const l=el('label',null,'fb-day',fs),r=el('input',null,null,l);r.type='radio';r.name=name;r.value=v;r.checked=v===current;el('span',T.parts[v],null,l);}
   const sh=field(f,T.shareApp,'number',share??d.settings.share_app);sh.min='0';sh.max='100';
   const sync=()=>{sh.closest('label').hidden=fs.querySelector('input:checked')?.value!=='shared';};
   fs.onchange=sync;sync();
   // Shared needs a whole percentage 0-100; an empty field must not silently mean 0% app.
   return ()=>{const part=fs.querySelector('input:checked')?.value,v=sh.value.trim(),n=Number(v);
    if(part==='shared'&&(v===''||!Number.isInteger(n)||n<0||n>100)){say(T.badShare,'error');sh.focus();return null;}
    return {part,share_app:part==='shared'?n:part==='app'?100:0};};
  }
  function entryForm(dir){
   const e=editing&&editing.kind==='entry'?editing:null;
   const f=el('form',null,'fb-form fg-form',box);f.dataset.fgForm=dir;
   const cats=Object.entries(d.categories).filter(([k,c])=>c.dir===dir&&k!=='app_abonnement'&&k!=='stripe'&&(k!=='investering'||e?.category==='investering'));
   const amount=field(f,T.amount,'text',e?editAmount(e.full):'');amount.inputMode='decimal';amount.placeholder='12,50';amount.required=true;amount.dataset.fgAmount='';
   const date=field(f,T.date,'date',e?e.date:M.today());date.required=true;
   const what=field(f,T.what,'select');for(const [k,c] of cats)opt(what,k,c.label,e?e.category===k:false);
   const vatLabel=el('label',T.vat,'fb-field',f),vat=el('select',null,null,vatLabel);for(const [k,l] of Object.entries(MODE))if(dir==='out'||!k.endsWith('_reverse'))opt(vat,k,l);
   // Reverse-charge costs (e.g. AI from abroad): the invoice shows no Dutch btw, so ask for the amount paid.
   const amountLabel=()=>{amount.closest('label').firstChild.textContent=vat.value.endsWith('reverse')?T.amountNet:T.amount;};
   const syncVat=()=>{vat.value=d.categories[what.value].mode;amountLabel();};
   what.onchange=syncVat;syncVat();if(e){vat.value=e.mode;amountLabel();}
   vatLabel.hidden=!e||e.mode===d.categories[e.category].mode;
   const vl=btn(T.vatLink,'fb-small fg-link',f,()=>{vatLabel.hidden=false;vl.hidden=true;});vl.hidden=!vatLabel.hidden;
   vat.onchange=amountLabel;
   const text=field(f,T.text,'text',e?e.text:'');text.maxLength=120;
   const file=field(f,T.receipt,'file');file.accept='image/*,application/pdf';file.setAttribute('capture','environment');
   const getPart=partPicker(f,e?e.part:'pt',e?e.share_app:null);
   const row=el('div',null,'fb-actions',f);
   const s=el('button',T.save,'fb-primary',row);s.type='submit';s.dataset.fgSave='';
   btn(T.cancel,null,row,()=>{panel=null;editing=null;render();});
   if(e)btn(T.remove,'fb-danger-outline',row,()=>{if(win.confirm(T.sure))call('geld_entry_delete',{id:e.id});}).dataset.fgDelete='';
   f.onsubmit=async ev=>{ev.preventDefault();
    const a=M.parseEuro(amount.value);if(!a.ok){say(T.badAmount,'error');amount.focus();return;}
    const p=getPart();if(!p)return;
    let fileId=e?e.file:null;
    if(file.files&&file.files[0]){const fl=file.files[0];
     if(fl.size>5*1024*1024){say(T.errors.file_invalid,'error');return;}
     const up=await call('geld_file_put',{name:fl.name.slice(0,120)||'bon',mime:fl.type,data:await readFile(document,fl)},{keepPanel:true});if(!up)return;fileId=up.id;}
    call('geld_entry_save',{record:{id:e?e.id:undefined,date:date.value,dir,amount:a.cents,category:what.value,mode:vat.value,part:p.part,share_app:p.share_app,text:text.value,file:fileId}});
   };
  }
  function tripForm(){
   const t=editing&&editing.kind==='trip'?editing:null;
   const f=el('form',null,'fb-form fg-form',box);f.dataset.fgForm='trip';
   const date=field(f,T.date,'date',t?t.date:M.today());date.required=true;
   const from=field(f,T.from,'text',t?t.from:'');from.required=true;from.maxLength=80;
   const to=field(f,T.to,'text',t?t.to:'');to.required=true;to.maxLength=80;
   const km=field(f,T.kmField,'number',t?t.km:'');km.min='1';km.max='2000';km.required=true;km.inputMode='numeric';
   const getPart=partPicker(f,t?t.part:'pt',t?t.share_app:null);
   const row=el('div',null,'fb-actions',f);const s=el('button',T.save,'fb-primary',row);s.type='submit';
   btn(T.cancel,null,row,()=>{panel=null;editing=null;render();});
   if(t)btn(T.remove,'fb-danger-outline',row,()=>{if(win.confirm(T.sure))call('geld_trip_delete',{id:t.id});});
   f.onsubmit=ev=>{ev.preventDefault();const k=Number(km.value);if(!Number.isInteger(k)||k<1||k>2000){say(T.badKm,'error');return;}
    const p=getPart();if(!p)return;call('geld_trip_save',{record:{id:t?t.id:undefined,date:date.value,from:from.value,to:to.value,km:k,part:p.part,share_app:p.share_app}});};
   const list=el('ul',null,'fg-rows',f);
   if(!d.trips.list.length)el('p',T.noTrips,'fb-note',f);
   for(const x of d.trips.list){const li=el('li',null,'fg-row',list);
    btn(`${M.shortDate(x.date)} · ${x.from} → ${x.to} · ${x.km_side} km`,'fg-rowbtn',li,()=>{editing={kind:'trip',...x};render();});}
  }
  function invoiceForm(draft=null){
   const f=el('form',null,'fb-form fg-form',box);f.dataset.fgForm='invoice';
   if(draft){el('h3',T.editTitle,null,f);f.dataset.fgEditing=draft.id;}
   const sel=field(f,T.client,'select');
   if(draft){opt(sel,'c:'+draft.client,draft.client_snapshot.name,true);sel.disabled=true;}
   else for(const c of d.clients)opt(sel,'c:'+c.id,c.name);
   if(!draft){
   const known=new Set(d.clients.map(c=>c.actor).filter(Boolean));
   for(const m of d.ptMembers)if(!known.has(m.actor))opt(sel,'m:'+m.actor,`${m.name} (${T.member})`);
   opt(sel,'new',T.newClient,!d.clients.length&&!d.ptMembers.length);}
   const nc=el('fieldset',null,'fg-sub',f);el('legend',T.newClient.replace('…',''),null,nc);
   const name=field(nc,T.name),addr=field(nc,T.address),mail=field(nc,T.email,'email');name.maxLength=80;addr.maxLength=200;
   const pk=el('label',null,'fb-check',nc),pkOn=el('input',null,null,pk);pkOn.type='checkbox';el('span',T.pkg,null,pk);
   const pkBox=el('div',null,'fg-sub',nc);
   const pText=field(pkBox,T.pkgText,'text','Personal training'),pPrice=field(pkBox,T.pkgPrice);pPrice.inputMode='decimal';pPrice.placeholder='242,00';
   const pCycle=field(pkBox,T.pkgCycle,'select');for(const [v,l] of T.cycles)opt(pCycle,v,l);
   const pNext=field(pkBox,T.pkgNext,'date',M.today());
   const syncNew=()=>{nc.hidden=sel.value!=='new';pkBox.hidden=!pkOn.checked;};sel.onchange=syncNew;pkOn.onchange=syncNew;syncNew();
   const lines=el('div',null,'fg-lines',f);
   const cents=c=>(Math.abs(c)/100).toFixed(2).replace('.',',');
   const drop=r=>btn(T.removeLine,'fb-small fb-danger-outline fg-linedrop',r,()=>r.remove());
   const addLine=(text='',qty=1,price='')=>{const r=el('fieldset',null,'fg-line',lines);el('legend',T.line,null,r);
    const tx=field(r,T.text.replace(' (voor jezelf)',''),'text',text);tx.maxLength=120;tx.dataset.fgLineText='';
    const q=field(r,T.qty,'number',qty);q.min='1';q.max='999';q.dataset.fgLineQty='';
    const p=field(r,T.price,'text',price);p.inputMode='decimal';p.placeholder='60,50';p.dataset.fgLinePrice='';drop(r);};
   const addDiscount=(kind='eur',value='',text='')=>{const r=el('fieldset',null,'fg-line fg-disc',lines);el('legend',T.discount,null,r);r.dataset.fgDisc=text;
    const k=field(r,T.discKind,'select');for(const [v,l] of T.discKinds)opt(k,v,l,v===kind);k.dataset.fgDiscKind='';
    const v=field(r,T.discValue,'text',value);v.inputMode='decimal';v.dataset.fgDiscValue='';
    const sync=()=>{v.placeholder=k.value==='pct'?'10':'20,00';};k.onchange=sync;sync();drop(r);};
   if(draft)for(const l of draft.lines){if(l.price<0)addDiscount('eur',cents(l.price*l.qty),l.text);else addLine(l.text,l.qty,cents(l.price));}
   else addLine('Personal training');
   const more=el('div',null,'fb-actions fg-more',f);
   btn(T.addLine,'fb-small',more,()=>addLine());
   btn(T.addDiscount,'fb-small',more,()=>addDiscount()).dataset.fgAddDiscount='';
   const row=el('div',null,'fb-actions',f);
   const go=async sendIt=>{
    const ls=[...lines.querySelectorAll('.fg-line:not(.fg-disc)')].map(r=>({text:r.querySelector('[data-fg-line-text]').value.trim(),qty:Number(r.querySelector('[data-fg-line-qty]').value),price:M.parseEuro(r.querySelector('[data-fg-line-price]').value)}));
    if(!ls.length||ls.some(l=>!l.price.ok)){say(T.badAmount,'error');return;}
    const out=ls.map(l=>({text:l.text,qty:l.qty,price:l.price.cents}));
    for(const r of lines.querySelectorAll('.fg-disc')){
     const kind=r.querySelector('[data-fg-disc-kind]').value,raw=r.querySelector('[data-fg-disc-value]').value.trim();
     const pe=kind==='eur'?M.parseEuro(raw):null;
     const dl=M.discountLine(out,kind==='pct'?{kind,value:Number(raw.replace(',','.'))}:{kind,cents:pe.ok?pe.cents:NaN});
     if(!dl){say(T.discTooBig,'error');r.querySelector('[data-fg-disc-value]').focus();return;}
     if(kind==='eur'&&r.dataset.fgDisc)dl.text=r.dataset.fgDisc;
     out.push(dl);}
    let client=null;
    if(draft)client=draft.client;
    else if(sel.value==='new'){
     let pkg=null;if(pkOn.checked){const pp=M.parseEuro(pPrice.value);if(!pp.ok){say(T.badAmount,'error');return;}pkg={text:pText.value,price:pp.cents,cycle:pCycle.value,next:pNext.value};}
     const r=await call('geld_client_save',{record:{name:name.value,address:addr.value,email:mail.value,package:pkg}},{keepPanel:true});if(!r)return;client=r.id;}
    else if(sel.value.startsWith('m:')){const m=d.ptMembers.find(x=>'m:'+x.actor===sel.value);
     const r=await call('geld_client_save',{record:{actor:m.actor,name:m.name,address:'',email:m.email,package:null}},{keepPanel:true});if(!r)return;client=r.id;}
    else client=sel.value.slice(2);
    const dr=await call('geld_invoice_save',{draft:{...(draft?{id:draft.id}:{}),client,lines:out}},{keepPanel:!!sendIt});
    if(dr&&sendIt&&await call('geld_invoice_send',{id:dr.id}))say(T.sentNote,'ok');
   };
   btn(T.saveDraft,null,row,()=>go(false)).dataset.fgDraft='';
   btn(T.saveSend,'fb-primary',row,()=>go(true)).dataset.fgSend='';
   btn(T.cancel,null,row,()=>{panel=null;editing=null;render();});
   f.onsubmit=ev=>{ev.preventDefault();go(true);};
  }
  function rows(){
   const sec=el('div',null,'fb-block',box);el('h3',T.rows,null,sec);
   if(!d.rows.length){el('p',T.noRows,'fb-note',sec);return;}
   const ul=el('ul',null,'fg-rows',sec);
   for(const r of d.rows){const li=el('li',null,'fg-row',ul);li.dataset.fgRow=r.id;
    const main=el('div',null,'fg-rowmain',li);
    el('span',M.shortDate(r.date),'fg-date',main);
    const t=el('span',null,'fg-text',main);el('strong',r.text||d.categories[r.category]?.label||'',null,t);
    el('small',(d.categories[r.category]?.label||'')+' · '+T.parts[r.part]+(r.source==='app'?' · '+T.auto:r.source==='invoice'?' · '+T.fromInvoice:''),null,t);
    el('span',M.euro(r.amount),'fg-amount '+(r.amount<0?'fg-neg':'fg-pos'),main);
    const act=el('div',null,'fg-rowact',li);
    if(r.file)btn(T.showReceipt,'fb-small',act,()=>receipt(r.file));
    if(r.source===null)btn('Bewerken','fb-small',act,()=>{panel=r.dir;editing=r;render();box.querySelector('[data-fg-form]')?.scrollIntoView({block:'center'});}).dataset.fgEdit=r.id;
   }
  }
  async function receipt(id){
   const w=win.open('','_blank');
   const r=await request('geld_file_get',{id});
   if(!r||r.ok===false){if(w)w.close();say(T.failed,'error');return;}
   const bin=win.atob(r.data),bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
   const url=win.URL.createObjectURL(new win.Blob([bytes],{type:r.mime}));
   if(w)w.location.href=url;else win.location.href=url;
  }
  function invoiceHtml(inv){
   const s=d.settings,tot=inv.total,credit=!!inv.credit_of||tot.gross<0;
   const rowsHtml=inv.lines.map(l=>`<tr><td>${esc(l.text)}</td><td class="n">${l.qty}</td><td class="n">${esc(M.euro(l.price))}</td><td class="n">${esc(M.euro(l.qty*l.price))}</td></tr>`).join('');
   return `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><title>${esc(inv.number||'Concept')}</title><style>
body{font:15px/1.5 system-ui,sans-serif;color:#23414F;margin:40px;max-width:760px}h1{color:#30566A;font-size:26px;margin:0 0 4px}
.top{display:flex;justify-content:space-between;gap:24px;margin-bottom:28px}.muted{color:#4A6470}table{width:100%;border-collapse:collapse;margin:20px 0}
th,td{text-align:left;padding:8px 6px;border-bottom:1px solid #C9DAE1}.n{text-align:right;white-space:nowrap}.tot td{border:0;padding:4px 6px}.big td{font-weight:700;font-size:17px;border-top:2px solid #30566A}
.draft{color:#8A4B12;font-weight:700}footer{margin-top:36px;font-size:13px}</style></head><body>
<div class="top"><div><h1>${credit?'Creditfactuur':'Factuur'}</h1>${inv.number?`<div>Nummer: <strong>${esc(inv.number)}</strong></div>`:'<div class="draft">CONCEPT – nog niet verstuurd</div>'}
<div>Datum: ${esc(M.longDate(inv.date))}</div>${credit?'':`<div>Betalen vóór: ${esc(M.longDate(inv.due))}</div>`}</div>
<div><strong>${esc(s.company)}</strong><div class="muted">${esc(s.address)}</div><div class="muted">${esc(s.email)}</div></div></div>
<div><div class="muted">Aan</div><strong>${esc(inv.client_snapshot.name)}</strong><div>${esc(inv.client_snapshot.address)}</div><div>${esc(inv.client_snapshot.email)}</div></div>
<table><thead><tr><th>Omschrijving</th><th class="n">Aantal</th><th class="n">Prijs</th><th class="n">Bedrag</th></tr></thead><tbody>${rowsHtml}</tbody>
<tbody><tr class="tot"><td colspan="3" class="n">Totaal zonder btw</td><td class="n">${esc(M.euro(tot.net))}</td></tr>
<tr class="tot"><td colspan="3" class="n">Btw ${inv.vat_rate}%</td><td class="n">${esc(M.euro(tot.vat))}</td></tr>
<tr class="tot big"><td colspan="3" class="n">Totaal</td><td class="n">${esc(M.euro(tot.gross))}</td></tr></tbody></table>
${credit?`<p>Deze creditfactuur maakt factuur ${esc((inv.lines[0]?.text||'').replace(/^Creditering van ([^:]+):.*$/,'$1'))} ongedaan.</p>`:`<p>Graag het totaal overmaken vóór ${esc(M.longDate(inv.due))} op ${esc(s.iban)} t.n.v. ${esc(s.company)}, onder vermelding van ${esc(inv.number||'het factuurnummer')}.</p>`}
<footer class="muted">${esc(s.company)} · KvK ${esc(s.kvk)} · Btw-nummer ${esc(s.vat_number)} · IBAN ${esc(s.iban)}</footer></body></html>`;
  }
  async function copy(text){try{await win.navigator.clipboard.writeText(text);say(T.copied,'ok');}catch{say(T.failed,'error');}}
  function printHtml(html){const w=win.open('','_blank');if(!w){say(T.failed,'error');return;}w.document.open();w.document.write(html);w.document.close();w.focus();setTimeout(()=>w.print(),300);}
  function invoices(){
   const sec=el('div',null,'fb-block',box);el('h3',T.invoices,null,sec);
   const tg=el('div',null,'fb-toggle',sec);
   for(const [v,l] of T.tabs){const b=btn(l,v===tab?'fb-on':'',tg,()=>{tab=v;render();});b.dataset.fgTab=v;}
   const list=tab==='draft'?d.drafts:d.invoices.filter(i=>tab==='open'?['open','te_laat'].includes(i.state):['betaald','gecrediteerd'].includes(i.state));
   if(!list.length){el('p',T.noInvoices,'fb-note',sec);return;}
   const ul=el('ul',null,'fg-rows',sec);
   for(const inv of list){const li=el('li',null,'fg-row',ul);li.dataset.fgInvoice=inv.number||inv.id;
    const main=el('div',null,'fg-rowmain',li);
    el('span',inv.number||T.state.concept,'fg-date',main);
    const t=el('span',null,'fg-text',main);el('strong',inv.client_snapshot.name,null,t);el('small',T.state[inv.state]+(inv.state==='te_laat'?' · '+M.longDate(inv.due):''),'fg-state-'+inv.state,t);
    el('span',M.euro(inv.total.gross),'fg-amount',main);
    const act=el('div',null,'fg-rowact',li);
    btn(T.view,'fb-small',act,()=>printHtml(invoiceHtml(inv))).dataset.fgView='';
    if(inv.number)btn(T.copyText,'fb-small',act,()=>copy(invoiceText(inv,d.settings))).dataset.fgCopy='';
    if(inv.state==='concept'){btn(T.send,'fb-small fb-primary',act,async()=>{if(await call('geld_invoice_send',{id:inv.id}))say(T.sentNote,'ok');}).dataset.fgSendDraft='';
     btn(T.edit,'fb-small',act,()=>{panel='invoice';editing={kind:'draft',inv};render();box.querySelector('[data-fg-form="invoice"]')?.scrollIntoView({block:'start'});}).dataset.fgEditDraft=inv.id;
     btn(T.remove,'fb-small fb-danger-outline',act,()=>{if(win.confirm(T.sure))call('geld_invoice_delete',{id:inv.id});});}
    if(inv.state==='open'||inv.state==='te_laat'){
     const on=el('input',null,'fg-paidon',act);on.type='date';on.value=M.today();on.setAttribute('aria-label',T.paidOn);
     btn(inv.credit_of?T.refunded:T.paid,'fb-small fb-primary',act,()=>call('geld_invoice_paid',{id:inv.id,paid_on:on.value})).dataset.fgPaid='';}
    if(inv.state==='betaald')btn(T.unpaid,'fb-small',act,()=>{if(win.confirm(T.unpaidSure))call('geld_invoice_unpaid',{id:inv.id});}).dataset.fgUnpaid='';
    if(['open','te_laat','betaald'].includes(inv.state)&&!inv.credit_of)
     btn(T.credit,'fb-small',act,()=>{if(win.confirm(T.creditSure))call('geld_invoice_credit',{id:inv.id});}).dataset.fgCredit='';
   }
  }
  function vatHelp(){
   if(period.kind!=='quarter'||!d.vat)return;
   const sec=el('details',null,'fb-block fg-vat',box);sec.dataset.fgVat='';sec.open=true;
   el('summary',T.vatHelp+' · '+M.periodLabel(period),null,sec);
   el('p',T.vatIntro,'fb-note',sec);
   const v=d.vat.filed,ul=el('ul',null,'fg-boxes',sec); // whole euros, as typed in the form
   const line=(key,base,vat)=>{const li=el('li',null,null,ul);li.dataset.fgBox=key;el('span',T.box[key],null,li);
    el('strong',(base!==null?T.omzet+' '+whole(base):'')+(vat!==null?(base!==null?' · ':'')+T.btw+' '+whole(vat):''),null,li);};
   line('r1a',v.r1a.base,v.r1a.vat);if(v.r1b.base||v.r1b.vat)line('r1b',v.r1b.base,v.r1b.vat);if(v.r1e.base)line('r1e',v.r1e.base,null);
   if(v.r4a.base)line('r4a',v.r4a.base,v.r4a.vat);if(v.r4b.base)line('r4b',v.r4b.base,v.r4b.vat);line('r5b',null,v.r5b);
   const tot=el('p',null,'fg-total',sec);tot.dataset.fgVatTotal='';el('span',v.total<0?T.toGet:T.toPay,null,tot);el('strong',M.euro(Math.abs(v.total)),null,tot);
   el('p',fill(T.before,{date:M.longDate(d.vat.deadline)}),'fb-strong',sec);
   const key=`${period.year}-Q${period.n}`;
   const row=el('div',null,'fb-actions',sec);
   btn(d.closedKeys.includes(key)?T.reopen:T.close,'fb-small',row,()=>call(d.closedKeys.includes(key)?'geld_reopen':'geld_close',{key},{keepPanel:true})).dataset.fgClose='';
   el('p',T.adviser,'fb-note',sec);
  }
  function downloads(){
   const row=el('div',null,'fb-actions fg-downloads',box);
   btn(T.csv,null,row,async()=>{const r=await call('geld_export',{period,side},{keepPanel:true});if(!r)return;
    const url=win.URL.createObjectURL(new win.Blob([r.text],{type:'text/csv;charset=utf-8'}));const a=el('a',null,null,box);a.href=url;a.download=r.filename;a.click();a.remove();
    setTimeout(()=>win.URL.revokeObjectURL(url),5000);}).dataset.fgCsv='';
   btn(T.pdf,null,row,()=>printHtml(overviewHtml())).dataset.fgPdf='';
  }
  function overviewHtml(){
   const s=d.summary,sideLabel=T.sides.find(x=>x[0]===side)[1];
   const tr=d.rows.map(r=>`<tr><td>${esc(r.date)}</td><td>${esc(r.text)}</td><td>${esc(d.categories[r.category]?.label||'')}</td><td>${esc(T.parts[r.part])}</td><td class="n">${esc(M.euro(r.amount))}</td><td class="n">${esc(M.euro(r.vat))}</td></tr>`).join('');
   const v=d.vat&&d.vat.filed;
   return `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><title>Overzicht ${esc(M.periodLabel(period))}</title><style>
body{font:14px/1.45 system-ui,sans-serif;color:#23414F;margin:32px}h1{color:#30566A;margin:0}table{width:100%;border-collapse:collapse;margin:16px 0}
th,td{text-align:left;padding:6px;border-bottom:1px solid #C9DAE1}.n{text-align:right;white-space:nowrap}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:16px 0}
.grid div{background:#F7F8F6;border-radius:8px;padding:10px}.grid strong{display:block;font-size:18px}</style></head><body>
<h1>${esc(d.settings.company||'FitMetZorge')} – ${esc(M.periodLabel(period))}</h1><p>Deel: ${esc(sideLabel)}</p>
<div class="grid"><div>${T.in}<strong>${esc(M.euro(s.in))}</strong></div><div>${T.out}<strong>${esc(M.euro(s.out))}</strong></div><div>${s.vat<0?T.vatBack:T.vatPay}<strong>${esc(M.euro(Math.abs(s.vat)))}</strong></div><div>${T.left}<strong>${esc(M.euro(s.left))}</strong></div></div>
${d.trips.km?`<p>${esc(fill(T.km,{km:d.trips.km,amount:M.euro(d.trips.amount)}))}</p>`:''}
${v&&side==='all'?`<h2>Btw-aangifte</h2><table><tr><td>1a omzet 21%</td><td class="n">${whole(v.r1a.base)}</td><td class="n">${whole(v.r1a.vat)}</td></tr><tr><td>1b omzet 9%</td><td class="n">${whole(v.r1b.base)}</td><td class="n">${whole(v.r1b.vat)}</td></tr><tr><td>1e omzet zonder btw</td><td class="n">${whole(v.r1e.base)}</td><td></td></tr><tr><td>4a buiten EU</td><td class="n">${whole(v.r4a.base)}</td><td class="n">${whole(v.r4a.vat)}</td></tr><tr><td>4b EU</td><td class="n">${whole(v.r4b.base)}</td><td class="n">${whole(v.r4b.vat)}</td></tr><tr><td>5b voorbelasting</td><td></td><td class="n">${whole(v.r5b)}</td></tr><tr><td><strong>${v.total<0?T.toGet:T.toPay}</strong></td><td></td><td class="n"><strong>${esc(M.euro(Math.abs(v.total)))}</strong></td></tr></table>`:''}
<h2>Regels</h2><table><thead><tr><th>Datum</th><th>Omschrijving</th><th>Soort</th><th>Deel</th><th class="n">Bedrag</th><th class="n">Btw</th></tr></thead><tbody>${tr}</tbody></table>
<p style="color:#4A6470">${T.adviser}</p></body></html>`;
  }
  function settings(){
   const sec=el('details',null,'fb-block',box);sec.dataset.fgSettings='';sec.open=true;
   el('summary',T.settings,null,sec);
   const s=d.settings,f=el('form',null,'fb-form fb-grid',sec);
   const inputs={company:field(f,T.company,'text',s.company),address:field(f,T.address,'text',s.address),email:field(f,T.email,'email',s.email),
    kvk:field(f,T.kvk,'text',s.kvk),vat_number:field(f,T.vatNumber,'text',s.vat_number),iban:field(f,T.iban,'text',s.iban),
    start_number:field(f,T.startNumber,'number',s.start_number),km_rate:field(f,T.kmRate,'number',s.km_rate),
    pt_vat_rate:field(f,T.ptVat,'select'),payment_days:field(f,T.payDays,'number',s.payment_days),share_app:field(f,T.shareDefault,'number',s.share_app)};
   for(const r of [21,9])opt(inputs.pt_vat_rate,r,r+'%',s.pt_vat_rate===r);
   const b=el('button',T.save,'fb-primary',f);b.type='submit';b.dataset.fgSettingsSave='';
   f.onsubmit=ev=>{ev.preventDefault();const rec={};
    for(const [k,i] of Object.entries(inputs))rec[k]=['start_number','km_rate','pt_vat_rate','payment_days','share_app'].includes(k)?Number(i.value):i.value;
    rec.iban=rec.iban.replace(/\s+/g,'').toUpperCase();panel='settings';call('geld_settings_save',{record:rec},{keepPanel:true});};
  }
  function outbox(){
   if(!d.outbox.length)return;
   const sec=el('details',null,'fb-block',box);el('summary',T.outbox+' ('+d.outbox.length+')',null,sec);
   for(const m of d.outbox){const c=el('div',null,'fb-mail',sec);el('p','aan '+m.to+' · '+m.subject,'fb-strong',c);el('pre',m.body,null,c);
    btn(T.copyText,'fb-small',c,()=>copy(m.subject+'\n\n'+m.body)).dataset.fgMailCopy='';}
  }
  function render(){
   if(!d||!alive)return;
   const status=box.querySelector('[data-fg-status]');
   box.replaceChildren();if(status)box.append(status);
   header();hero();askBar();tabs();
   if(d.closed)el('p',T.closed,'fb-warn',box).dataset.fgClosed='';
   if(view==='overzicht'){actions();if(d.trips.km)el('p',fill(T.km,{km:d.trips.km,amount:M.euro(d.trips.amount)}),'fb-note',box).dataset.fgKm='';
    if(d.aiEstimate)el('p',fill(T.ai,{amount:M.euro(d.aiEstimate)}),'fb-note',box);rows();downloads();}
   else if(view==='bank')bankView();
   else if(view==='facturen'){const row=el('div',null,'fb-actions fg-add',box);btn(T.addInvoice,panel==='invoice'?'fb-primary':'',row,()=>{panel=panel==='invoice'?null:'invoice';render();}).dataset.fgAdd='invoice';
    if(panel==='invoice')invoiceForm(editing?.kind==='draft'?editing.inv:null);invoices();clientsView();}
   else if(view==='bezittingen')assetsView();
   else if(view==='jaar')yearView();
   else if(view==='btw'){if(period.kind!=='quarter'){period=M.periodSwitch(period,'quarter',M.today());load();return;}vatHelp();}
   else{settings();outbox();}
  }
  async function load(){
   const r=await request('geld_read',{period,side});if(!alive)return;
   if(!r||r.ok===false){box.textContent=T.errors[r?.code]||T.failed;return;}
   d=r;yd=null;
   if(view==='bezittingen'||view==='jaar'){const y=await request('geld_year',{year:period.year,side});if(!alive)return;yd=y&&y.ok!==false?y:null;}
   render();
  }
  box.textContent=T.loading;load().catch(()=>{if(alive)box.textContent=T.failed;});
  return {destroy(){alive=false;host.replaceChildren();}};
 }
 // A finished invoice as plain text, to paste in an e-mail (the app sends no e-mail itself).
 function invoiceText(inv,s){
  const credit=!!inv.credit_of||inv.total.gross<0;
  return [(credit?'Creditfactuur ':'Factuur ')+(inv.number||'(concept)')+' van '+s.company,'Aan: '+inv.client_snapshot.name,'Datum: '+M.longDate(inv.date),'',
   ...inv.lines.map(l=>l.qty+' x '+l.text+': '+M.euro(l.qty*l.price)),'',
   'Totaal zonder btw: '+M.euro(inv.total.net),'Btw '+inv.vat_rate+'%: '+M.euro(inv.total.vat),'Totaal: '+M.euro(inv.total.gross),
   ...(credit?[]:['','Graag overmaken vóór '+M.longDate(inv.due)+' op '+s.iban+' t.n.v. '+s.company+', onder vermelding van '+inv.number+'.'])].join('\n');
 }
 return {create,invoiceText,words:T};
});
