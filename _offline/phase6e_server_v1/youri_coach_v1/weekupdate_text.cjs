'use strict';
// Weekupdate van Youri AI (2026-12-22): the short personal text under the numbers. One small Claude
// request (same client and model as the coach, youri_coach_v1/claude_chat.cjs), no tools, no chat
// history: only the numbers the server counted itself. sim() is the free practice text (FMZ_PROEF_AI=sim).
const LANG={nl:'Dutch',en:'English',de:'German'};
const V=require('./veilig.cjs');
// Exercise names in the member's language (oefeningen_v1/naam.js; klanten 2026-12-22).
let NAAM=null;try{NAAM=require('../oefeningen_v1/naam.js');}catch{}
const exName=(slug,lang)=>NAAM?.naam(slug,lang)||String(slug).replace(/-/g,' ');
const MAX_TOKENS=350,MAX_CHARS=1200;
const SYSTEM=[
 'You are Youri AI, the in-app coach of FitMetZorge, in the voice of Youri, a Dutch personal trainer: warm, direct, coaching, informal "je/jij", encouraging without hype, never guilt or shame.',
 'You write the member\'s update from the numbers below (counted by the app; trust them and never invent numbers or progress).',
 'Give exactly: 1 specific compliment that names a real number (a record, trainings done, a weight step, days logged); 1 or 2 concrete steps for next week; and what can be better, said kindly.',
 'Target weight (weight.target): mention the step towards it only when weight numbers are there; never push for faster weight loss.',
 'No medical advice, no diagnosis, no medication; with pain or health worries say to ask Youri or their GP.',
 'When the check-in note mentions pain, an injury or another complaint: name it kindly in your point of attention, say not to train through pain and to have it checked by their GP or a physio (or ask Youri), and never propose more weight, more reps or a harder schema that week (browsertest 2026-12-22).',
 'Daily goals (steps, water, sleep) are worked out by the app. When "goal_step" is in the numbers, say in one short sentence that the app proposes this small step (from, to) and that it only starts when they say yes; use exactly those numbers. Without goal_step never propose another step, water or sleep goal. When sleep is far below its goal, keep the advice calm.',
 'Plain text, no markdown, no lists, no emoji, no greeting line and no sign-off.'
].join('\n');
const WEEK='This is the WEEKLY update (Sunday evening): at most 4 sentences.';
const MONTH='This is the MONTHLY review (first Sunday of the month): look at the trend over the last 4 weeks ("weeks" = trainings per week, oldest first) and at most 6 sentences.';
// Wekelijkse check-in (Youri 2026-12-22): the member's answers come with the numbers; then a fixed coach format.
const LABELS={nl:['Wat ging goed','Aandachtspunt','Voorstel','Focus volgende week'],en:['What went well','Point of attention','Proposal','Focus next week'],de:['Was gut lief','Darauf achten','Vorschlag','Fokus nächste Woche']};
const CHECKIN=lang=>{const L=LABELS[lang]||LABELS.nl;return 'The member filled in their weekly check-in ("checkin" in the JSON): energy, sleep, training (how training went) and adherence (how well they kept to the plan) are 1-5 with 5 = best; stress and hunger are 1-5 with 5 = high. weight_kg and waist_cm are optional, note is their own words. '+
 'Use the answers together with the numbers. Write exactly four short lines, each starting with its label: "'+L[0]+':" one specific thing that went well (a real number or answer); "'+L[1]+':" the one thing to watch, kindly; "'+L[2]+':" at most one concrete adjustment of their training or nutrition schema if it would help (for example fewer sets in a tiring week, an extra protein snack), asked as a question ("Zal ik dit voor je aanpassen?" in their language) so they can say yes in the chat; never say anything has been changed; if no change is needed, say to keep the plan; "'+L[3]+':" one single focus point for next week. '+
 'Low sleep or energy or high stress: lighten the advice, never push harder. Do not repeat the 4-sentence rule; at most about 90 words (month: 140).';};
const EVAL='The member\'s 4-week evaluation with Youri AI is open in the app: do not ask the evaluation questions here; end with one short line that the evaluation is ready in the Youri AI chat.';

function create({client,model,effort='low'}){
 if(!client||!model)throw Error('weekupdate_config');
 async function weekText({stats,kind,lang,evaluation=false,checkin=null}){
  const usage={input:0,output:0};
  try{
   const res=await client.beta.messages.create({model,max_tokens:MAX_TOKENS,betas:['server-side-fallback-2026-07-01'],fallbacks:'default',output_config:{effort},
    system:[{type:'text',text:SYSTEM,cache_control:{type:'ephemeral'}},{type:'text',text:'Answer in '+(LANG[lang]||LANG.nl)+'. '+(kind==='month'?MONTH:WEEK)+(evaluation?' '+EVAL:'')+(checkin?' '+CHECKIN(lang):'')}],
    messages:[{role:'user',content:'Numbers (JSON): '+JSON.stringify(checkin?{...stats,checkin:{energy:checkin.energy,sleep:checkin.sleep,stress:checkin.stress,hunger:checkin.hunger,training:checkin.training,adherence:checkin.adherence,weight_kg:checkin.weight,waist_cm:checkin.waist,note:checkin.note}}:stats)}]});
   const u=res?.usage||{};usage.input=(u.input_tokens||0)+(u.cache_read_input_tokens||0)+(u.cache_creation_input_tokens||0);usage.output=u.output_tokens||0;
   const text=(res?.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('').trim();
   if(!text||res.stop_reason==='refusal')return {ok:false,reason:'claude_empty',usage};
   return {ok:true,text:text.slice(0,MAX_CHARS),usage};
  }catch{return {ok:false,reason:'claude_unavailable',usage};}
 }
 return Object.freeze({weekText});
}

// Practice text (no Claude, no cost): the same three parts, built from the numbers.
const P={
 mark:['(Oefenmodus) ','(Practice mode) ','(Übungsmodus) '], // testronde 3: never the word Claude to a member
 pr:['Sterk: {ex} ging naar {load} kg x {reps}.','Strong: {ex} went up to {load} kg x {reps}.','Stark: {ex} ging auf {load} kg x {reps}.'],
 // A bodyweight record (no load): reps only (browsertest 2026-12-22: "ging naar kg x 12").
 prReps:['Sterk: {ex} ging van {prev} naar {reps} herhalingen.','Strong: {ex} went from {prev} to {reps} reps.','Stark: {ex} ging von {prev} auf {reps} Wiederholungen.'],
 prRepsNew:['Sterk: {ex} met {reps} herhalingen.','Strong: {ex} with {reps} reps.','Stark: {ex} mit {reps} Wiederholungen.'],
 pain:['je meldde: "{note}". Train niet door pijn heen en laat het nakijken door je huisarts of een fysio, of overleg met Youri.','you mentioned: "{note}". Do not train through pain and have it checked by your GP or a physio, or talk to Youri.','du hast geschrieben: "{note}". Trainiere nicht durch Schmerzen und lass es von deinem Hausarzt oder einem Physio ansehen, oder sprich mit Youri.'],
 painPlan:['houd het licht en sla oefeningen over die pijn doen; niets zwaarder deze week.','keep it light and skip exercises that hurt; nothing heavier this week.','halte es leicht und lass Übungen weg, die wehtun; diese Woche nichts schwerer.'],
 painFocus:['Herstel eerst: rustig bewegen zonder pijn.','Recover first: move calmly without pain.','Erst erholen: ruhig bewegen ohne Schmerzen.'],
 all:['Mooi: je hebt al je {n} trainingen gedaan.','Nice: you did all {n} of your trainings.','Schön: Du hast alle {n} Trainings gemacht.'],
 some:['Goed dat je {n} keer getraind hebt.','Good that you trained {n} times.','Gut, dass du {n}-mal trainiert hast.'],
 // Also fits a new member (testklanten 2026-12-22: "blijven loggen" after the first days).
 log:['Fijn dat je deze week bijhoudt hoe het gaat.','Good that you are keeping track this week.','Schön, dass du diese Woche festhältst, wie es läuft.'],
 plan:['Volgende week: zet je {n} trainingen nu al in je agenda.','Next week: put your {n} trainings in your calendar now.','Nächste Woche: Trag deine {n} Trainings jetzt schon in den Kalender ein.'],
 food:['Volgende week: log op minstens 5 dagen wat je eet.','Next week: log what you eat on at least 5 days.','Nächste Woche: Protokolliere an mindestens 5 Tagen dein Essen.'],
 more:['Volgende week: doe bij één hoofdoefening 1 herhaling of 2,5 kg extra.','Next week: add 1 rep or 2.5 kg to one main exercise.','Nächste Woche: Bei einer Hauptübung 1 Wiederholung oder 2,5 kg mehr.'],
 protein:['Eiwit zat gemiddeld op {p} g, je doel is {g} g: een bakje kwark per dag helpt.','Protein averaged {p} g, your goal is {g} g: a bowl of quark a day helps.','Eiweiß lag im Schnitt bei {p} g, dein Ziel ist {g} g: eine Schale Quark am Tag hilft.'],
 water:['Drink wat meer water: gemiddeld {a} ml, je doel is {g} ml.','Drink a bit more water: {a} ml on average, your goal is {g} ml.','Trink etwas mehr Wasser: im Schnitt {a} ml, dein Ziel ist {g} ml.'],
 tired:['je energie en slaap waren laag deze week.','your energy and sleep were low this week.','deine Energie und dein Schlaf waren diese Woche niedrig.'],
 plan2:['blijf je plan zo goed volhouden.','keep sticking to your plan this well.','bleib so gut bei deinem Plan.'],
 lighter:['zal ik je trainingen volgende week iets lichter maken (1 set minder per oefening)?','shall I make your trainings a bit lighter next week (1 set less per exercise)?','soll ich deine Trainings nächste Woche etwas leichter machen (1 Satz weniger pro Übung)?'],
 keep:['houd je schema zoals het is.','keep your plan as it is.','behalte deinen Plan so bei.'],
 month:['Over 4 weken: {w} trainingen per week.','Over 4 weeks: {w} trainings per week.','Über 4 Wochen: {w} Trainings pro Woche.']
};
function sim(){
 async function weekText({stats:s,kind,lang,checkin=null}){
  const i=Math.max(0,['nl','en','de'].indexOf(lang)),f=(k,v={})=>Object.entries(v).reduce((t,[a,b])=>t.split('{'+a+'}').join(String(b)),P[k][i]);
  const top=s.prs?.top?.[0],parts=[];
  const prLine=p=>p.load!=null?f('pr',{ex:exName(p.exercise,i),load:p.load,reps:p.reps}):p.prev?.reps!=null?f('prReps',{ex:exName(p.exercise,i),prev:p.prev.reps,reps:p.reps}):f('prRepsNew',{ex:exName(p.exercise,i),reps:p.reps});
  if(checkin){const L=LABELS[['nl','en','de'][i]],tired=checkin.energy<=2||checkin.sleep<=2||checkin.stress>=4;
   const good=top?prLine(top):s.workouts>0?f('some',{n:s.workouts}):f('log');
   // A complaint in the note (pain, injury): name it, refer, and never a heavier step.
   const pain=V.painIn(checkin.note),note=String(checkin.note||'').trim().slice(0,80);
   return {ok:true,text:P.mark[i]+[L[0]+': '+good,L[1]+': '+(pain?f('pain',{note}):tired?P.tired[i]:P.plan2[i]),L[2]+': '+(pain?P.painPlan[i]:tired?P.lighter[i]:P.keep[i]),L[3]+': '+(pain?P.painFocus[i]:checkin.adherence<=3?f('plan',{n:s.planned||3}):f('more')).replace(/^(Volgende week|Next week|Nächste Woche): (.)/,(_,x,y)=>y.toUpperCase())].join('\n'),usage:{input:0,output:0}};}
  if(kind==='month'&&Array.isArray(s.weeks))parts.push(f('month',{w:s.weeks.join(', ')}));
  parts.push(top?prLine(top):s.planned&&s.workouts>=s.planned?f('all',{n:s.workouts}):s.workouts>0?f('some',{n:s.workouts}):f('log'));
  parts.push(s.planned&&s.workouts<s.planned?f('plan',{n:s.planned}):(s.food?.days||0)<5?f('food'):f('more'));
  if(s.food?.protein&&s.food?.proteinGoal&&s.food.protein<s.food.proteinGoal*0.9)parts.push(f('protein',{p:s.food.protein,g:s.food.proteinGoal}));
  else if(s.water&&s.water.avg<s.water.goal*0.9)parts.push(f('water',{a:s.water.avg,g:s.water.goal}));
  return {ok:true,text:P.mark[i]+parts.join(' '),usage:{input:0,output:0}};
 }
 return Object.freeze({weekText});
}
module.exports=Object.freeze({create,sim,SYSTEM,MAX_TOKENS,LABELS});
