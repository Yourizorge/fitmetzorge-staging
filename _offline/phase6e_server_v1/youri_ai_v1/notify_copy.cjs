'use strict';
// Youri AI notification copy (tekstenbank). Fixed texts in NL/EN/DE, no AI, no
// network. Tone (OB-3): personal, honest, direct, motivating without pushing.
// Rules enforced by tests: never shame ("gemist", "lui", ...), never claim that
// missing data means "not trained", no medical claims or diagnoses, no private
// chat or health details. The concrete wording still needs Youri's approval (V11).
const LANGS=Object.freeze(['nl','en','de']);
const lang=x=>LANGS.includes(x)?x:'nl';
const fill=(s,vars)=>s.replace(/\{(\w+)\}/g,(_,k)=>Object.hasOwn(vars,k)?String(vars[k]):'');

const TEXT=Object.freeze({
 title:{nl:'Youri AI',en:'Youri AI',de:'Youri AI'},
 training_time:{
  nl:'Om {time} staat je training gepland. Zet je spullen alvast klaar en begin rustig met je warming-up. Weinig tijd? Open de app, dan maak ik een korte versie.',
  en:'Your workout is planned for {time}. Get your gear ready and start calmly with your warm-up. Short on time? Open the app and I will make a shorter version.',
  de:'Dein Training ist für {time} geplant. Leg deine Sachen schon bereit und starte ruhig mit dem Aufwärmen. Wenig Zeit? Öffne die App, dann mache ich eine kürzere Version.'},
 training_day:{
  nl:'Vandaag staat er een training op je schema. Kies een moment dat bij je dag past. Liever kort en goed dan helemaal niet.',
  en:'There is a workout on your schedule today. Pick a moment that fits your day. Short and solid beats nothing at all.',
  de:'Heute steht ein Training auf deinem Plan. Such dir einen Moment, der zu deinem Tag passt. Lieber kurz und gut als gar nicht.'},
 checkin:{
  nl:'Even inchecken? Twee minuten voor je check-in helpt me om je training goed op je dag af te stemmen.',
  en:'Time for a quick check-in? Two minutes helps me match your training to how your day is going.',
  de:'Kurz einchecken? Zwei Minuten für deinen Check-in helfen mir, dein Training gut auf deinen Tag abzustimmen.'},
 mijlpaal_workouts:{
  nl:'Mooi werk: {n} trainingen afgerond. Zo bouw je het op, stap voor stap. Op naar de volgende.',
  en:'Nice work: {n} workouts completed. That is how you build it, step by step. On to the next one.',
  de:'Starke Arbeit: {n} Trainings abgeschlossen. So baust du es auf, Schritt für Schritt. Auf zum nächsten.'},
 mijlpaal_checkins:{
  nl:'Mooi: {n} check-ins gedaan. Daardoor kan ik je steeds beter helpen. Hou dit ritme vast.',
  en:'Great: {n} check-ins done. That lets me help you better every time. Keep this rhythm.',
  de:'Sehr gut: {n} Check-ins erledigt. So kann ich dir immer besser helfen. Bleib in diesem Rhythmus.'},
 mijlpaal_other:{
  nl:'Mooi werk: je hebt een nieuwe mijlpaal gehaald. Consistentie is waar de winst zit.',
  en:'Nice work: you reached a new milestone. Consistency is where the progress comes from.',
  de:'Starke Arbeit: Du hast einen neuen Meilenstein erreicht. Beständigkeit bringt den Fortschritt.'},
 motivatie_training:{
  nl:'Goedemorgen. Vandaag staat er een training op het plan. Doe wat haalbaar is; een goede training telt meer dan een perfect plan.',
  en:'Good morning. There is a workout on the plan today. Do what is realistic; one good session counts for more than a perfect plan.',
  de:'Guten Morgen. Heute steht ein Training auf dem Plan. Mach, was machbar ist; ein gutes Training zählt mehr als ein perfekter Plan.'},
 motivatie_rest:{
  nl:'Goedemorgen. Geen training op je schema vandaag. Rust hoort bij het plan; morgen pak je het weer op.',
  en:'Good morning. No workout on your schedule today. Rest is part of the plan; tomorrow you pick it up again.',
  de:'Guten Morgen. Heute kein Training auf deinem Plan. Pausen gehören zum Plan; morgen machst du weiter.'},
 offer_training:{
  nl:'Je training van vandaag staat nog open. Weinig tijd? Ik maak een korte versie voor je.',
  en:'Today\'s workout is still open. Short on time? I can make a shorter version for you.',
  de:'Dein Training von heute ist noch offen. Wenig Zeit? Ich mache dir eine kürzere Version.'},
 offer_checkin:{
  nl:'Je check-in van vandaag staat nog open. Twee minuten, dan weet ik hoe het gaat.',
  en:'Today\'s check-in is still open. Two minutes, and I know how things are going.',
  de:'Dein Check-in von heute ist noch offen. Zwei Minuten, dann weiß ich, wie es läuft.'},
 test_push:{
  nl:'Testmelding van Youri AI op dit apparaat (lokale simulatie, niet echt verstuurd).',
  en:'Test notification from Youri AI on this device (local simulation, not actually sent).',
  de:'Testmitteilung von Youri AI auf diesem Gerät (lokale Simulation, nicht wirklich gesendet).'}
});

// Non-personal tips for members without AI access (OB-4). No member data.
const TIPS=Object.freeze([
 {id:'warmup',nl:'Begin elke training met vijf minuten rustig inbewegen. Je lijf is er klaar voor en je eerste sets voelen beter.',en:'Start every workout with five minutes of easy movement. Your body gets ready and your first sets feel better.',de:'Beginne jedes Training mit fünf Minuten lockerer Bewegung. Dein Körper wird bereit und die ersten Sätze fühlen sich besser an.'},
 {id:'agenda',nl:'Zet je training als afspraak in je agenda. Wat gepland staat, gebeurt vaker.',en:'Put your workout in your calendar like an appointment. What is planned happens more often.',de:'Trag dein Training wie einen Termin in deinen Kalender ein. Was geplant ist, passiert öfter.'},
 {id:'small',nl:'Weinig tijd? Twintig minuten met de basisoefeningen is beter dan overslaan.',en:'Short on time? Twenty minutes of the basic exercises beats skipping.',de:'Wenig Zeit? Zwanzig Minuten mit den Grundübungen sind besser als ausfallen lassen.'},
 {id:'technique',nl:'Eerst de techniek, dan het gewicht. Rustig en gecontroleerd bewegen is de basis voor vooruitgang.',en:'Technique first, then weight. Calm, controlled movement is the base for progress.',de:'Erst die Technik, dann das Gewicht. Ruhige, kontrollierte Bewegung ist die Basis für Fortschritt.'},
 {id:'water',nl:'Zet een fles water klaar voordat je begint. Dan hoef je er tijdens je training niet aan te denken.',en:'Put a bottle of water ready before you start. Then you do not have to think about it during your workout.',de:'Stell dir vor dem Start eine Flasche Wasser bereit. Dann musst du während des Trainings nicht daran denken.'},
 {id:'log',nl:'Schrijf je gewichten en herhalingen op. Zo zie je zwart op wit dat je sterker wordt.',en:'Write down your weights and reps. That way you see in black and white that you are getting stronger.',de:'Schreib deine Gewichte und Wiederholungen auf. So siehst du schwarz auf weiß, dass du stärker wirst.'},
 {id:'rest',nl:'Rustdagen horen erbij. Plan ze net zo bewust als je trainingen.',en:'Rest days are part of it. Plan them as deliberately as your workouts.',de:'Ruhetage gehören dazu. Plane sie genauso bewusst wie deine Trainings.'}
]);
const TIP_WORDS=Object.freeze({
 title:{nl:'Tip van Youri AI',en:'Tip from Youri AI',de:'Tipp von Youri AI'}
});

function message(kind,language,vars={}){
 const l=lang(language),t=TEXT[kind];if(!t)throw Error('copy_kind');
 return Object.freeze({lang:l,title:TEXT.title[l],body:fill(t[l],vars),template:kind});
}
function milestoneMessage(badge,language){
 const kind=badge?.category==='workouts'?'mijlpaal_workouts':badge?.category==='checkins'?'mijlpaal_checkins':'mijlpaal_other';
 return message(kind,language,{n:Number.isSafeInteger(badge?.threshold)?badge.threshold:''});
}
function tip(index,language){
 const l=lang(language),t=TIPS[((index%TIPS.length)+TIPS.length)%TIPS.length];
 return Object.freeze({id:t.id,lang:l,title:TIP_WORDS.title[l],body:t[l]});
}
module.exports=Object.freeze({LANGS,TEXT,TIPS,message,milestoneMessage,tip});
