'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs');
const NOW=Date.UTC(2026,11,17);
const entry=(o={})=>({id:'e1',date:'2026-11-01',dir:'out',amount:15000,mode:'nl21',category:'huur',part:'pt',share_app:0,text:'Zaal',file:null,source:null,source_key:null,at:NOW,...o});
const inv=(o={})=>({id:'i1',number:'FMZ-2026-41',client:'c1',client_snapshot:{name:'Test Klant',address:'Straat 1',email:'k@example.invalid'},date:'2026-12-17',due:'2026-12-31',
 lines:[{text:'PT',qty:4,price:6050}],vat_rate:21,status:'sent',paid_on:null,credit_of:null,credited_by:null,sent_at:'2026-12-17',...o});

test('entry put and delete round trip with revisions',async()=>{
 const m=S.memory();
 assert.equal(await m.apply('y2026',0,[{op:'entry_put',record:entry()}]),1);
 assert.equal((await m.load('y2026')).entries.length,1);
 assert.equal(await m.apply('y2026',1,[{op:'entry_delete',id:'e1'}]),2);
 assert.equal((await m.load('y2026')).entries.length,0);
});
test('same source_key twice is a duplicate',()=>{
 const a=S.apply(S.emptyYear(),'y2026',[{op:'entry_put',record:entry({id:'a',dir:'in',category:'pt',source:'invoice',source_key:'inv-i1'})}]);
 assert.throws(()=>S.apply(a,'y2026',[{op:'entry_put',record:entry({id:'b',dir:'in',category:'pt',source:'invoice',source_key:'inv-i1'})}]),/duplicate/);
});
test('issued invoices: unique number and id, never re-issued',()=>{
 const a=S.apply(S.emptyYear(),'y2026',[{op:'invoice_issue',record:inv()}]);
 assert.throws(()=>S.apply(a,'y2026',[{op:'invoice_issue',record:inv({id:'i2'})}]),/store_conflict/);
 assert.throws(()=>S.apply(a,'y2026',[{op:'invoice_issue',record:inv({number:'FMZ-2026-42'})}]),/store_conflict/);
 const b=S.apply(a,'y2026',[{op:'invoice_issue',record:inv({id:'i2',number:'FMZ-2026-42'})}]);
 assert.equal(b.invoices.length,2);
 const c=S.apply(b,'y2026',[{op:'invoice_paid',id:'i1',paid_on:'2026-12-20'}]);
 assert.equal(c.invoices[0].status,'paid');
 assert.throws(()=>S.apply(c,'y2026',[{op:'invoice_paid',id:'i1',paid_on:'2026-12-21'}]),/mutation_invalid/);
});
test('invalid input is refused',()=>{
 for(const bad of [{amount:0},{amount:1.5},{amount:-100},{date:'2026-13-01'},{date:'2026-02-30'},{mode:'x'},{part:'both'},{share_app:101},{text:'x'.repeat(121)},{category:'pt'}])
  assert.throws(()=>S.apply(S.emptyYear(),'y2026',[{op:'entry_put',record:entry(bad)}]),/mutation_invalid/,JSON.stringify(bad));
 assert.throws(()=>S.apply(S.emptyYear(),'settings',[{op:'entry_put',record:entry()}]),/mutation_invalid/);
 assert.throws(()=>S.apply(S.emptySettings(),'settings',[{op:'closed_put',key:'2026-Q5'}]),/mutation_invalid/);
});
test('stale revision is a conflict; files round trip',async()=>{
 const m=S.memory();await m.apply('settings',0,[{op:'closed_put',key:'2026-Q4'}]);
 await assert.rejects(m.apply('settings',0,[{op:'closed_put',key:'2026-Q3'}]),/store_conflict/);
 assert.deepEqual((await m.load('settings')).closed,['2026-Q4']);
 const {id}=await m.filePut({name:'bon.jpg',mime:'image/jpeg',data:Buffer.from('jpg').toString('base64')});
 assert.equal((await m.fileGet(id)).name,'bon.jpg');
 await assert.rejects(m.filePut({name:'x.exe',mime:'application/x-msdownload',data:'AA=='}),/file_invalid/);
 assert.deepEqual(await m.years(),[]);
});
test('remote store: file ids come back as "file", the pipe keeps "id" for itself',async()=>{
 const sent=[];const s=S.remote(async r=>{sent.push(r);return r.op==='file_put'?{geld:1,id:7,ok:true,file:'fabc'}:{geld:1,id:8,ok:true,name:'bon.jpg',mime:'image/jpeg',data:'AA=='};});
 assert.deepEqual(await s.filePut({name:'bon.jpg',mime:'image/jpeg',data:'AA=='}),{id:'fabc'});
 assert.equal((await s.fileGet('fabc')).name,'bon.jpg');assert.equal(sent[1].file,'fabc');
});test('9D: bank lines, rules and assets are stored and checked',()=>{
 const line=(o={})=>({id:'b0123456789abcdef0123',date:'2026-12-01',amount:-15000,name:'Zaal',text:'Huur',account:'',status:'open',link:null,at:NOW,...o});
 const y=S.apply(S.emptyYear(),'y2026',[{op:'bank_add',records:[line(),line({id:'b2'})]}]);
 assert.equal(y.bank.length,2);
 assert.equal(S.apply(y,'y2026',[{op:'bank_add',records:[line()]}]).bank.length,2,'a known line is skipped');
 const l=S.apply(y,'y2026',[{op:'bank_put',record:line({status:'linked',link:{kind:'entry',id:'e1',created:true}})}]);
 assert.equal(l.bank[0].status,'linked');
 assert.throws(()=>S.apply(y,'y2026',[{op:'bank_put',record:line({status:'linked',link:null})}]),/mutation_invalid/,'linked needs a link');
 assert.throws(()=>S.apply(y,'y2026',[{op:'bank_put',record:line({status:'open',link:{kind:'entry',id:'e1',created:false}})}]),/mutation_invalid/);
 assert.throws(()=>S.apply(y,'y2026',[{op:'bank_put',record:line({amount:0})}]),/mutation_invalid/);
 assert.throws(()=>S.apply(S.emptySettings(),'settings',[{op:'bank_add',records:[line()]}]),/mutation_invalid/);
 const s=S.apply(S.emptySettings(),'settings',[{op:'rule_put',record:{match:'zaal',category:'huur',part:'pt'}},{op:'rule_put',record:{match:'zaal',category:'huur',part:'shared'}}]);
 assert.deepEqual(s.rules,[{match:'zaal',category:'huur',part:'shared'}],'one rule per name');
 assert.throws(()=>S.apply(S.emptySettings(),'settings',[{op:'rule_put',record:{match:'x',category:'pt',part:'pt'}}]),/mutation_invalid/,'rules only for costs and known categories');
 const asset={id:'a1',name:'Loopband',date:'2026-03-15',price:250000,years:5,rest:0,part:'pt',share_app:0,gone:null};
 const a=S.apply(S.emptySettings(),'settings',[{op:'asset_put',record:asset}]);
 assert.equal(a.assets.length,1);
 assert.equal(S.apply(a,'settings',[{op:'asset_delete',id:'a1'}]).assets.length,0);
 for(const bad of [{price:40000},{years:4},{years:11},{rest:300000},{gone:'2026-01-01'}])
  assert.throws(()=>S.apply(S.emptySettings(),'settings',[{op:'asset_put',record:{...asset,...bad}}]),/mutation_invalid/,JSON.stringify(bad));
});
