'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const A=require('./aliases.js'),N=require('./names.js'),C=require('./catalog.cjs');
const LIB=require('../youri_ai_v1/exercise_library.cjs'),fs=require('fs'),path=require('path');
test('names: één regel per oefening uit de bibliotheek, met Engelse naam',()=>{
 assert.equal(Object.keys(N).length,C.all().length);
 for(const e of C.all())assert.deepEqual(N[e.slug],[e.name_en,e.equipment,e.primary],e.slug);
});
test('aliases: alle bestaande namen vinden een oefening',()=>{
 const names=[];
 for(const x of Object.values(LIB.EXERCISES))names.push(...x.label);
 for(const f of ['../coach_v1/spar.cjs','../youri_ai_v1/fixtures.cjs']){const src=fs.readFileSync(path.join(__dirname,f),'utf8');
  for(const m of src.matchAll(/ex\('([^']+)'/g))names.push(m[1]);for(const m of src.matchAll(/label:\[('[^\]]+)\]/g))names.push(...m[1].split(/',\s*'/).map(s=>s.replace(/'/g,'')));}
 const miss=[...new Set(names)].filter(n=>!A.find(n).length);
 assert.deepEqual(miss,[]);
});
test('aliases: zoeken op nl, en en de geeft dezelfde oefening',()=>{
 assert.equal(A.find('zijwaarts heffen')[0],A.find('side raise')[0]);
 assert.equal(A.find('Seitheben')[0],A.find('lateral raise')[0]);
 assert.equal(A.find('Roemeense deadlift')[0],'romanian-deadlift');
 assert.equal(A.find('Kniebeuge')[0],A.find('squat')[0]);
 assert.equal(A.find('Push-up (of op knieën)')[0],A.find('pushup')[0]);
});
test('aliases: twee keuzes in één naam nemen de eerste',()=>{
 assert.equal(A.find('Lat pulldown of band row')[0],A.find('lat pulldown')[0]);
 assert.equal(A.find('Leg press of step-up')[0],'leg-press');
});
test('aliases: resolve gebruikt eerst het id, dan de namen, anders null',()=>{
 assert.equal(A.resolve('barbell-bench-press',['iets']),'barbell-bench-press');
 assert.equal(A.resolve('row',['Dumbbell roeien','Dumbbell row']),A.find('dumbbell row')[0]);
 assert.equal(A.resolve('x',['Mijn eigen oefening blablabla']),null);
});
test('aliases: Engelse naam blijft Engels, onbekende naam blijft eigen tekst',()=>{
 assert.equal(A.name('barbell-bench-press'),'Barbell Bench Press');
 assert.equal(A.name(null,'Mijn eigen oefening blablabla'),'Mijn eigen oefening blablabla');
 assert.equal(A.name('row',['Dumbbell roeien','Dumbbell row','Kurzhantelrudern']),N[A.find('dumbbell row')[0]][0]);
});
test('aliases: libraryName geeft alleen bij een zekere match de Engelse naam',()=>{
 assert.equal(A.libraryName('roemeense deadlift'),'Romanian Deadlift');
 assert.equal(A.libraryName('Barbell Bench Press'),'Barbell Bench Press');
 assert.equal(A.libraryName('schuin bankdrukken halter'),null,'losse woorden: niet zeker genoeg om te hernoemen');
 assert.equal(A.libraryName('Mijn eigen circuit'),null);
});
test('aliases: elke exacte bibliotheeknaam blijft zichzelf (een verborgen dubbele geeft zijn zichtbare tweeling)',()=>{
 const D=require('./dubbel.js');
 const wrong=Object.entries(N).filter(([s,v])=>A.libraryName(v[0])!==N[D.canon(s)][0]||A.resolve(null,[v[0]])!==D.canon(s)).map(([,v])=>v[0]);
 assert.deepEqual(wrong,[]);
});
test('aliases: tekst tussen haakjes is geen zekere match, behalve bekende namen',()=>{
 assert.equal(A.libraryName('Squat (pauze)'),null);
 assert.equal(A.libraryName('Deadlift (sumo)'),null);
 assert.equal(A.libraryName('Roeien (ergometer)'),'Rowing, Stationary');
});
test('aliases: de kaart van het lid gebruikt alleen zekere matches',()=>{
 for(const q of ['Been','Benen','Arm','Schouder','Stretchen benen'])assert.equal(A.resolve(null,[q]),null,q);
 assert.equal(A.name(null,['Mijn eigen circuit']),'Mijn eigen circuit');
 assert.equal(A.resolve(null,['Dumbbell roeien']),'dumbbell-row');
});
