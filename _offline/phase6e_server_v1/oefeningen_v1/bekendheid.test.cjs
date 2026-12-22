'use strict';
// Bekendheid (how well known an exercise is): the classics first in every exercise list (Youri 2026-12-22:
// "de bekendste allemaal hoger dan de onbekende").
const test=require('node:test'),assert=require('node:assert');
const B=require('./bekendheid.js'),C=require('./catalog.cjs');
const O=require('../member_v1/oefening.js');
const W=require('../owner_v1/work.js');

test('elke oefening uit de bibliotheek heeft een eigen bekendheid (1-100), geen enkele onbekend',()=>{
 const S=B.scores();
 assert.equal(Object.keys(S).length,C.all().length);
 for(const e of C.all()){const s=S[e.slug];assert.ok(Number.isInteger(s)&&s>=1&&s<=100,e.slug+' heeft geen geldige score: '+s);}
 assert.equal(B.score('bestaat-niet'),0);
});

test('klassiekers staan boven varianten, stretches en worpen onderaan',()=>{
 const s=B.score;
 assert.ok(s('barbell-bench-press')>s('wide-grip-decline-barbell-pullover'));
 assert.ok(s('barbell-curl')>s('lying-leg-curls')&&s('dumbbell-bicep-curl')>s('lying-leg-curls')&&s('hammer-curls')>s('seated-leg-curl'));
 assert.ok(s('hammer-curls')>s('zottman-preacher-curl'));
 for(const x of ['seated-biceps','chest-push-single-response','medicine-ball-chest-pass','latissimus-dorsi-smr','isometric-chest-squeezes','calf-stretch-hands-against-wall'])
  assert.ok(s(x)<40,x+' hoort onderaan: '+s(x));
 for(const x of ['barbell-bench-press','barbell-squat','barbell-deadlift','push-up','pull-up','wide-grip-lat-pulldown','seated-cable-rows','dumbbell-shoulder-press',
  'barbell-curl','triceps-pushdown','dumbbell-lunges','leg-press','leg-extensions','lying-leg-curls','standing-calf-raises','plank','crunches','hip-thrust',
  'side-lateral-raise','face-pull','cable-chest-fly','goblet-squat','romanian-deadlift','one-arm-kettlebell-swings','mountain-climbers'])
  assert.ok(s(x)>=90,x+' is een klassieker: '+s(x));
});

test('relevantie: exacte naam, dan begin van de naam, dan een woord in de naam (ook achter in een samenstelling)',()=>{
 assert.equal(B.relevantie('Plank','plank'),0);
 assert.equal(B.relevantie('Bankdrukken met stang','bankdrukken'),1);
 assert.equal(B.relevantie('Leg curl (liggend)','curl'),2);
 assert.equal(B.relevantie('Bicepscurl met stang','curl'),2,'curl achter in "bicepscurl" telt als naam');
 assert.equal(B.relevantie('Heupbrug','rug'),3,'rug in brug telt niet (te kort)');
});

const top=(q,g,lang,n=10)=>O.pickList(q,g,lang).slice(0,n).map(x=>x.slug);
test('leden-app: spiergroep zonder zoekterm begint met de klassiekers',()=>{
 for(const lang of [0,1,2]){
  assert.equal(top('','borst',lang)[0],'barbell-bench-press','borst '+lang);
  assert.equal(top('','benen',lang)[0],'barbell-squat','benen '+lang);
  assert.equal(top('','rug',lang)[0],'barbell-deadlift','rug '+lang);
  assert.ok(['dumbbell-shoulder-press','barbell-shoulder-press'].includes(top('','schouders',lang)[0]),'schouders '+lang);
  assert.ok(['barbell-curl','dumbbell-bicep-curl'].includes(top('','armen',lang)[0]),'armen '+lang);
  assert.equal(top('','buik',lang)[0],'plank','buik '+lang);
 }
 const rug=top('','rug',0,8);
 for(const x of ['wide-grip-lat-pulldown','bent-over-barbell-row','seated-cable-rows','pull-up'])assert.ok(rug.includes(x),x+' in top 8 rug: '+rug);
});

test('leden-app: "curl" geeft biceps curls voor leg curls, in NL, EN en DE',()=>{
 for(const lang of [0,1,2]){
  const l=O.pickList('curl','',lang).map(x=>x.slug),leg=l.indexOf('lying-leg-curls');
  for(const x of ['barbell-curl','dumbbell-bicep-curl','hammer-curls'])assert.ok(l.indexOf(x)>=0&&l.indexOf(x)<leg,x+' voor leg curl ('+lang+'): '+l.slice(0,10));
 }
});

test('leden-app: exacte naam eerst, en bekende varianten boven obscure',()=>{
 assert.equal(O.pickList('opdrukken','',0)[0].slug,'push-up');
 assert.equal(O.pickList('bankdrukken','',0)[0].slug,'barbell-bench-press');
 assert.equal(O.pickList('bench press','',1)[0].slug,'barbell-bench-press');
 assert.equal(O.pickList('bankdrücken','',2)[0].slug,'barbell-bench-press');
 assert.equal(O.pickList('squat','',1)[0].slug,'squat');
});

test('eigenaar: schema-editor gebruikt dezelfde bekendheid',()=>{
 const en=q=>W.zoek(q).map(h=>h.slug);
 const c=en('curl'),leg=c.indexOf('lying-leg-curls');
 assert.ok(c.indexOf('barbell-curl')>=0&&(leg<0||c.indexOf('barbell-curl')<leg),'curl: '+c);
 assert.ok(c.indexOf('dumbbell-bicep-curl')>=0&&(leg<0||c.indexOf('dumbbell-bicep-curl')<leg),'curl: '+c);
 const rug=en('rug').slice(0,5);
 for(const x of rug)assert.ok(B.score(x)>=90,'rug top 5 alleen klassiekers: '+rug);
 assert.equal(en('borst')[0],'barbell-bench-press');
 assert.equal(en('benen')[0],'barbell-squat');
});

test('gedeelde sorteerfunctie: relevantie, dan bekendheid, dan alfabet',()=>{
 const l=[{slug:'zottman-curl',naam:'Zottman curl'},{slug:'barbell-curl',naam:'Bicepscurl met stang'},{slug:'lying-leg-curls',naam:'Leg curl (liggend)'},{slug:'seated-biceps',naam:'Bicepsstretch'}];
 assert.deepEqual(B.sorteer(l,'').map(x=>x.slug),['barbell-curl','lying-leg-curls','zottman-curl','seated-biceps']);
 assert.equal(B.sorteer(l,'zottman curl')[0].slug,'zottman-curl');
});
