'use strict';
// coach_v1 "Youri AI" sparring for the trainer (LOCAL test version): fixed rules over the
// consent-checked dossier. No language model, no network. The trainer is the only reader:
// nothing here is ever returned by a member operation.
const R=require('./rules.cjs'),P=require('./parse.cjs');

const has=(t,words)=>words.some(w=>t.includes(w));
const hours=m=>String(Math.round(m/6)/10).replace('.',',')+' uur';
const avg=(list,key)=>list.length?list.reduce((a,x)=>a+x[key],0)/list.length:null;
const ex=(name,sets,reps,rest,note='')=>({name,sets,reps,rest,load:'',note});

// Simple, safe full-body templates (Youri adjusts them in the builder before publishing).
const DAYS={
 A:{name:'Dag A – onderlichaam + duw',exercises:[ex('Goblet squat',3,'8-10',90),ex('Roemeense deadlift',3,'8-10',90),ex('Push-up (of op knieën)',3,'8-12',75),ex('Plank',3,'30-45 s',45)]},
 B:{name:'Dag B – trek + core',exercises:[ex('Lat pulldown of band row',3,'10-12',75),ex('Split squat',3,'8-10 per been',75),ex('Dumbbell schouderpers',3,'8-10',75),ex('Dead bug',3,'8 per kant',45)]},
 C:{name:'Dag C – conditie + kracht',exercises:[ex('Leg press of step-up',3,'10-12',75),ex('Dumbbell row',3,'10-12',75),ex('Hip thrust',3,'10-12',75),ex('Farmer walk',3,'30 m',60)]},
 D:{name:'Dag D – herhaling A licht',exercises:[ex('Goblet squat',2,'10-12',75,'licht, techniek'),ex('Push-up',2,'10-12',60),ex('Wandelen of fietsen',1,'20-30 min',0)]}
};
const HOW='Zelf een schema typen kan ook, bijvoorbeeld: "Dag A: squat 3x8-10 60 kg, bankdrukken 3x8 rust 120. Dag B: ..." of "Ontbijt: 60 g havermout, 250 g kwark. Lunch: ...".';
function trainingDraft(n,base){
 const days=['A','B','C','D'].slice(0,Math.min(4,Math.max(2,n))).map(k=>structuredClone(DAYS[k]));
 return {...base,training:{days}};
}
function nutritionDraft(target,base){
 const kcal=target?.kcal||null,protein=target?.protein||null;
 const share=f=>kcal?Math.round(kcal*f):null,pro=f=>protein?Math.round(protein*f):null;
 const meal=(name,time,f,items)=>({name,time,items:items.map(([food,amount,k,p])=>({food,amount,kcal:share(f*k),protein:pro(f*p)}))});
 return {...base,nutrition:{kcal,protein,meals:[
  meal('Ontbijt','08:00',.25,[['Kwark of skyr met havermout','250 g + 50 g',1,1]]),
  meal('Lunch','12:30',.3,[['Volkoren brood met kip of ei','3 sneetjes',.8,.8],['Groente of fruit','1 portie',.2,.2]]),
  meal('Avondeten','18:30',.35,[['Rijst of aardappel','1 portie',.4,.1],['Vis, vlees of tofu','150 g',.35,.8],['Groente','250 g',.25,.1]]),
  meal('Tussendoor','15:30',.1,[['Fruit en een handje noten','1 stuk + 25 g',1,1]])]}};
}
const empty=()=>({training:{days:[]},nutrition:{kcal:null,protein:null,meals:[]},note:''});

// ctx: {name, consent, dossier (or null without consent), plan: current draft/published plan or null}
// Day goal: what Youri asks for, else the builder's goal, else the app's current plan.
function goalFrom(t,ctx){
 const askK=Number((t.match(/(\d{3,4})\s*kcal/)||[])[1])||null,askP=Number((t.match(/(\d{2,3})\s*g(?:ram)?\s*eiwit/)||[])[1])||null;
 const planT=ctx.plan?.nutrition?.kcal?{kcal:ctx.plan.nutrition.kcal,protein:ctx.plan.nutrition.protein}:null,appT=ctx.dossier?.nutrition?.target||null;
 return askK?{kcal:Math.min(6000,askK),protein:askP?Math.min(400,askP):(planT?.protein??appT?.protein??null)}:planT||appT;
}
const sumOf=meals=>meals.reduce((a,m)=>{for(const i of m.items){a.kcal+=i.kcal||0;a.protein+=i.protein||0;}return a;},{kcal:0,protein:0});
// Youri typed the schema himself: put it in a draft exactly as typed.
function typed(text,t,ctx,base,out){
 const tr=P.training(text),nu=P.nutrition(text);
 if(!tr&&!nu)return null;
 const draft=structuredClone(base),lines=[];
 if(tr){draft.training={days:tr.days};const n=tr.days.reduce((a,x)=>a+x.exercises.length,0);
  lines.push(`Trainingsschema gemaakt: ${tr.days.length} ${tr.days.length===1?'dag':'dagen'}, ${n} oefeningen (${tr.days.map(x=>`${x.name}: ${x.exercises.length}`).join(', ')}).`);
  if(tr.skipped)lines.push(`${tr.skipped} oefening(en) of dag(en) pasten niet (max. 7 dagen en 12 oefeningen per dag).`);}
 if(nu){const g=goalFrom(t,ctx),s=sumOf(nu.meals);
  draft.nutrition={kcal:g?.kcal??null,protein:g?.protein??null,meals:nu.meals};
  lines.push(`Voedingsschema gemaakt: ${nu.meals.length} ${nu.meals.length===1?'maaltijd':'maaltijden'}, samen ongeveer ${s.kcal} kcal en ${s.protein} g eiwit (geschat met een vaste tabel).`);
  if(g?.kcal)lines.push(`Dagdoel: ${g.kcal} kcal${g.protein?` en ${g.protein} g eiwit`:''}. ${Math.abs(s.kcal-g.kcal)<=150?'Dat sluit mooi aan.':s.kcal<g.kcal?`Nog ${g.kcal-s.kcal} kcal te gaan.`:`${s.kcal-g.kcal} kcal boven het doel.`}`);
  if(nu.unknown.length)lines.push(`Van ${nu.unknown.join(', ')} weet ik de kcal niet: vul die zelf in.`);
  if(nu.skipped)lines.push(`${nu.skipped} onderdeel/maaltijd paste niet (max. 8 maaltijden en 12 onderdelen).`);}
 lines.push('Met de knop hieronder zet je het als concept in de schema-bouwer. Controleer het en pas aan; de klant ziet niets tot jij publiceert.');
 return out(lines,draft);
}

function reply(text,ctx){
 const t=text.toLowerCase(),d=ctx.dossier,first=ctx.name;
 const base=structuredClone(ctx.plan||empty());
 const out=(lines,draft=null)=>{const r={text:lines.filter(Boolean).join('\n'),draft};if(draft&&!R.planOk(draft))r.draft=null;return r;};
 if(has(t,['pijn','blessure','klacht','geblesseerd','last van']))
  return out(['Bij pijn geef ik geen trainingsadvies over de klacht zelf.','Laat het eerst checken door de huisarts of een fysio, en vraag wat wel mag.',
   'Tot die tijd: pijnvrij bewegen, belasting omlaag, en noteer het in de notities.']);
 const noData=!ctx.consent||!d||d.unavailable?`Ik heb geen toestemming om de gegevens van ${first} te gebruiken, dus dit zijn algemene tips.`:null;
 const own=typed(text,t,ctx,base,out);if(own)return own;
 const tt=t.replace(/voedings?schema|eetschema/g,'voeding');
 if(has(tt,['schema','training','programma','oefening','trainingsplan'])){
  const n=Number((t.match(/(\d{1,2})\s*(?:dagen|dag|keer|x)\b/)||[])[1])||3;
  const weeks=d?.overview?.weeks||[],avgWeek=weeks.length?weeks.slice(-4).reduce((a,w)=>a+w.trainings,0)/Math.min(4,weeks.length):null;
  return out([noData,`Voorstel: ${Math.min(4,Math.max(2,n))} dagen full-body, 3 sets per oefening, techniek eerst.`,
   avgWeek!==null?`${first} trainde de laatste weken gemiddeld ${String(Math.round(avgWeek*10)/10).replace('.',',')} keer per week.${avgWeek<n-0.5?' Begin liever met één dag minder en bouw op.':''}`:null,
   'Met de knop hieronder zet je het als concept in de schema-bouwer. Pas aan wat jij anders wilt; de klant ziet niets tot jij publiceert.'],trainingDraft(n,base));
 }
 if(has(t,['voeding','eten','kcal','calorie','eiwit','dieet','maaltijd'])){
  const target=goalFrom(t,ctx);
  const today=d?.nutrition?.today;
  return out([noData,target?`Doel nu: ${target.kcal} kcal${target.protein?` en ${target.protein} g eiwit`:''} per dag.`:'Er staat nog geen dagdoel. Vul kcal en eiwit in de bouwer in, dan rekent het voorstel mee.',
   today?.total?`Vandaag ${today.eaten} van ${today.total} onderdelen afgevinkt.`:null,
   'Tip: eiwit verdelen over 3–4 momenten, en elke maaltijd een portie groente.','Met de knop hieronder zet je dit voedingsvoorstel als concept in de bouwer.'],nutritionDraft(target,base));
 }
 if(has(t,['slaap','slaapt','herstel','moe','vermoeid'])){
  if(noData)return out([noData,'Vraag hoeveel uur iemand slaapt en hoe fit die zich voelt. Onder 7 uur: zwaarte iets omlaag en een vaste bedtijd afspreken.']);
  const s=avg(d.progress?.sleep||[],'minutes'),sc=avg(d.progress?.scores||[],'score');
  return out([s!==null?`${first} slaapt gemiddeld ${hours(s)} per nacht (laatste ${d.progress.sleep.length} metingen).`:`${first} heeft nog geen slaap ingevuld.`,
   sc!==null?`Herstelgevoel gemiddeld ${String(Math.round(sc*10)/10).replace('.',',')} van 10.`:null,
   s!==null&&s<420?'Dat is weinig. Houd de zware dagen even lichter en spreek een vaste bedtijd af.':s!==null?'Dat is prima. Je kunt de belasting rustig opbouwen.':'Vraag of die de slaap elke ochtend wil invullen.']);
 }
 if(has(t,['motivatie','gemotiveerd','streak','afhaken','niet getraind','volhouden'])){
  const att=d?.overview?.attention||[];
  return out([noData,att.length?`Let op: ${att.join(', ')}.`:d?`${first} is op koers: streak ${d.overview.streak.current} weken.`:null,
   'Tip: maak de volgende afspraak klein en concreet (bijvoorbeeld 2 korte trainingen deze week) en stuur na de eerste een berichtje.']);
 }
 if(noData)return out([noData,'Vraag me naar het schema, voeding, slaap of motivatie.',HOW]);
 const att=d.overview?.attention||[];
 return out([`Kort over ${first}: ${att.length?att.join(', '):'op koers'}; streak ${d.overview?.streak?.current??0} weken.`,
  'Ik kan een trainingsschema of voedingsvoorstel als concept maken, of iets zeggen over slaap en motivatie.',HOW]);
}
module.exports=Object.freeze({reply,trainingDraft,nutritionDraft});
