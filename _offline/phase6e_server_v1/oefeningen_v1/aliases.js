// Exercise name lookup: Dutch, German and English names (also old schedule names) -> library slug.
// Names shown to members always stay English (names.js); a name we cannot match stays the trainer's own text.
// Spec: docs/superpowers/specs/2026-12-18-oefeninganimaties-design.md
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./names.js'));
 else root.FMZOefAliases=factory(root.FMZOefNames||{});
})(typeof globalThis!=='undefined'?globalThis:this,function(N){
 'use strict';
 const has=k=>typeof k==='string'&&Object.prototype.hasOwnProperty.call(N,k);
 const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\([^)]*\)/g,' ').replace(/[^a-z0-9]+/g,' ').trim();
 const tight=s=>norm(s).replace(/ /g,'');
 // Whole names that do not translate word for word.
 const ALIAS={
  'goblet squat':'goblet-squat','goblet kniebeuge':'goblet-squat','kniebeuge':'squat',
  'squat zonder gewicht':'bodyweight-squat','kniebeuge ohne gewicht':'bodyweight-squat','bodyweight squat':'bodyweight-squat',
  'heupbrug':'single-leg-glute-bridge','hip bridge':'single-leg-glute-bridge','huftbrucke':'single-leg-glute-bridge','bilbrug':'single-leg-glute-bridge',
  'heupbrug op de vloer':'single-leg-glute-bridge','floor hip bridge':'single-leg-glute-bridge','huftbrucke am boden':'single-leg-glute-bridge',
  'vloerdrukken':'dumbbell-floor-press','floor press':'dumbbell-floor-press','bodendrucken':'dumbbell-floor-press',
  'muurdrukken':'incline-push-up','wall push up':'incline-push-up','wandliegestutz':'incline-push-up',
  'opdrukken tegen een tafel':'incline-push-up','schrage liegestutze':'incline-push-up',
  'opdrukken':'pushups','push up':'pushups','pushup':'pushups','liegestutz':'pushups','liegestutze':'pushups',
  'dumbbell roeien':'one-arm-dumbbell-row','dumbbell row':'one-arm-dumbbell-row','kurzhantelrudern':'one-arm-dumbbell-row',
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
  'farmer walk':'farmer-s-walk','boerenloop':'farmer-s-walk','plank':'plank','planken':'plank','unterarmstutz':'plank',
  'hip thrust':'hip-thrust','lat pulldown':'wide-grip-lat-pulldown','latzug':'wide-grip-lat-pulldown',
  'leg press':'leg-press','beinpresse':'leg-press','step up':'dumbbell-step-ups','split squat':'split-squats',
  'roemeense deadlift':'romanian-deadlift','rumanisches kreuzheben':'romanian-deadlift','romanian deadlift':'romanian-deadlift',
  'deadlift':'barbell-deadlift','kreuzheben':'barbell-deadlift',
  'bankdrukken':'barbell-bench-press','bankdrucken':'barbell-bench-press','bench press':'barbell-bench-press',
  'beenstrekken':'leg-extensions','beinstrecker':'leg-extensions','leg extension':'leg-extensions','beencurl':'lying-leg-curls','beincurl':'lying-leg-curls','leg curl':'lying-leg-curls',
  'kuitheffen':'standing-calf-raises','wadenheben':'standing-calf-raises','calf raise':'standing-calf-raises','crunch':'crunches','buikspieren':'crunches',
  'optrekken':'pullups','klimmzug':'pullups','klimmzuge':'pullups','pull up':'pullups','chin up':'chin-up','uitvalspas':'bodyweight-walking-lunge','ausfallschritt':'bodyweight-walking-lunge',
  'wandelen':'walking-treadmill','walking':'walking-treadmill','gehen':'walking-treadmill','fietsen':'bicycling','radfahren':'bicycling',
 };
 const BY_NAME=new Map(),BY_TIGHT=new Map();
 for(const [slug,v] of Object.entries(N)){BY_NAME.set(norm(v[0]),slug);BY_TIGHT.set(tight(v[0]),slug);}
 const AL=new Map(Object.entries(ALIAS).filter(([,s])=>N[s]).map(([k,s])=>[norm(k),s]));
 // Single words, to match the rest of the library loosely.
 const WORD={buikspieren:'crunch',halter:'barbell',stang:'barbell',langhantel:'barbell',kurzhantel:'dumbbell',kabel:'cable',elastiek:'bands',band:'bands',
  roeien:'row',rudern:'row',drukken:'press',pers:'press',drucken:'press',schouder:'shoulder',schulter:'shoulder',borst:'chest',brust:'chest',
  bank:'bench',schuin:'incline',heffen:'raise',heben:'raise',buigen:'curl',krullen:'curl',been:'leg',bein:'leg',benen:'leg',kuit:'calf',wade:'calf',
  buik:'crunch',bauch:'crunch',zittend:'seated',sitzend:'seated',staand:'standing',stehend:'standing',liggend:'lying',liegend:'lying',
  enkel:'one',een:'one',arm:'arm',voor:'front',zijwaarts:'lateral',achter:'rear',breed:'wide',smal:'close',uitvalspas:'lunge',ausfallschritt:'lunges',
  optrekken:'pull',klimmzug:'pull',dips:'dips',opdrukken:'push',liegestutz:'push',kniebuiging:'squat',kniebeuge:'squat'};
 const words=s=>norm(s).split(' ').filter(Boolean).map(w=>WORD[w]||w);
 // Sure matches only: a known nickname or the library name itself (no loose word matching).
 function sure(q){const n=norm(q);if(!n)return null;if(has(q))return q;if(AL.has(n))return AL.get(n);if(BY_NAME.has(n))return BY_NAME.get(n);return BY_TIGHT.get(tight(q))||null;}
 function libraryName(q){let s=sure(q);if(!s)for(const part of String(q||'').split(/\s+(?:of|or|oder)\s+|\s*\/\s*/i)){s=sure(part);if(s)break;}return s?N[s][0]:null;}
 function single(q){
  const n=norm(q);if(!n)return [];
  if(has(q))return [q];
  if(AL.has(n))return [AL.get(n)];
  if(BY_NAME.has(n))return [BY_NAME.get(n)];
  if(BY_TIGHT.has(tight(q)))return [BY_TIGHT.get(tight(q))];
  const qw=words(q).filter(w=>w.length>1);if(!qw.length)return [];
  const scored=[];
  for(const [slug,v] of Object.entries(N)){const nw=norm(v[0]).split(' ');let hit=0;for(const w of qw)if(nw.some(x=>x===w||(w.length>3&&x.startsWith(w))||(x.length>3&&w.startsWith(x))))hit++;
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
 function resolve(id,labels){if(has(id))return id;for(const l of list(labels)){const r=find(l);if(r.length)return r[0];}return null;}
 // The name a member sees: the English library name when we know the exercise, otherwise the trainer's own text.
 function name(id,labels){const s=resolve(id,labels);if(s)return N[s][0];const own=list(labels).find(Boolean);return own==null?'':String(own);}
 return Object.freeze({find,resolve,name,norm,libraryName});
});
