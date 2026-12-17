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
const R9=require('./rules.cjs');
const PLAN=()=>({training:{days:[{name:'Dag A',exercises:[{name:'Squat',sets:3,reps:'8-10',rest:90,load:'40 kg',note:''}]}]},
 nutrition:{kcal:2200,protein:150,meals:[{name:'Ontbijt',time:'08:00',items:[{food:'Havermout',amount:'60 g',kcal:230,protein:8}]}]},note:''});
test('9B planOk accepts a normal plan and rejects bad ones',()=>{
 assert.equal(R9.planOk(PLAN()),true);
 const bad=[p=>{p.training.days[0].name='';},p=>{p.training.days=Array.from({length:8},()=>p.training.days[0]);},p=>{p.training.days[0].exercises[0].sets=-1;},
  p=>{p.training.days[0].exercises[0].extra=1;},p=>{p.nutrition.meals[0].time='25:00';},p=>{p.nutrition.kcal=99999;},p=>{p.note='x'.repeat(501);}];
 for(const b of bad){const p=PLAN();b(p);assert.equal(R9.planOk(p),false);}
});
test('9B draft, publish and history',async()=>{
 const s=S.memory();
 await s.apply(T,0,[{op:'relation_sync',member:M,active:true,at:AT}]);
 await s.apply(T,1,[{op:'plan_draft',member:M,plan:PLAN(),at:AT+1}]);
 let r=(await s.load(T)).relations[M];
 assert.equal(r.plan.published,null);assert.equal(r.plan.draft.plan.training.days[0].name,'Dag A');
 await s.apply(T,2,[{op:'plan_publish',member:M,at:AT+2}]);
 r=(await s.load(T)).relations[M];assert.equal(r.plan.published.version,1);assert.equal(r.plan.draft,null);
 const p2=PLAN();p2.note='week 2';
 await s.apply(T,3,[{op:'plan_draft',member:M,plan:p2,at:AT+3},{op:'plan_publish',member:M,at:AT+4}]);
 r=(await s.load(T)).relations[M];assert.equal(r.plan.published.version,2);assert.equal(r.plan.history.length,1);assert.equal(r.plan.history[0].version,1);
 await assert.rejects(s.apply(T,4,[{op:'plan_publish',member:M,at:AT+5}]),/not_found/);
 await assert.rejects(s.apply(T,4,[{op:'plan_draft',member:M,plan:{...PLAN(),x:1},at:AT}]),/mutation_invalid/);
});
test('9B spar messages are capped and time-shifted',async()=>{
 const s=S.memory();let rev=await s.apply(T,0,[{op:'relation_sync',member:M,active:true,at:AT}]);
 const msg=i=>({op:'spar_add',member:M,msg:{id:'s'+i,at:AT+i,role:i%2?'youri':'trainer',text:'v'+i,draft:null}});
 for(let i=0;i<S.LIMITS.spar+5;i+=50)rev=await s.apply(T,rev,Array.from({length:Math.min(50,S.LIMITS.spar+5-i)},(_,k)=>msg(i+k)));
 let r=(await s.load(T)).relations[M];assert.equal(r.spar.length,S.LIMITS.spar);assert.equal(r.spar[0].id,'s5');
 await s.apply(T,rev,[{op:'sim_shift',ms:DAY}]);r=(await s.load(T)).relations[M];assert.equal(r.spar[0].at,AT+5-DAY);
});
const PNG=Buffer.from('89504e470d0a1a0a0000000d49484452','hex').toString('base64');
test('9B photos: consent gate, member own list, review, limits',async()=>{
 const s=S.memory();let rev=await s.apply(T,0,[{op:'relation_sync',member:M,active:true,at:AT}]);
 const put=(x={})=>s.photoPut({trainer:T,member:M,id:'p1',at:AT,mime:'image/png',data:PNG,note:'week 1',...x});
 assert.deepEqual(await put(),{ok:false,code:'no_consent'});
 rev=await s.apply(T,rev,[{op:'consent',member:M,on:true,at:AT}]);
 assert.deepEqual(await put(),{ok:true});
 assert.equal((await put({id:'p2',mime:'image/jpeg'})).code,'photo_invalid'); // bytes are PNG
 assert.equal((await put({id:'p3',data:'%%%'})).code,'photo_invalid');
 assert.equal((await put({id:'p4',data:Buffer.alloc(S.PHOTO_MAX+1,1).toString('base64')})).code,'photo_invalid');
 const list=await s.photoList({trainer:T,member:M,who:'trainer'});
 assert.deepEqual(list.photos,[{id:'p1',at:AT,mime:'image/png',note:'week 1',status:'nieuw',comment:'',reviewed_at:null}]);
 assert.equal((await s.photoGet({trainer:T,member:M,id:'p1',who:'trainer'})).data,PNG);
 assert.deepEqual(await s.photoReview({trainer:T,member:M,id:'p1',comment:'Mooi bezig',at:AT+5}),{ok:true});
 rev=await s.apply(T,rev,[{op:'consent',member:M,on:false,at:AT+6}]);
 assert.equal((await s.photoGet({trainer:T,member:M,id:'p1',who:'trainer'})).code,'no_consent');
 assert.equal((await s.photoList({trainer:T,member:M,who:'trainer'})).code,'no_consent');
 const mine=await s.photoList({trainer:T,member:M,who:'member'});
 assert.equal(mine.photos[0].comment,'Mooi bezig');assert.equal(mine.photos[0].status,'bekeken');
 assert.equal((await s.photoGet({trainer:T,member:M,id:'p1',who:'member'})).ok,true);
 assert.equal((await s.photoGet({trainer:T,member:'16000000-0000-4000-8000-000000000004',id:'p1',who:'member'})).code,'not_found');
});
test('9B remote photo requests never use the pipe correlation field "id"',async()=>{
 const seen=[];const s=S.remote(async r=>{seen.push(r);return {ok:true,photos:[],mime:'image/png',data:''};});
 const x={trainer:T,member:M,id:'p1',at:AT,mime:'image/png',data:Buffer.from('89504e470d0a1a0a00','hex').toString('base64'),note:''};
 await s.photoPut(x);await s.photoList({trainer:T,member:M,who:'trainer'});await s.photoGet({...x,who:'trainer'});await s.photoReview({...x,comment:'',at:AT});
 assert.equal(seen.length,4);for(const r of seen)assert.equal('id' in r,false,r.op);
 assert.deepEqual(seen.map(r=>r.photo),['p1',undefined,'p1','p1']);
});
test('9B review: only the newest Youri AI proposal keeps its plan copy',async()=>{
 const s=S.memory();let rev=await s.apply(T,0,[{op:'relation_sync',member:M,active:true,at:AT}]);
 for(let i=0;i<3;i++)rev=await s.apply(T,rev,[{op:'spar_add',member:M,msg:{id:'y'+i,at:AT+i,role:'youri',text:'v'+i,draft:PLAN()}}]);
 const r=(await s.load(T)).relations[M];
 assert.deepEqual(r.spar.map(m=>m.draft===null),[true,true,false]);
});
// ---- 9C agenda ----
const ROW=(id,x={})=>({id,member:M,date:'2026-12-22',time:'10:00',duration:60,type:'Personal training',location:'',note:'',private_note:'geheim',reminder:1440,series:null,at:AT,...x});
test('9C appointments: put, list by range and member, get, update with revision',async()=>{
 const s=S.memory();
 assert.deepEqual(await s.apptPut({trainer:T,rows:[ROW('a1'),ROW('a2',{date:'2026-12-29'}),ROW('a3',{date:'2027-01-05',member:'16000000-0000-4000-8000-000000000004'})]}),{ok:true});
 assert.equal((await s.apptPut({trainer:T,rows:[ROW('a4'),ROW('a1')]})).code,'store_conflict','all or nothing');
 assert.equal((await s.apptList({trainer:T,from:'2026-12-01',to:'2026-12-31'})).rows.length,2);
 assert.equal((await s.apptGet({trainer:T,id:'a4'})).code,'not_found');
 const l=await s.apptList({trainer:T,from:'2026-12-01',to:'2027-01-31',member:M});assert.deepEqual(l.rows.map(r=>r.id),['a1','a2']);
 assert.deepEqual([l.rows[0].status,l.rows[0].attendance,l.rows[0].revision],['planned',null,1]);
 let u=await s.apptUpdate({trainer:T,id:'a1',revision:1,set:{time:'11:00',attendance:'attended'},at:AT+1});
 assert.deepEqual([u.ok,u.row.time,u.row.attendance,u.row.revision],[true,'11:00','attended',2]);
 assert.equal((await s.apptUpdate({trainer:T,id:'a1',revision:1,set:{time:'12:00'},at:AT}).catch(e=>e)).code,'store_conflict');
 assert.equal((await s.apptGet({trainer:T,id:'a1'})).row.time,'11:00');
 for(const bad of [{time:'25:00'},{date:'2026-02-30'},{duration:7},{status:'weg'},{attendance:'ja'},{private_note:'x'.repeat(1001)},{member:M},{trainer:T}])
  assert.equal((await s.apptUpdate({trainer:T,id:'a1',revision:2,set:bad,at:AT})).code,'request_invalid',JSON.stringify(bad));
 assert.equal((await s.apptPut({trainer:T,rows:[ROW('b1',{time:'9:00'})]})).code,'request_invalid');
 assert.equal((await s.apptList({trainer:T,from:'2026-01-01',to:'2026-12-31'})).code,'request_invalid','range > 120 days');
});
test('9C review: the planned limit counts only today and later',async()=>{
 const s=S.memory(),T='16000000-0000-4000-8000-0000000000c1',M='16000000-0000-4000-8000-000000000001';
 const row=(id,date)=>({id,member:M,date,time:'10:00',duration:60,type:'Personal training',location:'',note:'',private_note:'',reminder:0,series:null,at:Date.UTC(2026,11,17)});
 for(let b=0;b<25;b++)assert.equal((await s.apptPut({trainer:T,today:'2026-12-17',rows:Array.from({length:12},(_,i)=>row(`p${b}-${i}`,'2025-0'+(1+b%9)+'-1'+(i%9))) })).ok,true);
 assert.equal((await s.apptPut({trainer:T,today:'2026-12-17',rows:[row('new','2026-12-20')]})).ok,true,'300 past rows do not block');
});
test('fase 10: inbox_done marks handled items; old marks expire; sim shift moves them',async()=>{
 const s=S.memory(),k='idle-'+M+'-2026-12-01';
 await s.apply(T,0,[{op:'inbox_done',key:k,at:AT}]);
 assert.deepEqual((await s.load(T)).inbox_done,{[k]:AT});
 await s.apply(T,1,[{op:'sim_shift',ms:DAY}]);assert.equal((await s.load(T)).inbox_done[k],AT-DAY);
 await s.apply(T,2,[{op:'inbox_done',key:'other',at:AT+120*DAY}]);
 assert.deepEqual(Object.keys((await s.load(T)).inbox_done),['other'],'older than 120 days dropped');
 await assert.rejects(s.apply(T,3,[{op:'inbox_done',key:'bad key',at:AT}]),/mutation_invalid/);
 await assert.rejects(s.apply(T,3,[{op:'inbox_done',key:'x',at:AT,extra:1}]),/mutation_invalid/);
});
test('fase 10: inbox_done has a limit',async()=>{
 const s=S.memory();let rev=0;
 for(let i=0;i<S.LIMITS.inbox;i+=50){await s.apply(T,rev++,Array.from({length:50},(_,j)=>({op:'inbox_done',key:'k'+(i+j),at:AT})));}
 await s.apply(T,rev++,[{op:'inbox_done',key:'one-more',at:AT+5}]);const d=(await s.load(T)).inbox_done;
 assert.equal(Object.keys(d).length,S.LIMITS.inbox,'full: the oldest mark makes room');assert.ok('one-more' in d);
 await s.apply(T,rev,[{op:'inbox_done',key:'k1',at:AT+1}]);
});
