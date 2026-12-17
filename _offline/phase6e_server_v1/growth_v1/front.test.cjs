'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {setsDone,daySets}=require('./front.cjs');

test('setsDone: finish12 counts the completed sets of the new closure',()=>{
 const before={state:{session12:{closures:[]}}},after={state:{session12:{closures:[{completed:5}]}}};
 assert.equal(setsDone('finish12',before,after),5);
 assert.equal(setsDone('finish12',after,after),0); // nothing new
});
test('setsDone: finish_workout counts recorded sets of the new closure',()=>{
 const before={state:{workoutClosures:[]}},after={state:{workoutClosures:[{summary:{recorded:3}}]}};
 assert.equal(setsDone('finish_workout',before,after),3);
});
test('setsDone: unknown shapes give 0',()=>{
 assert.equal(setsDone('finish12',null,{state:{}}),0);
 assert.equal(setsDone('recovery',{state:{}},{state:{}}),0);
});
test('daySets: completed sets of a Youri day entry',()=>{
 assert.equal(daySets({exercises:[{sets:[{completed:true},{completed:false}]},{sets:[{completed:true},{completed:true}]}]}),3);
 assert.equal(daySets(null),0);
});
