'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const U=require('./ui.js');

test('streak line',()=>{
 assert.equal(U.streakLine({current:7}),'7 weken op rij getraind');
 assert.equal(U.streakLine({current:1}),'1 week op rij getraind');
 assert.equal(U.streakLine({current:0}),'Train deze week om je streak te starten.');
 assert.equal(U.bestLine({best:12}),'Langste: 12 weken');assert.equal(U.bestLine({best:1}),'Langste: 1 week');
});
test('pauses left line',()=>{
 assert.equal(U.pausesLeftLine(3),'Nog 3 van 4 pauzeweken dit jaar');
 assert.equal(U.pausesLeftLine(0),'Nog 0 van 4 pauzeweken dit jaar');
});
test('error texts',()=>{
 assert.equal(U.errorText('pause_limit'),'Je hebt dit jaar al 4 pauzeweken gebruikt.');
 assert.equal(U.errorText('pause_started'),'Een week die al begonnen is kun je niet meer intrekken.');
 assert.equal(U.errorText('whatever'),'Dat lukte niet. Probeer het opnieuw.');
});
test('week label in Dutch',()=>{assert.equal(U.weekLabel('2026-12-21'),'week van 21 december');});
