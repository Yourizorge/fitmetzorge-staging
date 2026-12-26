'use strict';
// Beheer (owner = Youri only): members and their access, Personal Coaching
// requests, discount codes, the local mail outbox and (local test only) the
// simulated clock. The server refuses every owner operation for anyone else.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZBillingOwner=api;})(globalThis,()=>{
 const T={
  title:'Beheer: abonnementen en toegang',
  members:'Leden',none:'Nog geen leden.',
  tier:{free:'Gratis',pro:'Pro',ai:'Youri AI'},
  source:{trial:'proefperiode',subscription:'betaald',complimentary:'gratis van jou',personal_coaching:'Personal Coaching',referral:'gratis dagen'},
  flag:{paying_and_free:'Betaalt én heeft gratis toegang',past_due:'Betaling mislukt',trial_ended:'Proef voorbij'},
  until:'tot',unlimited:'onbeperkt',
  give:'Gratis toegang geven',email:'E-mail van het lid',level:'Niveau',end:'Einddatum (leeg = onbeperkt)',reason:'Reden (alleen voor jou)',save:'Toegang geven',
  revoke:'Intrekken',stopPaid:'Betaald abonnement stoppen',ptInvite:'Uitnodigen voor Personal Coaching',
  ptInvited:'PT-uitnodiging verstuurd op {date}, wacht op antwoord',ptInviteWithdraw:'Uitnodiging intrekken',
  sure:{
   days:'De bewaarde {what} van {name} intrekken? {name} krijgt ze dan niet meer.',
   revoke:'Gratis toegang van {name} intrekken? {name} verliest dan meteen deze toegang ({what}). Je kunt later wel opnieuw toegang geven.',
   revokePt:'Personal Coaching van {name} stoppen? {name} is dan meteen geen PT-klant meer en verliest de Youri AI-toegang die erbij hoort.',
   stopPaid:'Betaald abonnement van {name} stoppen? Het wordt niet meer verlengd. {name} houdt toegang tot {date} en betaalt daarna niets meer. Er wordt geen geld teruggestort.',
   reject:'Aanvraag Personal Coaching van {name} afwijzen? {name} krijgt dan geen Personal Coaching. Dit kun je niet terugdraaien.',
   invite:'{name} uitnodigen voor Personal Coaching? {name} krijgt een melding in de app en kiest zelf. Pas na een ja is {name} je PT-klant.',
   ptCode:'PT-code voor {name} intrekken? De code werkt dan niet meer.'},
  yes:{revoke:'Ja, intrekken',revokePt:'Ja, PT stoppen',stopPaid:'Ja, stoppen',reject:'Ja, afwijzen',invite:'Ja, uitnodiging sturen',ptCode:'Ja, intrekken',days:'Ja, intrekken'},no:'Annuleren',
  mode:{sim:'Testmodus — er wordt niet echt betaald (nagebootste betalingen, alleen op deze computer).',sandbox:'Testmodus — er wordt niet echt betaald (Stripe-testomgeving).',
   live:'Live — echte betalingen. Wat je hier doet, raakt echt geld van leden.'},
  aiTotal:'AI-kosten van alle leden samen deze maand: {used} van {cap} ({pct}%).',
  aiTotalWarn:'Je zit boven 80% van je maandgrens. Gaat het zo door, dan pauzeert de AI-hulp van leden tot volgende maand.',
  aiTotalReached:'De maandgrens is bereikt: de AI-hulp van leden is gepauzeerd tot volgende maand. Hun gewone coaching werkt gewoon door. Wil je de grens hoger? Vraag Claude om hem aan te passen.',
  pt:'Oude aanvragen Personal Coaching',noPt:'Geen open aanvragen.',
  ptCodes:'Personal Coaching: PT-codes',ptCodesNote:'Maak een code en stuur hem zelf naar je klant. De code is 30 dagen geldig en werkt één keer.',
  ptLabel:'Voor wie (naam of omschrijving)',ptWithPkg:'Met pakket (komt in Geld bij je klanten)',ptText:'Omschrijving',ptPrice:'Prijs in euro',
  ptCycle:'Hoe vaak',ptCycle4w:'Elke 4 weken',ptCycleMonth:'Elke maand',ptCreate:'PT-code maken',
  ptNew:'Nieuwe PT-code voor {label}:',ptNewNote:'Je ziet deze code maar één keer. Kopieer hem en stuur hem naar je klant.',ptCopy:'Kopieer',ptCopied:'Gekopieerd.',
  ptNone:'Nog geen PT-codes.',ptOpen:'open tot {date}',ptUsed:'gebruikt door {name} op {date}',ptRevoked:'ingetrokken',ptExpired:'verlopen',ptRevoke:'Intrekken',
  ptNoPkg:'zonder pakket',ptPer:{'4w':'per 4 weken',month:'per maand'},accept:'Accepteren',reject:'Afwijzen',goal:'Doel',days:'Dagen',note:'Toelichting',
  gifts:'Cadeaucodes: gratis dagen',giftsNote:'Een lid vult de code in op appfmz.nl, bij Profiel, Abonnement. De dagen starten meteen, of pas als het betaalde abonnement van dat lid stopt. Elk lid kan een code één keer gebruiken.',
  noGifts:'Nog geen cadeaucodes.',giftTier:'Gratis toegang tot',giftDays:'Aantal dagen (1 tot 90)',giftMax:'Hoeveel leden mogen hem gebruiken? (1 tot 1000)',giftUsed:'{n} van {max} gebruikt',giftCreate:'Cadeaucode maken',
  daysOf:'{n} dagen {tier}',savedDays:'Bewaard: {what} (start als het betaalde abonnement stopt)',
  storeCoupons:'Leden betalen via de App Store en Google Play. Korting op de prijs stel je daar in. Wil je zelf iets weggeven? Maak dan een cadeaucode met gratis dagen.',
  coupons:'Kortingscodes',noCoupons:'Nog geen kortingscodes.',code:'Code (hoofdletters en cijfers)',kind:'Soort korting',pct:'Percentage',amt:'Bedrag in euro',
  value:'Hoeveel',duration:'Hoe lang',once:'Alleen eerste betaling',repeating:'Aantal maanden',forever:'Altijd',months:'Maanden',
  max:'Maximaal aantal keer (leeg = onbeperkt)',expires:'Geldig tot (leeg = altijd)',plans:'Geldt voor',create:'Kortingscode maken',
  pause:'Pauzeren',activate:'Weer aanzetten',active:'actief',paused:'gepauzeerd',
  outbox:'Berichten aan leden en jou (Nog niet per e-mail verstuurd — kopieer ze zelf)',outboxNote:'De app verstuurt zelf nog geen e-mail. Wil je dat iemand een bericht krijgt? Kopieer de tekst en stuur hem zelf.',
  outboxOn:'Berichten aan leden en jou',outboxOnNote:'Mails aan leden worden per e-mail verstuurd (abonnement, opzeggen, herroepen, verlengen). Berichten aan jou staan alleen hier.',
  mailSent:'Per e-mail verstuurd',mailFailed:'Versturen mislukt (wordt opnieuw geprobeerd)',mailSending:'Wordt verstuurd',mailSkipped:'Niet verstuurd: geen e-mailadres',mailAppOnly:'Alleen in de app',
  mailCopy:'Tekst kopiëren',noMail:'Nog geen berichten.',
  prices:'Prijzen',priceRow:(n,m,y)=>`${n}: ${m} per maand of ${y} per jaar`,priceTrial:d=>`Proef: ${d} dagen Youri AI gratis, met 30 AI-acties voor de hele proef.`,
  priceNote:'Leden zien deze prijzen bij hun abonnement. Een prijs wijzigen? Vraag Claude om het aan te passen (ook in de winkels waar leden betalen).',
  testOnlySim:'Testknoppen (tijd vooruit, betaling laten mislukken) staan alleen aan in de nagebootste testmodus op je eigen computer.',
  sim:'Testen (alleen lokaal)',simNote:'Laat de tijd vooruitlopen om verlengingen, einde proef en herinneringen te zien.',
  aiUse:'AI: {used} van {monthly} deze maand',aiUseTrial:'AI: {used} van {monthly} voor de hele proef',aiPack:' + {n} uit pakket',aiSet:'AI per maand',aiStd:'std.',aiSave:'Opslaan',aiNone:'AI: geen tegoed',
  adv:'+{n} dagen',pending:'iDEAL-betaling wacht op bevestiging',settleOk:'iDEAL bevestigen (test)',settleFail:'iDEAL laten mislukken (test)',fail:'Volgende betaling laten mislukken',
  done:'Gelukt.',failed:'Dat lukte niet. Er is niets gewijzigd.',loading:'Beheer laden…',
  errors:{owner_only:'Alleen voor de eigenaar.',request_invalid:'Controleer de invoer.',not_found:'Niet gevonden; ververs de pagina.',no_subscription:'Dit lid heeft geen actief abonnement.',
   already_pt:'Dit lid heeft al Personal Coaching.',pt_needs_member:'Een lid wordt pas PT-klant na een eigen ja: stuur een uitnodiging of een PT-code.',sim_only:'Testknoppen werken alleen in de testomgeving.'}
 };
 const daysText=(n,tier)=>T.daysOf.replace('{n}',n).replace('{tier}',T.tier[tier]);
 const eur=c=>'€'+(c/100).toFixed(2).replace('.',',');
 const day=ms=>new Date(ms).toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'numeric'});
 const dateToMs=v=>v?new Date(v+'T23:59:59').getTime():null;
 function create({document,host,request,onChanged=()=>{}}){
  let alive=true,busy=false,fresh=null; // fresh: a new PT-code, shown once
  const el=(tag,text,cls,parent)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  const btn=(text,cls,parent,fn)=>{const b=el('button',text,cls,parent);b.type='button';b.onclick=fn;return b;};
  const field=(parent,label,type='text',name)=>{const l=el('label',label,'fb-field',parent),i=el(type==='select'?'select':'input',null,null,l);if(type!=='select')i.type=type;i.name=name;return i;};
  const box=el('section',null,'fmz-billing fmz-billing-owner',host);box.dataset.billing='owner';
  const say=(text,kind)=>{let s=box.querySelector('[data-fb-status]');if(!s){s=el('p','','fb-status',box);s.dataset.fbStatus='';s.setAttribute('role','status');s.setAttribute('aria-live','polite');}s.textContent=text;s.dataset.kind=kind||'';};
  // Ask first, in plain words with the member's name; one confirm box at a time, right below the button's row.
  function confirm(anchor,kind,vars,fn){
   box.querySelectorAll('[data-fb-confirm]').forEach(n=>n.remove());
   const fill=t=>t.replace(/\{(\w+)\}/g,(_,k)=>vars[k]??'');
   const c=el('div',null,'fb-confirm',anchor);c.dataset.fbConfirm=kind;c.setAttribute('role','alertdialog');
   el('p',fill(T.sure[kind]),null,c);const row=el('div',null,'fb-actions',c);
   const yes=btn(T.yes[kind],'fb-small fb-danger',row,()=>{c.remove();fn();});yes.dataset.fbConfirmYes='';
   btn(T.no,'fb-small',row,()=>c.remove()).dataset.fbConfirmNo='';
   if(typeof yes.focus==='function')yes.focus();
  }
  async function call(op,input){
   if(busy||!alive)return;busy=true;box.querySelectorAll('button').forEach(b=>b.disabled=true);
   try{const r=await request(op,input);if(!alive)return;
    if(!r||r.ok===false){const msg=T.errors[r?.code]||T.failed;try{await load();}catch{}if(alive){box.querySelectorAll('button').forEach(b=>b.disabled=false);say(msg,'error');}return;}
    await load(T.done);onChanged();}
   catch{if(alive){box.querySelectorAll('button').forEach(b=>b.disabled=false);say(T.failed,'error');}}
   finally{busy=false;}
  }
  function members(d){
   const test=d.payments?.testTools===true; // test buttons only when the server says so (it refuses them otherwise)
   const sec=el('div',null,'fb-block',box);el('h3',T.members,null,sec);
   if(!d.members.length){el('p',T.none,'fb-note',sec);return;}
   const ul=el('ul',null,'fb-members',sec);
   for(const m of d.members){
    const li=el('li',null,null,ul);li.dataset.fbMember=m.name||m.actor;
    const head=el('p',null,null,li);el('strong',m.name||m.actor,null,head);
    el('span',' · '+T.tier[m.tier]+(m.source?' ('+T.source[m.source]+')':''),null,head);
    if(m.subscription)el('span',' · '+(m.subscription.cancelAtPeriodEnd?'stopt ':'verlengt ')+day(m.subscription.accessUntil<m.subscription.periodEnd?m.subscription.accessUntil:m.subscription.periodEnd),'fb-note',head);
    for(const f of m.flags)el('span',T.flag[f]||f,'fb-flag',head).dataset.fbFlag=f;
    const row=el('div',null,'fb-actions',li);
    const who=m.name||m.actor;
    for(const g of m.grants){const what=(g.kind==='personal_coaching'?'Personal Coaching':'Gratis '+T.tier[g.tier])+' '+(g.end?T.until+' '+day(g.end):T.unlimited);
     const s=el('span',what+(g.reason?' · '+g.reason:''),'fb-grant',row);const pt=g.kind==='personal_coaching';
     btn(pt?'PT stoppen':T.revoke,'fb-small',s,()=>confirm(li,pt?'revokePt':'revoke',{name:who,what},()=>call('owner_revoke',{actor:m.actor,grantId:g.id}))).dataset.fbRevoke=g.id;}
    for(const g of m.savedDays||[]){const what=daysText(g.days,g.tier),s=el('span',T.savedDays.replace('{what}',what),'fb-grant',row);
     btn(T.revoke,'fb-small',s,()=>confirm(li,'days',{name:who,what},()=>call('owner_days_revoke',{actor:m.actor,id:g.id}))).dataset.fbDaysRevoke=g.id;}
    if(m.flags.includes('paying_and_free'))btn(T.stopPaid,'fb-small fb-danger-outline',row,()=>confirm(li,'stopPaid',
     {name:who,date:m.subscription?day(Math.min(m.subscription.accessUntil,m.subscription.periodEnd)):'het einde van de betaalde periode'},()=>call('owner_stop_paid',{actor:m.actor}))).dataset.fbStopPaid='';
    // Personal Coaching only with the member's own yes: an invitation (or a PT-code), never with one click.
    if(!m.grants.some(g=>g.kind==='personal_coaching')){
     if(m.ptInvite){el('span',T.ptInvited.replace('{date}',day(m.ptInvite.at)),'fb-note',row).dataset.fbPtInvited='';
      btn(T.ptInviteWithdraw,'fb-small',row,()=>call('owner_pt_invite_withdraw',{actor:m.actor,id:m.ptInvite.id})).dataset.fbPtInviteWithdraw='';}
     else btn(T.ptInvite,'fb-small',row,()=>confirm(li,'invite',{name:who},()=>call('owner_pt_invite',{actor:m.actor}))).dataset.fbPtInvite='';}
    if(m.pendingPayment){el('span',T.pending,'fb-flag',head).dataset.fbFlag='pending';
     if(test){btn(T.settleOk,'fb-small fb-sim',row,()=>call('owner_sim_settle',{actor:m.actor,result:'succeeded'})).dataset.fbSettle='succeeded';
      btn(T.settleFail,'fb-small fb-sim',row,()=>call('owner_sim_settle',{actor:m.actor,result:'failed'})).dataset.fbSettle='failed';}}
    // AI-tegoed: this month's use and Youri's own monthly number (empty = standard).
    if(m.aiCredit){const a=m.aiCredit,ai=el('div',null,'fb-ai-row',li);ai.dataset.fbAi=m.actor;
     el('span',(a.monthly>0?(a.period==='trial'?T.aiUseTrial:T.aiUse).replace('{used}',a.usedMonth).replace('{monthly}',a.monthly):T.aiNone)+(a.packLeft?T.aiPack.replace('{n}',a.packLeft):''),'fb-note',ai);
     const f=el('form',null,'fb-ai-form',ai),lab=el('label',T.aiSet+' ',null,f),inp=el('input',null,null,lab);
     inp.type='number';inp.min='0';inp.max='5000';inp.step='1';inp.inputMode='numeric';inp.placeholder=T.aiStd;inp.value=a.limit===null?'':String(a.limit);inp.dataset.fbAiLimit='';
     const sv=el('button',T.aiSave,'fb-small',f);sv.type='submit';
     f.onsubmit=ev=>{ev.preventDefault();call('owner_ai_limit',{actor:m.actor,limit:inp.value===''?null:Number(inp.value)});};}
    if(test&&m.subscription&&m.subscription.status==='active')btn(T.fail,'fb-small fb-sim',row,()=>call('owner_sim_fail_renewal',{actor:m.actor})).dataset.fbSimFail='';
   }
  }
  function give(){
   const sec=el('div',null,'fb-block',box);el('h3',T.give,null,sec);
   const f=el('form',null,'fb-form fb-grid',sec);
   const e=field(f,T.email,'email','fb_email');e.required=true;e.placeholder='naam@example.invalid';
   const lv=field(f,T.level,'select','fb_level');for(const v of ['ai','pro']){const o=el('option',T.tier[v],null,lv);o.value=v;}
   const end=field(f,T.end,'date','fb_end'),rs=field(f,T.reason,'text','fb_reason');rs.maxLength=200;
   const s=el('button',T.save,'fb-primary',f);s.type='submit';s.dataset.fbGive='';
   f.onsubmit=ev=>{ev.preventDefault();call('owner_grant',{email:e.value.trim().toLowerCase(),tier:lv.value,end:dateToMs(end.value),reason:rs.value});};
  }
  function requests(d){
   if(!d.ptRequests.length)return; // members can no longer ask; only old open requests are shown
   const sec=el('div',null,'fb-block',box);el('h3',T.pt+' ('+d.ptRequests.length+')',null,sec);
   for(const r of d.ptRequests){
    const c=el('div',null,'fb-request',sec);c.dataset.fbRequest=r.id;
    el('p',(r.name||r.actor)+' · '+day(r.at),'fb-strong',c);el('p',T.goal+': '+r.goal,null,c);
    if(r.days.length)el('p',T.days+': '+r.days.join(', '),null,c);if(r.note)el('p',T.note+': '+r.note,null,c);
    const row=el('div',null,'fb-actions',c);
    btn(T.accept,'fb-primary',row,()=>call('owner_pt_decide',{actor:r.actor,requestId:r.id,accept:true,end:null})).dataset.fbAccept='';
    btn(T.reject,null,row,()=>confirm(c,'reject',{name:r.name||r.actor},()=>call('owner_pt_decide',{actor:r.actor,requestId:r.id,accept:false,end:null}))).dataset.fbReject='';
   }
  }
  // PT only through a code (plan 2026-12-20, task 8): Youri makes it, sends it himself, the member types it in.
  function ptCodes(d,codes){
   const sec=el('div',null,'fb-block fb-pt-codes',box);el('h3',T.ptCodes,null,sec);el('p',T.ptCodesNote,'fb-note',sec);
   if(fresh){const c=el('div',null,'fb-pt-fresh',sec);c.dataset.fbPtFresh='';
    el('p',T.ptNew.replace('{label}',fresh.label),'fb-strong',c);
    const code=el('p',fresh.code,'fb-pt-code-value',c);code.dataset.fbPtCodeValue='';
    el('p',T.ptNewNote,'fb-note',c);
    const text=fresh.code;btn(T.ptCopy,'fb-small',c,async()=>{try{await globalThis.navigator.clipboard.writeText(text);say(T.ptCopied,'ok');}catch{say(text,'ok');}}).dataset.fbPtCopy='';
    fresh=null;}
   const f=el('form',null,'fb-form fb-pt-form',sec);
   const label=field(f,T.ptLabel,'text','fb_pt_label');label.required=true;label.maxLength=80;
   const wl=el('label',null,'fb-check',f),wp=el('input',null,null,wl);wp.type='checkbox';wp.name='fb_pt_pkg';el('span',T.ptWithPkg,null,wl);
   const pk=el('div',null,'fb-grid',f);pk.hidden=true;
   const text=field(pk,T.ptText,'text','fb_pt_text');text.value='Personal training';text.maxLength=120;
   const price=field(pk,T.ptPrice,'number','fb_pt_price');price.min='0.01';price.step='0.01';
   const cyc=field(pk,T.ptCycle,'select','fb_pt_cycle');for(const [v,l] of [['4w',T.ptCycle4w],['month',T.ptCycleMonth]]){const o=el('option',l,null,cyc);o.value=v;}
   wp.onchange=()=>{pk.hidden=!wp.checked;price.required=wp.checked;};
   const s=el('button',T.ptCreate,'fb-primary',f);s.type='submit';s.dataset.fbPtCreate='';
   f.onsubmit=async ev=>{ev.preventDefault();if(busy||!alive)return;busy=true;s.disabled=true;
    const input={label:label.value.trim(),package:wp.checked?{text:text.value.trim(),price:Math.round(Number(price.value)*100),cycle:cyc.value}:null};
    try{const r=await request('owner_pt_code_create',input);if(!alive)return;
     if(!r||r.ok===false){say(T.errors[r?.code]||T.failed,'error');s.disabled=false;return;}
     fresh={code:r.code,label:input.label};await load(T.done);}
    catch{if(alive){say(T.failed,'error');s.disabled=false;}}
    finally{busy=false;}};
   if(!codes.length){el('p',T.ptNone,'fb-note',sec);return;}
   const names=new Map(d.members.map(m=>[m.actor,m.name||m.actor])),t=Date.now();
   const ul=el('ul',null,'fb-list',sec);
   for(const c of codes){const li=el('li',null,null,ul);li.dataset.fbPtCode=c.id;
    const st=c.usedBy?'used':c.revoked?'revoked':c.expires<=t?'expired':'open';li.dataset.fbPtState=st;
    el('strong',c.label,null,li);
    el('span',' · '+(c.package?c.package.text+' '+eur(c.package.price)+' '+T.ptPer[c.package.cycle]:T.ptNoPkg)+' · '+
     (st==='used'?T.ptUsed.replace('{name}',names.get(c.usedBy)||'een lid').replace('{date}',day(c.usedAt)):st==='revoked'?T.ptRevoked:st==='expired'?T.ptExpired:T.ptOpen.replace('{date}',day(c.expires))),null,li);
    if(st==='open')btn(T.ptRevoke,'fb-small',li,()=>confirm(li,'ptCode',{name:c.label},()=>call('owner_pt_code_revoke',{id:c.id}))).dataset.fbPtRevoke='';}
  }
  // Cadeaucodes geven gratis dagen (billing_v1/dagen.cjs); werkt los van Stripe, Apple en Google.
  function gifts(d){
   const sec=el('div',null,'fb-block',box);el('h3',T.gifts,null,sec);el('p',T.giftsNote,'fb-note',sec);
   const list=d.giftCodes||[];
   if(!list.length)el('p',T.noGifts,'fb-note',sec);
   else{const ul=el('ul',null,'fb-list',sec);for(const c of list){const li=el('li',null,null,ul);li.dataset.fbGiftCode=c.code;
    el('strong',c.code,null,li);
    el('span',' · '+daysText(c.days,c.tier)+' · '+T.giftUsed.replace('{n}',c.used).replace('{max}',c.max)+(c.expiresAt?' · '+T.until+' '+day(c.expiresAt):'')+' · '+(c.active?T.active:T.paused),null,li);
    btn(c.active?T.pause:T.activate,'fb-small',li,()=>call('owner_gift_code_pause',{code:c.code,active:!c.active})).dataset.fbGiftToggle='';}}
   const f=el('form',null,'fb-form fb-grid',sec);f.dataset.fbGift='';
   const code=field(f,T.code,'text','fb_gift_code');code.required=true;code.pattern='[A-Za-z0-9]{3,20}';code.maxLength=20;
   const tier=field(f,T.giftTier,'select','fb_gift_tier');for(const v of ['ai','pro']){const o=el('option',T.tier[v],null,tier);o.value=v;}
   const days=field(f,T.giftDays,'number','fb_gift_days');days.required=true;days.min='1';days.max='90';days.step='1';days.value='14';
   const max=field(f,T.giftMax,'number','fb_gift_max');max.required=true;max.min='1';max.max='1000';max.step='1';max.value='100';
   const exp=field(f,T.expires,'date','fb_gift_expires');
   const s=el('button',T.giftCreate,'fb-primary',f);s.type='submit';
   f.onsubmit=ev=>{ev.preventDefault();call('owner_gift_code_create',{code:code.value.trim().toUpperCase(),tier:tier.value,days:Number(days.value),max:Number(max.value),expiresAt:dateToMs(exp.value)});};
  }
  function coupons(d){
   const sec=el('div',null,'fb-block',box);el('h3',T.coupons,null,sec);
   if(!d.coupons.length)el('p',T.noCoupons,'fb-note',sec);
   else{const ul=el('ul',null,'fb-list',sec);for(const c of d.coupons){const li=el('li',null,null,ul);li.dataset.fbCoupon=c.code;
    el('strong',c.code,null,li);
    el('span',' · '+(c.percent_off?c.percent_off+'%':eur(c.amount_off))+' · '+(c.duration==='once'?T.once:c.duration==='forever'?T.forever:c.months+' mnd')+' · '+c.plans.map(p=>T.tier[p]).join(', ')+(c.expires_at?' · '+T.until+' '+day(c.expires_at):'')+' · '+(c.active?T.active:T.paused),null,li);
    btn(c.active?T.pause:T.activate,'fb-small',li,()=>call('owner_coupon_pause',{code:c.code,active:!c.active})).dataset.fbCouponToggle='';}}
   if(d.betalen==='winkels'){el('p',T.storeCoupons,'fb-note',sec);return;} // Stripe-kortingen bestaan niet in de winkels
   const f=el('form',null,'fb-form fb-grid',sec);
   const code=field(f,T.code,'text','fb_code');code.required=true;code.pattern='[A-Za-z0-9]{3,20}';code.maxLength=20;
   const kind=field(f,T.kind,'select','fb_kind');for(const [v,l] of [['pct',T.pct],['amt',T.amt]]){const o=el('option',l,null,kind);o.value=v;}
   const val=field(f,T.value,'number','fb_value');val.required=true;val.min='1';val.step='1';
   const dur=field(f,T.duration,'select','fb_duration');for(const [v,l] of [['once',T.once],['repeating',T.repeating],['forever',T.forever]]){const o=el('option',l,null,dur);o.value=v;}
   const months=field(f,T.months,'number','fb_months');months.min='1';months.max='36';months.value='1';
   const max=field(f,T.max,'number','fb_max');max.min='1';
   const exp=field(f,T.expires,'date','fb_expires');
   const fs=el('fieldset',null,'fb-days',f);el('legend',T.plans,null,fs);
   for(const p of ['ai','pro']){const l=el('label',null,'fb-day',fs),c=el('input',null,null,l);c.type='checkbox';c.value=p;c.checked=true;el('span',T.tier[p],null,l);}
   const s=el('button',T.create,'fb-primary',f);s.type='submit';s.dataset.fbCreateCoupon='';
   f.onsubmit=ev=>{ev.preventDefault();const n=Number(val.value);
    call('owner_coupon_create',{code:code.value.trim().toUpperCase(),percentOff:kind.value==='pct'?n:null,amountOff:kind.value==='amt'?Math.round(n*100):null,
     duration:dur.value,months:dur.value==='repeating'?Number(months.value):null,maxRedemptions:max.value?Number(max.value):null,expiresAt:dateToMs(exp.value),
     plans:[...fs.querySelectorAll('input:checked')].map(c=>c.value)});};
  }
  function outbox(d){
   // E-mail on (billing_v1/mailer.cjs): member mails really go out; each shows whether it did.
   const on=d.mail?.mode==='brevo';
   const sec=el('details',null,'fb-block',box);el('summary',(on?T.outboxOn:T.outbox)+' ('+d.outbox.length+')',null,sec);
   el('p',on?T.outboxOnNote:T.outboxNote,'fb-note',sec);
   const state=m=>({sent:T.mailSent,failed:T.mailFailed,sending:T.mailSending,skipped:T.mailSkipped})[m.delivery?.status]||T.mailAppOnly;
   if(!d.outbox.length){el('p',T.noMail,'fb-note',sec);return;}
   for(const m of d.outbox){const c=el('div',null,'fb-mail',sec);c.dataset.fbMail=m.kind;el('p',day(m.at)+' · aan '+(m.toName||'Youri')+' · '+m.subject,'fb-strong',c);if(on)el('p',state(m),'fb-note',c);el('pre',m.body,null,c);
    const text=m.subject+'\n\n'+m.body;
    btn(T.mailCopy,'fb-small',c,async()=>{try{await globalThis.navigator.clipboard.writeText(text);say(T.ptCopied,'ok');}catch{say(T.failed,'error');}}).dataset.fbMailCopy='';}
  }
  // AI costs of all members together against Youri's month limit: shown from 80%.
  function aiTotal(d){
   const a=d.aiTotal;if(!a||!a.capMicro||!a.warn)return;
   const eurM=x=>eur(Math.round(x/10000));
   const w=el('div',null,'fb-block fb-ai-total'+(a.reached?' fb-ai-total-reached':''),box);w.dataset.fbAiTotal='';w.setAttribute('role','status');
   el('p',T.aiTotal.replace('{used}',eurM(a.micro)).replace('{cap}',eurM(a.capMicro)).replace('{pct}',String(Math.round(100*a.micro/a.capMicro))),'fb-strong',w);
   el('p',a.reached?T.aiTotalReached:T.aiTotalWarn,'fb-note',w);
  }
  // What members pay (testronde 3: Instellingen said prices were here, but they were not).
  function prices(d,mode){
   const p=d.prices;if(!p)return;
   const sec=el('div',null,'fb-block fb-prices',box);el('h3',T.prices,null,sec);const ul=el('ul',null,'fb-list',sec);
   for(const [k,n] of [['pro','Pro'],['ai','Youri AI']])if(p[k])el('li',T.priceRow(n,eur(p[k].month),eur(p[k].year)),null,ul);
   if(p.trialDays)el('li',T.priceTrial(p.trialDays),null,ul);
   el('p',T.priceNote,'fb-note',sec);
   if(mode!=='sim')el('p',T.testOnlySim,'fb-note',sec);
  }
  function sim(){
   const sec=el('div',null,'fb-block fb-sim',box);el('h3',T.sim,null,sec);el('p',T.simNote,'fb-note',sec);
   const row=el('div',null,'fb-actions',sec);
   for(const n of [7,30,365])btn(T.adv.replace('{n}',n),'fb-small',row,()=>call('owner_sim_advance',{days:n})).dataset.fbSimAdvance=String(n);
  }
  async function load(msg){
   const [d,pc]=await Promise.all([request('owner_overview',{}),request('owner_pt_codes',{})]);if(!alive)return;
   if(!d||d.ok===false){box.textContent=T.errors[d?.code]||T.failed;return;}
   box.replaceChildren();el('h2',T.title,null,box);
   const mode=['sim','sandbox','live'].includes(d.payments?.mode)?d.payments.mode:'sim';
   const bar=el('p',T.mode[mode],'fb-mode fb-mode-'+(mode==='live'?'live':'test'),box);bar.dataset.fbMode=mode;bar.setAttribute('role','note');
   aiTotal(d);prices(d,mode);
   ptCodes(d,pc&&pc.ok?pc.codes:[]);requests(d);members(d);give();gifts(d);coupons(d);outbox(d);if(d.payments?.testTools===true)sim();
   if(msg)say(msg,'ok');
  }
  box.textContent=T.loading;load().catch(()=>{if(alive)box.textContent=T.failed;});
  return {destroy(){alive=false;host.replaceChildren();}};
 }
 return {create,words:T};
});
