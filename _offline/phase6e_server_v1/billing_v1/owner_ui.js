'use strict';
// Beheer (owner = Youri only): members and their access, Personal Coaching
// requests, discount codes, the local mail outbox and (local test only) the
// simulated clock. The server refuses every owner operation for anyone else.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZBillingOwner=api;})(globalThis,()=>{
 const T={
  title:'Beheer: abonnementen en toegang',
  members:'Leden',none:'Nog geen leden.',
  tier:{free:'Gratis',pro:'Pro',ai:'Youri AI'},
  source:{trial:'proefperiode',subscription:'betaald',complimentary:'gratis van jou',personal_coaching:'Personal Coaching'},
  flag:{paying_and_free:'Betaalt én heeft gratis toegang',past_due:'Betaling mislukt',trial_ended:'Proef voorbij'},
  until:'tot',unlimited:'onbeperkt',
  give:'Gratis toegang geven',email:'E-mail van het lid',level:'Niveau',end:'Einddatum (leeg = onbeperkt)',reason:'Reden (alleen voor jou)',save:'Toegang geven',
  revoke:'Intrekken',stopPaid:'Betaald abonnement stoppen',ptAdd:'Personal Coaching geven',
  pt:'Oude aanvragen Personal Coaching',noPt:'Geen open aanvragen.',
  ptCodes:'Personal Coaching: PT-codes',ptCodesNote:'Maak een code en stuur hem zelf naar je klant. De code is 30 dagen geldig en werkt één keer.',
  ptLabel:'Voor wie (naam of omschrijving)',ptWithPkg:'Met pakket (komt in Geld bij je klanten)',ptText:'Omschrijving',ptPrice:'Prijs in euro',
  ptCycle:'Hoe vaak',ptCycle4w:'Elke 4 weken',ptCycleMonth:'Elke maand',ptCreate:'PT-code maken',
  ptNew:'Nieuwe PT-code voor {label}:',ptNewNote:'Je ziet deze code maar één keer. Kopieer hem en stuur hem naar je klant.',ptCopy:'Kopieer',ptCopied:'Gekopieerd.',
  ptNone:'Nog geen PT-codes.',ptOpen:'open tot {date}',ptUsed:'gebruikt door {name} op {date}',ptRevoked:'ingetrokken',ptExpired:'verlopen',ptRevoke:'Intrekken',
  ptNoPkg:'zonder pakket',ptPer:{'4w':'per 4 weken',month:'per maand'},accept:'Accepteren',reject:'Afwijzen',goal:'Doel',days:'Dagen',note:'Toelichting',
  coupons:'Kortingscodes',noCoupons:'Nog geen kortingscodes.',code:'Code (hoofdletters en cijfers)',kind:'Soort korting',pct:'Percentage',amt:'Bedrag in euro',
  value:'Hoeveel',duration:'Hoe lang',once:'Alleen eerste betaling',repeating:'Aantal maanden',forever:'Altijd',months:'Maanden',
  max:'Maximaal aantal keer (leeg = onbeperkt)',expires:'Geldig tot (leeg = altijd)',plans:'Geldt voor',create:'Kortingscode maken',
  pause:'Pauzeren',activate:'Weer aanzetten',active:'actief',paused:'gepauzeerd',
  outbox:'Verstuurde e-mails (lokaal, niet echt verstuurd)',noMail:'Nog geen e-mails.',
  sim:'Testen (alleen lokaal)',simNote:'Laat de tijd vooruitlopen om verlengingen, einde proef en herinneringen te zien.',
  aiUse:'AI: {used} van {monthly} deze maand',aiPack:' + {n} uit pakket',aiSet:'AI per maand',aiStd:'std.',aiSave:'Opslaan',aiNone:'AI: geen tegoed',
  adv:'+{n} dagen',pending:'iDEAL-betaling wacht op bevestiging',settleOk:'iDEAL bevestigen (test)',settleFail:'iDEAL laten mislukken (test)',fail:'Volgende betaling laten mislukken',
  done:'Gelukt.',failed:'Dat lukte niet. Er is niets gewijzigd.',loading:'Beheer laden…',
  errors:{owner_only:'Alleen voor de eigenaar.',request_invalid:'Controleer de invoer.',not_found:'Niet gevonden; ververs de pagina.',no_subscription:'Dit lid heeft geen actief abonnement.'}
 };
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
  async function call(op,input){
   if(busy||!alive)return;busy=true;box.querySelectorAll('button').forEach(b=>b.disabled=true);
   try{const r=await request(op,input);if(!alive)return;
    if(!r||r.ok===false){const msg=T.errors[r?.code]||T.failed;try{await load();}catch{}if(alive){box.querySelectorAll('button').forEach(b=>b.disabled=false);say(msg,'error');}return;}
    await load(T.done);onChanged();}
   catch{if(alive){box.querySelectorAll('button').forEach(b=>b.disabled=false);say(T.failed,'error');}}
   finally{busy=false;}
  }
  function members(d){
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
    for(const g of m.grants){const s=el('span',(g.kind==='personal_coaching'?'Personal Coaching':'Gratis '+T.tier[g.tier])+' '+(g.end?T.until+' '+day(g.end):T.unlimited)+(g.reason?' · '+g.reason:''),'fb-grant',row);
     btn(T.revoke,'fb-small',s,()=>call('owner_revoke',{actor:m.actor,grantId:g.id})).dataset.fbRevoke=g.id;}
    if(m.flags.includes('paying_and_free'))btn(T.stopPaid,'fb-small fb-danger-outline',row,()=>call('owner_stop_paid',{actor:m.actor})).dataset.fbStopPaid='';
    if(!m.grants.some(g=>g.kind==='personal_coaching'))btn(T.ptAdd,'fb-small',row,()=>call('owner_pt_add',{actor:m.actor,end:null})).dataset.fbPtAdd='';
    if(m.pendingPayment){el('span',T.pending,'fb-flag',head).dataset.fbFlag='pending';
     btn(T.settleOk,'fb-small fb-sim',row,()=>call('owner_sim_settle',{actor:m.actor,result:'succeeded'})).dataset.fbSettle='succeeded';
     btn(T.settleFail,'fb-small fb-sim',row,()=>call('owner_sim_settle',{actor:m.actor,result:'failed'})).dataset.fbSettle='failed';}
    // AI-tegoed: this month's use and Youri's own monthly number (empty = standard).
    if(m.aiCredit){const a=m.aiCredit,ai=el('div',null,'fb-ai-row',li);ai.dataset.fbAi=m.actor;
     el('span',(a.monthly>0?T.aiUse.replace('{used}',a.usedMonth).replace('{monthly}',a.monthly):T.aiNone)+(a.packLeft?T.aiPack.replace('{n}',a.packLeft):''),'fb-note',ai);
     const f=el('form',null,'fb-ai-form',ai),lab=el('label',T.aiSet+' ',null,f),inp=el('input',null,null,lab);
     inp.type='number';inp.min='0';inp.max='5000';inp.step='1';inp.inputMode='numeric';inp.placeholder=T.aiStd;inp.value=a.limit===null?'':String(a.limit);inp.dataset.fbAiLimit='';
     const sv=el('button',T.aiSave,'fb-small',f);sv.type='submit';
     f.onsubmit=ev=>{ev.preventDefault();call('owner_ai_limit',{actor:m.actor,limit:inp.value===''?null:Number(inp.value)});};}
    if(m.subscription&&m.subscription.status==='active')btn(T.fail,'fb-small fb-sim',row,()=>call('owner_sim_fail_renewal',{actor:m.actor})).dataset.fbSimFail='';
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
    btn(T.reject,null,row,()=>call('owner_pt_decide',{actor:r.actor,requestId:r.id,accept:false,end:null})).dataset.fbReject='';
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
    if(st==='open')btn(T.ptRevoke,'fb-small',li,()=>call('owner_pt_code_revoke',{id:c.id})).dataset.fbPtRevoke='';}
  }
  function coupons(d){
   const sec=el('div',null,'fb-block',box);el('h3',T.coupons,null,sec);
   if(!d.coupons.length)el('p',T.noCoupons,'fb-note',sec);
   else{const ul=el('ul',null,'fb-list',sec);for(const c of d.coupons){const li=el('li',null,null,ul);li.dataset.fbCoupon=c.code;
    el('strong',c.code,null,li);
    el('span',' · '+(c.percent_off?c.percent_off+'%':eur(c.amount_off))+' · '+(c.duration==='once'?T.once:c.duration==='forever'?T.forever:c.months+' mnd')+' · '+c.plans.map(p=>T.tier[p]).join(', ')+(c.expires_at?' · '+T.until+' '+day(c.expires_at):'')+' · '+(c.active?T.active:T.paused),null,li);
    btn(c.active?T.pause:T.activate,'fb-small',li,()=>call('owner_coupon_pause',{code:c.code,active:!c.active})).dataset.fbCouponToggle='';}}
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
   const sec=el('details',null,'fb-block',box);el('summary',T.outbox+' ('+d.outbox.length+')',null,sec);
   if(!d.outbox.length){el('p',T.noMail,'fb-note',sec);return;}
   for(const m of d.outbox){const c=el('div',null,'fb-mail',sec);c.dataset.fbMail=m.kind;el('p',day(m.at)+' · aan '+(m.toName||'Youri')+' · '+m.subject,'fb-strong',c);el('pre',m.body,null,c);}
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
   ptCodes(d,pc&&pc.ok?pc.codes:[]);requests(d);members(d);give();coupons(d);outbox(d);sim();
   if(msg)say(msg,'ok');
  }
  box.textContent=T.loading;load().catch(()=>{if(alive)box.textContent=T.failed;});
  return {destroy(){alive=false;host.replaceChildren();}};
 }
 return {create,words:T};
});
