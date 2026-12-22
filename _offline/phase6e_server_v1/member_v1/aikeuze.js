'use strict';
// member_v1: the Youri AI choice pop-up (Youri 2026-12-22). A member without Youri AI who taps
// Youri AI in the menu gets a pop-up: start the 30 days free (only if they never had the trial)
// or take a subscription. Text only through text nodes.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberAiChoice=api;})(globalThis,()=>{
 const T={
  title:['Youri AI, je eigen coach in de app','Youri AI, your own coach in the app','Youri AI, dein eigener Coach in der App'],
  text:['Stel al je vragen over training, voeding en herstel. Youri AI maakt schema\'s op maat en kijkt mee naar je voortgang.','Ask all your questions about training, nutrition and recovery. Youri AI makes schemas for you and follows your progress.','Stell alle Fragen zu Training, Ernährung und Erholung. Youri AI erstellt Pläne für dich und verfolgt deinen Fortschritt.'],
  trialText:['Probeer het 30 dagen gratis, met 30 AI-acties voor je hele proef om uit te proberen (een vraag kost 1, een nieuw schema 5). Je betaalt niets en het stopt vanzelf.','Try it free for 30 days, with 30 AI actions for your whole trial to try it out (a question costs 1, a new schema 5). You pay nothing and it stops by itself.','Teste es 30 Tage kostenlos, mit 30 KI-Aktionen für deine ganze Testphase zum Ausprobieren (eine Frage kostet 1, ein neuer Plan 5). Du zahlst nichts und es endet von selbst.'],
  usedText:['Je hebt de 30 dagen gratis al gebruikt. Met een abonnement ga je verder met Youri AI.','You already used the 30 free days. With a subscription you can keep using Youri AI.','Du hast die 30 Gratistage schon genutzt. Mit einem Abo nutzt du Youri AI weiter.'],
  trial:['Start 30 dagen gratis','Start 30 days free','30 Tage gratis starten'],
  subs:['Bekijk abonnementen','See subscriptions','Abos ansehen'],
  later:['Niet nu','Not now','Nicht jetzt'],
  started:['Je 30 dagen gratis zijn gestart. Welkom bij Youri AI!','Your 30 free days have started. Welcome to Youri AI!','Deine 30 Gratistage haben begonnen. Willkommen bei Youri AI!'],
  failed:['Dat lukte niet. Probeer het opnieuw.','That did not work. Please try again.','Das hat nicht geklappt. Bitte erneut versuchen.']
 };
 const tx=(c,v)=>v[c.lang]??v[0];
 // Only when billing is known and the member has no Youri AI (the owner always has it).
 const needed=(billing,isOwner)=>!!billing&&!isOwner&&billing.tier!=='ai';
 function layer(c,{img,close,done}={}){
  const {h}=c,b=c.d.billing||{},trial=b.trialAvailable===true;
  const start=async ev=>{ev.currentTarget.disabled=true;
   try{const r=await c.req('billing_trial_start',{});if(!r?.ok)throw Error();await c.load(['billing','day']);c.toast(tx(c,T.started));done();}
   catch{ev.currentTarget.disabled=false;c.toast(tx(c,T.failed),true);}};
  return h('div',{class:'rondleiding-scherm aikeuze-scherm',on:{click:ev=>{if(ev.target===ev.currentTarget)close();}}},
   h('div',{class:'rondleiding welkom aikeuze',role:'dialog','aria-modal':'true','aria-labelledby':'ak-titel'},
    img?h('img',{src:img,alt:'',width:'64',height:'64',class:'rl-foto'}):null,
    h('h2',{id:'ak-titel'},tx(c,T.title)),h('p',null,tx(c,T.text)),h('p',null,tx(c,trial?T.trialText:T.usedText)),
    h('div','knoppen',
     trial?h('button',{type:'button',class:'knop vol',on:{click:start}},c.icon('ster'),tx(c,T.trial)):null,
     h('button',{type:'button',class:trial?'knop rand':'knop vol',on:{click:()=>{close();c.go('abonnement');}}},tx(c,T.subs)),
     h('button',{type:'button',class:'link',style:'min-height:44px',on:{click:close}},tx(c,T.later)))));
 }
 return Object.freeze({needed,layer,T});
});
