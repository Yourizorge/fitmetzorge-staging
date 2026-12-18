'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('./parse.cjs'),Sp=require('./spar.cjs'),R=require('./rules.cjs');
const ctx={name:'piet',consent:false,dossier:null,plan:null};

test('typed training: days, sets x reps, load and rest',()=>{
 const t=P.training('Maak dit schema: Dag A – benen: squat 3x8-10 60 kg, roemeense deadlift 3 x 10 rust 120, plank 3x30 s. Dag B: bankdrukken 4x6 50kg rust 2 min, lat pulldown 3 sets van 12');
 assert.equal(t.days.length,2);
 assert.equal(t.days[0].name,'Dag A – benen');
 assert.deepEqual(t.days[0].exercises[0],{name:'Squat',sets:3,reps:'8-10',rest:90,load:'60 kg',note:''});
 assert.deepEqual([t.days[0].exercises[1].name,t.days[0].exercises[1].reps,t.days[0].exercises[1].rest],['Romanian Deadlift','10',120]);
 assert.equal(t.days[0].exercises[2].reps,'30 s');
 assert.deepEqual([t.days[1].exercises[0].sets,t.days[1].exercises[0].load,t.days[1].exercises[0].rest],[4,'50 kg',120]);
 assert.deepEqual([t.days[1].exercises[1].name,t.days[1].exercises[1].sets,t.days[1].exercises[1].reps],['Wide-Grip Lat Pulldown',3,'12']);
});
test('typed training on separate lines and weekdays; no day header gives "Dag A"',()=>{
 let t=P.training('maandag:\nsquat 5x5\nbench 5x5\n\nwoensdag:\ndeadlift 3x5 per been');
 assert.deepEqual(t.days.map(d=>d.name),['Maandag','Woensdag']);assert.equal(t.days[1].exercises[0].reps,'5 per been');
 t=P.training('maak een schema met squat 3x10, lunges 3x12 per been en push-ups 3x max');
 assert.deepEqual(t.days.map(d=>d.name),['Dag A']);assert.deepEqual(t.days[0].exercises.map(x=>x.reps),['10','12 per been','max']);
 assert.equal(P.training('maak een schema van 3 dagen voor piet'),null,'no exercises typed: invent instead');
});
test('typed nutrition: meals, times, amounts and estimated kcal/protein',()=>{
 const n=P.nutrition('Ontbijt 07:30: 60 g havermout, 250 g magere kwark, 1 banaan. Lunch: 3 sneetjes volkoren brood, 2 eieren. Avondeten: kipfilet 150 g, 75 g rijst, broccoli 200g, 1 el olijfolie. Tussendoor: proteïne shake, iets raars 100 g');
 assert.deepEqual(n.meals.map(m=>[m.name,m.time]),[['Ontbijt','07:30'],['Lunch','12:30'],['Avondeten','18:30'],['Tussendoor','15:30']]);
 const oats=n.meals[0].items[0];assert.deepEqual([oats.food,oats.amount,oats.kcal,oats.protein],['Havermout','60 g',222,8]);
 assert.deepEqual([n.meals[1].items[1].food,n.meals[1].items[1].amount,n.meals[1].items[1].kcal],['Eieren','2 stuks',168]);
 const odd=n.meals[3].items[1];assert.deepEqual([odd.food,odd.kcal,odd.protein],['Iets raars',null,null]);
 assert.deepEqual(n.unknown,['Iets raars']);
 assert.equal(P.nutrition('maak een voedingsschema van 2200 kcal'),null,'no meals typed: invent instead');
});
test('Youri AI uses typed schemas as a valid draft and keeps the other half of the plan',()=>{
 const base={training:{days:[{name:'Oud',exercises:[]}]},nutrition:{kcal:2000,protein:130,meals:[]},note:'n'};
 let r=Sp.reply('Dag A: squat 3x8, bench 3x8. Dag B: deadlift 3x5',{...ctx,plan:base});
 assert.ok(r.draft&&R.planOk(r.draft));assert.equal(r.draft.training.days.length,2);assert.equal(r.draft.nutrition.kcal,2000);
 assert.match(r.text,/2 dagen/);
 r=Sp.reply('Maak dit voedingsschema, 2200 kcal en 150 g eiwit. Ontbijt: 60 g havermout. Avondeten: 150 g kipfilet, 75 g rijst',{...ctx,plan:base});
 assert.ok(r.draft&&R.planOk(r.draft));assert.equal(r.draft.training.days[0].name,'Oud');
 assert.deepEqual([r.draft.nutrition.kcal,r.draft.nutrition.protein,r.draft.nutrition.meals.length],[2200,150,2]);
 assert.match(r.text,/kcal/);
});
test('Youri AI: "voedingsschema" is about food, "10 keer" is read, knee exercises are not pain',()=>{
 assert.equal(Sp.reply('maak een voedingsschema',ctx).draft.nutrition.meals.length,4);
 assert.equal(Sp.reply('maak een schema, 4 dagen',ctx).draft.training.days.length,4);
 const r=Sp.reply('Dag A: knieheffen 3x20, squat 3x10',ctx);assert.ok(r.draft);
 assert.match(Sp.reply('hij heeft pijn aan zijn knie',ctx).text,/fysio/);
});
test('own day labels after a full stop start a new day; boterham is bread; no "null" in texts',()=>{
 const t=P.training('Upper: bench 4x8, rows 4x10. Lower: squat 4x6 100 kg, RDL 3x8');
 assert.deepEqual(t.days.map(d=>[d.name,d.exercises.length]),[['Upper',2],['Lower',2]]);
 const n=P.nutrition('Ontbijt: 2 boterhammen met kaas, koffie');
 assert.deepEqual(n.meals[0].items.map(i=>[i.food,i.kcal]),[['Boterhammen met kaas',175],['Koffie',3]]);
 assert.doesNotMatch(Sp.reply('maak een voedingsschema van 1800 kcal',ctx).text,/null/);
});
test('typed training: known exercises get their English library name, own names stay as typed',()=>{
 const t=P.training('Dag A: zijwaarts heffen 3x12, kniebeuge 3x8, mijn eigen circuit 3x5');
 assert.deepEqual(t.days[0].exercises.map(x=>x.name),['Dumbbell Lateral Raise','Squat','Mijn eigen circuit']);
});
