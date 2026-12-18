'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('./model.js');
test('parseEuro: how a Dutch person types amounts',()=>{
 for(const [text,cents] of [['12,50',1250],['12.50',1250],['1.234,56',123456],['€ 5',500],['5',500],['€5,5',550],[' 0,01 ',1],['1.234',123400]])
  assert.deepEqual(M.parseEuro(text),{ok:true,cents},text);
 for(const text of ['','abc','0','0,00','-3','1,234','12,5,0','10000000','€','1..2'])
  assert.equal(M.parseEuro(text).ok,false,text);
});
test('euro formatting',()=>{
 assert.equal(M.euro(123456),'€ 1.234,56');assert.equal(M.euro(-300),'−€ 3,00');assert.equal(M.euro(5),'€ 0,05');
});
test('period labels and shifting',()=>{
 assert.equal(M.periodLabel({kind:'quarter',year:2026,n:4}),'4e kwartaal 2026');
 assert.equal(M.periodLabel({kind:'month',year:2026,n:12}),'december 2026');
 assert.equal(M.periodLabel({kind:'year',year:2026}),'2026');
 assert.deepEqual(M.shiftPeriod({kind:'quarter',year:2026,n:4},1),{kind:'quarter',year:2027,n:1});
 assert.deepEqual(M.shiftPeriod({kind:'month',year:2026,n:1},-1),{kind:'month',year:2025,n:12});
 assert.deepEqual(M.periodFor('2026-11-05','quarter'),{kind:'quarter',year:2026,n:4});
});
test('long date in Dutch',()=>assert.equal(M.longDate('2027-01-31'),'31 januari 2027'));
test('short month names are the usual Dutch abbreviations (mrt, not maa)',()=>{
 assert.equal(M.shortDate('2026-03-15'),'15 mrt');assert.equal(M.shortDate('2026-12-02'),'2 dec');
 assert.deepEqual(M.SHORT,['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec']);
});

test('discountLine: percentage or euro off the gross total, never the whole total',()=>{
 const M=require('./model.js');
 assert.deepEqual(M.discountLine([{qty:8,price:4750}],{kind:'pct',value:10}),{text:'Korting 10%',qty:1,price:-3800});
 assert.deepEqual(M.discountLine([{qty:1,price:38000}],{kind:'eur',cents:2000}),{text:'Korting',qty:1,price:-2000});
 assert.deepEqual(M.discountLine([{qty:1,price:38000},{qty:1,price:-2000}],{kind:'pct',value:50}),{text:'Korting 50%',qty:1,price:-18000});
 assert.equal(M.discountLine([{qty:1,price:5000}],{kind:'eur',cents:5000}),null);
 assert.equal(M.discountLine([{qty:1,price:5000}],{kind:'pct',value:100}),null);
 assert.equal(M.discountLine([{qty:1,price:5000}],{kind:'pct',value:0}),null);
 assert.equal(M.discountLine([{qty:1,price:5000}],{kind:'pct',value:'x'}),null);
});
