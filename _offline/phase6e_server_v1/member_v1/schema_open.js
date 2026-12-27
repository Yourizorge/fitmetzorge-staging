'use strict';
// member_v1: intake gedaan, maar er is nog geen trainings- of voedingsschema (Youri 2026-12-27).
// Same rule on the server (youri_coach_v1/duwtjes.cjs: a notice in the bell) and in the app (a card on Vandaag). No AI, no credit.
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZSchemaOpen=api;})(globalThis,root=>{
 const HEAD={training:['Mijn antwoorden voor een nieuw trainingsschema:','My answers for a new training plan:','Meine Antworten für einen neuen Trainingsplan:'],
  nutrition:['Mijn antwoorden voor een nieuw voedingsschema:','My answers for a new nutrition plan:','Meine Antworten für einen neuen Ernährungsplan:']}; // = coach.js F.msgHead
 const KINDS=['training','nutrition'];
 const asked=(chat,k)=>chat.some(m=>m.from==='lid'&&HEAD[k].some(x=>String(m.text).startsWith(x)));
 const soort=l=>l.length===2?'beide':l[0];
 // What is still open: null, or {fase:'klaar' (a proposal waits for the yes) | 'akkoord' (Youri AI asked if it sounds good) | 'maken', soort}.
 // skip: kinds not to ask for (stopped by the member). Severe pain in the intake: only the nutrition answers were sent, so never ask for training.
 function stand({intake,plans,proposals,chat,skip=[]}){
  if(!intake)return null;
  const ch=Array.isArray(chat)?chat:[],pr=Array.isArray(proposals)?proposals:[];
  const mist=KINDS.filter(k=>!plans?.[k]&&!skip.includes(k)&&!(k==='training'&&asked(ch,'nutrition')&&!asked(ch,'training')));
  if(!mist.length)return null;
  const klaar=mist.filter(k=>pr.some(p=>p.kind===k&&p.status==='open'));if(klaar.length)return {fase:'klaar',soort:soort(klaar)};
  const a=ch.at(-1),q=ch.at(-2);
  const over=a?.from==='ai'&&/\?\s*$/.test(String(a.text).trim())&&q?mist.find(k=>asked([q],k)):null;if(over)return {fase:'akkoord',soort:over};
  return {fase:'maken',soort:soort(mist)};
 }
 const N={training:['trainingsschema','training plan','Trainingsplan'],nutrition:['voedingsschema','nutrition plan','Ernährungsplan'],beide:['trainings- en voedingsschema','training and nutrition plan','Trainings- und Ernährungsplan']};
 const T={
  maken:{title:['Je {x} moet nog gemaakt worden','Your {x} still has to be made','Dein {x} muss noch erstellt werden'],
   body:['Je intake is klaar. Laat Youri AI je schema maken met je antwoorden.','Your intake is done. Let Youri AI make your plan with your answers.','Dein Fragebogen ist fertig. Lass Youri AI deinen Plan mit deinen Antworten erstellen.']},
  akkoord:{title:['Je {x} is bijna klaar','Your {x} is almost ready','Dein {x} ist fast fertig'],
   body:['Youri AI wacht op je antwoord. Open het gesprek en tik op "Klinkt goed, maak het maar".','Youri AI is waiting for your answer. Open the chat and tap "Sounds good, make it".','Youri AI wartet auf deine Antwort. Öffne den Chat und tippe auf "Klingt gut, mach es".']},
  klaar:{title:['Je {x} staat klaar','Your {x} is ready','Dein {x} ist fertig'],
   body:['Bekijk het bij Youri AI en tik op "Ja, gebruiken". Dan kun je beginnen.','Look at it with Youri AI and tap "Yes, use it". Then you can start.','Schau ihn dir bei Youri AI an und tippe auf "Ja, verwenden". Dann kannst du starten.']}};
 const tekst=(s,l)=>({title:T[s.fase].title[l].replace('{x}',N[s.soort][l]),body:T[s.fase].body[l]});
 const NEE='fmz.voedingsschema.nee';
 const ls=()=>{try{return root.localStorage||null;}catch{return null;}};
 // The card on Vandaag, only for the Youri AI package after the intake; null = nothing open (or the nutrition card was put away).
 function card(c){
  const m=c.d.member,co=c.d.coach;if(!m||!co||m.client||c.isOwner||c.d.billing?.tier!=='ai')return null;
  const s=stand({intake:m.intake,plans:m.plans,proposals:co.proposals,chat:co.chat});if(!s)return null;
  const {h}=c,x=tekst(s,c.lang),weg=s.fase==='maken'&&s.soort==='nutrition';
  if(weg&&(ls()?.getItem(NEE)||c.mem('schemaopen').nee))return null;
  const open=ev=>{ev.preventDefault();if(s.fase==='maken')c.mem('coach').form={kind:s.soort==='nutrition'?'nutrition':'training'};c.go('ai');};
  const a=h('a',{class:'kaart fjord cta','data-schema-open':s.fase,href:'#lid/ai',on:{click:open}},h('img',{src:c.img.ai,alt:'',width:'52',height:'52',class:'intake-foto'}),
   h('div',null,h('h2',null,x.title),h('p',null,x.body)),c.icon('pijl'));
  return weg?h('div',null,a,h('button',{type:'button',class:'link',style:'min-height:44px',on:{click:()=>{c.mem('schemaopen').nee=true;try{ls()?.setItem(NEE,'1');}catch{}c.rerender();}}},['Niet nodig','Not needed','Nicht nötig'][c.lang])):a;
 }
 return Object.freeze({HEAD,stand,tekst,card});
});
