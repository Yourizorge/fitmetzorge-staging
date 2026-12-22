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
// Testklanten 2026-12-22: records op geschatte 1RM, één record per oefening per training, één samenvatting na de training.
test('a record on estimated max with a lighter weight shows the estimated gain',()=>{
 assert.equal(R.gain(0,pr(55,12,{load:60,reps:8})),'+1 kg geschat max');
 assert.equal(R.gain(1,pr(55,12,{load:60,reps:8})),'+1 kg est. max');
});
test('the record list shows one record per exercise per training (the best set of that day)',()=>{
 const p={count:1,prs:[pr(62.5,8,{load:60,reps:8}),pr(65,8,{load:62.5,reps:8}),pr(67.5,6,{load:65,reps:8})],lifts:{bench:{first:{load:60,reps:8,day:'2026-12-01'},best:{load:65,reps:8,day:'2026-12-18'},top:{load:67.5,reps:6,day:'2026-12-18'}}}};
 const l=R.latest(p);
 assert.equal(l.length,1);assert.deepEqual([l[0].load,l[0].reps,l[0].prev.load,l[0].prev.reps],[67.5,6,60,8]);
 assert.equal(R.rows(p)[0].records,1);assert.equal(R.rows(p)[0].kg,7.5); // growth = heaviest now - start
});
test('session: the records of one finished training, once per exercise, with the progress before it',()=>{
 const k=(w,load,reps,ex='bench',day='2026-12-18')=>({exercise:ex,day,key:w+':0:'+load,load,reps,prev:{load:60,reps:8,day:'2026-12-01'}});
 const p={count:6,prs:[k('own:a:mon',50,8,'bench','2026-12-11'),k('own:a:fri',62.5,8),k('own:a:fri',65,8),k('own:a:fri',90,5,'squat'),k('other',30,10,'row')],
  lifts:{bench:{first:{load:60,reps:8,day:'2026-12-01'},best:{load:65,reps:8,day:'2026-12-18'}},squat:{first:{load:80,reps:5,day:'2026-12-01'},best:{load:90,reps:5,day:'2026-12-18'}}}};
 const s=R.session(p,'2026-12-18','own:a:fri');
 assert.deepEqual(s.list.map(x=>[x.exercise,x.load]),[['bench',65],['squat',90]]);
 assert.equal(s.before.count,4);assert.deepEqual(s.before.lifts.squat.best,{load:60,reps:8,day:'2026-12-01'});
 assert.deepEqual(R.session(p,'2026-12-18','nothing').list,[]);
});
// Testklanten 2026-12-22: after "Training afronden" there is always one summary, also without a new record (first training).
test('summary after a training: sets, volume and records; also without a record',()=>{
 const set=(load,reps)=>({actual:{load,reps}}),w={exercises:[{sets:[set(60,8),set(60,8),{actual:{load:null,reps:null}}]},{sets:[set(null,12)]},{sets:[{actual:{load:null,reps:null}}]}]};
 assert.deepEqual(R.stats(w),{sets:3,reps:28,volume:960,exercises:2});
 const node=t=>({t,nodeType:1,kids:[],attrs:{},append(...k){this.kids.push(...k);},setAttribute(k,v){this.attrs[k]=v;},addEventListener(){},set className(v){},set innerHTML(v){},
  get text(){return this.kids.map(k=>typeof k==='string'?k:k.text??k.textContent??'').join('');}});
 const doc={createElement:node,createTextNode:s=>s,createElementNS:(_,t)=>node(t)};
 const K=require('./kit.js'),{h}=K.dom(doc),c={h,lang:0,mem:()=>({}),go(){},rerender(){}};
 assert.equal(R.open(),false);
 R.trigger([],{count:0},{count:0},R.stats(w));assert.equal(R.open(),true);
 let t=R.layer(c).text;assert.match(t,/Training klaar!/);assert.match(t,/3sets/);assert.match(t,/960kg volume/);assert.match(t,/Geen nieuw record/);
 R.trigger([pr(62.5,6,{load:60,reps:8})],{count:0,lifts:{}},{count:1,lifts:{}},R.stats(w));
 t=R.layer(c).text;assert.match(t,/Nieuw record!/);assert.match(t,/62,5 kg × 6/);assert.match(t,/Eerste record/);
 R.trigger([],{count:0},{count:0},{sets:0,reps:0,volume:0,exercises:0});assert.match(R.layer(c).text,/Nieuw record!/,'an empty training changes nothing pending');
});
