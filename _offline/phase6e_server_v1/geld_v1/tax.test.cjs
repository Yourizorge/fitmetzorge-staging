'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const T=require('./tax.cjs');
test('vat 21 and 9 incl., none, reverse',()=>{
 assert.deepEqual(T.vatOf(12100,'nl21'),{gross:12100,net:10000,vat:2100,reverse:false});
 assert.deepEqual(T.vatOf(1090,'nl9'),{gross:1090,net:1000,vat:90,reverse:false});
 assert.equal(T.vatOf(500,'none').vat,0);
 assert.deepEqual(T.vatOf(2000,'noneu_reverse'),{gross:2000,net:2000,vat:420,reverse:true});
});
test('shared odd cents: app + pt equals the whole, also vat',()=>{
 for(const amount of [1,999,12345]){const e={dir:'out',amount,mode:'nl21',part:'shared',share_app:50,date:'2026-10-01'};
  const p=T.parts(e),v=T.vatOf(amount,'nl21');assert.equal(p.app.gross+p.pt.gross,amount);assert.equal(p.app.vat+p.pt.vat,v.vat);}
});
test('summary per side and all; app+pt = all',()=>{
 const q={kind:'quarter',year:2026,n:4};
 const E=[{dir:'in',amount:12100,mode:'nl21',part:'pt',share_app:0,date:'2026-10-02'},
  {dir:'in',amount:1999,mode:'nl21',part:'app',share_app:100,date:'2026-12-31'},
  {dir:'out',amount:3001,mode:'nl21',part:'shared',share_app:50,date:'2026-11-05'},
  {dir:'out',amount:2000,mode:'noneu_reverse',part:'app',share_app:100,date:'2026-11-30'},
  {dir:'in',amount:5000,mode:'nl21',part:'pt',share_app:0,date:'2027-01-01'}];
 const a=T.summary(E,'app',q),p=T.summary(E,'pt',q),all=T.summary(E,'all',q);
 for(const k of ['in','out','vat','left'])assert.equal(a[k]+p[k],all[k]);
 assert.equal(all.in,14099);assert.equal(all.out,5001);assert.equal(all.count,4);
});
test('periods and borders',()=>{
 assert.deepEqual(T.periodRange({kind:'quarter',year:2026,n:3}),{from:'2026-07-01',to:'2026-09-30'});
 assert.equal(T.inPeriod('2026-09-30',{kind:'quarter',year:2026,n:3}),true);
 assert.equal(T.inPeriod('2026-10-01',{kind:'quarter',year:2026,n:3}),false);
 assert.deepEqual(T.periodOf('2026-12-31','quarter'),{kind:'quarter',year:2026,n:4});
 assert.equal(T.deadline({kind:'quarter',year:2026,n:4}),'2027-01-31');
 assert.equal(T.deadline({kind:'quarter',year:2026,n:1}),'2026-04-30');
 assert.deepEqual(T.periodRange({kind:'month',year:2028,n:2}),{from:'2028-02-01',to:'2028-02-29'});
});
test('vat return boxes',()=>{
 const r=T.vatReturn([{dir:'in',amount:12100,mode:'nl21',part:'pt',share_app:0,date:'2026-10-02'},
  {dir:'out',amount:2000,mode:'noneu_reverse',part:'app',share_app:100,date:'2026-11-30'},
  {dir:'out',amount:6050,mode:'nl21',part:'pt',share_app:0,date:'2026-11-01'}],{kind:'quarter',year:2026,n:4});
 assert.deepEqual(r.r1a,{base:10000,vat:2100});assert.deepEqual(r.r4a,{base:2000,vat:420});
 assert.equal(r.r5b,420+1050);assert.equal(r.total,2100+420-1470);
});
test('trips',()=>assert.deepEqual(T.trips([{date:'2026-10-03',km:12},{date:'2026-09-30',km:99}],{kind:'quarter',year:2026,n:4},23),{km:12,amount:276}));
test('minor: vakjes in whole euros in the owner favour; total from the rounded vakjes',()=>{
 const E=(o)=>({id:'e',date:'2026-11-01',part:'pt',share_app:0,...o});
 const r=T.vatReturn([E({dir:'in',amount:24200,mode:'nl21'}),E({dir:'out',amount:15000,mode:'nl21'}),E({dir:'out',amount:3001,mode:'nl21'}),E({dir:'out',amount:2000,mode:'noneu_reverse'})],{kind:'quarter',year:2026,n:4});
 // exact: 1a 200,00/42,00 · 4a 20,00/4,20 · 5b 26,03+5,21+4,20=35,44
 assert.deepEqual(r.filed,{r1a:{base:20000,vat:4200},r1b:{base:0,vat:0},r1e:{base:0},r4a:{base:2000,vat:400},r4b:{base:0,vat:0},r5b:3600,total:1000});
});
test('minor: yearly btw return is due 31 March',()=>{
 assert.equal(T.deadline({kind:'year',year:2026}),'2027-03-31');
 assert.equal(T.deadline({kind:'month',year:2026,n:12}),'2027-01-31');
});