'use strict';
// Exercise search shared by the member app (member_v1/oefening.js pickList) and, the same rules, the owner's schema editor
// (owner_v1/work.js zoek). Testronde 4: in the member app "borst" did not find Bankdrukken and "rug" found "brug"/"shrugs"
// but no rows. It finds Dutch, English and German names plus muscle-group words ("borst", "chest", "Brust") and gym words
// ("hurk" = squat, "roeien" = row), and sorts like the owner editor: the exact name first, then by how well known it is
// (oefeningen_v1/bekendheid.js), within that by how well it matches, last only inside a word ("rug" in "brug").
// zoek(query, {lang 0/1/2, max, min letters, filter(slug, groep), extra(slug) more text to search}) ->
//  [{slug, naam (in lang), en, nl, groep, rel}]
(function(root,factory){
 const api=factory(root,typeof require==='function'&&typeof module==='object'?require:null);
 if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZOefZoek=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root,req){
 const load=(g,f)=>()=>root[g]||(req?req(f):null);
 const names=load('FMZOefNames','./names.js'),nlde=load('FMZOefNamenNlDe','./namen_nl_de.js'),bekend=load('FMZOefBekendheid','./bekendheid.js'),dubbel=load('FMZOefDubbel','./dubbel.js');
 const plain=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,' ').trim();
 // Muscle-group words in Dutch, English and German (without accents, as plain() makes them).
 const SPIER={abductors:'heup heupen buitenkant abductoren hip hips abductors hufte abduktoren',
  adductors:'binnenkant dij dijen liezen adductoren inner thigh adductors adduktoren',back:'rug rugspieren lats back latissimus rucken',
  biceps:'biceps arm armen arms arme bizeps',calves:'kuit kuiten calf calves wade waden',chest:'borst borstspieren chest pecs brust',
  core:'buik buikspieren core romp abs abdominals bauch rumpf',forearms:'onderarm onderarmen grip forearm forearms unterarm unterarme',
  glutes:'bil billen glutes glute butt po gesass',hamstrings:'hamstrings achterkant bovenbeen benen legs beine oberschenkel',
  'lower-back':'onderrug rug lower back rucken',neck:'nek neck nacken hals',quadriceps:'bovenbeen dijen quadriceps benen quads legs thighs beine oberschenkel',
  shoulders:'schouder schouders shoulder shoulders delts schulter schultern',trapezius:'trapezius nek schouders traps nacken schultern',
  triceps:'triceps arm armen arms arme trizeps'};
 // Gym words people type that are not in the name.
 const SYN=[[/squat/i,'hurk hurken kniebuiging kniebeuge'],[/\brows?\b|rowing/i,'roeien rudern'],[/bench press/i,'bankdrukken bankdrucken'],
  [/push ?-?ups?\b/i,'opdrukken liegestutz'],[/lunge/i,'uitvalspas ausfallschritt'],[/crunch|sit ?-?up/i,'buik bauch'],
  [/pull ?-?ups?|chin ?-?ups?/i,'optrekken klimmzug'],[/deadlift/i,'deadlift kreuzheben'],[/pulldown/i,'latpulldown'],[/plank/i,'plank planken unterarmstutz']];
 // Stretches and mobility (Youri 2026-12-23): one category, found with "rekken", "stretchen", "mobiliteit" (also English
 // and German). Foam rolling is not in it. rek(slug) tells whether an exercise belongs to it.
 const REK=/(^|-)stretch(-|$)|child-s-pose|^the-straddle$|^pyramid$|^hug-|^upward-|world-s-greatest|^90-90|chin-to-chest|ankle-on-the-knee|knee-across|one-knee-to-chest|looking-at-ceiling|^iron-crosses|runner-s|^lying-(glute|hamstring|prone-quadriceps)$|^seated-(glute|hamstring|biceps|front-deltoid)$|^adductor(-groin)?$|lying-bent-leg-groin|kneeling-hip-flexor|standing-hip-flexors|^quad-|on-your-|^all-fours|^overhead-lat$|^elbows-back$|one-arm-against-wall|side-wrist-pull|london-bridges|upper-back-leg-grab|round-the-world|^spinal|^dancer|torso-rotation|groiners|standing-toe-touches|platform-hamstring|circles$|wrist-rotations|^leg-swings$|^arm-swings$|^standing-knee-hug$|^wall-angels$|^inchworm$/;
 const rek=slug=>typeof slug==='string'&&!/(^|-)smr$|foam|release/.test(slug)&&REK.test(slug);
 const REKWOORD='rekken rek rekoefening rekoefeningen stretchen stretch stretches stretching mobiliteit lenigheid soepel mobility flexibility dehnen dehnung dehnubungen mobilitat beweglichkeit';
 let INDEX=null;
 function index(){
  if(INDEX&&INDEX.length)return INDEX;
  const N=names()||{},V=nlde()||{},D=dubbel();
  // An exercise that is in the library twice shows once (oefeningen_v1/dubbel.js, testronde 5).
  INDEX=Object.entries(N).filter(([slug])=>!(D&&D.verborgen(slug))).map(([slug,[en,,groep]])=>{const t=V[slug]||[],nl=t[0]||en,de=t[1]||en;
   const extra=SYN.filter(([re])=>re.test(en)).map(([,w])=>w).join(' ');
   return {slug,en,nl,de,groep:groep||null,pn:[plain(nl),plain(en),plain(de)],words:plain([nl,en,de,slug].join(' ')),more:plain((SPIER[groep]||'')+' '+extra+(rek(slug)?' '+REKWOORD:''))};});
  return INDEX;
 }
 const starts=(text,x)=>text.startsWith(x)||text.includes(' '+x);
 // How well one exercise matches the typed words (lower is better, 9 = no match): 0 the exact name, 1 the name starts with it
 // or its muscle group or gym word was typed, 2 every word starts a word of the name, 3 every word starts a word in another
 // language, 5 only inside a word ("rug" in "brug").
 function rel(e,w,q,lang,words,B){
  const pn=e.pn[lang===1?1:lang===2?2:0],nm=lang===1?e.en:lang===2?e.de:e.nl,all=w.join(' ');let r=9;
  if(w.every(x=>starts(words,x)||words.includes(x))){
   r=pn===all?0:pn.startsWith(all)?1:(w.every(x=>starts(pn,x))||(B&&B.relevantie(nm,q)<=2))?2:w.every(x=>starts(words,x))?3:5;}
  if(r>1&&w.length&&w.every(x=>starts(words,x)||words.includes(x)||starts(e.more,x))&&w.some(x=>starts(e.more,x)))r=1;
  return r;
 }
 function zoek(q,opts={}){
  const lang=opts.lang===1||opts.lang==='en'?1:opts.lang===2||opts.lang==='de'?2:0,min=opts.min??2,max=opts.max??Infinity;
  const p=plain(q),w=p.split(' ').filter(Boolean);if(p.length<min)return [];
  const B=bekend(),out=[];
  for(const e of index()){
   if(opts.filter&&!opts.filter(e.slug,e.groep))continue;
   const words=opts.extra?e.words+' '+plain(opts.extra(e.slug)):e.words,r=rel(e,w,q,lang,words,B);
   if(r<9)out.push({slug:e.slug,naam:lang===1?e.en:lang===2?e.de:e.nl,en:e.en,nl:e.nl,groep:e.groep,rel:r});}
  const sorted=B?out.sort(B.vergelijk):out.sort((a,b)=>a.rel-b.rel||a.naam.localeCompare(b.naam,'nl'));
  return sorted.slice(0,max);
 }
 return Object.freeze({zoek,plain,SPIER,rek});
});
