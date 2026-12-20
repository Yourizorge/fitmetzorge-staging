'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('./records.js');
const pr=(load,reps,prev,day='2026-12-18',exercise='bench')=>({exercise,day,key:'k'+load+reps,load,reps,prev});
test('what grew: kg more, or reps more at the same weight',()=>{
 assert.equal(R.gain(0,pr(62.5,6,{load:60,reps:8})),'+2,5 kg');
 assert.equal(R.gain(0,pr(60,9,{load:60,reps:8})),'+1 herh.');
 assert.equal(R.gain(1,pr(null,15,{load:null,reps:12})),'+3 reps');
});
test('milestone badges: 1, 5, 10, 25, 50, 100 records and +10 / +25 kg on one exercise',()=>{
 const p={count:5,prs:[],lifts:{bench:{first:{load:60,reps:8,day:'2026-11-01'},best:{load:72.5,reps:5,day:'2026-12-18'}},squat:{first:{load:80,reps:5},best:{load:85,reps:5}}}};
 const m=R.milestones(p);
 assert.deepEqual(m.filter(x=>x.earned).map(x=>x.id),['pr-1','pr-5','kg-10']);
 assert.deepEqual(m.find(x=>x.id==='pr-10'),{id:'pr-10',kind:'pr',goal:10,now:5,earned:false});
 assert.deepEqual(m.find(x=>x.id==='kg-25'),{id:'kg-25',kind:'kg',goal:25,now:12.5,earned:false});
});
test('which milestone a new record unlocks (for the pop-up)',()=>{
 const before={count:4,lifts:{bench:{first:{load:60},best:{load:68}}}},after={count:5,lifts:{bench:{first:{load:60},best:{load:70}}}};
 assert.deepEqual(R.unlocked(before,after).map(x=>x.id),['pr-5','kg-10']);
 assert.deepEqual(R.unlocked(after,after),[]);
});
test('per exercise: best now, where it started and how many records',()=>{
 const p={count:2,prs:[pr(62.5,6,{load:60,reps:8}),pr(65,3,{load:62.5,reps:6},'2026-12-19')],lifts:{bench:{first:{load:60,reps:8,day:'2026-12-01'},best:{load:65,reps:3,day:'2026-12-19'}}}};
 assert.deepEqual(R.rows(p),[{exercise:'bench',best:{load:65,reps:3,day:'2026-12-19'},first:{load:60,reps:8,day:'2026-12-01'},records:2,kg:5}]);
});
