'use strict';
// Groei (growth_v1) in the browser: display + controller only. The server counts
// training months, decides rewards and checks invite codes.
//  - member(): card "Loyaliteitskorting" + block "Nodig een vriend uit" (Instellingen)
//  - codeField(): "Heb je een code van een vriend?" on the intake welcome step
//  - owner(): list "Beloningen" in Beheer, with Intrekken for unused rewards
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZGrowth=api;})(globalThis,()=>{
 // Member texts [nl, en, de] (2026-12-22: the card also lives in Profiel of the member app, which speaks three languages).
 const W={
  loyaltyTitle:['Loyaliteitskorting','Loyalty discount','Treuerabatt'],
  progress:['{counted} van {step} trainingsmaanden · nog {left} tot {prize}','{counted} of {step} training months · {left} to go until {prize}','{counted} von {step} Trainingsmonaten · noch {left} bis {prize}'],
  month:['Deze maand: {weeks} van 4 weken getraind','This month: trained {weeks} of 4 weeks','Diesen Monat: {weeks} von 4 Wochen trainiert'],
  rule:['Een maand telt als je in minstens 3 van de 4 weken traint.','A month counts when you train in at least 3 of the 4 weeks.','Ein Monat zählt, wenn du in mindestens 3 der 4 Wochen trainierst.'],
  free:['Loyaliteitskorting krijg je zodra je een abonnement hebt.','You get a loyalty discount once you have a subscription.','Treuerabatt bekommst du, sobald du ein Abo hast.'],
  newsCredit:['Gefeliciteerd! Je hebt {percent}% korting verdiend op je volgende maand.','Congratulations! You earned {percent}% off your next month.','Glückwunsch! Du hast {percent}% Rabatt auf deinen nächsten Monat verdient.'],
  newsFree:['Gefeliciteerd! Je hebt een gratis maand verdiend.','Congratulations! You earned a free month.','Glückwunsch! Du hast einen Gratismonat verdient.'],
  newsExtend:['Gefeliciteerd! Je abonnement loopt {days} dagen langer, gratis.','Congratulations! Your subscription runs {days} days longer, for free.','Glückwunsch! Dein Abo läuft {days} Tage länger, gratis.'],
  newsGrant:['Je hebt {days} dagen Youri AI gekregen. Heb je al een abonnement op Youri AI? Dan staan ze klaar voor als dat stopt.','You got {days} days of Youri AI. Already subscribed to Youri AI? Then they are saved for when that ends.','Du hast {days} Tage Youri AI bekommen. Hast du schon ein Youri-AI-Abo? Dann warten sie, bis es endet.'],
  prizeDays:['{d} dagen Youri AI gratis','{d} free days of Youri AI','{d} Tage Youri AI gratis'],
  prizeFree:['een gratis maand','a free month','einem Gratismonat'],prizePct:['{p}% korting','{p}% discount','{p}% Rabatt'],
  inviteTitle:['Nodig een vriend uit','Invite a friend','Freund einladen'],
  inviteText:['Jullie krijgen allebei 14 dagen Youri AI als je vriend de intake afrondt en de eerste training doet.','You both get 14 days of Youri AI when your friend finishes the intake and does the first workout.','Ihr bekommt beide 14 Tage Youri AI, wenn dein Freund das Intake abschließt und das erste Training macht.'],
  yourCode:['Jouw code','Your code','Dein Code'],copy:['Code kopiëren','Copy code','Code kopieren'],share:['Delen','Share','Teilen'],copied:['Code gekopieerd.','Code copied.','Code kopiert.'],
  shareText:['Train met mij mee bij Fit Met Zorge. Vul bij de intake mijn code {code} in, dan krijgen we allebei 14 dagen Youri AI.','Train with me at Fit Met Zorge. Enter my code {code} at the intake and we both get 14 days of Youri AI.','Trainiere mit mir bei Fit Met Zorge. Gib beim Intake meinen Code {code} ein, dann bekommen wir beide 14 Tage Youri AI.'],
  codeLabel:['Heb je een code van een vriend?','Do you have a code from a friend?','Hast du einen Code von einem Freund?'],codeUse:['Code gebruiken','Use code','Code verwenden'],
  codeOk:['Gelukt. Rond de intake af en doe je eerste training, dan krijgen jullie allebei 14 dagen Youri AI.','Done. Finish the intake and do your first workout, then you both get 14 days of Youri AI.','Geschafft. Schließ das Intake ab und mach dein erstes Training, dann bekommt ihr beide 14 Tage Youri AI.'],
  codeSaved:['Je code van een vriend is ingevuld.','Your friend\'s code has been entered.','Der Code deines Freundes ist eingetragen.'],
  failed:['Dat lukte niet. Probeer het opnieuw.','That did not work. Please try again.','Das hat nicht geklappt. Bitte versuch es nochmal.'],
  errors:{code_unknown:['Deze code bestaat niet.','This code does not exist.','Diesen Code gibt es nicht.'],code_own:['Je eigen code kun je niet gebruiken.','You cannot use your own code.','Deinen eigenen Code kannst du nicht verwenden.'],
   code_not_new:['Een code kun je alleen bij een nieuw account gebruiken.','A code can only be used with a new account.','Einen Code kannst du nur bei einem neuen Konto verwenden.'],
   reward_used:['Deze beloning is al gegeven en kan niet meer worden ingetrokken.','This reward was already given and can no longer be withdrawn.','Diese Belohnung wurde schon vergeben und kann nicht mehr zurückgezogen werden.'],
   owner_only:['Alleen voor de eigenaar.','Owner only.','Nur für den Inhaber.']}
 };
 // Texts in one language (0 nl, 1 en, 2 de); T is the Dutch set (owner screen and the classic screens).
 const lang=x=>{const n=Number(typeof x==='function'?x():x);return [0,1,2].includes(n)?n:0;};
 const words=l=>{const o={};for(const [k,v] of Object.entries(W))o[k]=k==='errors'?Object.fromEntries(Object.entries(v).map(([e,x])=>[e,x[l]])):v[l];return o;};
 const T={...words(0),
  rewardsTitle:'Beloningen',none:'Nog geen beloningen.',revoke:'Intrekken',revoked:'Ingetrokken.',
  cols:['Lid','Soort','Waarde','Status'],
  kind:{loyalty:'Loyaliteitskorting',referral_inviter:'Vriend uitgenodigd',referral_friend:'Uitgenodigd door vriend'},
  status:{earned:'Verdiend',used:'Gegeven',revoked:'Ingetrokken'}
 };
 const fill=(s,v)=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
 const eur=c=>'€ '+(c/100).toFixed(2).replace('.',',');
 const prize=(p,t=T,d=null)=>d?fill(t.prizeDays,{d}):p===100?t.prizeFree:fill(t.prizePct,{p});
 const tl=l=>l?words(lang(l)):T;
 // Pure text builders (tested in node).
 function progressLine(l,lg=0){const t=tl(lg);if(!l||!l.next)return null;return fill(t.progress,{counted:l.counted,step:l.next.step,left:l.next.left,prize:prize(l.next.percent,t,l.next.days)});}
 function monthLine(l,lg=0){return l&&l.current?fill(tl(lg).month,{weeks:l.current.weeksTrained}):null;}
 function newsLine(r,lg=0){const t=tl(lg);
  if(r.form==='credit')return r.percent===100?t.newsFree:fill(t.newsCredit,{percent:r.percent??50});
  if(r.form==='extend')return fill(t.newsExtend,{days:r.days});
  return fill(t.newsGrant,{days:r.days??14});
 }
 const value=r=>r.form==='credit'?eur(r.cents):r.form==='extend'?r.days+' dagen langer':r.days+' dagen Youri AI';
 const canRevoke=r=>r.status==='earned';
 const errorText=(code,lg=0)=>{const t=tl(lg);return t.errors[code]||t.failed;};

 function kit(document){
  const el=(tag,text,cls,parent)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  const btn=(text,cls,parent,fn)=>{const b=el('button',text,cls,parent);b.type='button';b.onclick=fn;return b;};
  return {el,btn};
 }
 function statusLine(box,el){let s=box.querySelector('[data-fgr-status]');if(!s){s=el('p','','fgr-status',box);s.dataset.fgrStatus='';s.setAttribute('role','status');s.setAttribute('aria-live','polite');}return (text,kind='')=>{s.textContent=text;s.dataset.kind=kind;};}

 // language: 0/1/2 or a function returning it (the member app); without it Dutch, as before.
 function member({document,host,request,language=0}){
  let alive=true;const {el,btn}=kit(document);const L=()=>lang(language),T=words(L());
  const box=el('section',null,'fmz-growth',host);box.dataset.growth='member';
  async function load(){
   let d;try{d=await request('growth_read',{});}catch{d=null;}
   if(!alive)return;box.replaceChildren();
   if(!d||d.ok===false){el('p',T.failed,'fgr-note',box);return;}
   const card=el('div',null,'fgr-card',box);el('h3',T.loyaltyTitle,'fgr-h',card);
   for(const r of d.news||[])el('p',newsLine(r,L()),'fgr-news',card);
   if(d.loyalty.paying){
    const p=progressLine(d.loyalty,L());if(p)el('p',p,'fgr-progress',card);
    if(d.loyalty.next){const bar=el('div',null,'fgr-bar',card);bar.setAttribute('role','img');bar.setAttribute('aria-label',p||'');
     const n=d.loyalty.next.step,prev=n>12?n-6:[0,2,6].filter(s=>s<n).pop();
     el('span',null,null,bar).style.width=Math.max(0,Math.min(100,Math.round((d.loyalty.counted-prev)/(n-prev)*100)))+'%';}
    const m=monthLine(d.loyalty,L());if(m)el('p',m,'fgr-note',card);
    el('p',T.rule,'fgr-note',card);
   }else el('p',T.free,'fgr-note',card);
   const inv=el('div',null,'fgr-card',box);el('h3',T.inviteTitle,'fgr-h',inv);el('p',T.inviteText,null,inv);
   const c=el('p',null,'fgr-code',inv);el('span',T.yourCode+': ',null,c);el('strong',d.code,null,c);
   const row=el('div',null,'fgr-actions',inv);const say=statusLine(box,el);
   btn(T.copy,'fgr-primary',row,async()=>{try{await globalThis.navigator.clipboard.writeText(d.code);say(T.copied,'ok');}catch{say(d.code);}});
   const text=fill(T.shareText,{code:d.code}),url=(globalThis.location?.origin||'')+'/?code='+d.code;
   if(globalThis.navigator?.share)btn(T.share,'fgr-secondary',row,()=>globalThis.navigator.share({title:'Fit Met Zorge',text,url}).catch(()=>{}));
   // A new member who skipped it at the intake can still enter a friend's code here.
   if(d.referral.canEnter||d.referral.status)codeField({document,host:inv,request,data:d,language});
  }
  load();
  return {destroy(){alive=false;host.replaceChildren();}};
 }

 // On the intake welcome step. A ?code=XXXXXX in the address prefills it.
 function codeField({document,host,request,data=null,language=0}){
  let alive=true;const {el,btn}=kit(document);const T=words(lang(language));
  const box=el('div',null,'fmz-growth fgr-codefield',host);
  (async()=>{
   let d=data;if(!d)try{d=await request('growth_read',{});}catch{return;}
   if(!alive||!d||d.ok===false)return;
   if(d.referral.status){el('p',T.codeSaved,'fgr-note',box);return;}
   if(!d.referral.canEnter||globalThis.FMZWinkel?.inApp?.(globalThis))return; // gratis dagen via een code: alleen in de browser (Apple 3.1.1)
   const id='fgr-code-'+Math.random().toString(36).slice(2,8);
   const label=el('label',T.codeLabel,null,box);label.htmlFor=id;
   const input=el('input',null,'fgr-input',box);input.id=id;input.maxLength=6;input.autocomplete='off';input.setAttribute('autocapitalize','characters');
   try{const q=new URLSearchParams(globalThis.location?.search||'').get('code');if(q)input.value=q.toUpperCase().slice(0,6);}catch{}
   const say=statusLine(box,el);
   btn(T.codeUse,'fgr-secondary',box,async()=>{
    const r=await request('growth_code_enter',{code:input.value}).catch(()=>null);if(!alive)return;
    if(r&&r.ok){box.replaceChildren();el('p',T.codeOk,'fgr-note',box);}else say(errorText(r?.code,language),'error');
   });
  })();
  return {destroy(){alive=false;box.remove();}};
 }

 function owner({document,host,request}){
  let alive=true;const {el,btn}=kit(document);
  const box=el('section',null,'fmz-growth',host);box.dataset.growth='owner';
  async function load(msg){
   let d;try{d=await request('growth_owner_overview',{});}catch{d=null;}
   if(!alive)return;box.replaceChildren();el('h3',T.rewardsTitle,'fgr-h',box);
   if(!d||d.ok===false){el('p',errorText(d?.code),'fgr-note',box);return;}
   if(!d.rewards.length)el('p',T.none,'fgr-note',box);
   else{const tb=el('table',null,'fgr-table',box),hr=el('tr',null,null,el('thead',null,null,tb));for(const c of T.cols)el('th',c,null,hr);el('th','',null,hr);
    const body=el('tbody',null,null,tb);
    for(const r of d.rewards){const tr=el('tr',null,null,body);
     el('td',r.name,null,tr);el('td',T.kind[r.kind]+(r.percent?' '+r.percent+'%':''),null,tr);el('td',value(r),null,tr);el('td',T.status[r.status],null,tr);
     const act=el('td',null,null,tr);
     if(canRevoke(r))btn(T.revoke,'fgr-secondary',act,async()=>{const x=await request('growth_owner_revoke',{actor:r.actor,id:r.id}).catch(()=>null);if(alive)load(x&&x.ok?T.revoked:errorText(x?.code));});}}
   if(msg)statusLine(box,el)(msg);
  }
  load();
  return {destroy(){alive=false;host.replaceChildren();}};
 }
 return Object.freeze({member,codeField,owner,progressLine,monthLine,newsLine,canRevoke,errorText,value,T,W});
});
