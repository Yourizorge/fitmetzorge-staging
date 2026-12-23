'use strict';
// Rek- en mobiliteitsoefeningen (Youri 2026-12-23: "zoek ook nog stretch oefeningen op"). 23 nieuwe stretches met
// animatie, uitleg (nl/en/de) en namen; vindbaar met "rekken", "stretchen", "mobiliteit" (ook Engels en Duits).
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('./catalog.cjs'),X=require('./poses/index.cjs'),V=require('./namen_nl_de.js'),Z=require('./zoek.js'),A=require('./aliases.js');
const B=require('./bekendheid.js'),RULES=require('../youri_coach_v1/rules.cjs');

const NIEUW=['half-kneeling-hamstring-stretch','downward-dog-stretch','leg-swings','couch-stretch','lizard-stretch',
 'knee-to-wall-ankle-stretch','step-calf-stretch','pigeon-stretch','seated-figure-four-stretch','deep-squat-stretch','standing-knee-hug',
 'happy-baby-stretch','butterfly-stretch','side-lunge-stretch','cobra-stretch','sphinx-stretch','thread-the-needle-stretch',
 'kneeling-lat-stretch','puppy-stretch','wall-angels','hands-behind-back-chest-stretch','arm-swings','wrist-flexor-stretch'];
// Rustig in beweging (warming-up), mogen herhalingen hebben; de rest houd je vast en is nooit sets x herhalingen.
const DYNAMISCH=new Set(['leg-swings','standing-knee-hug','wall-angels','arm-swings']);

test('rek: 23 nieuwe stretches met animatie, uitleg en namen in drie talen',()=>{
 assert.equal(new Set(NIEUW).size,23);
 for(const s of NIEUW){const e=C.bySlug(s);assert.ok(e,s);assert.ok(X.poses[s],s+' animatie');
  for(const l of ['nl','en','de'])assert.ok(X.texts[s]?.[l],s+' uitleg '+l);
  assert.ok(V[s]&&V[s][0]&&V[s][1],s+' nl/de naam');assert.ok(B.score(s)>=1&&B.score(s)<40,s+' bekendheid onderaan');}
});

test('rek: stretches die je vasthoudt komen nooit als sets x herhalingen in een schema',()=>{
 for(const s of NIEUW)assert.equal(RULES.isStretch(s),!DYNAMISCH.has(s),s);
});

test('rek: elke stretch zegt dat je rustig blijft en stopt bij pijn of houdt het klein',()=>{
 for(const s of NIEUW){const t=X.texts[s].nl,all=[...t.steps,t.tip].join(' ');
  assert.match(all,/rustig|langzaam|ontspannen/i,s);
  if(!DYNAMISCH.has(s))assert.match(all,/pijn|niet verend|stop/i,s);}
});

for(const [lang,woorden] of [[0,['rekken','stretchen','rekoefening','mobiliteit','stretch']],[1,['stretch','stretching','mobility']],[2,['dehnen','dehnung','mobilitat','beweglichkeit']]])
 test(`rek: zoeken op rek-woorden vindt de stretches (${['nl','en','de'][lang]})`,()=>{
  for(const q of woorden){const r=Z.zoek(q,{lang}).map(x=>x.slug);
   for(const s of ['pigeon-stretch','cobra-stretch','leg-swings','child-s-pose','hamstring-stretch'])assert.ok(r.includes(s),q+': '+s);
   for(const s of ['barbell-bench-press','barbell-squat','push-up'])assert.ok(!r.includes(s),q+' vindt geen krachtoefening '+s);}
 });

test('rek: categorie stretch/mobiliteit',()=>{
 for(const s of [...NIEUW,'child-s-pose','cat-stretch','world-s-greatest-stretch','arm-circles','ankle-circles'])assert.equal(Z.rek(s),true,s);
 for(const s of ['barbell-bench-press','plank','bodyweight-squat','iliotibial-tract-smr','star-jump'])assert.equal(Z.rek(s),false,s);
});

test('rek: bekende bijnamen in schema\'s vinden de juiste stretch',()=>{
 for(const [n,s] of [['duif','pigeon-stretch'],['duifhouding','pigeon-stretch'],['cobra','cobra-stretch'],['sfinx','sphinx-stretch'],
  ['hond naar beneden','downward-dog-stretch'],['downward dog','downward-dog-stretch'],['herabschauender hund','downward-dog-stretch'],
  ['vlinder','butterfly-stretch'],['vlinderstretch','butterfly-stretch'],['hagedis','lizard-stretch'],['happy baby','happy-baby-stretch'],
  ['beenzwaaien','leg-swings'],['armzwaaien','arm-swings'],['figuur 4','seated-figure-four-stretch'],['diepe hurkzit','deep-squat-stretch']])
  assert.equal(A.resolve(null,[n]),s,n);
});
