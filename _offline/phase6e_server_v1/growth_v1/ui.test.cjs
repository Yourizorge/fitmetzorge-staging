'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const U=require('./ui.js');

test('progress line names the next prize',()=>{
 assert.equal(U.progressLine({counted:3,next:{step:6,percent:50,left:3}}),'3 van 6 trainingsmaanden · nog 3 tot 50% korting');
 assert.equal(U.progressLine({counted:7,next:{step:12,percent:100,left:5}}),'7 van 12 trainingsmaanden · nog 5 tot een gratis maand');
 assert.equal(U.progressLine({counted:0,next:null}),null);
});
test('month line',()=>{
 assert.equal(U.monthLine({current:{weeksTrained:2}}),'Deze maand: 2 van 4 weken getraind');
});
test('news lines per reward form',()=>{
 assert.equal(U.newsLine({form:'credit',percent:25}),'Gefeliciteerd! Je hebt 25% korting verdiend op je volgende maand.');
 assert.equal(U.newsLine({form:'credit',percent:100}),'Gefeliciteerd! Je hebt een gratis maand verdiend.');
 assert.equal(U.newsLine({form:'extend',days:7}),'Gefeliciteerd! Je abonnement loopt 7 dagen langer, gratis.');
 assert.equal(U.newsLine({form:'grant',days:14}),'Je hebt 14 dagen Youri AI gekregen. Heb je al een abonnement op Youri AI? Dan staan ze klaar voor als dat stopt.');
});
test('code errors and revoke button',()=>{
 assert.equal(U.errorText('code_unknown'),'Deze code bestaat niet.');
 assert.equal(U.errorText('code_own'),'Je eigen code kun je niet gebruiken.');
 assert.equal(U.errorText('code_not_new'),'Een code kun je alleen bij een nieuw account gebruiken.');
 assert.equal(U.canRevoke({status:'earned'}),true);assert.equal(U.canRevoke({status:'used'}),false);
 assert.equal(U.value({form:'credit',cents:500}),'€ 5,00');
});
test('the card is called Loyaliteitskorting',()=>{assert.equal(U.T.loyaltyTitle,'Loyaliteitskorting');});
test('controle 26-12: in de iPhone- en Android-app geen invulveld voor een vriendcode (gratis dagen buiten de winkel om); in de browser wel',async()=>{
 const run=async app=>{const made=[];const node=t=>{const n={tagName:t,append(){},setAttribute(){},addEventListener(){},replaceChildren(){},querySelector:()=>null,querySelectorAll:()=>[],dataset:{},style:{}};made.push(t);return n;};
  globalThis.FMZWinkel=app===undefined?undefined:{inApp:()=>app};
  try{U.codeField({document:{createElement:node},host:node('host'),request:async()=>null,data:{ok:true,referral:{canEnter:true,status:null}}});await new Promise(r=>setTimeout(r,5));}finally{delete globalThis.FMZWinkel;}
  return made.includes('input');};
 assert.equal(await run('apple'),false);assert.equal(await run('google'),false);assert.equal(await run(null),true);assert.equal(await run(undefined),true);
});
