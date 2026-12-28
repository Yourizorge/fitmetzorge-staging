'use strict';
// Youri 2026-12-28 (keuze "melding 1"): after the member logs food, Youri AI slides in at the top with one short line.
// Worked out here from the day so far: no AI action, nothing sent, nothing kept. Tone: never "slecht", no shame, never
// skip a meal, and no "eat less" at all where that could harm (pregnant, diabetes, underweight) or does not fit the goal.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberEetmelding=api;})(globalThis,()=>{
 const T={
  good:['Goed bezig!','Well done!','Gut gemacht!'],goodProtein:['{n}: {p} g eiwit. Daar bouw je mee.','{n}: {p} g protein. That is what you build with.','{n}: {p} g Eiweiß. Damit baust du auf.'],
  goodGreen:['{n}: goede keuze, daar zitten vezels en vitamines in.','{n}: good choice, full of fibre and vitamins.','{n}: gute Wahl, mit Ballaststoffen und Vitaminen.'],
  goodPlan:['{n} gegeten zoals in je schema.','{n} eaten as planned.','{n} wie in deinem Plan gegessen.'],
  left:['Je hebt vandaag nog {k} kcal over.','You have {k} kcal left today.','Du hast heute noch {k} kcal übrig.'],
  noted:['Staat erin!','Logged!','Eingetragen!'],sofar:['Vandaag tot nu toe: {k} kcal en {p} g eiwit.','Today so far: {k} kcal and {p} g protein.','Heute bisher: {k} kcal und {p} g Eiweiß.'],
  more:['Lekker gegeten!','Enjoy your meal!','Lass es dir schmecken!'],
  moreMeal:['Je komt vandaag zo\'n {o} kcal boven je doel uit. Houd {m} rond de {k} kcal, dan zit je weer goed.','You are heading about {o} kcal over your goal today. Keep {m} around {k} kcal and you are back on track.','Du landest heute etwa {o} kcal über deinem Ziel. Halte {m} bei etwa {k} kcal, dann passt es wieder.'],
  moreLight:['Je komt vandaag wat boven je doel uit. Maak {m} iets lichter, rond de {k} kcal. Morgen pak je je schema weer op.','You are heading over your goal today. Make {m} a bit lighter, around {k} kcal. Tomorrow you follow your plan again.','Du landest heute etwas über deinem Ziel. Mach {m} etwas leichter, etwa {k} kcal. Morgen geht es nach Plan weiter.'],
  moreRest:['Dat was een flinke portie. Je hebt vandaag nog {k} kcal over, verdeel die over je volgende maaltijden.','That was a big portion. You have {k} kcal left today, spread them over your next meals.','Das war eine große Portion. Du hast heute noch {k} kcal übrig, verteile sie auf die nächsten Mahlzeiten.'],
  moreDone:['Je zit vandaag iets boven je doel. Geen probleem: morgen pak je gewoon je schema weer op.','You are a bit over your goal today. No problem: tomorrow you simply pick up your plan again.','Du liegst heute etwas über deinem Ziel. Kein Problem: Morgen geht es einfach nach Plan weiter.'],
  meals:{ontbijt:['je ontbijt','your breakfast','dein Frühstück'],lunch:['je lunch','your lunch','dein Mittagessen'],tussendoor:['je tussendoortje','your snack','deinen Snack'],avond:['je avondeten','your dinner','dein Abendessen']},
  close:['Sluiten','Close','Schließen'],sr:['Bericht van Youri AI','Message from Youri AI','Nachricht von Youri AI']
 };
 const tx=(l,k,v)=>{let s=T[k][l]??T[k][0];for(const [a,b] of Object.entries(v||{}))s=s.split('{'+a+'}').join(String(b));return s;};
 const ORDER=['ontbijt','lunch','tussendoor','avond'];
 const slotOf=(name,moment)=>{const n=String(name||'').toLowerCase();if(/ontbijt|breakfast|frühst/.test(n))return 'ontbijt';if(/tussen|snack|zwischen/.test(n))return 'tussendoor';if(/lunch|middageten|mittag/.test(n))return 'lunch';if(/avond|diner|dinner|abend/.test(n))return 'avond';
  const h=Number(String(moment||'').split(':')[0]);return !Number.isFinite(h)?'tussendoor':h<10?'ontbijt':h>=12&&h<14?'lunch':h>=17&&h<20?'avond':'tussendoor';};
 // May this member get "make your next meal lighter"? Only when the health questions were answered, with consent, and
 // nothing speaks against it (review 2026-12-28): unknown is careful, as everywhere in the app. The server decides
 // (member_v1/service.cjs, field eatLess).
 function mayLess({health,postpartum,goal,foodGoal,profile,body}={}){
  if(!health||health.unknown||health.pregnant!==false||health.diabetes!==false||postpartum)return false;
  if(!goal||['spieren','sterker'].includes(goal)||/bulk|aankomen|gain|zunehmen|aufbau|spier|muscle|muskel/i.test(String(foodGoal||'')))return false;
  const w=[...(body||[])].filter(b=>b.weight).sort((a,b)=>String(a.day).localeCompare(String(b.day))).at(-1)?.weight,cm=profile?.height;
  return !(w&&cm&&w/((cm/100)**2)<20);
 }
 // items: what was just logged [{name,kcal,protein,green}] for the whole portion; slot: ontbijt|lunch|tussendoor|avond; plan: it came from the schema.
 // total/goal: {kcal,protein} of today, after this entry. meals: plan meals still to eat [{slot,kcal,ahead}]; only a meal that is ahead gets advice. fmt: thousands separator.
 function message({lang=0,items=[],slot=null,plan=false,name=null,total={},goal={},meals=[],less=false,fmt=String}){
  if(!items.length)return null;
  const kcal=items.reduce((a,i)=>a+(i.kcal||0),0),protein=items.reduce((a,i)=>a+(i.protein||0),0),l=lang,n=name||(items.length===1?items[0].name:null);
  const T0=Math.round(total.kcal||0),G=Math.round(goal.kcal||0),r50=x=>Math.round(x/50)*50;
  const at=ORDER.indexOf(slot),planned=meals.reduce((a,m)=>a+m.kcal,0),limit=Math.max(150,G*.08);
  const over=G>0?T0+planned-G:0,now=G>0&&T0>G+limit;
  const plain=()=>({kind:'gewoon',title:tx(l,'noted'),text:tx(l,'sofar',{k:fmt(T0),p:Math.round(total.protein||0)})+(G-T0>=100?' '+tx(l,'left',{k:fmt(G-T0)}):'')});
  if(!plan&&kcal>=150&&(now||over>limit&&(over-kcal<limit||kcal>=300))){
   if(!less||G<1200)return plain(); // no advice, but no praise for a big extra either
   const big=meals.filter(m=>m.ahead!==false&&m.kcal>=450).sort((a,b)=>b.kcal-a.kcal)[0];
   if(big&&over>limit){const floor=Math.max(400,big.kcal*.6),to=Math.max(floor,big.kcal-over),m=T.meals[big.slot][l]??T.meals[big.slot][0];
    return {kind:'meer',title:tx(l,'more'),text:big.kcal-over>=floor?tx(l,'moreMeal',{o:fmt(r50(over)),m,k:fmt(r50(to))}):tx(l,'moreLight',{m,k:fmt(Math.ceil(floor/50)*50)})};}
   return now?{kind:'meer',title:tx(l,'more'),text:tx(l,'moreDone')}:plain();
  }
  if(G>=1200&&less&&!plan&&kcal>=150){
  // No schema meals left to count: a big portion early in the day gets a calm hint about the rest.
   if(!meals.length&&at>=0&&at<3&&kcal>G*.42&&G-T0>=300)return {kind:'meer',title:tx(l,'more'),text:tx(l,'moreRest',{k:fmt(r50(G-T0))})};
  }
  const rest=G-T0>=100?' '+tx(l,'left',{k:fmt(G-T0)}):'';
  if(plan&&n)return {kind:'goed',title:tx(l,'good'),text:tx(l,'goodPlan',{n})+rest};
  if(n&&protein>=15&&protein*4>=kcal*.25)return {kind:'goed',title:tx(l,'good'),text:tx(l,'goodProtein',{n,p:Math.round(protein)})+rest};
  if(!n&&protein>=20&&protein*4>=kcal*.25)return {kind:'goed',title:tx(l,'good'),text:tx(l,'sofar',{k:fmt(T0),p:Math.round(total.protein||0)})+rest};
  if(n&&items.length===1&&items[0].green)return {kind:'goed',title:tx(l,'good'),text:tx(l,'goodGreen',{n})+rest};
  return plain();
 }
 // The numbers of today from the member's own view (after the new entry was saved).
 function fromView(view,member,K,{lang=0,items,slot=null,plan=false,name=null,day=null,hour=0}){
  const s=view?.state||{},tot=s.foodSummary?.totals||{},goal=s.foodSummary?.goal?.totals||{};
  const names=s.active?.nutrition?.meals||[];
  // Still to come today. Own food takes the place of the plan meal of that part of the day: all of it when it is about
  // half or more, else the rest still counts. A meal of hours ago that was never filled in does not count; a meal
  // whose time has passed counts, but gets no advice.
  const own={};for(const x of member?.log?.[day]?.extra||[])if(x.meal)own[x.meal]=(own[x.meal]||0)+x.kcal*x.grams/100;
  const meals=[];
  for(const m of K.meals(s.records)){const nm=names[Number(String(m.id).split('-')[1])-1]?.name,sl=slotOf(Array.isArray(nm)?nm[0]:nm,m.moment),h=Number(String(m.moment).split(':')[0]);
   let left=m.items.reduce((a,r)=>a+(r.actual?.state==='missing'||!r.actual?.state?r.planned?.nutrients?.energy||0:0),0)/1000;
   if(left>0&&own[sl]>0){const o=own[sl];if(o>=left/2){own[sl]=Math.max(0,o-left);left=0;}else{left-=o;own[sl]=0;}}
   if(left>0&&!(h<hour-3))meals.push({slot:sl,kcal:Math.round(left),ahead:!(h<=hour)});}
  return message({lang,items,slot,plan,name,meals,total:{kcal:(tot.energy||0)/1000,protein:(tot.protein||0)/1000},goal:{kcal:(goal.energy||0)/1000,protein:(goal.protein||0)/1000},
   less:member?.eatLess===true,fmt:x=>K.thousands(Math.round(x),lang)});
 }
 const showFor=msg=>Math.min(9000,Math.max(5000,(msg.title+msg.text).length*60));
 // The bar itself: one tap anywhere on it closes it.
 function bar(c,msg,close){const {h}=c;
  return h('button',{type:'button',class:'eetmelding '+msg.kind,'aria-label':tx(c.lang,'sr')+': '+msg.title+' '+msg.text+' ('+tx(c.lang,'close')+')',on:{click:close}},
   h('img',{src:c.img.ai,alt:'',width:'50',height:'50'}),h('span','t',h('b',null,msg.title),h('span',null,msg.text)));}
 return Object.freeze({T,message,fromView,mayLess,slotOf,showFor,bar});
});
