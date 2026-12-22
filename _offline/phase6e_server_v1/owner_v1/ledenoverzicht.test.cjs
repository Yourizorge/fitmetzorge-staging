'use strict';
// "Je leden deze week": traffic light per PT client, only for the owner, only PT clients.
const test=require('node:test'),assert=require('node:assert/strict');
const L=require('./ledenoverzicht.cjs'),S=require('../member_v1/store.cjs'),Svc=require('../member_v1/service.cjs');
const OWNER='18000000-0000-4000-8000-0000000000ff',A='18000000-0000-4000-8000-000000000001',B='18000000-0000-4000-8000-000000000002',C='18000000-0000-4000-8000-000000000003';
const TODAY='2026-12-21'; // a Monday; the week looked at is 14-20 dec (2026-W51)
const plan={id:'p1',name:'S',days:[{day:'mon',exercises:[]},{day:'wed',exercises:[]},{day:'fri',exercises:[]}],source:'ai'};
const log=days=>Object.fromEntries(days.map(d=>[d,{sets:{},done:['w'],meals:{}}]));
const doc=x=>({...S.empty(),plans:{training:plan,nutrition:null,history:[]},...x});
const codes=l=>l.reasons.map(r=>r.code);

test('groen: trained as planned, check-in filled in',()=>{
 const l=L.light(doc({log:log(['2026-12-14','2026-12-16','2026-12-18']),checkins:[{week:'2026-W51',energy:4,sleep:3,stress:2,hunger:3,training:5,adherence:4,note:''}]}),TODAY);
 assert.equal(l.color,'groen');assert.deepEqual(l.reasons,[]);assert.equal(l.trained,3);assert.equal(l.planned,3);assert.equal(l.checkin.week,'2026-W51');
});
test('oranje: trainings missed, check-in not filled in, weight standing still, a lot of soreness',()=>{
 let l=L.light(doc({log:log(['2026-12-16'])}),TODAY);assert.equal(l.color,'oranje');assert.deepEqual(codes(l),['missed']);assert.equal(l.line,'2 van 3 trainingen gemist');
 l=L.light(doc({log:log(['2026-12-14','2026-12-16','2026-12-18']),checkins:[{week:'2026-W50',energy:4,sleep:3,stress:2,hunger:3,training:5,adherence:4,note:''}]}),TODAY);
 assert.deepEqual(codes(l),['checkin_missing']);
 l=L.light(doc({log:log(['2026-12-14','2026-12-16','2026-12-18']),profile:{sex:null,age:null,height:null,excluded:[],target:75},
  body:[{day:'2026-12-03',weight:82,waist:null,chest:null,hips:null},{day:'2026-12-19',weight:82.1,waist:null,chest:null,hips:null}]}),TODAY);
 assert.deepEqual(codes(l),['weight_flat']);
 l=L.light(doc({log:log(['2026-12-14','2026-12-16','2026-12-18']),sore:{'2026-12-17':9}}),TODAY);assert.deepEqual(codes(l),['sore']);
 l=L.light(doc({water:{'2026-12-19':1000}}),TODAY);assert.deepEqual(codes(l),['no_training']);
});
test('rood: 7+ days nothing, pain reported, check-in energy 2 or lower; no medical details in the line',()=>{
 let l=L.light(doc({water:{'2026-12-12':500}}),TODAY);assert.equal(l.color,'rood');assert.deepEqual(codes(l),['inactive']);assert.equal(l.line,'Al 9 dagen niets gelogd');
 assert.deepEqual(codes(L.light(doc({}),TODAY)),['never']);
 l=L.light(doc({log:log(['2026-12-14','2026-12-16','2026-12-18']),ai:{...S.empty().ai,injury:{area:'linker knie',seen:true,advice:'geen diepe squats'}}}),TODAY);
 assert.equal(l.color,'rood');assert.equal(l.line,'Meldde pijn of een blessure');assert.ok(!JSON.stringify(l).includes('knie'));
 l=L.light(doc({log:log(['2026-12-14','2026-12-16']),checkins:[{week:'2026-W51',energy:2,sleep:3,stress:4,hunger:3,training:3,adherence:3,note:'moe'}]}),TODAY);
 assert.equal(l.color,'rood');assert.deepEqual(codes(l),['low_energy']);
});
test('check-ins are read defensively (map, missing or wrong fields)',()=>{
 assert.deepEqual(L.checkins({checkins:{x:{week:'2026-W50',energy:9,note:5},y:{week:'bad'},z:null}}),[{week:'2026-W50',energy:null,sleep:null,stress:null,hunger:null,training:null,adherence:null,note:''}]);
 assert.deepEqual(L.checkins({}),[]);assert.deepEqual(L.checkins(null),[]);
 assert.equal(L.isoWeek('2026-12-20'),'2026-W51');assert.equal(L.isoWeek('2027-01-01'),'2026-W53');
});
test('without consent: grey, no data read',()=>{
 const l=L.light(null,TODAY,{consent:false});assert.equal(l.color,'grijs');assert.equal(l.checkin,null);
});

test('overview: owner only, PT clients only (Youri AI members never), attention first',async()=>{
 const store=S.memory();
 await store.apply(A,0,[{op:'water',day:'2026-12-10',ml:500}]); // red: idle
 await store.apply(B,0,[{op:'water',day:'2026-12-20',ml:500}]);
 await store.apply(C,0,[{op:'water',day:'2026-12-20',ml:500}]); // Youri AI only: not a client
 let loaded=[];const spy={load:k=>{loaded.push(k);return store.load(k);}};
 const o=L.create({store:spy,ownerActor:OWNER,now:()=>Date.UTC(2026,11,21,8),nameFor:m=>({[A]:'anna@example.invalid',[B]:'Bram'})[m],
  clients:async()=>[{member:B,consent:false},{member:A,consent:true}]});
 assert.equal((await o.handle(A,{operation:'owner_week_overview'})).code,'owner_only');
 const r=await o.handle(OWNER,{operation:'owner_week_overview'});
 assert.equal(r.ok,true);assert.equal(r.monday,true);assert.equal(r.week,'2026-W51');
 assert.deepEqual(r.members.map(m=>[m.name,m.color]),[['Anna','rood'],['Bram','grijs']]);
 assert.deepEqual(r.attention,[{member:A,name:'Anna',color:'rood',line:'Al 11 dagen niets gelogd'}]);
 assert.deepEqual(loaded,[A]); // no consent: the document is not even read
 assert.ok(!r.members.some(m=>m.member===C));
});
test('personal message: member_chat_reply puts it in the client chat as Youri and rings the bell',async()=>{
 const store=S.memory(),notes=[];
 const s=Svc.create({store,ownerActor:OWNER,isClient:async m=>m===A,notify:async(m,n)=>{notes.push([m,n.title]);},now:()=>Date.UTC(2026,11,21,8)});
 const r=await s.handle(OWNER,{operation:'member_chat_reply',member:A,text:'Hoi Anna, ik zag dat het even stil is. Alles goed?'});
 assert.equal(r.ok,true);assert.equal(r.messages.at(-1).from,'youri');
 assert.deepEqual(notes,[[A,'Bericht van Youri']]);
 assert.equal((await s.handle(OWNER,{operation:'member_chat_reply',member:C,text:'x'})).code,'no_relation');
 assert.equal((await s.handle(A,{operation:'member_chat_reply',member:A,text:'x'})).code,'owner_only');
});

// Review 2026-12-22: a client who switched the weekly check-in off is not "check-in niet ingevuld" forever.
test('check-in switched off by the client: not counted as missing',async()=>{
 const d=doc({log:log(['2026-12-14','2026-12-16','2026-12-18']),checkins:[{week:'2026-W50',energy:4,sleep:3,stress:2,hunger:3,training:5,adherence:4,note:''}]});
 assert.deepEqual(codes(L.light(d,TODAY)),['checkin_missing']);
 assert.deepEqual(codes(L.light(d,TODAY,{checkinOn:false})),[]);
 const store=S.memory();await store.apply(A,0,[{op:'water',day:'2026-12-20',ml:500},{op:'checkin_invite',record:{week:'2026-W51',kind:'week',end:'2026-12-20'}}]);
 const o=L.create({store,ownerActor:OWNER,now:()=>Date.UTC(2026,11,21,8),clients:async()=>[{member:A,consent:true}],checkinOn:async()=>false});
 assert.ok(!(await o.overview()).members[0].reasons.some(r=>r.code==='checkin_missing'));
});
