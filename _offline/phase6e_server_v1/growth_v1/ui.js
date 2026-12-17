'use strict';
// Groei (growth_v1) in the browser: display + controller only. The server counts
// training months, decides rewards and checks invite codes.
//  - member(): card "Loyaliteitskorting" + block "Nodig een vriend uit" (Instellingen)
//  - codeField(): "Heb je een code van een vriend?" on the intake welcome step
//  - owner(): list "Beloningen" in Beheer, with Intrekken for unused rewards
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZGrowth=api;})(globalThis,()=>{
 const T={
  loyaltyTitle:'Loyaliteitskorting',
  progress:'{counted} van {step} trainingsmaanden · nog {left} tot {prize}',
  month:'Deze maand: {weeks} van 4 weken getraind',
  rule:'Een maand telt als je in minstens 3 van de 4 weken traint.',
  free:'Loyaliteitskorting krijg je zodra je een abonnement hebt.',
  newsCredit:'Gefeliciteerd! Je hebt {percent}% korting verdiend op je volgende maand.',
  newsFree:'Gefeliciteerd! Je hebt een gratis maand verdiend.',
  newsExtend:'Gefeliciteerd! Je abonnement loopt {days} dagen langer, gratis.',
  newsGrant:'Je hebt 14 dagen Youri AI gekregen.',
  inviteTitle:'Nodig een vriend uit',
  inviteText:'Jullie krijgen allebei 14 dagen Youri AI als je vriend de intake afrondt en de eerste training doet.',
  yourCode:'Jouw code',copy:'Code kopiëren',share:'Delen',copied:'Code gekopieerd.',
  shareText:'Train met mij mee bij Fit Met Zorge. Vul bij de intake mijn code {code} in, dan krijgen we allebei 14 dagen Youri AI.',
  codeLabel:'Heb je een code van een vriend?',codeUse:'Code gebruiken',codeOk:'Gelukt. Rond de intake af en doe je eerste training, dan krijgen jullie allebei 14 dagen Youri AI.',
  codeSaved:'Je code van een vriend is ingevuld.',
  rewardsTitle:'Beloningen',none:'Nog geen beloningen.',revoke:'Intrekken',revoked:'Ingetrokken.',
  cols:['Lid','Soort','Waarde','Status'],
  kind:{loyalty:'Loyaliteitskorting',referral_inviter:'Vriend uitgenodigd',referral_friend:'Uitgenodigd door vriend'},
  status:{earned:'Verdiend',used:'Gegeven',revoked:'Ingetrokken'},
  failed:'Dat lukte niet. Probeer het opnieuw.',
  errors:{code_unknown:'Deze code bestaat niet.',code_own:'Je eigen code kun je niet gebruiken.',code_not_new:'Een code kun je alleen bij een nieuw account gebruiken.',
   reward_used:'Deze beloning is al gegeven en kan niet meer worden ingetrokken.',owner_only:'Alleen voor de eigenaar.'}
 };
 const fill=(s,v)=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
 const eur=c=>'€ '+(c/100).toFixed(2).replace('.',',');
 const prize=p=>p===100?'een gratis maand':p+'% korting';
 // Pure text builders (tested in node).
 function progressLine(l){if(!l||!l.next)return null;return fill(T.progress,{counted:l.counted,step:l.next.step,left:l.next.left,prize:prize(l.next.percent)});}
 function monthLine(l){return l&&l.current?fill(T.month,{weeks:l.current.weeksTrained}):null;}
 function newsLine(r){
  if(r.form==='credit')return r.percent===100?T.newsFree:fill(T.newsCredit,{percent:r.percent??50});
  if(r.form==='extend')return fill(T.newsExtend,{days:r.days});
  return T.newsGrant;
 }
 const value=r=>r.form==='credit'?eur(r.cents):r.form==='extend'?r.days+' dagen langer':r.days+' dagen Youri AI';
 const canRevoke=r=>r.status==='earned';
 const errorText=code=>T.errors[code]||T.failed;

 function kit(document){
  const el=(tag,text,cls,parent)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  const btn=(text,cls,parent,fn)=>{const b=el('button',text,cls,parent);b.type='button';b.onclick=fn;return b;};
  return {el,btn};
 }
 function statusLine(box,el){let s=box.querySelector('[data-fgr-status]');if(!s){s=el('p','','fgr-status',box);s.dataset.fgrStatus='';s.setAttribute('role','status');s.setAttribute('aria-live','polite');}return (text,kind='')=>{s.textContent=text;s.dataset.kind=kind;};}

 function member({document,host,request}){
  let alive=true;const {el,btn}=kit(document);
  const box=el('section',null,'fmz-growth',host);box.dataset.growth='member';
  async function load(){
   let d;try{d=await request('growth_read',{});}catch{d=null;}
   if(!alive)return;box.replaceChildren();
   if(!d||d.ok===false){el('p',T.failed,'fgr-note',box);return;}
   const card=el('div',null,'fgr-card',box);el('h3',T.loyaltyTitle,'fgr-h',card);
   for(const r of d.news||[])el('p',newsLine(r),'fgr-news',card);
   if(d.loyalty.paying){
    const p=progressLine(d.loyalty);if(p)el('p',p,'fgr-progress',card);
    if(d.loyalty.next){const bar=el('div',null,'fgr-bar',card);bar.setAttribute('role','img');bar.setAttribute('aria-label',p||'');
     const n=d.loyalty.next.step,prev=n>12?n-6:[0,2,6].filter(s=>s<n).pop();
     el('span',null,null,bar).style.width=Math.max(0,Math.min(100,Math.round((d.loyalty.counted-prev)/(n-prev)*100)))+'%';}
    const m=monthLine(d.loyalty);if(m)el('p',m,'fgr-note',card);
    el('p',T.rule,'fgr-note',card);
   }else el('p',T.free,'fgr-note',card);
   const inv=el('div',null,'fgr-card',box);el('h3',T.inviteTitle,'fgr-h',inv);el('p',T.inviteText,null,inv);
   const c=el('p',null,'fgr-code',inv);el('span',T.yourCode+': ',null,c);el('strong',d.code,null,c);
   const row=el('div',null,'fgr-actions',inv);const say=statusLine(box,el);
   btn(T.copy,'fgr-primary',row,async()=>{try{await globalThis.navigator.clipboard.writeText(d.code);say(T.copied,'ok');}catch{say(d.code);}});
   const text=fill(T.shareText,{code:d.code}),url=(globalThis.location?.origin||'')+'/?code='+d.code;
   if(globalThis.navigator?.share)btn(T.share,'fgr-secondary',row,()=>globalThis.navigator.share({title:'Fit Met Zorge',text,url}).catch(()=>{}));
   // A new member who skipped it at the intake can still enter a friend's code here.
   if(d.referral.canEnter||d.referral.status)codeField({document,host:inv,request,data:d});
  }
  load();
  return {destroy(){alive=false;host.replaceChildren();}};
 }

 // On the intake welcome step. A ?code=XXXXXX in the address prefills it.
 function codeField({document,host,request,data=null}){
  let alive=true;const {el,btn}=kit(document);
  const box=el('div',null,'fmz-growth fgr-codefield',host);
  (async()=>{
   let d=data;if(!d)try{d=await request('growth_read',{});}catch{return;}
   if(!alive||!d||d.ok===false)return;
   if(d.referral.status){el('p',T.codeSaved,'fgr-note',box);return;}
   if(!d.referral.canEnter)return;
   const id='fgr-code-'+Math.random().toString(36).slice(2,8);
   const label=el('label',T.codeLabel,null,box);label.htmlFor=id;
   const input=el('input',null,'fgr-input',box);input.id=id;input.maxLength=6;input.autocomplete='off';input.setAttribute('autocapitalize','characters');
   try{const q=new URLSearchParams(globalThis.location?.search||'').get('code');if(q)input.value=q.toUpperCase().slice(0,6);}catch{}
   const say=statusLine(box,el);
   btn(T.codeUse,'fgr-secondary',box,async()=>{
    const r=await request('growth_code_enter',{code:input.value}).catch(()=>null);if(!alive)return;
    if(r&&r.ok){box.replaceChildren();el('p',T.codeOk,'fgr-note',box);}else say(errorText(r?.code),'error');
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
 return Object.freeze({member,codeField,owner,progressLine,monthLine,newsLine,canRevoke,errorText,value,T});
});
