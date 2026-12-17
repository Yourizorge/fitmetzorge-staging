'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Y=require('./year.cjs');
const A=(o={})=>({id:'a1',name:'Loopband',date:'2026-03-15',price:250000,years:5,rest:0,part:'pt',share_app:0,gone:null,...o});
test('afschrijving per maand naar rato, in totaal nooit meer dan prijs min restwaarde',()=>{
 const a=A();
 assert.equal(Y.depreciation(a,2025),0);
 assert.equal(Y.depreciation(a,2026),41667,'maart t/m december = 10 maanden');
 assert.equal(Y.depreciation(a,2027),50000);
 assert.equal(Y.depreciation(a,2031),8333,'laatste 2 maanden');
 assert.equal(Y.depreciation(a,2032),0);
 let sum=0;for(let y=2026;y<=2032;y++)sum+=Y.depreciation(a,y);assert.equal(sum,250000);
 assert.equal(Y.depreciation(A({date:'2026-12-31'}),2026),4167,'gekocht in december: 1 maand');
 assert.equal(Y.depreciation(A({rest:10000}),2027),48000);
 assert.equal(Y.value(A(),2027),158333);assert.equal(Y.value(A({rest:10000}),2040),10000);
 const g=A({gone:'2027-07-10'});
 assert.equal(Y.depreciation(g,2027),25000,'januari t/m juni');assert.equal(Y.depreciation(g,2028),0);assert.equal(Y.value(g,2027),0,'weg = niet meer van jou');
});
test('jaaroverzicht: omzet en kosten zonder btw, afschrijving, km, winst; App + PT = Alles',()=>{
 const entries=[
  {date:'2026-02-01',dir:'in',amount:12100,mode:'nl21',part:'pt',share_app:0},
  {date:'2026-02-03',dir:'in',amount:2420,mode:'nl21',part:'app',share_app:100},
  {date:'2026-03-01',dir:'out',amount:3025,mode:'nl21',part:'shared',share_app:50},
  {date:'2026-03-02',dir:'out',amount:2000,mode:'noneu_reverse',part:'app',share_app:100},
  {date:'2026-03-03',dir:'out',amount:5000,mode:'none',part:'pt',share_app:0},
  {date:'2025-12-31',dir:'in',amount:99999,mode:'nl21',part:'pt',share_app:0}];
 const trips=[{date:'2026-04-01',km:100,part:'pt',share_app:0},{date:'2026-04-02',km:10,part:'shared',share_app:50}];
 const r={};for(const side of ['app','pt','all'])r[side]=Y.report({entries,trips,assets:[A()],year:2026,side,kmRate:23});
 assert.deepEqual(r.all,{year:2026,side:'all',omzet:12000,kosten:9500,afschrijving:41667,km:110,kmAftrek:2530,winst:12000-9500-41667-2530,invested:250000});
 for(const k of ['omzet','kosten','afschrijving','km','kmAftrek','winst'])assert.equal(r.app[k]+r.pt[k],r.all[k],k);
 assert.equal(r.app.kosten,1250+2000);
});
test('maanden: binnen en uit per maand (met btw), voor de staafjes',()=>{
 const entries=[{date:'2026-11-05',dir:'in',amount:12100,mode:'nl21',part:'pt',share_app:0},{date:'2026-12-01',dir:'out',amount:3000,mode:'none',part:'shared',share_app:50}];
 assert.deepEqual(Y.months(entries,'all','2026-12',3),[{ym:'2026-10',in:0,out:0},{ym:'2026-11',in:12100,out:0},{ym:'2026-12',in:0,out:3000}]);
 assert.deepEqual(Y.months(entries,'app','2026-12',2).map(m=>m.out),[0,1500]);
});
