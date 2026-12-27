'use strict';
// member_v1: the first-time tour. On the first visit the member chooses: a short tour or skip it.
// The choice is remembered on this device; Profiel has "Rondleiding opnieuw bekijken".
// The tour walks the main screens with a small card above the menu. Text only through text nodes.
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberTour=api;})(globalThis,root=>{
 const KEY='fmz.rondleiding';
 const T={
  welcome:['Welkom bij FitMetZorge','Welcome to FitMetZorge','Willkommen bei FitMetZorge'],
  ask:['Wil je een korte rondleiding door de app? Het duurt ongeveer een minuut.','Would you like a short tour of the app? It takes about a minute.','Möchtest du eine kurze Tour durch die App? Sie dauert etwa eine Minute.'],
  yes:['Ja, laat maar zien','Yes, show me','Ja, zeig mal'],skip:['Overslaan','Skip','Überspringen'],
  step:['Stap {n} van {t}','Step {n} of {t}','Schritt {n} von {t}'],prev:['Vorige','Back','Zurück'],next:['Volgende','Next','Weiter'],done:['Klaar','Done','Fertig'],stop:['Stoppen','Stop','Beenden'],
  again:['Rondleiding opnieuw bekijken','Watch the tour again','Tour erneut ansehen'],againSub:['Een korte uitleg van alle schermen','A short explanation of every screen','Eine kurze Erklärung aller Bildschirme']
 };
 const STEPS=[
  {screen:'vandaag',title:['Vandaag','Today','Heute'],text:['Je dag in één oogopslag: je volgende training, water, stappen, eiwit en slaap. Onderaan zie je hoeveel AI-acties je deze maand nog hebt.','Your day at a glance: next workout, water, steps, protein and sleep. At the bottom you see how many AI actions you have left this month.','Dein Tag auf einen Blick: nächstes Training, Wasser, Schritte, Eiweiß und Schlaf. Unten siehst du, wie viele KI-Aktionen du diesen Monat noch hast.']},
  {screen:'training',title:['Training','Training','Training'],text:['Hier staat je schema. Tik op een training om te starten. Bij "Mijn schema\'s" maak of wijzig je zelf een schema.','Your plan is here. Tap a workout to start. Under "My plans" you make or change a plan yourself.','Hier ist dein Plan. Tippe auf ein Training, um zu starten. Unter „Meine Pläne" erstellst oder änderst du selbst einen Plan.']},
  {screen:'voeding',title:['Voeding','Nutrition','Ernährung'],text:['Houd bij wat je eet, zoek producten of scan een barcode. Je ziet meteen hoeveel eiwit en kcal je hebt.','Log what you eat, search products or scan a barcode. You see your protein and kcal straight away.','Erfasse, was du isst, suche Produkte oder scanne einen Barcode. Du siehst sofort Eiweiß und kcal.']},
  {screen:'herstel',title:['Herstel','Recovery','Erholung'],text:['Water, stappen, slaap en spierpijn. Even invullen helpt Youri AI om je beter te adviseren.','Water, steps, sleep and soreness. Filling these in helps Youri AI advise you better.','Wasser, Schritte, Schlaf und Muskelkater. Das hilft Youri AI, dich besser zu beraten.']},
  {screen:'ai',title:['Youri AI','Youri AI','Youri AI'],text:['Stel al je vragen over training, voeding en herstel. Youri AI kan ook een schema voor je maken. Jij beslist altijd of je het gebruikt.','Ask anything about training, nutrition and recovery. Youri AI can also make a plan for you. You always decide whether to use it.','Frag alles zu Training, Ernährung und Erholung. Youri AI kann auch einen Plan für dich machen. Du entscheidest immer selbst.']},
  {screen:'voortgang',title:['Voortgang','Progress','Fortschritt'],text:['Foto\'s, metingen en prestaties. Zo zie je wat je al bereikt hebt.','Photos, measurements and achievements. See what you have already achieved.','Fotos, Messungen und Erfolge. So siehst du, was du schon erreicht hast.']},
  {screen:'profiel',title:['Profiel','Profile','Profil'],text:['Je abonnement, je AI-tegoed en je privacy. Hier kun je deze rondleiding ook opnieuw bekijken. Veel plezier!','Your subscription, AI credit and privacy. You can watch this tour again here. Have fun!','Dein Abo, KI-Guthaben und Datenschutz. Hier kannst du die Tour erneut ansehen. Viel Spaß!']}
 ];
 const tx=(c,v,vars)=>{let s=v[c.lang]??v[0];for(const [a,b] of Object.entries(vars||{}))s=s.split('{'+a+'}').join(String(b));return s;};
 const store=()=>{try{return root.localStorage||null;}catch{return null;}};
 const seen=()=>{try{return !!store()?.getItem(KEY);}catch{return true;}};
 const remember=v=>{try{store()?.setItem(KEY,v);}catch{}};
 function start(c){const m=c.mem('tour');m.step=0;remember('gezien');c.go(STEPS[0].screen);}
 function end(c,v){const m=c.mem('tour');m.step=null;remember(v);c.rerender();}
 // Returns a node to put over the app, or null.
 function layer(c,{img}={}){
  const {h}=c,m=c.mem('tour');
  if(typeof m.step==='number'){
   const i=m.step,s=STEPS[i],last=i===STEPS.length-1;
   const move=d=>{m.step=i+d;c.go(STEPS[m.step].screen);}; // go() draws the new screen; drawing here too showed the new card on the old screen first
   return h('section',{class:'rondleiding',role:'region','aria-live':'polite','aria-label':tx(c,s.title)},
    h('p','label',tx(c,T.step,{n:i+1,t:STEPS.length})),h('h2',null,tx(c,s.title)),h('p',null,tx(c,s.text)),
    h('div','knoppen',i>0?h('button',{type:'button',class:'knop rand',on:{click:()=>move(-1)}},tx(c,T.prev)):null,
     h('button',{type:'button',class:'knop vol',on:{click:()=>last?end(c,'gezien'):move(1)}},tx(c,last?T.done:T.next)),
     last?null:h('button',{type:'button',class:'link',on:{click:()=>end(c,'gestopt')}},tx(c,T.stop))));
  }
  // Only when the member and the plan are known: before that a new member saw this card flash before the intake.
  if(m.asked||seen()||!('member' in c.d)||!('billing' in c.d))return null;
  return h('div',{class:'rondleiding-scherm'},h('div',{class:'rondleiding welkom',role:'dialog','aria-modal':'true','aria-labelledby':'rl-titel'},
   img?h('img',{src:img,alt:'',width:'64',height:'64',class:'rl-foto'}):null,
   h('h2',{id:'rl-titel'},tx(c,T.welcome)),h('p',null,tx(c,T.ask)),
   h('div','knoppen',h('button',{type:'button',class:'knop vol',on:{click:()=>{m.asked=true;start(c);}}},tx(c,T.yes)),
    h('button',{type:'button',class:'knop rand',on:{click:()=>{m.asked=true;end(c,'overgeslagen');}}},tx(c,T.skip)))));
 }
 const againText=c=>({title:tx(c,T.again),sub:tx(c,T.againSub)});
 return Object.freeze({layer,start,againText,STEPS,KEY});
});
