'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs');
const T='16000000-0000-4000-8000-000000000009',M='16000000-0000-4000-8000-000000000003';
const AT=Date.parse('2026-12-17T10:00:00Z'),DAY=86400000;

test('relation sync adds events once',async()=>{
 const s=S.memory();
 await s.apply(T,0,[{op:'relation_sync',member:M,active:true,at:AT}]);
 await s.apply(T,1,[{op:'relation_sync',member:M,active:true,at:AT+1}]);
 let d=await s.load(T);
 assert.deepEqual([d.relations[M].active,d.relations[M].since,d.relations[M].consent],[true,AT,false]);
 assert.deepEqual(d.relations[M].events.map(e=>e.kind),['pt_start']);
 await s.apply(T,2,[{op:'relation_sync',member:M,active:false,at:AT+DAY}]);
 d=await s.load(T);assert.deepEqual(d.relations[M].events.map(e=>e.kind),['pt_start','pt_end']);assert.equal(d.relations[M].active,false);
});
test('consent and notes',async()=>{
 const s=S.memory();
 await s.apply(T,0,[{op:'relation_sync',member:M,active:true,at:AT},{op:'consent',member:M,on:true,at:AT+5}]);
 await s.apply(T,1,[{op:'note_put',member:M,note:{id:'n1',at:AT+6,edited_at:null,text:'Knie <b>ontzien</b>'}}]);
 await s.apply(T,2,[{op:'note_edit',member:M,id:'n1',text:'Knie ontzien, 2 weken',at:AT+7}]);
 let d=await s.load(T),r=d.relations[M];
 assert.deepEqual([r.consent,r.consent_at,r.notes[0].text,r.notes[0].edited_at],[true,AT+5,'Knie ontzien, 2 weken',AT+7]);
 assert.deepEqual(r.events.map(e=>e.kind),['pt_start','consent_on']);
 await s.apply(T,3,[{op:'note_delete',member:M,id:'n1'},{op:'consent',member:M,on:false,at:AT+8}]);
 d=await s.load(T);assert.deepEqual([d.relations[M].notes,d.relations[M].consent],[[],false]);
 await assert.rejects(s.apply(T,4,[{op:'note_delete',member:M,id:'n1'}]),/not_found/);
});
test('note limits',async()=>{
 const s=S.memory();await s.apply(T,0,[{op:'relation_sync',member:M,active:true,at:AT}]);
 await assert.rejects(s.apply(T,1,[{op:'note_put',member:M,note:{id:'n1',at:AT,edited_at:null,text:'x'.repeat(4001)}}]),/mutation_invalid/);
 await assert.rejects(s.apply(T,1,[{op:'note_put',member:M,note:{id:'n1',at:AT,edited_at:null,text:''}}]),/mutation_invalid/);
 await s.apply(T,1,[{op:'note_put',member:M,note:{id:'n1',at:AT,edited_at:null,text:'<script>x</script>'}}]);
 assert.equal((await s.load(T)).relations[M].notes[0].text,'<script>x</script>');
 await assert.rejects(s.apply(T,2,[{op:'note_put',member:'16000000-0000-4000-8000-000000000004',note:{id:'n2',at:AT,edited_at:null,text:'a'}}]),/not_found/);
});
test('sim shift moves snoozes and events',async()=>{
 const s=S.memory();
 await s.apply(T,0,[{op:'relation_sync',member:M,active:true,at:AT},{op:'consent',member:M,on:true,at:AT},{op:'snooze',key:'checkin-'+M,until:AT+DAY},
  {op:'note_put',member:M,note:{id:'n1',at:AT,edited_at:null,text:'a'}}]);
 await s.apply(T,1,[{op:'sim_shift',ms:3*DAY}]);
 const d=await s.load(T),r=d.relations[M];
 assert.deepEqual([d.snoozed['checkin-'+M],r.since,r.consent_at,r.events[0].at,r.notes[0].at],[AT-2*DAY,AT-3*DAY,AT-3*DAY,AT-3*DAY,AT-3*DAY]);
 await s.apply(T,2,[{op:'unsnooze',key:'checkin-'+M}]);assert.deepEqual((await s.load(T)).snoozed,{});
});
test('revision conflict and bad mutations',async()=>{
 const s=S.memory();await s.apply(T,0,[{op:'relation_sync',member:M,active:true,at:AT}]);
 await assert.rejects(s.apply(T,0,[{op:'relation_sync',member:M,active:true,at:AT}]),/store_conflict/);
 await assert.rejects(s.apply(T,1,[{op:'consent',member:M,on:'yes',at:AT}]),/mutation_invalid/);
 await assert.rejects(s.apply('owner',0,[{op:'unsnooze',key:'a'}]),/request_invalid/);
});
test('review M1: a new snooze drops expired ones',async()=>{
 const s=S.memory(),K='16000000-0000-4000-8000-000000000009';
 const all=Array.from({length:S.LIMITS.snoozes},(_,i)=>({op:'snooze',key:'k'+i,until:AT}));let rev=0;
 for(let i=0;i<all.length;i+=50)rev=await s.apply(K,rev,all.slice(i,i+50));
 await s.apply(K,rev,[{op:'snooze',key:'new',until:AT+DAY+5}]);
 assert.deepEqual(Object.keys((await s.load(K)).snoozed),['new']);
});
