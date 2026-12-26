'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),M=require('./melden.cjs');
const A='16000000-0000-4000-8000-000000000001',O='00000000-0000-4000-8000-00000000000f';
const make=()=>{let t=Date.UTC(2026,11,26,12);const store=S.memory(),svc=M.create({store,ownerActor:O,nameFor:()=>'Sanne',now:()=>t});
 return {store,tick:n=>{t+=n;},call:(a,operation,i={})=>svc.handle(a,{workspace:'w',version:0,operation,input:i})};};
const good={bron:'chat',reden:'gevaarlijk',tekst:'Doe 200 kg.',note:'Dit is te zwaar'};
test('lid meldt een AI-antwoord; Youri ziet het met naam en reden en vinkt het af',async()=>{
 const s=make();assert.deepEqual(await s.call(A,'ai_meld',good),{ok:true});
 const l=await s.call(O,'owner_ai_meldingen');assert.equal(l.open,1);
 assert.deepEqual([l.items[0].name,l.items[0].reden,l.items[0].tekst,l.items[0].note,l.items[0].bron],['Sanne','gevaarlijk','Doe 200 kg.','Dit is te zwaar','chat']);
 const k=await s.call(O,'owner_ai_melding_klaar',{member:A,id:l.items[0].id});assert.deepEqual([k.open,k.items[0].status],[0,'klaar']);
});
test('alleen Youri ziet de meldingen; onbekende reden of lege tekst wordt geweigerd; lange tekst ingekort',async()=>{
 const s=make();for(const op of M.OWNER_OPS)assert.equal((await s.call(A,op,{member:A,id:'x'})).code,'owner_only');
 for(const bad of [{reden:'x'},{bron:'x'},{tekst:' '},{note:'n'.repeat(501)},{extra:1}])assert.equal((await s.call(A,'ai_meld',{...good,...bad})).code,'request_invalid');
 await s.call(A,'ai_meld',{...good,tekst:'a'.repeat(5000)});assert.equal((await s.store.load(A)).ai_meldingen[0].tekst.length,2000);
});
test('hoogstens 20 per dag; bij account verwijderen verdwijnen ze',async()=>{
 const s=make();for(let i=0;i<20;i++){assert.equal((await s.call(A,'ai_meld',good)).ok,true);s.tick(1000);}
 assert.equal((await s.call(A,'ai_meld',good)).code,'rate_limited');s.tick(864e5);assert.equal((await s.call(A,'ai_meld',good)).ok,true);
 const d=await s.store.load(A);await s.store.apply(A,d.revision,[{op:'privacy_wipe'}]);assert.equal((await s.call(O,'owner_ai_meldingen')).items.length,0);
});

test('controle 26-12: een openstaande melding verdwijnt nooit ongezien; bij 40 open meldingen eerst afhandelen',async()=>{
 const S=require('../member_v1/store.cjs');let t=1e12;const store=S.memory(),svc=M.create({store,ownerActor:O,nameFor:()=>null,now:()=>t});
 const go=()=>svc.handle(A,{operation:'ai_meld',input:good});let laatste;
 for(let i=0;i<60;i++){if(i%20===0)t+=2*86400000;t+=1000;laatste=await go();}
 assert.equal(laatste.code,'rate_limited');const l=await svc.handle(O,{operation:'owner_ai_meldingen',input:{}});
 assert.equal(l.open,40);assert.equal(l.items.at(-1).at,1e12+2*86400000+1000,'de eerste melding is er nog');
});
