'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs'),Svc=require('./service.cjs');
const OWNER='16000000-0000-4000-8000-000000000009',M='16000000-0000-4000-8000-000000000001';
const Q4={kind:'quarter',year:2026,n:4};
function setup(day='2026-12-17'){
 const store=S.memory();let today=day;
 const svc=Svc.create({store,now:()=>Date.UTC(2026,11,17),today:()=>today,ownerActor:OWNER,nameFor:a=>a===M?'member@example.invalid':null,ptClients:()=>[]});
 const call=(op,input={},actor=OWNER)=>svc.handle(actor,{operation:op,...input});
 return {store,svc,call,setDay:d=>{today=d;}};
}
const COMPANY={company:'Test BV',address:'Teststraat 1, Hoogerheide',kvk:'00000000',vat_number:'NL000000000B00',iban:'NL00TEST0000000000',email:'owner@example.invalid',start_number:41};
async function withClient(t,pkg=null){
 assert.equal((await t.call('geld_settings_save',{record:COMPANY})).ok,true);
 const c=await t.call('geld_client_save',{record:{name:'Test Klant',address:'Straat 1',email:'k@example.invalid',package:pkg}});
 assert.equal(c.ok,true);return c.id;
}
const draft=async(t,client,price=6050)=>(await t.call('geld_invoice_save',{draft:{client,lines:[{text:'PT 1 les',qty:1,price}]}})).id;

test('only the owner',async()=>{
 const t=setup();
 for(const op of t.svc.OPS)assert.equal((await t.call(op,{},M)).code,'owner_only',op);
});
test('entries and the three views add up',async()=>{
 const t=setup();
 assert.equal((await t.call('geld_entry_save',{record:{date:'2026-12-01',dir:'in',amount:12100,category:'pt',part:'pt',text:'Losse les'}})).ok,true);
 assert.equal((await t.call('geld_entry_save',{record:{date:'2026-12-02',dir:'out',amount:3001,category:'telefoon',part:'shared',text:'Telefoon'}})).ok,true);
 const r={};for(const side of ['app','pt','all'])r[side]=(await t.call('geld_read',{period:Q4,side})).summary;
 for(const k of ['in','out','vat','left'])assert.equal(r.app[k]+r.pt[k],r.all[k],k);
 assert.equal(r.all.in,12100);assert.equal(r.all.out,3001);assert.equal(r.pt.out,1500);
 const read=await t.call('geld_read',{period:Q4,side:'app'});
 assert.deepEqual(read.rows.map(x=>x.amount),[-1501]); // pt-only income is not an app row
});
test('invoice numbers: settings first, no gaps, never change a sent invoice',async()=>{
 const t=setup();
 await t.call('geld_settings_save',{record:{start_number:41}});
 const c0=await t.call('geld_client_save',{record:{name:'A',address:'',email:'',package:null}});
 const d0=await draft(t,c0.id);
 assert.equal((await t.call('geld_invoice_send',{id:d0})).code,'settings_missing');
 const c=await withClient(t);
 const a=await draft(t,c),b=await draft(t,c),x=await draft(t,c);
 assert.equal((await t.call('geld_invoice_send',{id:a})).number,'FMZ-2026-41');
 assert.equal((await t.call('geld_invoice_send',{id:b})).number,'FMZ-2026-42');
 assert.equal((await t.call('geld_invoice_delete',{id:x})).ok,true);
 const y=await draft(t,c);
 assert.equal((await t.call('geld_invoice_send',{id:y})).number,'FMZ-2026-43');
 assert.equal((await t.call('geld_invoice_delete',{id:a})).code,'invoice_sent');
 assert.equal((await t.call('geld_invoice_save',{draft:{id:a,client:c,lines:[{text:'x',qty:1,price:1}]}})).code,'invoice_sent');
 const settings=await t.store.load('settings');assert.equal(settings.outbox.length,3);
});
test('two sends at the same time get two consecutive numbers',async()=>{
 const t=setup();const c=await withClient(t);
 const a=await draft(t,c),b=await draft(t,c);
 const [ra,rb]=await Promise.all([t.call('geld_invoice_send',{id:a}),t.call('geld_invoice_send',{id:b})]);
 assert.deepEqual([ra.number,rb.number].sort(),['FMZ-2026-41','FMZ-2026-42']);
});
test('factuurstelsel: an invoice counts on its invoice date, paid only changes its status',async()=>{
 const t=setup();const c=await withClient(t);const a=await draft(t,c,12100);
 assert.equal((await t.call('geld_read',{period:Q4,side:'pt'})).summary.in,0); // a draft counts for nothing
 await t.call('geld_invoice_send',{id:a});
 let y=await t.store.load('y2026');
 assert.deepEqual(y.entries.filter(e=>e.source_key==='inv-'+a).map(e=>[e.date,e.amount]),[['2026-12-17',12100]]);
 assert.equal((await t.call('geld_read',{period:Q4,side:'pt'})).summary.in,12100);
 // paid next year: the income stays in Q4 2026, nothing new is booked
 assert.equal((await t.call('geld_invoice_paid',{id:a,paid_on:'2027-01-05'})).ok,true);
 assert.equal((await t.call('geld_invoice_paid',{id:a,paid_on:'2027-01-05'})).ok,true);
 assert.equal((await t.call('geld_read',{period:Q4,side:'pt'})).summary.in,12100);
 assert.equal((await t.store.years()).includes(2027),false);
 const cr=await t.call('geld_invoice_credit',{id:a});
 assert.equal(cr.number,'FMZ-2026-42');
 const read=await t.call('geld_read',{period:Q4,side:'all'});
 assert.equal(read.invoices.find(i=>i.id===a).state,'gecrediteerd');
 assert.equal(read.summary.in,0); // the credit note books -121 on its own date
 await t.call('geld_invoice_paid',{id:cr.id,paid_on:'2026-12-19'}); // refunded: status only
 assert.equal((await t.call('geld_read',{period:Q4,side:'pt'})).summary.in,0);
});
test('factuurstelsel: sending into a closed quarter is refused; paid in a closed quarter is fine',async()=>{
 const t=setup();const c=await withClient(t);const a=await draft(t,c,12100),b=await draft(t,c,6050);
 await t.call('geld_invoice_send',{id:a});
 await t.call('geld_close',{key:'2026-Q4'});
 assert.equal((await t.call('geld_invoice_send',{id:b})).code,'period_closed');
 assert.equal((await t.call('geld_invoice_paid',{id:a,paid_on:'2026-12-20'})).ok,true);
 assert.equal((await t.call('geld_invoice_unpaid',{id:a})).ok,true);
});test('crediting an UNPAID invoice cancels both; nothing to pay, nothing booked',async()=>{
 const t=setup();const c=await withClient(t);const a=await draft(t,c,12100);
 await t.call('geld_invoice_send',{id:a});
 const cr=await t.call('geld_invoice_credit',{id:a});
 const read=await t.call('geld_read',{period:Q4,side:'all'});
 assert.equal(read.invoices.find(i=>i.id===a).state,'gecrediteerd');
 assert.equal(read.invoices.find(i=>i.id===cr.id).state,'gecrediteerd');
 assert.equal((await t.call('geld_invoice_paid',{id:cr.id,paid_on:'2026-12-19'})).code,'request_invalid');
 assert.equal((await t.call('geld_invoice_paid',{id:a,paid_on:'2026-12-19'})).code,'request_invalid');
 assert.equal((await t.call('geld_read',{period:Q4,side:'pt'})).summary.in,0);
});
test('mails: Dutch dates; a credit note never asks the client to pay',async()=>{
 const t=setup();const c=await withClient(t);const a=await draft(t,c,12100),b=await draft(t,c,6050);
 await t.call('geld_invoice_send',{id:a});await t.call('geld_invoice_send',{id:b});
 await t.call('geld_invoice_paid',{id:b,paid_on:'2026-12-18'});
 await t.call('geld_invoice_credit',{id:a});await t.call('geld_invoice_credit',{id:b});
 const [cb,ca,mb,ma]=(await t.call('geld_read',{period:Q4,side:'all'})).outbox;
 assert.match(ma.body,/Graag betalen voor 31 december 2026 op/);
 for(const m of [ca,cb]){assert.match(m.subject,/^Creditfactuur FMZ-2026-4[34] van /);assert.doesNotMatch(m.body,/Graag betalen|−/);}
 assert.match(ca.body,/maakt factuur FMZ-2026-41 ongedaan\. Je hoeft niets te betalen\./);
 assert.match(cb.body,/maakt factuur FMZ-2026-42 ongedaan\. Je krijgt 60,50 euro terug op je rekening\./);
});
test('closed quarter refuses changes until reopened',async()=>{
 const t=setup();
 assert.equal((await t.call('geld_close',{key:'2026-Q4'})).ok,true);
 const rec=date=>({record:{date,dir:'out',amount:500,category:'materiaal',part:'pt',text:'Band'}});
 assert.equal((await t.call('geld_entry_save',rec('2026-11-01'))).code,'period_closed');
 assert.equal((await t.call('geld_entry_save',rec('2027-01-02'))).ok,true);
 assert.equal((await t.call('geld_read',{period:Q4,side:'all'})).closed,true);
 assert.equal((await t.call('geld_reopen',{key:'2026-Q4'})).ok,true);
 assert.equal((await t.call('geld_entry_save',rec('2026-11-01'))).ok,true);
});
test('export csv for Dutch Excel',async()=>{
 const t=setup();
 await t.call('geld_entry_save',{record:{date:'2026-12-01',dir:'in',amount:12100,category:'pt',part:'pt',text:'a;"b"'}});
 const x=await t.call('geld_export',{period:Q4,side:'all'});
 assert.equal(x.ok,true);assert.ok(x.text.startsWith('﻿Datum;'));
 assert.ok(x.text.includes('121,00'));assert.ok(x.text.includes('"a;""b"""'));
 assert.match(x.filename,/^fitmetzorge-alles-2026-q4\.csv$/);
});
test('receipt files',async()=>{
 const t=setup();
 const f=await t.call('geld_file_put',{name:'bon.jpg',mime:'image/jpeg',data:Buffer.from('x').toString('base64')});
 assert.equal(f.ok,true);assert.equal((await t.call('geld_file_get',{id:f.id})).name,'bon.jpg');
 assert.equal((await t.call('geld_file_put',{name:'a.exe',mime:'application/x-msdownload',data:'AA=='})).code,'file_invalid');
});
test('tick: recurring draft once; vat reminder in the last 7 days',async()=>{
 const t=setup();
 await withClient(t,{text:'PT-pakket 4 weken',price:6050,cycle:'4w',next:'2026-12-17'});
 await t.svc.tick();await t.svc.tick();
 let s=await t.store.load('settings');
 assert.equal(s.drafts.length,1);assert.equal(s.clients[0].package.next,'2027-01-14');
 t.setDay('2027-01-23');await t.svc.tick();
 s=await t.store.load('settings');assert.equal(s.notices.length,0);
 t.setDay('2027-01-24');await t.svc.tick();await t.svc.tick();
 s=await t.store.load('settings');assert.deepEqual(s.notices,['vat-2026-Q4']);
 assert.equal(s.outbox.filter(m=>m.subject.startsWith('Btw-aangifte')).length,1);
 const r=await t.call('geld_read',{period:{kind:'quarter',year:2027,n:1},side:'all'});
 assert.deepEqual(r.notice,{period:Q4,deadline:'2027-01-31'});
});
test('review I1: an unpaid invoice from last year stays visible in every period',async()=>{
 const t=setup('2026-12-20');const c=await withClient(t);const a=await draft(t,c,12100);await t.call('geld_invoice_send',{id:a});
 t.setDay('2027-01-05');
 const r=await t.call('geld_read',{period:{kind:'quarter',year:2027,n:1},side:'all'});
 assert.deepEqual(r.invoices.map(i=>[i.id,i.state]),[[a,'te_laat']]);
 await t.call('geld_invoice_paid',{id:a,paid_on:'2027-01-05'});
 assert.equal((await t.call('geld_read',{period:{kind:'quarter',year:2027,n:1},side:'all'})).invoices.length,0);
});
test('review I2: a wrong paid mark can be undone; the books do not change',async()=>{
 const t=setup();const c=await withClient(t);const a=await draft(t,c,12100);await t.call('geld_invoice_send',{id:a});
 await t.call('geld_invoice_paid',{id:a,paid_on:'2026-10-01'});
 assert.equal((await t.call('geld_invoice_unpaid',{id:a})).ok,true);
 const r=await t.call('geld_read',{period:Q4,side:'all'});
 assert.equal(r.summary.in,12100);assert.equal(r.invoices.find(i=>i.id===a).state,'open');assert.equal(r.rows.length,1);
 assert.equal((await t.call('geld_invoice_unpaid',{id:a})).code,'request_invalid');
 assert.equal((await t.call('geld_invoice_unpaid',{id:'nope'})).code,'not_found');
});test('review I3: income can not get a reverse-charge btw mode',async()=>{
 const t=setup();
 for(const mode of ['eu_reverse','noneu_reverse'])
  assert.equal((await t.call('geld_entry_save',{record:{date:'2026-12-01',dir:'in',amount:12100,category:'overig_in',mode,part:'pt',text:'x'}})).code,'request_invalid');
});const flaky=(store,when)=>{let armed=true;return Object.freeze({...store,async apply(key,rev,m){if(armed&&when(key,m)){armed=false;throw Error('store_unavailable');}return store.apply(key,rev,m);}});};
function setupWith(wrap,day='2026-12-17'){
 const store=S.memory();let today=day;const st=wrap(store);
 const svc=Svc.create({store:st,now:()=>Date.UTC(2026,11,17),today:()=>today,ownerActor:OWNER,nameFor:()=>null,ptClients:()=>[]});
 return {store,svc,call:(op,input={})=>svc.handle(OWNER,{operation:op,...input}),setDay:x=>{today=x;}};
}
test('minor: moving an entry to another year never loses it when the new write fails',async()=>{
 let fail=false;const t=setupWith(s=>Object.freeze({...s,async apply(k,r,m){if(fail&&k==='y2027')throw Error('store_unavailable');return s.apply(k,r,m);}}));
 const e=await t.call('geld_entry_save',{record:{date:'2026-12-31',dir:'out',amount:500,category:'materiaal',part:'pt',text:'Band'}});
 fail=true;
 assert.equal((await t.call('geld_entry_save',{record:{id:e.id,date:'2027-01-01',dir:'out',amount:500,category:'materiaal',part:'pt',text:'Band'}})).code,'store_unavailable');
 assert.equal((await t.store.load('y2026')).entries.length,1);
});
test('minor: a send retried across new year keeps its number and books once',async()=>{
 const t=setupWith(s=>flaky(s,(k,m)=>k==='settings'&&m.some(x=>x.op==='outbox_put')),'2026-12-31');
 const c=await withClient(t);const a=await draft(t,c,12100);
 assert.equal((await t.call('geld_invoice_send',{id:a})).code,'store_unavailable');
 t.setDay('2027-01-01');
 const r=await t.call('geld_invoice_send',{id:a});
 assert.equal(r.number,'FMZ-2026-41');
 assert.equal((await t.store.years()).includes(2027),false);
 const s=await t.store.load('settings');assert.equal(s.drafts.length,0);assert.equal(s.outbox.length,1);
});
test('minor: sending the same draft twice gives one mail; crediting twice gives one credit note',async()=>{
 const t=setup();const c=await withClient(t);const a=await draft(t,c,12100);
 const [x,y]=await Promise.all([t.call('geld_invoice_send',{id:a}),t.call('geld_invoice_send',{id:a})]);
 assert.ok(x.ok||y.ok);
 assert.equal((await t.store.load('settings')).outbox.length,1);
 const [p,q]=await Promise.all([t.call('geld_invoice_credit',{id:a}),t.call('geld_invoice_credit',{id:a})]);
 assert.ok(p.ok||q.ok);
 const y26=await t.store.load('y2026');
 assert.equal(y26.invoices.filter(i=>i.credit_of===a).length,1);
 assert.equal((await t.call('geld_read',{period:Q4,side:'all'})).summary.in,0);
});
test('minor: an invoice totalling 0 (or less) is refused when saved',async()=>{
 const t=setup();const c=await withClient(t);
 const r=await t.call('geld_invoice_save',{draft:{client:c,lines:[{text:'Les',qty:1,price:5000},{text:'Korting',qty:1,price:-5000}]}});
 assert.equal(r.code,'request_invalid');
});