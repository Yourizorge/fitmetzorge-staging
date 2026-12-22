'use strict';
// Afspraak verzetten (wens-meldingen 2026-12-22): the PT client asks with 1-3 times + message; only Youri moves it.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),V=require('./verzet.cjs');
const A='17000000-0000-4000-8000-0000000000c1',B='17000000-0000-4000-8000-0000000000c2',OWNER='17000000-0000-4000-8000-0000000000ff';
const at=(day,hhmm)=>Date.parse(day+'T'+hhmm+':00+01:00');
const T0=at('2026-12-22','12:00');

function setup({pt=[A]}={}){
 const store=S.memory(),notices=[],moves=[];
 const rows=[{id:'ap1',member:A,date:'2026-12-24',time:'10:00',type:'Personal training',location:'Hoogerheide',status:'planned',revision:3},
  {id:'ap2',member:A,date:'2026-12-20',time:'10:00',type:'Check-in',location:'Online',status:'planned',revision:1}];
 const svc=V.create({store,ownerActor:OWNER,now:()=>T0,isPt:async a=>pt.includes(a),clients:async()=>pt.map(member=>({member,consent:true})),nameFor:()=>'sanne@example.invalid',
  agendaMine:async m=>rows.filter(r=>r.member===m),ownerRows:async m=>rows.filter(r=>r.member===m),
  move:async x=>{moves.push(x);const r=rows.find(y=>y.id===x.id);if(r.revision!==x.revision)return {ok:false,code:'store_conflict'};Object.assign(r,{date:x.date,time:x.time,revision:r.revision+1});return {ok:true};},
  notice:async(a,n)=>{notices.push({actor:a,...n});}});
 return {svc,store,notices,moves,rows};
}
const ask=(svc,x={})=>svc.handle(A,{operation:'verzet_vraag',input:{appt:'ap1',options:[{date:'2026-12-27',time:'09:00'},{date:'2026-12-26',time:'11:00'}],note:'Ik moet werken.',...x}});

test('a PT client asks with 1-3 times and a message; it waits for Youri, nothing moves',async()=>{
 const {svc,moves,notices}=setup();
 const r=await ask(svc);assert.equal(r.ok,true);
 assert.equal(r.requests[0].status,'open');assert.deepEqual(r.requests[0].options.map(o=>o.date),['2026-12-26','2026-12-27'],'sorted');
 assert.equal(moves.length,0);assert.equal(notices.length,0);
 assert.equal((await ask(svc)).code,'already_open');
 const l=await svc.handle(OWNER,{operation:'verzet_lijst',input:{}});
 assert.equal(l.open.length,1);assert.equal(l.open[0].name,'Sanne');assert.equal(l.open[0].changed,false);assert.equal(l.open[0].note,'Ik moet werken.');
});
test('refused: not a PT client, past or unknown appointment, past/too far/same/duplicate times, 4 times, the owner as member',async()=>{
 assert.equal((await ask(setup({pt:[]}).svc)).code,'pt_only');
 const {svc}=setup();
 assert.equal((await ask(svc,{appt:'ap2'})).code,'not_found');assert.equal((await ask(svc,{appt:'nope'})).code,'not_found');
 assert.equal((await ask(svc,{options:[{date:'2026-12-21',time:'09:00'}]})).code,'option_invalid');
 assert.equal((await ask(svc,{options:[{date:'2027-04-01',time:'09:00'}]})).code,'option_invalid');
 assert.equal((await ask(svc,{options:[{date:'2026-12-24',time:'10:00'}]})).code,'option_invalid');
 assert.equal((await ask(svc,{options:[{date:'2026-12-26',time:'09:00'},{date:'2026-12-26',time:'09:00'}]})).code,'option_invalid');
 assert.equal((await ask(svc,{options:[1,2,3,4].map(i=>({date:'2026-12-2'+(5+i%3),time:'0'+i+':00'}))})).code,'request_invalid');
 assert.equal((await ask(svc,{options:[]})).code,'request_invalid');
 assert.equal((await svc.handle(OWNER,{operation:'verzet_vraag',input:{appt:'ap1',options:[],note:''}})).code,'members_only');
 assert.equal((await svc.handle(A,{operation:'verzet_lijst',input:{}})).code,'owner_only');
});
test('Youri accepts: the appointment moves through the agenda update (which tells the client), the request is closed',async()=>{
 const {svc,moves,rows}=setup();const r=await ask(svc);
 const ok=await svc.handle(OWNER,{operation:'verzet_accepteer',input:{member:A,id:r.id,keuze:1}});
 assert.deepEqual(ok,{ok:true,date:'2026-12-27',time:'09:00'});
 assert.deepEqual(moves,[{id:'ap1',revision:3,date:'2026-12-27',time:'09:00'}]);assert.equal(rows[0].date,'2026-12-27');
 const mine=await svc.handle(A,{operation:'verzet_mijn',input:{}});assert.equal(mine.requests[0].status,'accepted');assert.equal(mine.requests[0].chosen,1);
 assert.equal((await svc.handle(OWNER,{operation:'verzet_lijst',input:{}})).open.length,0);
 assert.equal((await svc.handle(OWNER,{operation:'verzet_accepteer',input:{member:A,id:r.id,keuze:0}})).code,'not_found');
});
test('accept refuses when the appointment changed meanwhile (moved or cancelled by Youri in the agenda)',async()=>{
 const {svc,rows,moves}=setup();const r=await ask(svc);
 rows[0].time='11:00';
 assert.equal((await svc.handle(OWNER,{operation:'verzet_lijst',input:{}})).open[0].changed,true);
 assert.equal((await svc.handle(OWNER,{operation:'verzet_accepteer',input:{member:A,id:r.id,keuze:0}})).code,'appt_changed');assert.equal(moves.length,0);
});
test('Youri rejects with a reason: the client gets a notice in their language; a reason is required',async()=>{
 const {svc,notices}=setup();const r=await ask(svc);
 assert.equal((await svc.handle(OWNER,{operation:'verzet_afwijzen',input:{member:A,id:r.id,reden:'  '}})).code,'reason_required');
 assert.equal((await svc.handle(OWNER,{operation:'verzet_afwijzen',input:{member:A,id:r.id,reden:'Die week zit ik vol, sorry!'}})).ok,true);
 assert.equal(notices[0].title,'Je afspraak blijft staan');
 assert.equal(notices[0].body,'Youri kan je Personal training van donderdag 24 december om 10:00 niet verzetten. Die week zit ik vol, sorry!');
 const mine=await svc.handle(A,{operation:'verzet_mijn',input:{}});assert.equal(mine.requests[0].status,'rejected');assert.equal(mine.requests[0].reason,'Die week zit ik vol, sorry!');
});
test('the client can withdraw an open request',async()=>{
 const {svc}=setup();const r=await ask(svc);
 const w=await svc.handle(A,{operation:'verzet_intrekken',input:{id:r.id}});assert.equal(w.requests[0].status,'withdrawn');
 assert.equal((await svc.handle(A,{operation:'verzet_intrekken',input:{id:r.id}})).code,'not_found');
 assert.equal((await ask(svc)).ok,true,'a new request may follow');
});
