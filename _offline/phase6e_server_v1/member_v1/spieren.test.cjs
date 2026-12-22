'use strict';
const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const K=require('./kit.js');
test('spieren.js is up to date with the exercise catalog',()=>{
 assert.equal(fs.readFileSync(path.join(__dirname,'spieren.js'),'utf8'),require('./spieren_maken.cjs').build());
});
const ex=(...names)=>names.map(n=>({exercise:n,label:n}));
test('a workout is named after what it trains, not Training A (Youri 2026-12-22)',()=>{
 assert.equal(K.workoutFocus(ex('barbell-squat','romanian-deadlift','leg-press','standing-calf-raises'),0),'Benen & billen');
 assert.equal(K.workoutFocus(ex('Barbell Bench Press - Medium Grip','Dumbbell Shoulder Press','Triceps Pushdown'),0),'Borst, schouders & triceps');
 assert.equal(K.workoutFocus(ex('Dumbbell Row','Pullups','Barbell Curl'),0),'Rug & biceps');
 assert.equal(K.workoutFocus(ex('Dumbbell Row','Dumbbell Lateral Raise'),0),'Bovenlichaam');
 assert.equal(K.workoutFocus(ex('barbell-squat','Dumbbell Row','Barbell Bench Press - Medium Grip'),0),'Hele lichaam');
 assert.equal(K.workoutFocus(ex('onbekend-iets'),0),null);
 assert.equal(K.workoutFocus(ex('barbell-squat','romanian-deadlift'),1),'Legs & glutes');
});
