// Exercise name lookup: Dutch, German and English names (also old schedule names) -> library slug.
// Names shown to members always stay English (names.js); a name we cannot match stays the trainer's own text.
// Spec: docs/superpowers/specs/2026-12-18-oefeninganimaties-design.md
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./names.js'),require('./dubbel.js'));
 else root.FMZOefAliases=factory(root.FMZOefNames||{},null,root);
})(typeof globalThis!=='undefined'?globalThis:this,function(N,D0,root){
 'use strict';
 // Exercises in the library twice (oefeningen_v1/dubbel.js): an old slug or name gives the visible twin.
 const canon=s=>{const D=D0||root&&root.FMZOefDubbel;return D?D.canon(s):s;},hidden=s=>{const D=D0||root&&root.FMZOefDubbel;return !!D&&D.verborgen(s);};
 const has=k=>typeof k==='string'&&Object.prototype.hasOwnProperty.call(N,k);
 const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\([^)]*\)/g,' ').replace(/[^a-z0-9]+/g,' ').trim();
 // Like norm, but keeps the words in brackets: "Pushups (Close and Wide Hand Positions)" stays its own name.
 const normP=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const tight=s=>normP(s).replace(/ /g,'');
 // Whole names that do not translate word for word.
 const ALIAS={
  'goblet squat':'goblet-squat','goblet kniebeuge':'goblet-squat','kniebeuge':'squat',
  'squat zonder gewicht':'bodyweight-squat','kniebeuge ohne gewicht':'bodyweight-squat','bodyweight squat':'bodyweight-squat',
  'heupbrug':'single-leg-glute-bridge','hip bridge':'single-leg-glute-bridge','huftbrucke':'single-leg-glute-bridge','bilbrug':'single-leg-glute-bridge',
  'heupbrug op de vloer':'single-leg-glute-bridge','floor hip bridge':'single-leg-glute-bridge','huftbrucke am boden':'single-leg-glute-bridge',
  'vloerdrukken':'dumbbell-floor-press','floor press':'dumbbell-floor-press','bodendrucken':'dumbbell-floor-press',
  'muurdrukken':'incline-push-up','wall push up':'incline-push-up','wandliegestutz':'incline-push-up',
  'opdrukken tegen een tafel':'incline-push-up','schrage liegestutze (tisch)':'incline-push-up','schrage liegestutze':'incline-push-up',
  'opdrukken':'push-up','push up':'push-up','pushup':'push-up','liegestutz':'push-up','liegestutze':'push-up',
  'dumbbell roeien':'dumbbell-row','kurzhantelrudern':'dumbbell-row',
  'roeien':'seated-cable-rows','row':'seated-cable-rows','rudern':'seated-cable-rows',
  'elastiek roeien':'seated-cable-rows','band row':'seated-cable-rows','bandrudern':'seated-cable-rows',
  'superman roeien op de buik':'superman','prone superman row':'superman','superman rudern in bauchlage':'superman',
  'schouderdrukken':'dumbbell-shoulder-press','shoulder press':'dumbbell-shoulder-press','schulterdrucken':'dumbbell-shoulder-press',
  'dumbbell schouderpers':'dumbbell-shoulder-press','schouderpers':'dumbbell-shoulder-press',
  'schouderdrukken met elastiek':'shoulder-press-with-bands','band shoulder press':'shoulder-press-with-bands','schulterdrucken mit band':'shoulder-press-with-bands',
  'zijwaarts heffen':'lateral-raise','side raise':'lateral-raise','lateral raise':'lateral-raise','seitheben':'lateral-raise',
  'zijwaarts heffen met elastiek':'lateral-raise-with-bands','band lateral raise':'lateral-raise-with-bands','seitheben mit band':'lateral-raise-with-bands',
  'y heffen op de buik':'dumbbell-lying-rear-lateral-raise','prone y raise':'dumbbell-lying-rear-lateral-raise','y heben in bauchlage':'dumbbell-lying-rear-lateral-raise',
  'elastiek uit elkaar':'band-pull-apart','band pull apart':'band-pull-apart','band auseinanderziehen':'band-pull-apart',
  'dead bug':'dead-bug','dead bug op de vloer':'dead-bug','floor dead bug':'dead-bug','dead bug am boden':'dead-bug',
  'farmer walk':'farmer-s-walk','boerenloop':'farmer-s-walk','plank':'plank','planken':'plank','unterarmstutz':'plank','hoge plank':'high-plank','high plank':'high-plank','plank gestrekte armen':'high-plank',
  'hip thrust':'hip-thrust','lat pulldown':'wide-grip-lat-pulldown','latzug':'wide-grip-lat-pulldown',
  'leg press':'leg-press','beinpresse':'leg-press','step up':'dumbbell-step-ups','split squat':'split-squats',
  'roemeense deadlift':'romanian-deadlift','rumanisches kreuzheben':'romanian-deadlift','romanian deadlift':'romanian-deadlift',
  'deadlift':'barbell-deadlift','kreuzheben':'barbell-deadlift',
  'bankdrukken':'barbell-bench-press','bankdrucken':'barbell-bench-press','bench press':'barbell-bench-press',
  'beenstrekken':'leg-extensions','beinstrecker':'leg-extensions','leg extension':'leg-extensions','beencurl':'lying-leg-curls','beincurl':'lying-leg-curls','leg curl':'lying-leg-curls',
  'kuitheffen':'standing-calf-raises','wadenheben':'standing-calf-raises','calf raise':'standing-calf-raises','crunch':'crunches','buikspieren':'crunches',
  'optrekken':'pull-up','klimmzug':'pull-up','klimmzuge':'pull-up','pull up':'pull-up','chin up':'chin-up','uitvalspas':'bodyweight-walking-lunge','ausfallschritt':'bodyweight-walking-lunge',
  'roeien (ergometer)':'rowing-stationary','roeien op de ergometer':'rowing-stationary','push up (of op knieen)':'push-up',
  'squat with bands':'squat-with-bands', // old English name (renamed: Squats - With Bands is another exercise)
  // Stretches (2026-12-23): the names trainers and members use for them.
  'duif':'pigeon-stretch','duifhouding':'pigeon-stretch','pigeon':'pigeon-stretch','taube':'pigeon-stretch',
  'cobra':'cobra-stretch','kobra':'cobra-stretch','sfinx':'sphinx-stretch','sphinx':'sphinx-stretch',
  'hond naar beneden':'downward-dog-stretch','downward dog':'downward-dog-stretch','herabschauender hund':'downward-dog-stretch',
  'vlinder':'butterfly-stretch','vlinderstretch':'butterfly-stretch','schmetterling':'butterfly-stretch','schmetterlingsdehnung':'butterfly-stretch',
  'hagedis':'lizard-stretch','hagedisstretch':'lizard-stretch','happy baby':'happy-baby-stretch','puppy':'puppy-stretch',
  'beenzwaaien':'leg-swings','beinschwingen':'leg-swings','armzwaaien':'arm-swings','armschwingen':'arm-swings',
  'figuur 4':'seated-figure-four-stretch','figure four':'seated-figure-four-stretch','figure 4':'seated-figure-four-stretch',
  'diepe hurkzit':'deep-squat-stretch','tiefe hocke':'deep-squat-stretch','couch stretch':'couch-stretch','bankstretch':'couch-stretch',
  'draad door de naald':'thread-the-needle-stretch','thread the needle':'thread-the-needle-stretch',
  'wandelen':'walking-treadmill','walking':'walking-treadmill','gehen':'walking-treadmill','fietsen':'bicycling','radfahren':'bicycling',
 };
 // Exact library names win over everything else (first one wins on a clash).
 const EXACT=new Map(),BY_TIGHT=new Map();
 for(const [slug,v] of Object.entries(N)){if(!EXACT.has(normP(v[0])))EXACT.set(normP(v[0]),slug);if(!BY_TIGHT.has(tight(v[0])))BY_TIGHT.set(tight(v[0]),slug);}
 const AL=new Map(Object.entries(ALIAS).filter(([,s])=>N[s]).map(([k,s])=>[normP(k),s]));
 // Single words, to match the rest of the library loosely.
 const WORD={buikspieren:'crunch',halter:'barbell',stang:'barbell',langhantel:'barbell',kurzhantel:'dumbbell',kabel:'cable',elastiek:'bands',band:'bands',
  roeien:'row',rudern:'row',drukken:'press',pers:'press',drucken:'press',schouder:'shoulder',schulter:'shoulder',borst:'chest',brust:'chest',
  bank:'bench',schuin:'incline',heffen:'raise',heben:'raise',buigen:'curl',krullen:'curl',been:'leg',bein:'leg',benen:'leg',kuit:'calf',wade:'calf',
  buik:'crunch',bauch:'crunch',zittend:'seated',sitzend:'seated',staand:'standing',stehend:'standing',liggend:'lying',liegend:'lying',
  enkel:'one',een:'one',arm:'arm',voor:'front',zijwaarts:'lateral',achter:'rear',breed:'wide',smal:'close',uitvalspas:'lunge',ausfallschritt:'lunges',
  optrekken:'pull',klimmzug:'pull',dips:'dips',opdrukken:'push',liegestutz:'push',kniebuiging:'squat',kniebeuge:'squat'};
 const words=s=>norm(s).split(' ').filter(Boolean).map(w=>WORD[w]||w);
 // Sure matches only: a known nickname or the library name itself (no loose word matching).
 // A trainer's note in brackets ("Squat (pauze)") means it is not a sure match, unless the whole name is known.
 function sure0(q){const n=normP(q);if(!n)return null;if(has(q))return q;if(EXACT.has(n))return EXACT.get(n);if(AL.has(n))return AL.get(n);
  if(/[()]/.test(String(q)))return null;return BY_TIGHT.get(tight(q))||null;}
 function sure(q){const s=sure0(q);return s&&canon(s);}
 const choices=q=>String(q||'').split(/\s+(?:of|or|oder)\s+|\s*\/\s*/i);
 function sureSlug(q){let s=sure(q);if(!s&&!/[()]/.test(String(q)))for(const part of choices(q)){s=sure(part);if(s)break;}return s;}
 function libraryName(q){const s=sureSlug(q);return s?N[s][0]:null;}
 function single(q){
  const n=norm(q);if(!n)return [];
  const s=sure(q);if(s)return [s];
  const qw=words(q).filter(w=>w.length>1);if(!qw.length)return [];
  const scored=[];
  for(const [slug,v] of Object.entries(N)){if(hidden(slug))continue;const nw=norm(v[0]).split(' ');let hit=0;for(const w of qw)if(nw.some(x=>x===w||(w.length>3&&x.startsWith(w))||(x.length>3&&w.startsWith(x))))hit++;
   const score=hit/qw.length-nw.length*0.01;if(hit/qw.length>=0.66)scored.push([score,slug]);}
  return scored.sort((a,b)=>b[0]-a[0]).slice(0,10).map(x=>x[1]);
 }
 // A name like "Lat pulldown of band row" holds two choices: the first one that matches wins.
 function find(q){
  const direct=single(q);if(direct.length)return direct;
  for(const part of String(q||'').split(/\s+(?:of|or|oder)\s+|\s*\/\s*/i)){const r=single(part);if(r.length)return r;}
  return [];
 }
 const list=l=>Array.isArray(l)?l:(l&&typeof l==='object'?Object.values(l):[l]);
 // What a member sees: only sure matches, so the card never shows a different exercise than the trainer wrote.
 function resolve(id,labels){if(has(id))return canon(id);for(const l of list(labels)){const r=sureSlug(l);if(r)return r;}return null;}
 // The name a member sees: the English library name when we know the exercise, otherwise the trainer's own text.
 function name(id,labels){const s=resolve(id,labels);if(s)return N[s][0];const own=list(labels).find(Boolean);return own==null?'':String(own);}
 return Object.freeze({find,resolve,name,norm,libraryName});
});
