'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('./rig.js'),K=require('../member_v1/kit.js');
const bench={gear:[{id:'bench_flat'},{id:'barbell',at:'bar'}],gaze:[0,-1],
 keys:[{hip:[136,106],sh:[93,106],hand:[93,58],foot:[170,168],bar:[93,57]},{hip:[136,106],sh:[93,106],hand:[101,90],foot:[170,168],bar:[101,89]}],
 poles:{knee:[160,80],elbow:[110,140]}};
test('rig: proef-oefening tekenen',()=>{
 for(const p of [0,.3,1]){const s=R.frame(bench,p);assert.match(s,/<path/);assert.doesNotMatch(s,/NaN|undefined/);}
});
test('rig: meerdere sleutelstanden lopen door',()=>{
 const d={...bench,keys:[bench.keys[0],bench.keys[1],{...bench.keys[0],hand:[80,60],bar:[80,59]}]};
 assert.deepEqual(R.at(d,.5).hand,[101,90]);assert.deepEqual(R.at(d,1).hand,[80,60]);
});
test('rig: check vindt onbereikbare hand en zwevende voet',()=>{
 assert.deepEqual(R.check(bench),[]);
 const far={...bench,keys:[{...bench.keys[0],hand:[93,20]}]};
 assert.ok(R.check(far).some(m=>m.includes('hand')));
 const fly={...bench,keys:[{...bench.keys[0],foot:[200,190]}]};
 assert.ok(R.check(fly).length>0);
});
test('rig: ogen volgen de blik',()=>{
 const a=R.frame({...bench,gaze:[1,0]},0),b=R.frame({...bench,gaze:[-1,0]},0);
 assert.notEqual(a,b);assert.doesNotMatch(a,/__EYES__/);
});
test('rig: fase loopt van 0 naar 1 en terug',()=>{
 assert.equal(R.phase(0),0);assert.equal(R.phase(1.6),1);assert.ok(R.phase(2.2)<1&&R.phase(2.2)>0);
});
test('rig: badges ongewijzigd',()=>{
 assert.match(K.mini('lift'),/^<svg/);assert.ok(K.head.includes('cx="28.2" cy="20.6"'));
});
test('rig: punt dat pas in een latere stand staat beweegt mee',()=>{
 const d={...bench,keys:[bench.keys[0],bench.keys[1],{...bench.keys[0],handF:[80,20]}]};
 assert.deepEqual(R.at(d,1).handF,[80,20]);assert.deepEqual(R.at(d,.5).handF,[98,88]);
});
test('rig: beeld zoomt uit als hoofd of gewicht boven de rand komt, bodem blijft gelijk',()=>{
 assert.equal(R.viewBox(bench),'20 10 200 172');
 const up={gear:[{id:'barbell',at:'bar'}],gaze:[1,0],keys:[{hip:[120,124],sh:[122,82],hand:[124,30],bar:[124,29],foot:[122,170]}],poles:{knee:[160,120],elbow:[150,60]}};
 const [x,y,w,h]=R.viewBox(up).split(' ').map(Number);
 assert.ok(y<=29-17-4,'stang past');assert.ok(Math.abs(y+h-182)<0.01,'vloer blijft onderaan');assert.ok(Math.abs(w/h-200/172)<0.01,'zelfde verhouding');
});
// Mini-Youri lichaam en blik (Youri 2026-12-22): strak gespierd lichaam zonder bolletjes, hoofd kijkt mee met de oefening.
const X=require('./poses/index.cjs');
const lijf=s=>s.replace(R.ground,'').replace(/<g data-deel="hoofd"[\s\S]*?<\/g><!--\/hoofd-->/,'');
const kaal={gaze:[1,0],keys:[{hip:[122,96],sh:[128,54],hand:[150,70],foot:[140,168]}],poles:{knee:[170,110],elbow:[110,90]}};
test('rig: lichaam bestaat uit vormen, niet uit rondjes',()=>{
 for(const p of [0,1]){const s=lijf(R.frame(kaal,p));assert.doesNotMatch(s,/<circle|<ellipse/);assert.doesNotMatch(s,/stroke-linecap="round"\/><path d="M[\d. ]+L[\d. ]+" stroke="#/,'geen worstjes');}
});
test('rig: hoofd staat in profiel en kijkt in de richting van de oefening',()=>{
 const s=R.frame(kaal,0);assert.match(s,/data-deel="hoofd" data-zicht="profiel"/);
 assert.ok(R.look(kaal,0).dir[0]>.9,'staand: vooruit');
 const ligt=R.look(bench,0).dir;assert.ok(ligt[1]<-.9,'liggend: plafond');
 const push=X.poses['pushups']||Object.values(X.poses).find(d=>JSON.stringify(d.gaze)==='[1,1]'),d=R.look(push,1).dir;assert.ok(d[1]>.3&&d[0]>0,'push-up: vloer schuin vooruit');
});
test('rig: vooraanzicht kijkt naar de kijker',()=>{
 assert.match(R.frame({...kaal,view:'front'},0),/data-deel="hoofd" data-zicht="voor"/);
});
test('rig: tatoeage op de rechteronderarm (dichtstbijzijnde arm)',()=>{
 assert.equal((R.frame(kaal,0).match(/data-deel="tatoeage"/g)||[]).length,1);
});
test('rig: elke oefening geeft een heel figuur met profielhoofd',()=>{
 for(const [s,d] of Object.entries(X.poses))for(const p of [0,1]){const f=R.frame(d,p);
  assert.match(f,d.view==='front'?/data-zicht="voor"/:/data-zicht="profiel"/,s);assert.doesNotMatch(lijf(f).replace(/<g data-gear[\s\S]*?<\/g><!--\/gear-->/g,''),/<circle|<ellipse/,s);
  const l=R.look(d,p);assert.ok(Number.isFinite(l.tilt)&&Math.abs(l.tilt)<=45,s);}
});
// Beweging tussen de standen (Youri 2026-12-22: "hoe het lichaam beweegt is soms niet goed").
const afst=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),kruis=(a,b,c)=>Math.sign((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));
test('beweging: romp houdt zijn lengte, ook halverwege',()=>{
 for(const [s,d] of Object.entries(X.poses)){const lim=Math.max(...d.keys.map(k=>Math.abs(afst(k.sh,k.hip)-42)))+.3;
  for(let i=0;i<=20;i++){const q=R.at(d,i/20);assert.ok(Math.abs(afst(q.sh,q.hip)-42)<=lim,`${s} p=${i/20}`);}}
});
test('beweging: elleboog en knie klappen niet om tijdens een beweging',()=>{
 for(const [s,d] of Object.entries(X.poses)){const n=d.keys.length;if(n<2)continue;
  for(let seg=0;seg<n-1;seg++){let prev=null;for(let i=0;i<=16;i++){const p=(seg+i/16)/(n-1),q=R.at(d,p),j=R.joints(d,p);
   const now=[kruis(q.sh,q.hand,j.elbow),kruis(q.hip,q.foot,j.knee)];if(prev)assert.deepEqual(now,prev,`${s} p=${p}`);prev=now;}}}
});
test('beweging: een stang in de hand blijft in de hand',()=>{
 for(const [s,d] of Object.entries(X.poses)){if(!d.keys.every(k=>k.bar&&afst(k.bar,k.hand)<4))continue;
  for(let i=0;i<=10;i++){const q=R.at(d,i/10);assert.ok(afst(q.bar,q.hand)<4,`${s} p=${i/10}`);}}
});
test('beweging: botten houden hun lengte (geen rek in arm of been)',()=>{
 const d=X.poses['barbell-squat'];for(let i=0;i<=10;i++){const q=R.at(d,i/10),j=R.joints(d,i/10);
  assert.ok(Math.abs(afst(q.hip,j.knee)-R.L.thigh)<.01);assert.ok(Math.abs(afst(q.sh,j.elbow)-R.L.up)<.01);}
});
// Gezicht en voorkant (Youri 2026-12-22: geen bakkebaarden, zelfde gezicht als de oude animatie, voorkant laten zien).
const voor={view:'front',gaze:[0,0],gear:[{id:'dumbbell',at:'hand'},{id:'dumbbell',at:'handF'}],poles:{elbow:[80,20],elbowF:[160,20]},
 keys:[{hip:[120,98],sh:[120,56],hand:[101,102],handF:[139,102],foot:[112,170],footF:[128,170]},{hip:[120,98],sh:[120,56],hand:[60,60],handF:[180,60],foot:[112,170],footF:[128,170]}]};
test('gezicht: geen bakkebaarden, baard alleen rond kin en mond',()=>{
 const baard=K.headSide.match(/<!--baard-->([\s\S]*?)<!--\/baard-->/);assert.ok(baard,'baard gemarkeerd');
 const xs=[...baard[1].matchAll(/[ML]?(-?\d+\.?\d*)[ ,](-?\d+\.?\d*)/g)].map(m=>+m[1]);assert.ok(Math.min(...xs)>=35,'baard niet bij het oor');
 assert.doesNotMatch(K.headSide,/M32\.4 19\.8/,'geen haarstreep langs de wang');assert.doesNotMatch(K.head,/M23\.2 18\.4q\.6 2\.6\.4 4\.6/,'vooraanzicht zonder bakkebaarden');
});
test('voorkant: nieuw lichaam met het oude hoofd, naar de kijker',()=>{
 assert.deepEqual(R.check(voor),[]);
 for(const p of [0,.5,1]){const s=R.frame(voor,p);assert.match(s,/data-zicht="voor"/);assert.doesNotMatch(s,/NaN|undefined/);
  assert.doesNotMatch(lijf(s).replace(/<g data-gear[\s\S]*?<\/g><!--\/gear-->/g,''),/<circle|<ellipse/);assert.equal((s.match(/data-deel="tatoeage"/g)||[]).length,1);}
 const top=R.joints(voor,1),q=R.at(voor,.5);assert.ok(Math.abs(Math.hypot(q.hand[0]-106,q.hand[1]-58)-46)<1.5,'arm blijft even lang halverwege');assert.ok(top.elbow[1]<62,'elleboog omhoog bij heffen');
});
test('voorkant: zijwaarts heffen staat in de app van voren',()=>{assert.equal(X.poses['side-lateral-raise'].view,'front');});
// Broekje en badges (Youri 2026-12-22: heupen niet door het broekje, figuur overal gebruiken).
test('broekje: één dichte vorm over heupen en bovenbenen, na beide benen getekend',()=>{
 for(const d of [kaal,voor,X.poses['barbell-squat'],X.poses['dumbbell-lunges'],X.poses['wide-grip-lat-pulldown'],X.poses['barbell-bench-press-medium-grip']])for(const p of [0,.5,1]){
  const s=R.frame(d,p),b=s.indexOf('data-deel="broek"'),last=s.lastIndexOf('data-deel="been"');
  assert.equal((s.match(/data-deel="broek"/g)||[]).length,1);assert.equal((s.match(/data-deel="been"/g)||[]).length,2);assert.ok(last>=0&&last<b,'broek over de benen');
  assert.ok(b<s.indexOf('data-deel="romp"'),'shirt over de broek');}
});
test('badges: nieuw lichaam met het oude gezicht van voren',()=>{
 for(const p of ['lift','flame','cal','cheer']){const s=K.mini(p);assert.match(s,/^<svg [^>]*viewBox="0 0 64 64"/);assert.match(s,/data-zicht="voor"/);assert.match(s,/data-deel="broek"|data-deel="tatoeage"/);assert.doesNotMatch(s,/NaN|undefined/);}
});
// Badges (Youri 2026-12-23): the whole figure with its prop stays inside the round badge (radius 30 round 32,32).
test('badges: armen, handen en ellebogen binnen de ronde rand',()=>{
 for(const p of ['lift','flame','cal','cheer']){
  const s=K.mini(p),m=s.match(/translate\(32 ([\d.]+)\) scale\(([\d.]+)\) translate\(-120 -70\.5\)/);assert.ok(m,'transform');
  const ty=+m[1],sc=+m[2],d=K.rigDef(p),j=R.joints(d,0),k=d.keys[0];
  const far=([x,y],r)=>Math.hypot((x-120)*sc,(y-70.5)*sc+ty-32)+r*sc;
  for(const [n,pt,r] of [['hand',k.hand,5],['handF',k.handF,5],['elbow',j.elbow,7],['elbowF',j.elbowF,7]])assert.ok(far(pt,r)<=30,p+' '+n+' '+far(pt,r).toFixed(1));
 }
});
// Alle oefeningen (Youri 2026-12-23): het hele figuur (lijf, hoofd, handen, voeten) valt in elk tussenframe binnen de uitsnede.
test('alle oefeningen: figuur binnen de viewBox in elk tussenframe',()=>{
 const bad=[];
 for(const [slug,d] of Object.entries(X.poses)){const [x,y,w,h]=R.viewBox(d).split(' ').map(Number),e=R.extent(d);
  if(e.x0<x-.5||e.y0<y-.5||e.x1>x+w+.5||e.y1>y+h+.5)bad.push(slug);}
 assert.deepEqual(bad,[]);
});
test('badges: de oude bolletjes-figuur bestaat niet meer in kit.js',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../member_v1/kit.js'),'utf8');
 assert.doesNotMatch(src,/M5 66C5 50|const POSES=|const fist=|const cap=/);
 for(const p of ['lift','flame','cal','cheer'])assert.doesNotMatch(K.mini(p),/r="4\.8"|r="3\.9"/);
});
