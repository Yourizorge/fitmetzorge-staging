'use strict';
// Weekupdate + wekelijkse check-in van Youri AI (2026-12-22): the member document keeps the last update (ai.update,
// week key ai.updated), the open check-in invitation (ai.invite) and the check-in answers (checkins, max 1 per week, 26 weeks).
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs');
const A='16000000-0000-4000-8000-000000000001',T=Date.UTC(2026,11,20,18);
const CONSENT={op:'ai_consent',consent:{version:'2026-12-20',at:T,photos:false}};
const rec=(x={})=>({week:'2026-W51',kind:'week',at:T,stats:{workouts:3,planned:4},text:'Sterk gedaan.',cost:{month:'2026-12',micro:4000},...x});
const ci=(x={})=>({week:'2026-W51',energy:4,sleep:3,stress:2,hunger:3,training:5,adherence:4,note:'Drukke week.',...x});

test('ai_update stores the update and its ISO week key',async()=>{
 const s=S.memory();
 await s.apply(A,0,[CONSENT,{op:'ai_update',record:rec()}]);
 const d=await s.load(A);
 assert.equal(d.ai.updated,'2026-W51');assert.deepEqual(d.ai.update,rec());
 await s.apply(A,1,[{op:'ai_update',record:rec({week:'2026-W52',kind:'restart',stats:{last:'2026-12-10'},text:null,cost:{month:'2026-12',micro:0}})}]);
 const e=await s.load(A);assert.equal(e.ai.updated,'2026-W52');assert.equal(e.ai.update.text,null);
});
test('ai_update is checked exactly',async()=>{
 const s=S.memory();
 for(const bad of [rec({week:'2026-12-14'}),rec({week:'2026-W54'}),rec({kind:'year'}),rec({at:5}),rec({text:''}),rec({text:'x'.repeat(2001)}),rec({stats:[1]}),rec({stats:{big:'x'.repeat(5000)}}),
  rec({cost:{month:'2026-13',micro:1}}),rec({cost:{month:'2026-12',micro:-1}}),{...rec(),extra:1},(()=>{const r=rec();delete r.cost;return r;})()])
  await assert.rejects(s.apply(A,0,[{op:'ai_update',record:bad}]),/mutation_invalid/);
 await assert.rejects(s.apply(A,0,[{op:'ai_update',record:rec(),more:1}]),/mutation_invalid/);
});
test('withdrawing Youri AI consent also removes the update (the invitation stays: PT clients without Youri AI use it too)',async()=>{
 const s=S.memory();
 await s.apply(A,0,[CONSENT,{op:'ai_update',record:rec()},{op:'checkin_invite',record:{week:'2026-W52',kind:'week',end:'2026-12-27'}}]);
 await s.apply(A,1,[{op:'ai_consent',consent:null}]);
 const d=await s.load(A);assert.equal(d.ai.update,undefined);assert.equal(d.ai.invite.week,'2026-W52');assert.equal(d.ai.updated,'2026-W51'); // week key stays: no second update that week
});
test('checkin_invite: the open check-in of a week',async()=>{
 const s=S.memory();
 await s.apply(A,0,[CONSENT,{op:'checkin_invite',record:{week:'2026-W51',kind:'month',end:'2026-12-20'}}]);
 assert.deepEqual((await s.load(A)).ai.invite,{week:'2026-W51',kind:'month',end:'2026-12-20'});
 for(const bad of [{week:'2026-51',kind:'week',end:'2026-12-20'},{week:'2026-W51',kind:'restart',end:'2026-12-20'},{week:'2026-W51',kind:'week',end:'2026-12-21'},{week:'2026-W51',kind:'week'}])
  await assert.rejects(s.apply(A,1,[{op:'checkin_invite',record:bad}]),/mutation_invalid/);
});
test('checkin_put: exact answers 1-5 and a note up to 400 characters, one per week, kept 26 weeks',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'checkin_put',record:ci()}]);
 assert.deepEqual((await s.load(A)).checkins,[ci()]);
 await assert.rejects(s.apply(A,1,[{op:'checkin_put',record:ci({energy:5})}]),/store_conflict/);
 for(const bad of [ci({energy:0}),ci({sleep:6}),ci({stress:2.5}),ci({note:'x'.repeat(401)}),ci({note:null}),ci({week:'2026-W00'}),{...ci(),weight:80},(()=>{const r=ci();delete r.hunger;return r;})()])
  await assert.rejects(s.apply(A,1,[{op:'checkin_put',record:bad}]),/mutation_invalid/);
 await s.apply(A,1,[{op:'checkin_put',record:ci({week:'2026-W52',note:''})}]);
 // 26 weeks later the oldest goes
 let r=2;for(const w of ['2027-W24','2027-W25','2027-W26'])await s.apply(A,r++,[{op:'checkin_put',record:ci({week:w})}]);
 assert.deepEqual((await s.load(A)).checkins.map(c=>c.week),['2027-W24','2027-W25','2027-W26']); // 2026-W51/52 are more than 26 weeks older
 await s.apply(A,r++,[{op:'checkin_put',record:ci({week:'2026-W53'})}]).catch(()=>{});
});
test('ISO week keys',()=>{
 assert.equal(S.isoWeek('2026-12-20'),'2026-W51');assert.equal(S.isoWeek('2026-12-28'),'2026-W53');assert.equal(S.isoWeek('2027-01-03'),'2026-W53');
 assert.equal(S.isoWeek('2027-01-04'),'2027-W01');assert.equal(S.isoWeek('2025-12-29'),'2026-W01');
});
