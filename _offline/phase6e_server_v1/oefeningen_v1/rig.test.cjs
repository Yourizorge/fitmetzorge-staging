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
  assert.match(f,/data-zicht="profiel"/,s);assert.doesNotMatch(lijf(f).replace(/<g data-gear[\s\S]*?<\/g><!--\/gear-->/g,''),/<circle|<ellipse/,s);
  const l=R.look(d,p);assert.ok(Number.isFinite(l.tilt)&&Math.abs(l.tilt)<=45,s);}
});
