'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const I=require('./invoices.cjs');
test('totals incl. vat',()=>assert.deepEqual(I.totals([{text:'PT 4 lessen',qty:4,price:6050}],21),{gross:24200,net:20000,vat:4200}));
test('numbers: no gaps, continue from start, per year',()=>{
 assert.equal(I.nextNumber('FMZ',2026,41,[]),'FMZ-2026-41');
 assert.equal(I.nextNumber('FMZ',2026,41,['FMZ-2026-41','FMZ-2026-42','FMZ-2025-90']),'FMZ-2026-43');
 assert.equal(I.nextNumber('FMZ',2027,1,['FMZ-2026-43']),'FMZ-2027-1');
});
test('status',()=>{
 const base={status:'sent',due:'2026-12-10',credited_by:null};
 assert.equal(I.status({...base,status:'draft'},'2026-12-17'),'concept');
 assert.equal(I.status(base,'2026-12-10'),'open');
 assert.equal(I.status(base,'2026-12-11'),'te_laat');
 assert.equal(I.status({...base,status:'paid'},'2027-01-01'),'betaald');
 assert.equal(I.status({...base,credited_by:'i2'},'2027-01-01'),'gecrediteerd');
});
test('credit invoice negates lines',()=>{
 const c=I.creditOf({id:'i1',number:'FMZ-2026-41',client:'c1',client_snapshot:{name:'A',address:'B',email:'a@example.invalid'},lines:[{text:'PT',qty:2,price:6050}],vat_rate:21},'i2','2026-12-17');
 assert.equal(c.credit_of,'i1');assert.equal(c.status,'draft');assert.equal(c.number,null);
 assert.equal(I.totals(c.lines,21).gross,-12100);
 assert.match(c.lines[0].text,/^Creditering van FMZ-2026-41: /);
});
test('recurring dates',()=>{
 assert.equal(I.nextDate('2026-12-03','4w',3),'2026-12-31');
 assert.equal(I.nextDate('2026-01-31','month',31),'2026-02-28');
 assert.equal(I.nextDate('2026-02-28','month',31),'2026-03-31');
 assert.equal(I.nextDate('2026-12-15','month',15),'2027-01-15');
 assert.deepEqual(I.dueRecurring([{id:'c1',package:{next:'2026-12-17'}},{id:'c2',package:{next:'2026-12-18'}},{id:'c3',package:null}],'2026-12-17'),[{clientId:'c1',date:'2026-12-17'}]);
});
test('minor: a credit note is never late',()=>{
 assert.equal(I.status({status:'sent',due:'2026-12-10',credited_by:null,credit_of:'i1'},'2026-12-20'),'open');
});