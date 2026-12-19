'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const T=require('./rules.cjs');
const DEC=Date.UTC(2026,11,19,12),JAN=Date.UTC(2027,0,2,12);
const st=(x={})=>({ai_usage:[],ai_packs:[],ai_limit:null,...x});
const ai=(source='subscription')=>({tier:'ai',source});

test('month key and renewal follow the Amsterdam calendar',()=>{
 assert.equal(T.monthKey(DEC),'2026-12');
 assert.equal(T.monthKey(Date.UTC(2026,11,31,23,30)),'2027-01'); // 00:30 in Amsterdam
 assert.equal(T.nextMonthStart(DEC),Date.UTC(2026,11,31,23));
});
test('allowance per source, owner override, nothing without Youri AI',()=>{
 assert.equal(T.allowance(ai(),null),300);
 assert.equal(T.allowance(ai('trial'),null),30);
 assert.equal(T.allowance(ai('complimentary'),null),300);
 assert.equal(T.allowance(ai('personal_coaching'),50),50);
 assert.equal(T.allowance({tier:'pro',source:'subscription'},null),0);
});
test('balance: month credit, packs, renewal date, warning',()=>{
 const b=T.balance(st({ai_usage:[{month:'2026-12',used:240,cents:240,notified:false}],
  ai_packs:[{id:'p1',actions:200,used:50,at:DEC-1,expires_at:DEC+1000,amount:499},{id:'old',actions:200,used:0,at:1,expires_at:DEC-1,amount:499}]}),ai(),DEC);
 assert.deepEqual({monthly:b.monthly,used:b.usedMonth,left:b.leftMonth,packLeft:b.packLeft,total:b.total,warn:b.warn},{monthly:300,used:240,left:60,packLeft:150,total:210,warn:true});
 assert.equal(b.renewsAt,T.nextMonthStart(DEC));
 assert.equal(T.balance(st({ai_usage:[{month:'2026-12',used:300,cents:0,notified:true}]}),ai(),JAN).leftMonth,300,'a new month starts at 0');
});
test('spend takes the month first, then the pack that expires first',()=>{
 const s=st({ai_usage:[{month:'2026-12',used:298,cents:0,notified:true}],ai_packs:[
  {id:'late',actions:200,used:0,at:DEC,expires_at:DEC+9e9,amount:499},{id:'soon',actions:200,used:199,at:DEC,expires_at:DEC+1e9,amount:499}]});
 const r=T.plan(s,ai(),DEC,5);
 assert.equal(r.ok,true);
 assert.deepEqual(r.mutations,[{op:'ai_use',month:'2026-12',from_month:2,packs:[{id:'soon',n:1},{id:'late',n:2}],cents:5}]);
 assert.equal(r.notice,false);
});
test('a pack is untouched while the month credit is enough',()=>{
 const r=T.plan(st({ai_packs:[{id:'p',actions:200,used:0,at:DEC,expires_at:DEC+9e9,amount:499}]}),ai(),DEC,1);
 assert.deepEqual(r.mutations[0].packs,[]);assert.equal(r.mutations[0].from_month,1);
});
test('80% warning once per month',()=>{
 const r=T.plan(st({ai_usage:[{month:'2026-12',used:239,cents:0,notified:false}]}),ai(),DEC,1);
 assert.equal(r.notice,true);assert.deepEqual(r.mutations[1],{op:'ai_notice',month:'2026-12'});
 assert.equal(T.plan(st({ai_usage:[{month:'2026-12',used:250,cents:0,notified:true}]}),ai(),DEC,1).notice,false);
});
test('empty credit and no access are refused, never below zero',()=>{
 assert.deepEqual(T.plan(st({ai_usage:[{month:'2026-12',used:300,cents:0,notified:true}]}),ai(),DEC,1),{ok:false,code:'ai_credit_empty'});
 assert.deepEqual(T.plan(st({ai_usage:[{month:'2026-12',used:298,cents:0,notified:true}]}),ai(),DEC,5),{ok:false,code:'ai_credit_empty'});
 assert.deepEqual(T.plan(st({ai_packs:[{id:'p',actions:200,used:0,at:DEC,expires_at:DEC+9e9,amount:499}]}),{tier:'free',source:null},DEC,1),{ok:false,code:'ai_no_access'});
});
test('cost table and pack offer',()=>{
 assert.equal(T.costFor('fotocheck_review'),5);assert.equal(T.costFor('youri_onboarding_propose'),2);assert.equal(T.costFor('youri_day_read'),0);
 assert.deepEqual({a:T.PACK.actions,c:T.PACK.amount},{a:200,c:499});
});
