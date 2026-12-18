'use strict';
// Fotocheck door Youri AI: pure rules. Spec docs/superpowers/specs/2026-12-18-fotocheck-youri-ai-design.md
const B=require('../billing_v1/rules.cjs');
const CR=require('../cijfers_v1/rules.cjs');
const L=require('../youri_ai_v1/exercise_library.cjs');
const DAY=86400000;
const CONSENT='fotocheck-1';
const POSES=Object.freeze(['front','side','back']);
const LIMITS=Object.freeze({bytes:90*1024,sets:12,cadenceDays:14,graceDays:30});
const MUSCLES=Object.freeze(['chest','back','shoulders','arms','core','legs','glutes','posture']);
const COMPOSITION=Object.freeze(['drier','same','more_fat','unclear']);

// Youri AI members only; PT clients are judged by Youri himself (decision 18 dec).
function eligible(state,now){
 if(!state)return {ok:false,code:'not_ai'};
 if(B.summary(state,now).tier!=='ai')return {ok:false,code:'not_ai'};
 if(CR.isPt(state,now))return {ok:false,code:'not_eligible'};
 return {ok:true};
}
// Photos go 30 days after Youri AI ended (revoked grants end at the revoke; canceled subscriptions at their end).
function sweepDue(state,now){
 if(!state)return true;
 // PT client: Youri judges; leftover Youri AI photos go 30 days after PT started.
 const pt=B.grantsFor(state).filter(g=>g.kind==='personal_coaching'&&!g.revoked&&g.start<=now&&now<g.end);
 if(pt.length)return now>=Math.min(...pt.map(g=>g.start))+LIMITS.graceDays*DAY;
 if(B.summary(state,now).tier==='ai')return false;
 const ends=[...B.grantsFor(state).filter(g=>g.tier==='ai').map(g=>g.end),
  ...state.subscriptions.filter(s=>s.plan==='ai'&&!['active','trialing','past_due'].includes(s.status)).map(s=>s.cancel_at||s.period_end)]
  .filter(Number.isSafeInteger);
 if(!ends.length)return true;
 return now>=Math.max(...ends)+LIMITS.graceDays*DAY;
}
const nextReviewAt=last=>Number.isSafeInteger(last)?last+LIMITS.cadenceDays*DAY:null;

// Honest about drier / more fat, but never numbers on fat or weight and never a verdict on looks.
// No amounts at all (also written out: 'vijf kilo'), so units alone are refused.
const NUMBERS=/%|(^|[^\p{L}])(procent|percent|prozent|kg|kilo|kilos|kilogram|lbs|pond|pounds|bmi)(?=$|[^\p{L}])/iu;
const WORDS=/(^|[^\p{L}])(dik|dikke|dun|dunne|mooi|mooie|lelijk|lelijke|aantrekkelijk|vetpercentage|ugly|beautiful|skinny|attractive|hässlich|hässliche|schön|dünn|body ?fat ?percentage|körperfettanteil|fat|fatter|thin|slim|overweight|obese|hot|sexy|dick|fett|übergewicht)(?=$|[^\p{L}])/iu;
const plain=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.length<=max&&!NUMBERS.test(s)&&!WORDS.test(s);
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
function checkReview(r){
 const bad={ok:false,code:'review_invalid'};
 if(!exact(r,['grown','behind','composition','tips','note']))return bad;
 const point=p=>exact(p,['muscle','text'])&&MUSCLES.includes(p.muscle)&&plain(p.text,200);
 const tip=t=>exact(t,['exercise','text'])&&typeof t.exercise==='string'&&Object.hasOwn(L.EXERCISES,t.exercise)&&plain(t.text,200);
 if(!Array.isArray(r.grown)||r.grown.length>3||!r.grown.every(point))return bad;
 if(!Array.isArray(r.behind)||r.behind.length>3||!r.behind.every(point))return bad;
 if(!COMPOSITION.includes(r.composition))return bad;
 if(!Array.isArray(r.tips)||r.tips.length<2||r.tips.length>3||!r.tips.every(tip))return bad;
 if(!plain(r.note,240))return bad;
 return {ok:true,review:JSON.parse(JSON.stringify(r))};
}

// Fixed stand-in until Youri says yes to real AI. Same shape the real provider must return.
const COPY={
 nl:{grown:'Je rug oogt breder dan vorige keer.',behind:'Je schouders mogen nog wat meer volume krijgen.',
  row:'Roei twee keer per week, 3 sets van 10.',raise:'Zijwaarts heffen, 3 sets van 12, rustig omlaag.',bridge:'Heupbrug als vaste start van je training.',
  first:'Dit is je startpunt. Over twee weken vergelijken we.',next:'Goed bezig. Houd dit ritme vast.'},
 en:{grown:'Your back looks broader than last time.',behind:'Your shoulders could use a bit more volume.',
  row:'Row twice a week, 3 sets of 10.',raise:'Lateral raises, 3 sets of 12, slow on the way down.',bridge:'Start each workout with hip bridges.',
  first:'This is your starting point. We compare in two weeks.',next:'Good work. Keep this rhythm.'},
 de:{grown:'Dein Rücken wirkt breiter als beim letzten Mal.',behind:'Deine Schultern dürfen noch etwas mehr Volumen bekommen.',
  row:'Zweimal pro Woche rudern, 3 Sätze à 10.',raise:'Seitheben, 3 Sätze à 12, langsam ablassen.',bridge:'Beginne jedes Training mit Hüftbrücken.',
  first:'Das ist dein Startpunkt. In zwei Wochen vergleichen wir.',next:'Gut gemacht. Halte diesen Rhythmus.'}};
function deterministicReview(prev,cur,lang){
 const c=COPY[lang]||COPY.nl;
 if(!prev)return {grown:[],behind:[],composition:'unclear',tips:[{exercise:'row',text:c.row},{exercise:'bridge',text:c.bridge}],note:c.first};
 return {grown:[{muscle:'back',text:c.grown}],behind:[{muscle:'shoulders',text:c.behind}],composition:'same',
  tips:[{exercise:'raise',text:c.raise},{exercise:'row',text:c.row}],note:c.next};
}
module.exports=Object.freeze({sweepDue,CONSENT,POSES,LIMITS,MUSCLES,COMPOSITION,DAY,eligible,nextReviewAt,checkReview,deterministicReview});
