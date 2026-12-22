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
 assert.deepEqual({monthly:b.monthly,used:b.usedMonth,left:b.leftMonth,packLeft:b.packLeft,total:b.total,warn:b.warn},{monthly:300,used:240,left:60,packLeft:150,total:310,warn:true}); // 60 month + 100 gift + 150 pack
 assert.equal(b.renewsAt,T.nextMonthStart(DEC));
 assert.equal(T.balance(st({ai_usage:[{month:'2026-12',used:300,cents:0,notified:true}]}),ai(),JAN).leftMonth,300,'a new month starts at 0');
});
test('spend takes the month (and gift) first, then the pack that expires first',()=>{
 const s=st({ai_usage:[{month:'2026-12',used:398,cents:0,notified:true,gifted:true}],ai_packs:[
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
 assert.deepEqual(T.plan(st({ai_usage:[{month:'2026-12',used:400,cents:0,notified:true,gifted:true}]}),ai(),DEC,1),{ok:false,code:'ai_credit_empty'});
 assert.deepEqual(T.plan(st({ai_usage:[{month:'2026-12',used:398,cents:0,notified:true,gifted:true}]}),ai(),DEC,5),{ok:false,code:'ai_credit_empty'});
 assert.deepEqual(T.plan(st({ai_packs:[{id:'p',actions:200,used:0,at:DEC,expires_at:DEC+9e9,amount:499}]}),{tier:'free',source:null},DEC,1),{ok:false,code:'ai_no_access'});
});
test('cost table and pack offer',()=>{
 assert.equal(T.costFor('fotocheck_review'),5);assert.equal(T.costFor('youri_onboarding_propose'),2);assert.equal(T.costFor('youri_day_read'),0);
 assert.deepEqual({a:T.PACK.actions,c:T.PACK.amount},{a:200,c:499});
});
test('gift: when the 300 are used, Youri gives 100 extra once a month, with a notice the first time',()=>{
 const used=n=>st({ai_usage:[{month:'2026-12',used:n,cents:n,notified:true}]});
 let b=T.balance(used(250),ai(),DEC);
 assert.equal(b.leftMonth,50);assert.equal(b.total,150);assert.equal(b.gift,100);assert.equal(b.giftActive,false);
 b=T.balance(used(300),ai(),DEC);assert.equal(b.giftActive,true);assert.equal(b.giftLeft,100);assert.equal(b.leftMonth,0);assert.equal(b.total,100);
 const p=T.plan(used(300),ai(),DEC,1);assert.equal(p.ok,true);assert.equal(p.gift,true);assert.ok(p.mutations.some(m=>m.op==='ai_gift'));
 const p2=T.plan(st({ai_usage:[{month:'2026-12',used:310,cents:310,notified:true,gifted:true}]}),ai(),DEC,1);
 assert.equal(p2.gift,false);assert.ok(!p2.mutations.some(m=>m.op==='ai_gift'));
 assert.equal(T.plan(used(400),ai(),DEC,1).code,'ai_credit_empty');
 assert.equal(T.balance(st(),ai('trial'),DEC).gift,0,'no gift in a trial');
 assert.equal(T.balance(st({ai_limit:50}),ai(),DEC).gift,0,'no gift on a limit Youri set himself');
});
test('hard stop: once a member\'s real Claude cost this month reaches € 4, the month credit stops (bought packs still work)',()=>{
 const s=st({ai_usage:[{month:'2026-12',used:120,cents:120,notified:false,real:4000000}]});
 const b=T.balance(s,ai(),DEC);assert.equal(b.capped,true);assert.equal(b.leftMonth,0);assert.equal(b.giftLeft,0);
 assert.equal(T.plan(s,ai(),DEC,1).code,'ai_credit_empty');
 const withPack={...s,ai_packs:[{id:'p1',actions:200,used:0,at:DEC-1000,expires_at:DEC+1e9}]};
 assert.equal(T.plan(withPack,ai(),DEC,1).ok,true);
 assert.equal(T.balance(st({ai_usage:[{month:'2026-12',used:120,cents:120,notified:false,real:3999999}]}),ai(),DEC).capped,false);
});
// Youri 2026-12-22: a trial member gets 30 AI actions for the WHOLE trial (30 days), not 30 per calendar month.
const TRIAL_START=Date.UTC(2026,11,21,12),TRIAL_END=TRIAL_START+30*86400000,JAN1=Date.UTC(2027,0,1,12);
const trial=()=>({tier:'ai',source:'trial',trial:{end:TRIAL_END,daysLeft:30}});
test('proef: 30 AI-acties voor de hele proef, op 1 januari komt er niets bij',()=>{
 const s=st({ai_usage:[{month:'2026-12',used:30,cents:30,notified:true}]});
 const b=T.balance(s,trial(),JAN1);
 assert.deepEqual({monthly:b.monthly,used:b.usedMonth,left:b.leftMonth,total:b.total,period:b.period},{monthly:30,used:30,left:0,total:0,period:'trial'});
 assert.equal(b.renewsAt,TRIAL_END,'geen nieuwe 30 op 1 januari: het tegoed loopt tot het einde van de proef');
 assert.equal(b.gift,0);
 assert.deepEqual(T.plan(s,trial(),JAN1,1),{ok:false,code:'ai_credit_empty'});
});
test('proef: gebruik in december en januari telt samen',()=>{
 const s=st({ai_usage:[{month:'2026-12',used:20,cents:20,notified:false},{month:'2027-01',used:5,cents:5,notified:false}]});
 const b=T.balance(s,trial(),Date.UTC(2027,0,10,12));
 assert.equal(b.usedMonth,25);assert.equal(b.leftMonth,5);assert.equal(b.warn,true);
 const r=T.plan(s,trial(),Date.UTC(2027,0,10,12),1);
 assert.deepEqual(r.mutations[0],{op:'ai_use',month:'2027-01',from_month:1,packs:[],cents:1},'de actie zelf blijft in de echte maand staan (Cijfers)');
});
test('proef: de 80%-melding telt over de hele proef en komt één keer',()=>{
 const r=T.plan(st({ai_usage:[{month:'2026-12',used:23,cents:23,notified:false}]}),trial(),JAN1,1);
 assert.equal(r.notice,true);assert.deepEqual(r.mutations[1],{op:'ai_notice',month:'2027-01'});
 const s=st({ai_usage:[{month:'2026-12',used:25,cents:25,notified:true}]});
 assert.equal(T.plan(s,trial(),JAN1,1).notice,false,'al gemeld in december');
});
test('proef: een maandgrens die eerder valt telt niet als nieuw tegoed; capped zegt de echte maand',()=>{
 const b=T.balance(st(),trial(),Date.UTC(2026,11,22,12));
 assert.equal(b.renewsAt,TRIAL_END);assert.equal(b.capUntil,T.nextMonthStart(Date.UTC(2026,11,22,12)));
});
test('betaald lid: na de proef gewoon elke maand nieuw tegoed',()=>{
 const s=st({ai_usage:[{month:'2026-12',used:300,cents:300,notified:true}]});
 const b=T.balance(s,ai(),JAN1);
 assert.equal(b.leftMonth,300);assert.equal(b.period,'month');assert.equal(b.renewsAt,T.nextMonthStart(JAN1));
});
