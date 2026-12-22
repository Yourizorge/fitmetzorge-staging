'use strict';
// Duwtjes van Youri AI (spec 2026-12-22 online coach, punt 3): own notification category, on by default,
// the member switches it off in the existing notification settings.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs'),Svc=require('./service.cjs'),UI=require('./ui.js');
const A='17000000-0000-4000-8000-000000000011',OWNER='17000000-0000-4000-8000-0000000000ff';
const T=Date.UTC(2026,11,22,11); // Tue 12:00 Amsterdam

function setup(store=S.memory()){
 const growth={summary:async()=>({days:[],monthsCounted:0,rewardsUsed:[]}),store:{list:async()=>[]}};
 const billing={endingFor:async()=>({trialEnd:null,cancelAt:null})};
 return {store,svc:Svc.create({store,growth,billing,ownerActor:OWNER,now:()=>T})};
}
const N={key:'duw-gemist-2026-12-22',title:'Even een duwtje',body:'Doe vandaag 20 minuten, dat telt ook.',category:'duwtjes'};

test('category duwtjes: placed in the bell, on by default, in the settings list',async()=>{
 assert.ok(S.CATEGORIES.includes('duwtjes'));assert.ok(S.SETTINGS_ALL.includes('duwtjes'));assert.equal(S.defaults().duwtjes,true);
 const {svc}=setup();await svc.touch(A);
 const doc=await svc.notice(A,N);
 const n=doc.notifications.find(x=>x.category==='duwtjes');
 assert.ok(n);assert.equal(n.key,'duwtjes-2026-12-22-'+N.key);assert.equal(n.title,N.title);
 assert.equal(UI.T.kinds.duwtjes,'Duwtjes van Youri AI');
});

test('switched off: no duwtjes; old settings without the key still save (duwtjes stays as it was)',async()=>{
 const {svc}=setup();await svc.touch(A);
 const off=await svc.handle(A,{operation:'achieve_settings',settings:{prestatie:true,streak:true,beloning:true,abonnement:true,duwtjes:false,push:false}});
 assert.equal(off.settings.duwtjes,false);
 const doc=await svc.notice(A,N);
 assert.equal(doc.notifications.some(x=>x.category==='duwtjes'),false);
 const old=await svc.handle(A,{operation:'achieve_settings',settings:{prestatie:false,streak:true,beloning:true,abonnement:true,push:false}});
 assert.equal(old.ok,true);assert.equal(old.settings.duwtjes,false);assert.equal(old.settings.prestatie,false);
});

test('a stored document from before duwtjes gets the new setting on',async()=>{
 const before={...S.empty(),settings:{prestatie:true,streak:true,beloning:true,abonnement:true,push:false}};
 const store=S.remote(async r=>r.op==='load'?{ok:true,doc:before}:{ok:true,docs:[]});
 assert.equal((await store.load(A)).settings.duwtjes,true);
});
