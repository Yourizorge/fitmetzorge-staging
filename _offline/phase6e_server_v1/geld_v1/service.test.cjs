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
});const ING=rows=>'"Datum";"Naam / Omschrijving";"Rekening";"Tegenrekening";"Code";"Af Bij";"Bedrag (EUR)";"Mutatiesoort";"Mededelingen"\n'+
 rows.map(([d,n,ab,a,m])=>`"${d}";"${n}";"NL00TEST0000000001";"";"OV";"${ab}";"${a}";"Overschrijving";"${m}"`).join('\n');
test('9D bank: import once, propose, link to an invoice, undo; private; new entry with remembered rule',async()=>{
 const t=setup();const c=await withClient(t);const d=await draft(t,c,6050);
 const sent=await t.call('geld_invoice_send',{id:d});assert.equal(sent.ok,true);
 const file=ING([['20261218','Test Klant','Bij','60,50',`Factuur ${sent.number}`],['20261218','KPN B.V.','Af','30,01','Abonnement'],['20261218','Thuis','Af','20,00','Boodschappen']]);
 const imp=await t.call('geld_bank_import',{text:file});
 assert.deepEqual([imp.ok,imp.format,imp.added,imp.skipped],[true,'ING',3,0]);
 assert.deepEqual([(await t.call('geld_bank_import',{text:file})).added,(await t.call('geld_bank_import',{text:file})).skipped],[0,3],'same file twice adds nothing');
 assert.equal((await t.call('geld_bank_import',{text:'x,y\n1,2'})).code,'bank_format');
 let r=await t.call('geld_read',{period:Q4,side:'all'});
 assert.equal(r.bank.open,3);assert.ok(r.todo.some(x=>x.kind==='bank'&&x.count===3));
 const pay=r.bank.rows.find(x=>x.amount===6050),kpn=r.bank.rows.find(x=>x.name==='KPN B.V.'),home=r.bank.rows.find(x=>x.name==='Thuis');
 assert.deepEqual(pay.suggest[0],{kind:'invoice',id:d,strong:true,label:`Factuur ${sent.number} betaald`});
 assert.equal(kpn.suggest[0].kind,'new');assert.equal(kpn.suggest[0].category,'telefoon');
 assert.equal((await t.call('geld_bank_link',{id:pay.id,action:'invoice',target:d})).ok,true);
 r=await t.call('geld_read',{period:Q4,side:'all'});
 assert.equal(r.invoices.find(i=>i.id===d).status,'paid');assert.equal(r.invoices.find(i=>i.id===d).paid_on,'2026-12-18');
 assert.equal((await t.call('geld_bank_link',{id:pay.id,action:'private'})).code,'request_invalid','a line is linked once');
 assert.equal((await t.call('geld_bank_undo',{id:pay.id})).ok,true);
 r=await t.call('geld_read',{period:Q4,side:'all'});
 assert.equal(r.invoices.find(i=>i.id===d).status,'sent','undo makes the invoice unpaid again');
 assert.equal(r.bank.rows.find(x=>x.id===pay.id).status,'open');
 assert.equal((await t.call('geld_bank_link',{id:home.id,action:'private'})).ok,true);
 assert.equal((await t.call('geld_bank_link',{id:kpn.id,action:'new',category:'telefoon',part:'shared',remember:true})).ok,true);
 r=await t.call('geld_read',{period:Q4,side:'all'});
 const made=r.rows.find(x=>x.text==='KPN B.V. – Abonnement');
 assert.ok(made,'a new entry from the bank line');assert.equal(made.amount,-3001);assert.equal(r.bank.open,1);
 assert.equal((await t.call('geld_bank_link',{id:kpn.id,action:'new',category:'pt',part:'pt'})).code,'request_invalid');
 // The rule is used next time for the same name.
 await t.call('geld_bank_import',{text:ING([['20261219','KPN B.V.','Af','12,00','Extra']])});
 r=await t.call('geld_read',{period:Q4,side:'all'});
 assert.deepEqual(r.bank.rows.find(x=>x.amount===-1200).suggest.at(-1),{kind:'new',category:'telefoon',part:'shared',strong:true,label:'Telefoon en internet'});
 // Undo of a new entry removes that entry; a credited invoice can no longer be linked.
 assert.equal((await t.call('geld_bank_undo',{id:kpn.id})).ok,true);
 assert.equal((await t.call('geld_read',{period:Q4,side:'all'})).rows.some(x=>x.text==='KPN B.V. – Abonnement'),false);
 assert.equal((await t.call('geld_invoice_credit',{id:d})).ok,true);
 assert.equal((await t.call('geld_bank_link',{id:pay.id,action:'invoice',target:d})).code,'request_invalid');
});
test('9D bank: closed quarter refuses a new entry; an entry is linked by one bank line only',async()=>{
 const t=setup();
 const e=await t.call('geld_entry_save',{record:{date:'2026-12-01',dir:'out',amount:3001,category:'telefoon',part:'shared',text:'Telefoon'}});
 await t.call('geld_bank_import',{text:ING([['20261203','KPN','Af','30,01','A'],['20261204','KPN','Af','30,01','B']])});
 const rows=(await t.call('geld_read',{period:Q4,side:'all'})).bank.rows;
 assert.equal(rows[0].suggest[0].kind,'entry');
 assert.equal((await t.call('geld_bank_link',{id:rows[0].id,action:'entry',target:e.id})).ok,true);
 assert.equal((await t.call('geld_bank_link',{id:rows[1].id,action:'entry',target:e.id})).code,'request_invalid');
 assert.equal((await t.call('geld_read',{period:Q4,side:'all'})).bank.rows.find(x=>x.id===rows[1].id).suggest[0].kind,'new');
 await t.call('geld_close',{key:'2026-Q4'});
 assert.equal((await t.call('geld_bank_link',{id:rows[1].id,action:'new',category:'telefoon',part:'shared'})).code,'period_closed');
});
test('9D todo: late invoices, drafts and receipts without a photo',async()=>{
 const t=setup();const c=await withClient(t);const d=await draft(t,c);await t.call('geld_invoice_send',{id:d});
 await draft(t,c);
 await t.call('geld_entry_save',{record:{date:'2026-12-02',dir:'out',amount:3001,category:'telefoon',part:'shared',text:'Telefoon'}});
 t.setDay('2027-01-20');
 const todo=(await t.call('geld_read',{period:Q4,side:'all'})).todo;
 assert.deepEqual(todo.map(x=>[x.kind,x.count??x.deadline]),[['late',1],['vat','2027-01-31'],['receipt',1],['drafts',1]]);
});
test('9D bezittingen en jaar: opslaan, rekenen, wat je hebt en nog moet, download',async()=>{
 const t=setup();const c=await withClient(t);const d=await draft(t,c,12100);await t.call('geld_invoice_send',{id:d});
 const a=await t.call('geld_asset_save',{record:{name:'Loopband',date:'2026-03-15',price:250000,years:5,rest:0,part:'pt'}});
 assert.equal(a.ok,true);
 assert.equal((await t.call('geld_asset_save',{record:{name:'Mat',date:'2026-03-15',price:2000,years:5,rest:0,part:'pt'}})).code,'request_invalid','onder € 450 is gewoon een kostenpost');
 const y=await t.call('geld_year',{year:2026,side:'all'});
 assert.equal(y.ok,true);assert.equal(y.report.omzet,10000);assert.equal(y.report.afschrijving,41667);
 assert.deepEqual(y.assets.map(x=>[x.name,x.depreciation,x.value]),[['Loopband',41667,208333]]);
 assert.deepEqual(y.balance,{receivable:12100,assets:208333,vat:2100});
 const ex=await t.call('geld_year_export',{year:2026,side:'all'});
 assert.equal(ex.filename,'fitmetzorge-alles-jaar-2026.csv');assert.match(ex.text,/Winst/);assert.match(ex.text,/Afschrijving Loopband/);
 assert.equal((await t.call('geld_asset_delete',{id:a.id})).ok,true);
 assert.equal((await t.call('geld_year',{year:2026,side:'all'})).report.afschrijving,0);
 const r=await t.call('geld_read',{period:Q4,side:'all'});
 assert.equal(r.months.length,6);assert.equal(r.months.at(-1).ym,'2026-12');assert.equal(r.months.at(-1).in,12100);
});
test('9D speed: geld_read loads each document at most once',async()=>{
 const base=S.memory(),count=new Map();
 const store={...base,load:async k=>{count.set(k,(count.get(k)||0)+1);return base.load(k);},years:async()=>{count.set('years()',(count.get('years()')||0)+1);return base.years();}};
 const svc=Svc.create({store,now:()=>Date.UTC(2026,11,17),today:()=>'2026-12-17',ownerActor:OWNER,ptClients:()=>[]});
 await svc.handle(OWNER,{operation:'geld_entry_save',record:{date:'2025-12-01',dir:'out',amount:3001,category:'telefoon',part:'shared',text:'T'}});
 await svc.handle(OWNER,{operation:'geld_entry_save',record:{date:'2026-12-01',dir:'out',amount:3001,category:'telefoon',part:'shared',text:'T'}});
 count.clear();
 assert.equal((await svc.handle(OWNER,{operation:'geld_read',period:Q4,side:'all'})).ok,true);
 for(const [k,n] of count)assert.ok(n<=1,`${k} loaded ${n} times`);
});
test('review: a bank payment of an invoice already marked paid links without changing it; undo keeps it paid',async()=>{
 const t=setup();const c=await withClient(t);const d=await draft(t,c,6050);const sent=await t.call('geld_invoice_send',{id:d});
 assert.equal((await t.call('geld_invoice_paid',{id:d,paid_on:'2026-12-01'})).ok,true);
 await t.call('geld_bank_import',{text:ING([['20261230','Test Klant','Bij','60,50','Betaling']])});
 let r=await t.call('geld_read',{period:Q4,side:'all'});const line=r.bank.rows[0];
 assert.deepEqual(line.suggest[0],{kind:'invoice',id:d,strong:true,label:`Factuur ${sent.number} was al betaald`});
 assert.equal((await t.call('geld_bank_link',{id:line.id,action:'invoice',target:d})).ok,true);
 r=await t.call('geld_read',{period:Q4,side:'all'});
 assert.equal(r.summary.in,6050,'no second revenue line');assert.equal(r.invoices.find(i=>i.id===d).paid_on,'2026-12-01');
 assert.equal((await t.call('geld_bank_undo',{id:line.id})).ok,true);
 assert.equal((await t.call('geld_read',{period:Q4,side:'all'})).invoices.find(i=>i.id===d).status,'paid');
});
test('review: open bank lines of another quarter show in Bank; share and investering from a bank line',async()=>{
 const t=setup();
 await t.call('geld_bank_import',{text:ING([['20260715','Oude regel','Af','10,00','Juli'],['20261210','Telefoonwinkel','Af','40,00','Telefoon'],['20261211','Coolblue','Af','968,00','Laptop'],['20261212','Bol','Af','100,00','Kabel']])});
 let r=await t.call('geld_read',{period:Q4,side:'all'});
 assert.ok(r.bank.rows.some(x=>x.date==='2026-07-15'&&x.status==='open'),'open lines of any period are listed');
 const tel=r.bank.rows.find(x=>x.name==='Telefoonwinkel');
 assert.equal((await t.call('geld_bank_link',{id:tel.id,action:'new',category:'telefoon',part:'shared',share_app:30})).ok,true);
 assert.equal((await t.store.load('y2026')).entries.find(e=>e.amount===4000).share_app,30);
 assert.equal((await t.call('geld_bank_link',{id:tel.id,action:'new',category:'telefoon',part:'shared',share_app:130})).code,'request_invalid');
 // A large purchase: entry for the btw, an asset to write off, not counted twice as a cost.
 const lap=r.bank.rows.find(x=>x.name==='Coolblue'),kabel=r.bank.rows.find(x=>x.name==='Bol');
 assert.equal((await t.call('geld_bank_link',{id:kabel.id,action:'new',category:'investering',part:'pt'})).code,'asset_small');
 assert.equal((await t.call('geld_bank_link',{id:lap.id,action:'new',category:'investering',part:'pt'})).ok,true);
 const s=await t.store.load('settings');assert.equal(s.assets.length,1);
 assert.deepEqual([s.assets[0].name,s.assets[0].price,s.assets[0].date,s.assets[0].years],['Coolblue – Laptop',80000,'2026-12-11',5]);
 const y=await t.call('geld_year',{year:2026,side:'all'});
 assert.equal(y.report.kosten,3306,'only the phone (40,00 incl. 21%) is a cost; the laptop is written off');assert.equal(y.report.afschrijving,1333);
 assert.equal((await t.call('geld_bank_undo',{id:lap.id})).ok,true);
 assert.equal((await t.store.load('settings')).assets.length,0,'undo removes the asset too');
});
test('review: year balance is the state on 31 December (paid later still to receive; VAT of Q4 owed)',async()=>{
 const t=setup();const c=await withClient(t);const d=await draft(t,c,12100);await t.call('geld_invoice_send',{id:d});
 await t.call('geld_close',{key:'2026-Q4'});
 t.setDay('2027-02-10');await t.call('geld_invoice_paid',{id:d,paid_on:'2027-02-05'});
 const y=await t.call('geld_year',{year:2026,side:'all'});
 assert.equal(y.balance.receivable,12100);assert.equal(y.balance.vat,2100,'Q4 is filed but still owed on 31 December');
});

test('editing a concept keeps its id and replaces its lines',async()=>{
 const t=setup();const c=await withClient(t);
 const id=await draft(t,c,38000);
 const r=await t.call('geld_invoice_save',{draft:{id,client:c,lines:[{text:'Personal training',qty:7,price:4750},{text:'Korting',qty:1,price:-1000}]}});
 assert.equal(r.ok,true);assert.equal(r.id,id);
 const read=await t.call('geld_read',{period:Q4,side:'all'});
 assert.equal(read.drafts.length,1);
 assert.deepEqual(read.drafts[0].lines.map(l=>[l.qty,l.price]),[[7,4750],[1,-1000]]);
});
