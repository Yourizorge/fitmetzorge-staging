'use strict';
// member_v1: de eerste 90 dagen met Youri AI (spec 2026-12-22 online coach, punt 4). Extra momenten in
// week 1 (dag 3), week 2, week 4 (= de 4-wekenevaluatie, nooit dubbel) en week 12. Same rules on the
// server (youri_coach_v1/duwtjes.cjs: a notice in the bell) and in the app (a card on Vandaag).
// Only for the Youri AI package (also its trial); PT clients have Youri himself as coach (Youri 2026-12-22).
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZEerste90=api;})(globalThis,root=>{
 const DAY=864e5,LANGS=['nl','en','de'];
 const KINDS=Object.freeze(['w1','w2','w4','w12']);
 // Day windows after the start day (day 0): short, so a late start never gets an old moment.
 const WINDOWS=Object.freeze({w1:[3,6],w2:[8,13],w4:[28,34],w12:[84,90]});
 const T={
  w1:{title:['Hoe voelen de eerste trainingen?','How do the first workouts feel?','Wie fühlen sich die ersten Trainings an?'],
   body:['Je bent een paar dagen bezig. Wat ging lekker en wat was lastig? Vertel het Youri AI, dan sturen we samen bij.',
    'You have been at it for a few days. What went well and what was hard? Tell Youri AI and we adjust together.',
    'Du bist seit ein paar Tagen dabei. Was lief gut und was war schwer? Erzähl es Youri AI, dann passen wir es gemeinsam an.'],
   card:['Vertel hoe het gaat, dan sturen we bij.','Tell how it goes, we adjust where needed.','Erzähl, wie es läuft, wir passen an.']},
  w2:{title:['Twee weken bezig: even bijsturen','Two weeks in: a quick check-in','Zwei Wochen dabei: kurz nachjustieren'],
   body:['Past je schema bij je week? Is elke oefening duidelijk? Vraag het Youri AI, dan maken we het passend.',
    'Does your schema fit your week? Is every exercise clear? Ask Youri AI and we make it fit.',
    'Passt dein Plan zu deiner Woche? Ist jede Übung klar? Frag Youri AI, dann machen wir ihn passend.'],
   card:['Past je schema? Is alles duidelijk?','Does your schema fit? Is everything clear?','Passt dein Plan? Ist alles klar?']},
  w4:{title:['Vier weken: tijd om terug te kijken','Four weeks: time to look back','Vier Wochen: Zeit für einen Rückblick'],
   body:['Knap dat je vier weken bezig bent. Open Youri AI voor je evaluatie: wat ging goed en wat pakken we nu aan?',
    'Well done, four weeks in. Open Youri AI for your evaluation: what went well and what do we work on next?',
    'Stark, vier Wochen dabei. Öffne Youri AI für deine Auswertung: was lief gut und was nehmen wir uns jetzt vor?'],
   card:['Je evaluatie met Youri AI staat klaar.','Your evaluation with Youri AI is ready.','Deine Auswertung mit Youri AI ist bereit.']},
  w12:{title:['Twaalf weken: kijk hoe ver je bent','Twelve weeks: see how far you came','Zwölf Wochen: sieh, wie weit du bist'],
   body:['Drie maanden geleden begon je. Kijk met Youri AI terug op je voortgang en kies samen een nieuw doel.',
    'You started three months ago. Look back on your progress with Youri AI and pick a new goal together.',
    'Vor drei Monaten hast du angefangen. Schau mit Youri AI auf deinen Fortschritt zurück und wählt gemeinsam ein neues Ziel.'],
   card:['Terugblik en een nieuw doel.','Look back and a new goal.','Rückblick und ein neues Ziel.']}
 };
 const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'});
 const amsDay=ms=>fmt.format(ms);
 const dayNo=ms=>Math.round(Date.parse(amsDay(ms)+'T00:00:00Z')/DAY);
 const li=lang=>typeof lang==='number'?(lang>=0&&lang<=2?lang:0):Math.max(0,LANGS.indexOf(lang));
 const num=x=>Number.isSafeInteger(x)&&x>0;
 // Start: the Youri AI consent or the first schema, whichever came first. No consent: no start.
 function startOf({consent,plans}={}){
  if(!consent||!num(consent.at))return null;
  return Math.min(consent.at,...['training','nutrition'].map(k=>plans?.[k]?.since).filter(num));
 }
 function moment(start,now){
  if(!num(start))return null;
  const d=dayNo(now)-dayNo(start);
  for(const kind of KINDS){const [a,b]=WINDOWS[kind];if(d>=a&&d<=b)return {kind,day:d};}
  return null;
 }
 const text=(kind,lang)=>{const i=li(lang),x=T[kind];return {title:x.title[i],body:x.body[i]};};
 // Youri AI package (also the trial); never PT clients (Youri is their coach) or other tiers.
 const forAi=b=>!!b&&b.tier==='ai'&&b.source!=='personal_coaching';
 // Card on Vandaag, in the style of the 4-week evaluation card. Week 4 only when that card is not there.
 function card(c){
  const co=c.d?.coach,now=typeof c.now==='function'?c.now():Date.now();
  if(!co||!forAi(c.d?.billing)||c.d?.member?.client===true)return null; // PT client (coach relation), also with a subscription (review 2026-12-22)
  const m=moment(startOf(co),now);
  if(!m||m.kind==='w4'&&co.check)return null;
  const {h}=c,i=li(c.lang),href=root.FMZMemberKit?.href?root.FMZMemberKit.href('ai'):'#lid/ai';
  return h('a',{class:'kaart fjord cta',href,'data-eerste90':m.kind},h('img',{src:c.img.ai,alt:'',width:'52',height:'52',class:'intake-foto'}),
   h('div',null,h('h2',null,T[m.kind].title[i]),h('p',null,T[m.kind].card[i])),c.icon('pijl'));
 }
 return Object.freeze({KINDS,WINDOWS,T,startOf,moment,text,forAi,card,amsDay});
});
