'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('./rules.cjs');
const D=Date.UTC(2026,11,15,12),DAY=86400000;

test('masked never gives 1 to 4',()=>{
 assert.deepEqual(R.masked(0),{n:0});assert.deepEqual(R.masked(1),{few:true});assert.deepEqual(R.masked(4),{few:true});assert.deepEqual(R.masked(5),{n:5});
});
test('features and reasons are fixed lists',()=>{
 assert.equal(R.featureOf('member_water'),'water');assert.equal(R.featureOf('member_workout_done'),'training');
 assert.equal(R.featureOf('youri_day_register'),'youri_ai');assert.equal(R.featureOf('member_read'),null);assert.equal(R.featureOf('__proto__'),null);
 assert.ok(R.REASONS.some(r=>r.key==='te_duur'));assert.equal(R.isReason('te_duur'),true);assert.equal(R.isReason('xx'),false);assert.equal(R.isReason('toString'),false);
});
test('weeks start on monday, months go back',()=>{
 assert.equal(R.weekOf('2026-12-17'),'2026-12-14');assert.equal(R.weekOf('2026-12-14'),'2026-12-14');assert.equal(R.weekOf('2027-01-01'),'2026-12-28');
 assert.deepEqual(R.monthsBack('2026-02',3),['2025-12','2026-01','2026-02']);
});
test('revenue splits app and pt; refunds lower it; out is ignored',()=>{
 const e=[{dir:'in',amount:1999,date:'2026-12-03',part:'app'},{dir:'in',amount:-1999,date:'2026-12-04',part:'app'},{dir:'in',amount:1999,date:'2026-12-05',part:'app'},
  {dir:'in',amount:38000,date:'2026-12-01',part:'pt'},{dir:'out',amount:500,date:'2026-12-01',part:'app'},{dir:'in',amount:100,date:'2026-11-30',part:'app'}];
 assert.deepEqual(R.revenue(e,['2026-11','2026-12']),[{month:'2026-11',app:100,pt:0,total:100},{month:'2026-12',app:1999,pt:38000,total:39999}]);
});
test('fixed monthly: year/12, 4w x13/12, planned stop not counted',()=>{
 const subs=[{plan:'ai',interval:'month',status:'active',cancel_at_period_end:false,cancel_at:null},
  {plan:'pro',interval:'year',status:'active',cancel_at_period_end:false,cancel_at:null},
  {plan:'ai',interval:'month',status:'active',cancel_at_period_end:true,cancel_at:null},
  {plan:'ai',interval:'month',status:'canceled',cancel_at_period_end:false,cancel_at:null}];
 const clients=[{package:{price:38000,cycle:'month'}},{package:{price:12000,cycle:'4w'}},{package:null}];
 assert.deepEqual(R.fixedMonthly(subs,clients),{app:1999+Math.round(9990/12),pt:38000+13000,total:1999+833+51000});
});
const st=(x={})=>({revision:1,customer:null,trial:null,subscriptions:[],grants:[],consents:[],requests:[],mails:[],...x});
const sub=(x)=>({stripe_id:'s'+Math.random(),customer:'c',plan:'ai',interval:'month',status:'active',period_start:D-10*DAY,period_end:D+20*DAY,cancel_at_period_end:false,cancel_at:null,first_paid_at:D-10*DAY,promo:null,amount_paid:1999,...x});
test('member stats: counts, new and stopped per month, trial to paid',()=>{
 const list=[
  {actor:'a',state:st({subscriptions:[sub()]})},                                         // ai paid, new dec
  {actor:'b',state:st({trial:{start:D-40*DAY}})},                                        // trial done, not paid, new nov
  {actor:'c',state:st({trial:{start:D-45*DAY},subscriptions:[sub({first_paid_at:D-15*DAY,period_start:D-15*DAY})]})}, // trial done -> paid
  {actor:'d',state:st({grants:[{id:'g',kind:'personal_coaching',tier:'ai',start:D-60*DAY,end:D-5*DAY,revoked:true,reason:'x'}]})}, // pt stopped dec
  {actor:'e',state:st({grants:[{id:'h',kind:'complimentary',tier:'ai',start:D-3*DAY,end:null,revoked:false,reason:'Gratis'}]})}, // gift
  {actor:'f',state:st({trial:{start:D-2*DAY}})},                                         // trial running
  {actor:'g',state:st({grants:[{id:'p',kind:'personal_coaching',tier:'ai',start:D-2*DAY,end:null,revoked:false,reason:'PT'}]})}];
 const m=R.memberStats(list,D,['2026-10','2026-11','2026-12'],['a','b','c','d','e','f','g','z']);
 // Testronde 3: Youri AI = paid + trial + gift (trial and gift are 'waarvan'); PT apart; the four add up to the total.
 assert.deepEqual(m.counts,{free:3,pro:0,ai:4,trial:1,pt:1,gift:1});
 assert.equal(m.counts.free+m.counts.pro+m.counts.ai+m.counts.pt,m.total);
 assert.deepEqual(m.months,[{month:'2026-10',new:2,stopped:0},{month:'2026-11',new:1,stopped:0},{month:'2026-12',new:4,stopped:1}]);
 assert.deepEqual(m.trials,{done:2,paid:1});
 assert.equal(m.total,8);
});
test('percent only from 20 members',()=>{assert.equal(R.pct(3,10),null);assert.equal(R.pct(5,20),25);});
test('the cancel screen offers exactly the server reasons',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../billing_v1/ui.js'),'utf8');
 const keys=[...src.slice(src.indexOf('reasons:[')).matchAll(/\['([a-z_]+)',\[/g)].map(m=>m[1]).slice(0,R.REASONS.length+1);
 assert.deepEqual(keys,R.REASONS.map(r=>r.key));
});
test('review: a fully ended subscription counts as stopped; trialing and stopped PT are not fixed income',()=>{
 const s={stripe_id:'s1',customer:'c',plan:'pro',interval:'month',status:'canceled',period_start:D-40*DAY,period_end:D-10*DAY,cancel_at_period_end:true,cancel_at:null,first_paid_at:D-40*DAY,promo:null,amount_paid:999};
 const m=R.memberStats([{actor:'x',state:st({subscriptions:[s]})}],D,['2026-11','2026-12']);
 assert.deepEqual(m.months,[{month:'2026-11',new:1,stopped:0},{month:'2026-12',new:0,stopped:1}]);
 assert.equal(m.counts.free,1);
 assert.deepEqual(R.fixedMonthly([{plan:'ai',interval:'month',status:'trialing',cancel_at_period_end:false,cancel_at:null}],
  [{actor:'a',package:{price:100,cycle:'month'}},{actor:'b',package:{price:200,cycle:'month'}},{actor:null,package:{price:400,cycle:'month'}}],new Set(['a'])),{app:0,pt:500,total:500});
});
test('AI costs per month from the members\' AI-tegoed usage, next to app revenue',()=>{
 const list=[{actor:'a',state:{ai_usage:[{month:'2026-11',used:10,actions:12,cents:12,notified:false},{month:'2026-12',used:3,actions:3,cents:3,notified:false}]}},
  {actor:'b',state:{ai_usage:[{month:'2026-12',used:5,actions:5,cents:5,notified:false}]}},{actor:'c',state:{}}];
 const rev=[{month:'2026-11',app:1999,pt:0,total:1999},{month:'2026-12',app:3998,pt:500,total:4498}];
 assert.deepEqual(R.aiCosts(list,['2026-11','2026-12'],rev),{measured:true,estimate:true,months:[{month:'2026-11',actions:12,cents:12,app:1999,real:0,over:0},{month:'2026-12',actions:8,cents:8,app:3998,real:0,over:0}]});
 assert.deepEqual(R.aiCosts([{actor:'c',state:{}}],['2026-12'],null),{measured:false});
});
test('AI costs: measured Claude cost per month, and how many members cost more than 4 euro',()=>{
 const list=[{actor:'a',state:{ai_usage:[{month:'2026-12',used:3,actions:3,cents:3,notified:false,real:4500000}]}},
  {actor:'b',state:{ai_usage:[{month:'2026-12',used:5,actions:5,cents:5,notified:false,real:120000}]}}];
 const r=R.aiCosts(list,['2026-12'],null);
 assert.equal(r.months[0].real,462);
 assert.equal(r.months[0].over,1);
});
test('aiForecast: extends this month\'s real cost to the whole month; early in the month uses last month; nothing when unknown',()=>{
 const m=(month,real,cents=0)=>({month,actions:1,cents,app:null,real,over:0});
 // 10 december, € 12 so far → € 37,20 for 31 days
 assert.deepEqual(R.aiForecast({measured:true,months:[m('2026-11',3000),m('2026-12',1200)]},'2026-12-10'),{cents:3720,basis:'trend',sofar:1200});
 // 2 december: too early, use November
 assert.deepEqual(R.aiForecast({measured:true,months:[m('2026-11',3000),m('2026-12',50)]},'2026-12-02'),{cents:3000,basis:'vorige',sofar:50});
 // no real cost measured yet: no forecast (testronde 3: only measured costs, the same source as Instellingen)
 assert.equal(R.aiForecast({measured:true,months:[m('2026-12',0,300)]},'2026-12-15'),null);
 assert.equal(R.aiForecast({measured:false},'2026-12-15'),null);
 assert.equal(R.aiForecast({measured:true,months:[m('2026-12',0,0)]},'2026-12-02'),null);
});
test('aiLimit: warns when the month will pass Youri\'s Anthropic limit, or 80% is already used',()=>{
 assert.equal(R.aiLimit(null,5000),null);
 assert.equal(R.aiLimit({cents:3000,basis:'trend',sofar:1000},null),null);
 assert.deepEqual(R.aiLimit({cents:3000,basis:'trend',sofar:1000},5000),{level:'ok',limit:5000});
 assert.deepEqual(R.aiLimit({cents:8000,basis:'trend',sofar:4000},5000),{level:'over',limit:5000});
 assert.deepEqual(R.aiLimit({cents:4500,basis:'vorige',sofar:4100},5000),{level:'near',limit:5000});
 assert.deepEqual(R.aiLimit({cents:9000,basis:'trend',sofar:5000},5000),{level:'reached',limit:5000});
});

test('database fullness: ok below 70%, near from 70%, urgent from 90%, unknown stays null',()=>{
 const R=require('./rules.cjs'),MB=1024*1024;
 assert.equal(R.dbLevel(null,500),null);
 assert.deepEqual(R.dbLevel(100*MB,500),{level:'ok',pct:20,used_mb:100,limit_mb:500});
 assert.equal(R.dbLevel(350*MB,500).level,'near');
 assert.equal(R.dbLevel(449*MB,500).level,'near');
 assert.equal(R.dbLevel(450*MB,500).level,'urgent');
 assert.equal(R.dbLevel(600*MB,500).pct,120);
});
test('AI-kosten: Youri\'s eigen kosten (weekupdate, PT-assistent) tellen mee in het totaal, niet als lid boven 4 euro',()=>{
 const list=[{actor:'a',state:{ai_usage:[{month:'2026-12',used:1,actions:1,cents:1,real:1000000,youri:4500000}]}}];
 const r=R.aiCosts(list,['2026-12'],null);
 assert.equal(r.months[0].real,550);assert.equal(r.months[0].over,0);
});
