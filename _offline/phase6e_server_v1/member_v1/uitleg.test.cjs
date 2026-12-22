'use strict';
// Uitlegkaartjes (Youri 2026-12-22): short, in three languages, at the right moment.
const test=require('node:test'),assert=require('node:assert/strict');
const U=require('./uitleg.js');

test('eight cards (stappen added 2026-12-22), each with a title and a text in nl, en and de of at most ~60 words',()=>{
 assert.deepEqual([...U.ORDER].sort(),['cardio','checkin','deload','eiwit','overload','rpe','rust','stappen']);
 for(const k of U.ORDER){const c=U.CARDS[k];
  for(const part of ['title','text'])assert.ok(Array.isArray(c[part])&&c[part].length===3&&c[part].every(x=>typeof x==='string'&&x.trim()),k+' '+part);
  for(const t of c.text)assert.ok(U.words(t)<=62,k+': '+U.words(t)+' words');}
 for(const v of Object.values(U.W))assert.equal(v.length,3);
});
test('no medical advice, no emoji',()=>{
 for(const k of U.ORDER)for(const t of [...U.CARDS[k].title,...U.CARDS[k].text]){
  assert.ok(!/\p{Extended_Pictographic}/u.test(t),k);
  assert.ok(!/diagnose|medicijn|medication|Medikament/i.test(t),k);}
});
test('the right card for a Youri AI proposal',()=>{
 assert.equal(U.forProposal({data:{plan:{name:'Lichte week'}}}),'deload');
 assert.equal(U.forProposal({data:{explanation:'Deze week een deload: minder sets.'}}),'deload');
 assert.equal(U.forProposal({data:{explanation:'Squat 2,5 kg zwaarder: je haalde de bovenkant.'}}),'overload');
 assert.equal(U.forProposal({data:{plan:{name:'Full body'}}}),null);
 assert.equal(U.forProposal(null),null);
});
test('link opens by itself only the first time, then on a tap',()=>{
 const store=new Map();globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 const made=[];const mems={};
 const c={lang:0,mem:k=>mems[k]||(mems[k]={}),rerender:()=>{},icon:()=>'i',h:(tag,attrs,...kids)=>{const n={tag,attrs,kids};made.push(n);return n;}};
 const open=n=>n.kids[0].attrs['aria-expanded'];
 assert.equal(open(U.link(c,'rpe',{auto:true})),'true');
 mems.uitleg={}; // a new screen visit
 assert.equal(open(U.link(c,'rpe',{auto:true})),'false');
 assert.equal(U.link(c,'onbekend'),null);
 delete globalThis.localStorage;
});
