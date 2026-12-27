'use strict';
// member_v1: korte uitlegkaartjes in Youri's toon (Youri 2026-12-22, spec 2026-12-22-youri-ai-online-coach-design.md punt 7).
// Max ~60 words each, nl/en/de. Shown at the right moment with an "Uitleg" link (first time open by itself),
// and all together as a list under Profiel. No medical advice.
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberUitleg=api;})(globalThis,root=>{
 const CARDS=Object.freeze({
  eiwit:{title:['Waarom eiwit?','Why protein?','Warum Eiweiß?'],text:[
   'Eiwit is het bouwmateriaal van je spieren. Je herstelt er beter mee na je training en het geeft een vol gevoel, handig als je wilt afvallen. Mik op zo\'n 1,6 tot 2 gram per kilo lichaamsgewicht per dag, verdeeld over je maaltijden. Denk aan kwark, eieren, kip, vis, peulvruchten of tofu.',
   'Protein is the building material of your muscles. It helps you recover after training and keeps you full, handy when you want to lose fat. Aim for about 1.6 to 2 grams per kilo of body weight a day, spread over your meals. Think quark, eggs, chicken, fish, beans or tofu.',
   'Eiweiß ist das Baumaterial deiner Muskeln. Du erholst dich damit besser nach dem Training und es macht satt, praktisch beim Abnehmen. Ziel sind etwa 1,6 bis 2 Gramm pro Kilo Körpergewicht am Tag, verteilt auf deine Mahlzeiten. Denk an Quark, Eier, Hähnchen, Fisch, Hülsenfrüchte oder Tofu.']},
  // Testronde 3: members never see the word "RPE"; the scale is "zwaarte" / "effort" / "Anstrengung".
  rpe:{title:['Hoe zwaar voelde het?','How hard did it feel?','Wie schwer war es?'],text:[
   'Na elke oefening geef je aan hoe zwaar die voelde, van 1 tot 10. Een 10 is echt alles: er kan geen herhaling meer bij. Een 8 betekent dat je er nog zo\'n 2 had gekund. De meeste sets doe je rond 7 tot 9. Zo train je zwaar genoeg om sterker te worden, zonder jezelf kapot te trainen.',
   'After each exercise you say how hard it felt, from 1 to 10. A 10 is everything: not one more rep. An 8 means you had about 2 reps left. Most sets sit around 7 to 9. That way you train hard enough to get stronger, without wearing yourself out.',
   'Nach jeder Übung gibst du an, wie schwer sie sich angefühlt hat, von 1 bis 10. Eine 10 ist alles: keine Wiederholung mehr möglich. Eine 8 heißt, du hättest noch etwa 2 geschafft. Die meisten Sätze liegen bei 7 bis 9. So trainierst du hart genug, um stärker zu werden, ohne dich kaputt zu machen.'],
   // With a limit from the coach (after a birth, high blood pressure, heart...): never "7 to 9".
   textMax:['Na elke oefening geef je aan hoe zwaar die voelde, van 1 tot 10. Een 10 is echt alles: er kan geen herhaling meer bij. Voor jou geldt: blijf op of onder {max}. Je houdt dan altijd een paar herhalingen over. Zo word je sterker en blijft het veilig voor je lichaam.',
   'After each exercise you say how hard it felt, from 1 to 10. A 10 is everything: not one more rep. For you: stay at or below {max}. You always keep a few reps in reserve. That way you get stronger and it stays safe for your body.',
   'Nach jeder Übung gibst du an, wie schwer sie sich angefühlt hat, von 1 bis 10. Eine 10 ist alles: keine Wiederholung mehr möglich. Für dich gilt: bleib bei oder unter {max}. Du hast dann immer ein paar Wiederholungen übrig. So wirst du stärker und es bleibt sicher für deinen Körper.']},
  deload:{title:['Wat is een lichte week?','What is a light week?','Was ist eine leichte Woche?'],text:[
   'Een lichte week (deload) is geen luie week. Je traint gewoon, maar met minder sets of iets minder gewicht. Je spieren, pezen en gewrichten krijgen zo de kans om bij te komen, en daarna ben je vaak sterker dan ervoor. Elke 4 tot 6 weken, of als je je een tijd moe voelt, is dat slim.',
   'A light week (deload) is not a lazy week. You still train, but with fewer sets or a bit less weight. Your muscles, tendons and joints get a chance to catch up, and afterwards you are often stronger than before. Every 4 to 6 weeks, or when you have felt tired for a while, it is a smart move.',
   'Eine leichte Woche (Deload) ist keine faule Woche. Du trainierst weiter, aber mit weniger Sätzen oder etwas weniger Gewicht. Muskeln, Sehnen und Gelenke können sich erholen, und danach bist du oft stärker als vorher. Alle 4 bis 6 Wochen, oder wenn du länger müde bist, ist das klug.']},
  rust:{title:['Waarom rustdagen?','Why rest days?','Warum Ruhetage?'],text:[
   'Je wordt niet sterker tijdens de training, maar erna, als je herstelt. Rustdagen horen daarom gewoon bij je schema. Lekker wandelen of fietsen mag, zwaar trainen even niet. Slaap is je beste herstel: mik op 7 tot 9 uur. Voel je je na een rustdag fris? Dan doe je het goed.',
   'You do not get stronger during training, but afterwards, while you recover. That is why rest days are part of your plan. A walk or an easy bike ride is fine, hard training is not. Sleep is your best recovery: aim for 7 to 9 hours. Feeling fresh after a rest day? Then you are doing it right.',
   'Du wirst nicht im Training stärker, sondern danach, wenn du dich erholst. Darum gehören Ruhetage zu deinem Plan. Spazieren oder locker Radfahren ist gut, hartes Training nicht. Schlaf ist deine beste Erholung: Ziel sind 7 bis 9 Stunden. Fühlst du dich nach einem Ruhetag frisch? Dann machst du es richtig.']},
  checkin:{title:['Hoe werkt de check-in?','How does the check-in work?','Wie funktioniert der Check-in?'],text:[
   'Elke zondag vul je een korte check-in in: hoe ging je energie, slaap, stress, honger en training, plus je gewicht en taille. Dat duurt twee minuten. Youri AI kijkt naar je cijfers en vertelt wat goed ging, één aandachtspunt en eventueel een voorstel. Jij beslist altijd of je dat voorstel gebruikt.',
   'Every Sunday you fill in a short check-in: how your energy, sleep, stress, hunger and training went, plus your weight and waist. It takes two minutes. Youri AI looks at your numbers and tells you what went well, one point to work on and maybe a proposal. You always decide whether to use it.',
   'Jeden Sonntag füllst du einen kurzen Check-in aus: wie Energie, Schlaf, Stress, Hunger und Training waren, dazu Gewicht und Taille. Das dauert zwei Minuten. Youri AI schaut auf deine Zahlen und sagt, was gut lief, einen Punkt zum Arbeiten und vielleicht einen Vorschlag. Du entscheidest immer selbst.']},
  overload:{title:['Waarom steeds iets zwaarder?','Why a bit heavier each time?','Warum jedes Mal etwas schwerer?'],text:[
   'Je lichaam past zich aan wat je het geeft. Doe je steeds hetzelfde, dan blijf je hetzelfde. Daarom maak je het stap voor stap iets zwaarder: een herhaling erbij, een paar kilo meer of een set extra. Haal je de bovenkant van je herhalingen met goede techniek? Dan mag het gewicht omhoog.',
   'Your body adapts to what you give it. Do the same thing every time and you stay the same. So you make it a little harder step by step: one more rep, a few kilos more or an extra set. Reaching the top of your rep range with good technique? Then the weight can go up.',
   'Dein Körper passt sich an das an, was du ihm gibst. Machst du immer das Gleiche, bleibst du gleich. Darum wird es Schritt für Schritt etwas schwerer: eine Wiederholung mehr, ein paar Kilo mehr oder ein Satz extra. Schaffst du das obere Ende deiner Wiederholungen sauber? Dann darf das Gewicht hoch.']},
  // Browsertest 2026-12-22: the steps habit showed the cardio card. Steps advice: Paluch e.a., Lancet Public Health 2022 (gezondheidswinst neemt toe tot ~6.000-8.000 stappen bij 60+, ~8.000-10.000 bij jongeren).
  stappen:{title:['Waarom stappen?','Why steps?','Warum Schritte?'],text:[
   'Stappen zijn de makkelijkste manier om meer te bewegen. Elke stap kost wat energie en dat telt op, ook als je wilt afvallen. Meer stappen per dag hangt samen met een betere gezondheid; rond de 7.000 tot 10.000 is een mooi doel. Zit je nu lager? Bouw rustig op: elke week een paar honderd stappen extra.',
   'Steps are the easiest way to move more. Every step uses a bit of energy and it adds up, also when you want to lose fat. More steps a day goes together with better health; around 7,000 to 10,000 is a nice goal. Lower right now? Build up calmly: a few hundred extra steps each week.',
   'Schritte sind der einfachste Weg, dich mehr zu bewegen. Jeder Schritt kostet etwas Energie, und das summiert sich, auch beim Abnehmen. Mehr Schritte am Tag hängen mit besserer Gesundheit zusammen; etwa 7.000 bis 10.000 sind ein schönes Ziel. Gerade weniger? Steigere dich ruhig: jede Woche ein paar hundert Schritte mehr.']},
  cardio:{title:['Cardio: hoeveel?','Cardio: how much?','Cardio: wie viel?'],text:[
   'Cardio is goed voor je hart, je conditie en je herstel. Richtlijn: minstens 150 minuten per week rustig tot stevig bewegen, zoals wandelen, fietsen of zwemmen. Je moet nog kunnen praten, maar niet zingen. Wil je afvallen? Dan helpen dagelijkse stappen vaak meer dan lange sessies. Cardio vult je krachttraining aan, het vervangt hem niet.',
   'Cardio is good for your heart, fitness and recovery. Guideline: at least 150 minutes a week of easy to brisk movement, like walking, cycling or swimming. You should still be able to talk, but not sing. Want to lose fat? Daily steps often help more than long sessions. Cardio adds to your strength training, it does not replace it.',
   'Cardio ist gut für Herz, Kondition und Erholung. Richtwert: mindestens 150 Minuten pro Woche lockere bis zügige Bewegung, etwa Gehen, Radfahren oder Schwimmen. Du solltest noch reden, aber nicht singen können. Abnehmen? Tägliche Schritte helfen oft mehr als lange Einheiten. Cardio ergänzt dein Krafttraining, es ersetzt es nicht.']}
 });
 const ORDER=Object.freeze(['eiwit','rpe','overload','deload','rust','cardio','stappen','checkin']);
 const W={link:['Uitleg','Explanation','Erklärung'],close:['Uitleg sluiten','Close explanation','Erklärung schließen'],
  list:['Uitleg van Youri','Explained by Youri','Erklärt von Youri'],listSub:['Korte antwoorden op vragen die ik vaak krijg.','Short answers to questions I often get.','Kurze Antworten auf Fragen, die ich oft bekomme.']};
 const words=s=>String(s).trim().split(/\s+/).filter(Boolean).length;
 // Which card fits a Youri AI proposal: a light week (deload) or a heavier step (progressive overload).
 function forProposal(p){
  const s=[p?.data?.plan?.name,p?.data?.explanation,p?.data?.plan?.about].filter(x=>typeof x==='string').join(' ');
  if(/lichte week|lichtere week|deload|light week|lighter week|leichte woche/i.test(s))return 'deload';
  if(/zwaarder|gewicht omhoog|heavier|weight up|progressive|schwerer|gewicht hoch/i.test(s))return 'overload';
  return null;
 }
 // Remember which cards the member has seen, so a card opens by itself only the first time.
 const seenKey=k=>'fmz-uitleg-'+k;
 function firstTime(k){try{const s=root.localStorage;if(!s)return false;if(s.getItem(seenKey(k)))return false;s.setItem(seenKey(k),'1');return true;}catch{return false;}}
 const textOf=(c,k,max)=>{const x=CARDS[k];return max&&x.textMax?x.textMax[c.lang].replace('{max}',String(max)):x.text[c.lang];};
 function body(c,k,max){const x=CARDS[k];return c.h('div',{class:'uitleg-kaart',role:'note'},c.h('p',{class:'uitleg-titel'},x.title[c.lang]),c.h('p',null,textOf(c,k,max)),root.FMZMemberBronnen?root.FMZMemberBronnen.link(c):null);}
 // An "Uitleg" link that opens the card in place. auto: open by itself the first time this card comes up.
 function link(c,k,{auto=false,max=null}={}){
  if(!CARDS[k])return null;
  const mem=c.mem('uitleg');
  if(auto&&mem[k]===undefined)mem[k]=firstTime(k);
  const open=!!mem[k];
  return c.h('div',{class:'uitleg'},c.h('button',{type:'button',class:'link uitleg-link','aria-expanded':String(open),on:{click:()=>{mem[k]=!open;try{root.localStorage?.setItem(seenKey(k),'1');}catch{}c.rerender();}}},
   c.icon('info'),' '+(open?W.close:W.link)[c.lang]+(open?'':': '+CARDS[k].title[c.lang])),open?body(c,k,max):null);
 }
 // All cards, for Profiel.
 function list(c){
  const {h}=c;
  return h('section',{class:'kaart uitleg-lijst','aria-label':W.list[c.lang]},h('p',{class:'vraag',style:'margin:0'},W.list[c.lang]),h('p','label',W.listSub[c.lang]),
   ...ORDER.map(k=>h('details',null,h('summary',null,CARDS[k].title[c.lang]),h('p',null,CARDS[k].text[c.lang]))),root.FMZMemberBronnen?root.FMZMemberBronnen.link(c):null);
 }
 return Object.freeze({CARDS,ORDER,W,words,forProposal,link,list});
});
