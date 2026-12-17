'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs');
const A='16000000-0000-4000-8000-000000000001',T=Date.UTC(2026,11,17,12);
const note=(key,extra={})=>({key,category:'prestatie',day:'2026-12-17',show_at:T,title:'Nieuwe prestatie: Eerste training',body:'Mooi werk.',status:'new',push:false,...extra});

test('apply rejects unknown op and bad records',async()=>{
 const s=S.memory();
 await assert.rejects(s.apply(A,0,[{op:'magic'}]),/mutation_invalid/);
 await assert.rejects(s.apply(A,0,[{op:'achievement_put',record:{id:'train-7',at:T,silent:false}}]),/mutation_invalid/);
 await assert.rejects(s.apply(A,0,[{op:'pause_add',week:'2026-12-17'}]),/mutation_invalid/); // not a Monday
 await assert.rejects(s.apply(A,0,[{op:'notification_put',record:note('k1',{category:'spam'})}]),/mutation_invalid/);
});
test('duplicate achievement conflicts',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'start'},{op:'achievement_put',record:{id:'train-1',at:T,silent:true}}]);
 await assert.rejects(s.apply(A,1,[{op:'achievement_put',record:{id:'train-1',at:T,silent:false}}]),/store_conflict/);
 const d=await s.load(A);assert.equal(d.started,true);assert.equal(d.achievements.length,1);
});
test('pauses, health, settings, notifications, done keys',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'pause_add',week:'2026-12-21'},{op:'health_add',week:'2026-12-14'},{op:'health_add',week:'2026-12-14'},
  {op:'settings',settings:{prestatie:true,streak:false,beloning:true,abonnement:true,push:true}},
  {op:'notification_put',record:note('k1')},{op:'done_add',key:'trial-1'}]);
 await s.apply(A,1,[{op:'notification_seen',key:'k1'},{op:'pause_remove',week:'2026-12-21'}]);
 const d=await s.load(A);
 assert.deepEqual([d.pauses,d.health,d.settings.streak,d.notifications[0].status,d.done],[[],['2026-12-14'],false,'seen',['trial-1']]);
 await assert.rejects(s.apply(A,2,[{op:'notification_put',record:note('k1')}]),/store_conflict/);
});
test('sim_shift moves weeks by days',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'pause_add',week:'2026-12-21'},{op:'achievement_put',record:{id:'train-1',at:T,silent:false}},{op:'notification_put',record:note('k1')},{op:'done_add',key:'trial-'+T},{op:'done_add',key:'rw-loy-2'}]);
 await s.apply(A,1,[{op:'sim_shift',ms:7*S.DAY}]);
 const d=await s.load(A);
 assert.deepEqual(d.pauses,['2026-12-14']);assert.equal(d.achievements[0].at,T-7*S.DAY);
 assert.equal(d.notifications[0].show_at,T-7*S.DAY);assert.equal(d.notifications[0].day,'2026-12-10');
 assert.deepEqual(d.done,['trial-'+(T-7*S.DAY),'rw-loy-2']); // time-based trigger keys move too
});
test('revision conflict',async()=>{
 const s=S.memory();await s.apply(A,0,[{op:'start'}]);
 await assert.rejects(s.apply(A,0,[{op:'start'}]),/store_conflict/);
});
test('review I2: an 8-day shift keeps a pause week on the week its days moved to',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'pause_add',week:'2026-12-21'},{op:'health_add',week:'2026-12-21'}]);
 await s.apply(A,1,[{op:'sim_shift',ms:8*S.DAY}]);
 const d=await s.load(A);assert.deepEqual([d.pauses,d.health],[['2026-12-14'],['2026-12-14']]);
});
