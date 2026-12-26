'use strict';
// member_v1: Youri's gift pop-up. When a member's 300 AI actions of the month are used up, Youri gives
// 100 extra once. Members never see the gift before that; the moment it starts this card jumps on screen,
// once per month per device. Opened by the coach answer (trigger) or by billing (giftActive). Text nodes only.
// When everything is used (300 + gift, or the 4 euro stop) a second card says the credit is empty, with a buy button.
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberGift=api;})(globalThis,root=>{
 const T={
  title:['Een cadeau van Youri','A gift from Youri','Ein Geschenk von Youri'],
  text:['Je 300 AI-acties van deze maand zijn op. Je bent lekker bezig, dus je krijgt er deze maand 100 extra van mij bij. Gewoon doorgaan!',
   'Your 300 AI actions for this month are used up. You are doing great, so I am giving you 100 extra this month. Keep going!',
   'Deine 300 KI-Aktionen für diesen Monat sind aufgebraucht. Du machst das super, darum bekommst du diesen Monat 100 extra von mir. Weiter so!'],
  sign:['Youri','Youri','Youri'],ok:['Top, dank je!','Great, thanks!','Super, danke!'],
  emptyTitle:['Je AI-tegoed is op','Your AI credit is used up','Dein KI-Guthaben ist aufgebraucht'],
  emptyText:['Je hebt je AI-tegoed van deze maand helemaal gebruikt. Je training, voeding en schema\'s werken gewoon door. Op de 1e van de maand krijg je weer nieuw tegoed.',
   'You have used all your AI credit for this month. Your training, nutrition and plans keep working. New credit arrives on the 1st of the month.',
   'Du hast dein KI-Guthaben für diesen Monat aufgebraucht. Training, Ernährung und Pläne laufen weiter. Am 1. des Monats bekommst du neues Guthaben.'],
  // Trial (Youri 2026-12-22): 30 AI actions for the whole trial, no new credit on the 1st of the month.
  emptyTrialText:['Je hebt de 30 AI-acties van je proef gebruikt. Ze golden voor je hele proef (tot {end}); tijdens de proef komen er geen nieuwe bij. Je training, voeding en schema\'s werken gewoon door.',
   'You have used the 30 AI actions of your trial. They were for your whole trial (until {end}); no new ones are added during the trial. Your training, nutrition and plans keep working.',
   'Du hast die 30 KI-Aktionen deiner Testphase genutzt. Sie galten für deine ganze Testphase (bis {end}); während der Testphase kommen keine neuen dazu. Training, Ernährung und Pläne laufen weiter.'],
  packText:['Wil je nu al verder met Youri AI? Koop een extra pakket: {n} AI-acties voor {p}.','Want to continue with Youri AI now? Buy an extra pack: {n} AI actions for {p}.','Möchtest du jetzt schon weiter mit Youri AI? Kauf ein Zusatzpaket: {n} KI-Aktionen für {p}.'],
  packPlain:['Wil je nu al verder met Youri AI? Dan kun je tegoed bijkopen.','Want to continue with Youri AI now? You can buy extra credit.','Möchtest du jetzt schon weiter mit Youri AI? Dann kannst du Guthaben nachkaufen.'],
  buy:['Tegoed bijkopen','Buy credit','Guthaben kaufen'],later:['Later','Later','Später'],okay:['Oké','Okay','Okay']
 };
 const tx=(c,v)=>v[c.lang]??v[0];
 const store=()=>{try{return root.localStorage||null;}catch{return null;}};
 const localMonth=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');};
 const key=m=>'fmz.cadeau.'+m;
 const seen=m=>{try{return !!store()?.getItem(key(m));}catch{return true;}};
 let pending=false,pendingEmpty=false;
 // The coach answer said the gift started just now / the credit is empty.
 function trigger(){pending=true;}
 function empty(){pendingEmpty=true;}
 const day=(c,ms)=>new Intl.DateTimeFormat(['nl-NL','en-GB','de-DE'][c.lang]||'nl-NL',{day:'numeric',month:'long',timeZone:'Europe/Amsterdam'}).format(ms);
 const eur=c=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(c/100);
 function emptyCard(c,ac,month){
  const {h}=c,trial=ac?.period==='trial',k='fmz.tegoedop.'+(trial?'proef':month);
  let done=true;try{done=!!store()?.getItem(k);}catch{}
  if(!(pendingEmpty||ac?.access&&typeof ac.total==='number'&&ac.total<=0)||done)return null;
  const close=open=>{pendingEmpty=false;try{store()?.setItem(k,'gezien');}catch{}c.rerender();if(open)c.go?.('abonnement');}; // the pack is bought in Abonnement (testronde 3: never the old settings)
  // Extra tegoed kopen kan alleen op de website met Stripe; in de apps en in winkelmodus geen koopknop of prijs (Apple/Google, 2026-12-26).
  const sale=c.d.billing?.betalen!=='winkels'&&!root.FMZWinkel?.inApp?.(root);
  const pk=ac?.pack,more=pk&&pk.actions&&pk.amount?tx(c,T.packText).replace('{n}',String(pk.actions)).replace('{p}',eur(pk.amount)):tx(c,T.packPlain);
  return h('div',{class:'rondleiding-scherm cadeau-scherm'},h('div',{class:'rondleiding welkom tegoed-op',role:'dialog','aria-modal':'true','aria-labelledby':'op-titel'},
   h('h2',{id:'op-titel'},tx(c,T.emptyTitle)),h('p',null,trial&&Number.isFinite(ac.renewsAt)?tx(c,T.emptyTrialText).replace('{end}',day(c,ac.renewsAt)):tx(c,T.emptyText)),sale?h('p',null,more):null,
   h('div','knoppen',sale?h('button',{type:'button',class:'knop vol',on:{click:()=>close(true)}},tx(c,T.buy)):null,
    h('button',{type:'button',class:'knop '+(sale?'rand':'vol'),on:{click:()=>close(false)}},tx(c,sale?T.later:T.okay)))));
 }
 function layer(c,{img}={}){
  const ac=c.d?.billing?.aiCredit,month=ac?.month||localMonth();
  if(!(pending||ac?.access&&ac.giftActive)||seen(month))return emptyCard(c,ac,month);
  const {h}=c;
  const close=()=>{pending=false;try{store()?.setItem(key(month),'gezien');}catch{}c.rerender();};
  return h('div',{class:'rondleiding-scherm cadeau-scherm'},h('div',{class:'rondleiding welkom cadeau',role:'dialog','aria-modal':'true','aria-labelledby':'cd-titel'},
   img?h('img',{src:img,alt:'',width:'64',height:'64',class:'rl-foto'}):null,
   h('h2',{id:'cd-titel'},tx(c,T.title)),h('p',null,tx(c,T.text)),h('p',{class:'cd-naam'},'– '+tx(c,T.sign)),
   h('div','knoppen',h('button',{type:'button',class:'knop vol',on:{click:close}},tx(c,T.ok)))));
 }
 return Object.freeze({layer,trigger,empty});
});
