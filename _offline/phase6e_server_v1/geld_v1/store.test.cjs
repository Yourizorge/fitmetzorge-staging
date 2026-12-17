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
});