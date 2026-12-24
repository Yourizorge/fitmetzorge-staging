'use strict';
// geld_v1 operations for the owner (Youri) only. The server computes every number;
// the browser only shows them. Errors come back as {ok:false, code}.
const crypto=require('node:crypto');
const Y=require('./year.cjs'),B=require('./bank.cjs'),T=require('./tax.cjs'),I=require('./invoices.cjs'),S=require('./store.cjs'),CSV=require('./csv.cjs');
const KNOWN=new Set(['owner_only','request_invalid','not_found','period_closed','invoice_sent','store_conflict','store_unavailable','file_invalid','settings_missing','store_capacity','bank_format','bank_too_big','asset_small']);
const OPS=['geld_read','geld_entry_save','geld_entry_delete','geld_trip_save','geld_trip_delete','geld_client_save','geld_invoice_save','geld_invoice_delete',
 'geld_invoice_send','geld_invoice_paid','geld_invoice_unpaid','geld_invoice_credit','geld_settings_save','geld_close','geld_reopen','geld_file_put','geld_file_get','geld_export',
 'geld_bank_import','geld_bank_link','geld_bank_undo','geld_asset_save','geld_asset_delete','geld_year','geld_year_export'];
const fail=code=>{throw Error(code);};
const rid=p=>p+crypto.randomBytes(9).toString('hex');
const yearKey=d=>'y'+d.slice(0,4);
const MONTHS=['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
const longDate=d=>`${Number(d.slice(8,10))} ${MONTHS[Number(d.slice(5,7))-1]} ${d.slice(0,4)}`;
const qKey=d=>{const p=T.periodOf(d,'quarter');return p.year+'-Q'+p.n;};
const SIDE_FILE={app:'app',pt:'pt',all:'alles'};
function periodOk(p){
 return p&&typeof p==='object'&&['month','quarter','year'].includes(p.kind)&&Number.isInteger(p.year)&&p.year>=2000&&p.year<=2099
  &&(p.kind==='year'?p.n===undefined:Number.isInteger(p.n)&&p.n>=1&&p.n<=(p.kind==='quarter'?4:12));
}
function shiftPeriod(p,d){
 if(p.kind==='year')return {kind:'year',year:p.year+d};
 const per=p.kind==='quarter'?4:12;let n=p.n+d,y=p.year;while(n<1){n+=per;y--;}while(n>per){n-=per;y++;}
 return {kind:p.kind,year:y,n};
}
const label=p=>p.kind==='year'?String(p.year):p.kind==='quarter'?`${p.year}-q${p.n}`:`${p.year}-${String(p.n).padStart(2,'0')}`;
const noticeKey=p=>'vat-'+label(p).toUpperCase(); // 'vat-2026-Q4'

function create({store,now=()=>Date.now(),today,ownerActor,nameFor=()=>null,ptClients=()=>[],aiEstimate=async()=>null}){
 // Load, compute mutations, apply; retry on a concurrent write.
 async function change(key,fn){
  for(let i=0;i<4;i++){
   const doc=await store.load(key);const muts=await fn(doc);if(!muts||!muts.length)return doc;
   try{await store.apply(key,doc.revision,muts);return doc;}catch(e){if(e.message!=='store_conflict'||i===3)throw e;}
  }
 }
 const settings=()=>store.load('settings');
 async function assertOpen(...dates){const s=await settings();for(const d of dates)if(d&&s.closed.includes(qKey(d)))fail('period_closed');}
 async function findIn(list,id){
  for(const y of await store.years()){const doc=await store.load('y'+y);const x=doc[list].find(r=>r.id===id);if(x)return {doc,key:'y'+y,item:x};}
  return null;
 }
 const date=x=>{if(!S.date(x))fail('request_invalid');return x;};

 async function saveEntry(b){
  const r=b.record;if(!r||typeof r!=='object')fail('request_invalid');
  const cat=T.CATEGORIES[r.category];if(!cat)fail('request_invalid');
  const s=await settings();
  const part=r.part,share=part==='app'?100:part==='pt'?0:Number.isInteger(r.share_app)?r.share_app:s.settings.share_app;
  const record={id:typeof r.id==='string'?r.id:rid('e'),date:date(r.date),dir:cat.dir,amount:r.amount,mode:r.mode||cat.mode,category:r.category,
   part,share_app:share,text:typeof r.text==='string'?r.text.trim():'',file:r.file||null,source:null,source_key:null,at:now()};
  const old=typeof r.id==='string'?await findIn('entries',r.id):null;
  if(old&&old.item.source!==null)fail('request_invalid');
  await assertOpen(record.date,old?.item.date);
  S.check(yearKey(record.date),{op:'entry_put',record}); // validate before touching anything
  await change(yearKey(record.date),()=>[{op:'entry_put',record}]); // write the new copy first:
  if(old&&old.key!==yearKey(record.date))await change(old.key,doc=>doc.entries.some(x=>x.id===record.id)?[{op:'entry_delete',id:record.id}]:[]); // a failure never loses it
  return {ok:true,id:record.id};
 }
 async function deleteFrom(list,op,b){
  const f=await findIn(list,b.id);if(!f)fail('not_found');
  if(list==='entries'&&f.item.source!==null)fail('request_invalid');
  await assertOpen(f.item.date);
  await change(f.key,()=>[{op,id:b.id}]);return {ok:true};
 }
 async function saveTrip(b){
  const r=b.record;if(!r||typeof r!=='object')fail('request_invalid');
  const s=await settings();const part=r.part;
  const record={id:typeof r.id==='string'?r.id:rid('t'),date:date(r.date),from:String(r.from||'').trim(),to:String(r.to||'').trim(),km:r.km,part,
   share_app:part==='app'?100:part==='pt'?0:Number.isInteger(r.share_app)?r.share_app:s.settings.share_app,at:now()};
  const old=typeof r.id==='string'?await findIn('trips',r.id):null;
  await assertOpen(record.date,old?.item.date);
  S.check(yearKey(record.date),{op:'trip_put',record});
  await change(yearKey(record.date),()=>[{op:'trip_put',record}]);
  if(old&&old.key!==yearKey(record.date))await change(old.key,doc=>doc.trips.some(x=>x.id===record.id)?[{op:'trip_delete',id:record.id}]:[]);
  return {ok:true,id:record.id};
 }
 function snapshot(c){return {name:c.name,address:c.address,email:c.email};}
 async function saveDraft(b){
  const d=b.draft;if(!d||typeof d!=='object')fail('request_invalid');
  if(typeof d.id==='string'&&await findIn('invoices',d.id))fail('invoice_sent');
  const s=await settings();const c=s.clients.find(x=>x.id===d.client);if(!c)fail('not_found');
  const t=today();
  const record={id:typeof d.id==='string'?d.id:rid('i'),number:null,client:c.id,client_snapshot:snapshot(c),date:t,due:I.addDays(t,s.settings.payment_days),
   lines:Array.isArray(d.lines)?d.lines.map(l=>({text:String(l?.text||'').trim(),qty:l?.qty,price:l?.price})):[],
   vat_rate:[21,9,0].includes(d.vat_rate)?d.vat_rate:s.settings.pt_vat_rate,status:'draft',paid_on:null,credit_of:d.credit_of||null,credited_by:null,sent_at:null};
  if(!record.credit_of&&!(I.totals(record.lines.filter(l=>Number.isSafeInteger(l.qty)&&Number.isSafeInteger(l.price)),0).gross>0))fail('request_invalid'); // nothing to pay
  await change('settings',()=>[{op:'draft_put',record}]);
  return {ok:true,id:record.id};
 }
 async function send(id){
  const s=await settings(),st=s.settings;
  if(!st.company||!st.iban||!st.kvk)fail('settings_missing');
  const d=s.drafts.find(x=>x.id===id);
  if(!d){if(await findIn('invoices',id))fail('invoice_sent');fail('not_found');}
  // Already issued (a retry after a crash, possibly in a new year): keep its number, date and year.
  const issued=await findIn('invoices',id);
  let t=today(),key=yearKey(t),number=null;
  if(issued){t=issued.item.date;key=issued.key;number=issued.item.number;}
  else{
   await assertOpen(t); // factuurstelsel: the invoice is booked in today's quarter
   const year=Number(t.slice(0,4));
   await change(key,doc=>{
    const have=doc.invoices.find(x=>x.id===id);if(have){number=have.number;return [];} // a concurrent send won
    number=I.nextNumber(st.prefix,year,st.start_number,doc.invoices.map(x=>x.number));
    return [{op:'invoice_issue',record:{...d,number,date:t,due:I.addDays(t,st.payment_days),status:'sent',sent_at:t}}];
   });
  }
  const total=I.totals(d.lines,d.vat_rate).gross;
  // Factuurstelsel (Youri, 17-12-2026): omzet and btw count on the invoice date, not when the money
  // arrives. A credit note books the same amount negative on its own date. Booked once by key.
  const entry={id:rid('e'),date:t,dir:'in',amount:total,mode:d.vat_rate===21?'nl21':d.vat_rate===9?'nl9':'none',category:'pt',part:'pt',share_app:0,
   text:`${d.credit_of?'Creditfactuur':'Factuur'} ${number} (${d.client_snapshot.name})`.slice(0,120),file:null,source:'invoice',source_key:'inv-'+id,at:now()};
  try{await change(key,doc=>doc.entries.some(e=>e.source_key===entry.source_key)?[]:[{op:'entry_put',record:entry}]);}catch(e){if(e.message!=='duplicate')throw e;}
  // A credit note never asks the client to pay: it cancels the original, and says whether money comes back.
  const orig=d.credit_of?(await findIn('invoices',d.credit_of))?.item:null;
  const text=orig?`In de bijlage staat creditfactuur ${number}. Deze maakt factuur ${orig.number} ongedaan. `+
    (orig.status==='paid'?`Je krijgt ${CSV.money(-total)} euro terug op je rekening.`:'Je hoeft niets te betalen.')
   :`In de bijlage staat factuur ${number} van ${CSV.money(total)} euro. Graag betalen voor ${longDate(I.addDays(t,st.payment_days))} op ${st.iban} t.n.v. ${st.company}, onder vermelding van ${number}.`;
  // The mail goes out together with removing the draft, so it is written exactly once.
  await change('settings',doc=>!doc.drafts.some(x=>x.id===id)?[]:[{op:'draft_delete',id},
   {op:'outbox_put',record:{id:rid('m'),to:d.client_snapshot.email||d.client_snapshot.name,subject:`${orig?'Creditfactuur':'Factuur'} ${number} van ${st.company}`.slice(0,200),
    body:`Hoi ${d.client_snapshot.name},\n\n${text}\n\nGroet,\n${st.company}`,at:now()}}]);
  return {ok:true,id,number};
 }
 async function paid(b){
  const f=await findIn('invoices',b.id);if(!f)fail('not_found');
  const inv=f.item,on=date(b.paid_on);
  if(inv.status==='paid')return {ok:true};
  if(inv.credited_by)fail('request_invalid'); // cancelled before it was paid
  // Factuurstelsel: the money was booked when the invoice was sent; this only records that it arrived.
  await change(f.key,doc=>doc.invoices.find(x=>x.id===inv.id).status==='sent'?[{op:'invoice_paid',id:inv.id,paid_on:on}]:[]);
  return {ok:true};
 }
 async function credit(b){
  const f=await findIn('invoices',b.id);if(!f)fail('not_found');
  if(f.item.credited_by||f.item.credit_of)fail('request_invalid');
  // One credit note per invoice: reuse one that already exists (retry, double click, two tabs).
  let c=null;
  for(const y of await store.years()){const x=(await store.load('y'+y)).invoices.find(i=>i.credit_of===f.item.id);if(x){c=x;break;}}
  if(!c){const fresh=I.creditOf(f.item,rid('i'),today());
   await change('settings',doc=>{const have=doc.drafts.find(x=>x.credit_of===f.item.id);c=have||fresh;return have?[]:[{op:'draft_put',record:{...fresh,due:fresh.date}}];});}
  const sent=await send(c.id);
  await change(f.key,doc=>doc.invoices.find(x=>x.id===f.item.id).credited_by?[]:[{op:'invoice_credited',id:f.item.id,by:c.id}]);
  // Never paid: the credit note only cancels it, so it is settled at once (no refund to make).
  if(f.item.status!=='paid'){const g=await findIn('invoices',c.id);
   await change(g.key,doc=>doc.invoices.find(x=>x.id===c.id).credited_by?[]:[{op:'invoice_credited',id:c.id,by:f.item.id}]);}
  return {ok:true,id:c.id,number:sent.number};
 }
 async function saveClient(b){
  const r=b.record;if(!r||typeof r!=='object')fail('request_invalid');
  const actor=typeof r.actor==='string'&&r.actor?r.actor:null;
  const email=String(r.email||(actor&&nameFor(actor))||'').trim(),name=String(r.name||email||'').trim();
  let pkg=null;
  if(r.package){const p=r.package;date(p.next);pkg={text:String(p.text||'').trim(),price:p.price,cycle:p.cycle,anchor:Number(p.next.slice(8,10)),next:p.next};}
  // With an id this edits an existing client: the member link stays, and open drafts take the new name, address and e-mail
  // (a sent invoice keeps what was sent).
  const editing=typeof r.id==='string';let record=null;
  await change('settings',doc=>{
   const old=editing?doc.clients.find(c=>c.id===r.id):null;if(editing&&!old)fail('not_found');
   // Same date and rhythm: keep the original invoice day (a month anchor of 31 shows as 28 in February).
   const op=old&&old.package,keep=pkg&&op&&op.next===pkg.next&&op.cycle===pkg.cycle;
   record={id:editing?r.id:rid('c'),actor:actor||(old?old.actor:null),name,address:String(r.address||'').trim(),email,package:keep?{...pkg,anchor:op.anchor}:pkg};
   const muts=[{op:'client_put',record}];
   if(editing)for(const d of doc.drafts)if(d.client===record.id)muts.push({op:'draft_put',record:{...d,client_snapshot:snapshot(record)}});
   return muts;});
  return {ok:true,id:record.id};
 }
 async function rowsFor(period,side,st=store){
  const doc=await st.load('y'+period.year);
  const out=[];
  for(const e of doc.entries){if(!T.inPeriod(e.date,period))continue;
   const p=T.parts(e),x=side==='all'?{gross:p.app.gross+p.pt.gross,vat:p.app.vat+p.pt.vat}:p[side];
   if(x.gross===0)continue;const v=T.vatOf(e.amount,e.mode);
   const sign=e.dir==='in'?1:-1;
   out.push({kind:'entry',id:e.id,date:e.date,text:e.text,category:e.category,part:e.part,share_app:e.share_app,mode:e.mode,file:e.file,source:e.source,dir:e.dir,full:e.amount,
    amount:sign*x.gross,gross:sign*x.gross,vat:v.reverse?0:sign*x.vat});
  }
  return {doc,rows:out.sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0)};
 }
 // Invoices sent in this period, plus every invoice still waiting for money (any year),
 // so an unpaid December invoice is not forgotten in January.
 async function invoicesFor(doc,period,st=store){
  const out=doc.invoices.filter(i=>T.inPeriod(i.date,period)).reverse(),seen=new Set(out.map(i=>i.id)); // newest first
  for(const y of (await st.years()).sort((a,b)=>b-a)){const d=y===period.year?doc:await st.load('y'+y);
   for(const i of [...d.invoices].reverse())if(i.status==='sent'&&!i.credited_by&&!seen.has(i.id)){seen.add(i.id);out.push(i);}}
  return out;
 }
 async function unpaid(b){
  const f=await findIn('invoices',b.id);if(!f)fail('not_found');
  if(f.item.status!=='paid'||f.item.credited_by)fail('request_invalid');
  await change(f.key,doc=>doc.invoices.find(x=>x.id===f.item.id).status==='paid'?[{op:'invoice_unpaid',id:f.item.id}]:[]);
  return {ok:true};
 }
 async function read(b){
  const period=b.period,side=b.side;
  if(!periodOk(period)||!['app','pt','all'].includes(side))fail('request_invalid');
  // One read loads each document once (each load is a round trip to the database).
  const memo=new Map();let yrs=null;
  const st={load:k=>{if(!memo.has(k))memo.set(k,store.load(k));return memo.get(k);},years:()=>yrs||(yrs=store.years())};
  const s=await settings(),{doc,rows}=await rowsFor(period,side,st);
  const t=today(),trips=doc.trips.filter(x=>T.inPeriod(x.date,period)).map(x=>{const p=T.parts({amount:x.km,mode:'none',part:x.part,share_app:x.share_app});
   return {...x,km_side:side==='all'?x.km:p[side].gross};}).filter(x=>x.km_side>0);
  const km=trips.reduce((a,x)=>a+x.km_side,0);
  const due=shiftPeriod(T.periodOf(t,s.settings.vat_period),-1),deadline=T.deadline(due);
  const invs=(await invoicesFor(doc,period,st)).map(i=>({...i,state:I.status(i,t),total:I.totals(i.lines,i.vat_rate)}));
  const allInv=[];for(const y of await st.years())for(const i of (await st.load('y'+y)).invoices)allInv.push({...i,total:I.totals(i.lines,i.vat_rate)});
  const bank=await bankView(doc,period,s,allInv,st);
  // Te doen: what needs the owner now, most urgent first.
  const todo=[];
  if(bank.open)todo.push({kind:'bank',count:bank.open});
  const late=invs.filter(i=>i.state==='te_laat').length;if(late)todo.push({kind:'late',count:late});
  if(t<=deadline&&!s.closed.includes(due.year+'-Q'+(due.n||4))&&s.settings.vat_period==='quarter')todo.push({kind:'vat',period:due,deadline});
  const noFile=doc.entries.filter(e=>e.dir==='out'&&e.source===null&&!e.file&&T.inPeriod(e.date,period)).length;if(noFile)todo.push({kind:'receipt',count:noFile});
  if(s.drafts.length)todo.push({kind:'drafts',count:s.drafts.length});
  const months=Y.months(doc.entries.concat(period.year>2000?(await st.load('y'+(period.year-1))).entries:[]),side,T.periodRange(period).to.slice(0,7),6);
  return {ok:true,period,side,bank,todo,months,summary:T.summary(doc.entries,side,period),
   vat:period.kind==='quarter'?{...T.vatReturn(doc.entries,period),deadline:T.deadline(period)}:null,
   trips:{km,amount:km*s.settings.km_rate,list:trips.sort((a,b)=>a.date<b.date?1:-1)},rows,
   invoices:invs,
   drafts:s.drafts.map(d=>({...d,state:'concept',total:I.totals(d.lines,d.vat_rate)})),clients:s.clients,settings:s.settings,
   ptMembers:await ptClients(),closed:period.kind!=='year'&&s.closed.includes(qKey(T.periodRange(period).from))&&s.closed.includes(qKey(T.periodRange(period).to)),
   closedKeys:s.closed,notice:s.notices.includes(noticeKey(due))&&t<=deadline?{period:due,deadline}:null,
   aiEstimate:await aiEstimate(period),outbox:s.outbox.slice(-20).reverse(),categories:T.CATEGORIES,today:t};
 }
 // App money from billing_v1 (payments, refunds, Stripe fees): booked once by key.
 // A failed write waits in a queue that is also kept in the settings document (so a
 // restart does not lose it) and is retried on the next tick().
 const queue=new Map();
 const ev=e=>({key:e.key,date:e.date,kind:e.kind,amount:e.amount,actor:typeof e.actor==='string'?e.actor:null,plan:typeof e.plan==='string'?e.plan:null});
 async function book(e){
  const pay=e.kind!=='fee',who=nameFor(e.actor)||'lid',plan=e.plan==='ai'?'Youri AI':e.plan==='ai_pack'?'AI-pakket':e.plan==='pro'?'Pro':'abonnement';
  const record={id:rid('e'),date:e.date,dir:pay?'in':'out',amount:e.amount,mode:pay?'nl21':'none',category:pay?'app_abonnement':'stripe',part:'app',share_app:100,
   text:(e.kind==='payment'?`${plan} – ${who}`:e.kind==='refund'?`Terugbetaling ${plan} – ${who}`:`Stripe-kosten ${plan} – ${who}`).slice(0,120),
   file:null,source:'app',source_key:e.key,at:now()};
  try{await change(yearKey(e.date),doc=>doc.entries.some(x=>x.source_key===e.key)?[]:[{op:'entry_put',record}]);}
  catch(err){if(err.message!=='duplicate')throw err;}
 }
 async function recordApp(e){
  if(!e||typeof e.key!=='string'||!S.date(e.date)||!Number.isSafeInteger(e.amount)||e.amount===0)return;
  try{await book(e);queue.delete(e.key);}
  catch{queue.set(e.key,e);try{await change('settings',doc=>doc.pending.some(x=>x.key===e.key)?[]:[{op:'pending_put',record:ev(e)}]);}catch{}}
 }
 async function tick(){
  let kept=[];try{kept=(await settings()).pending;}catch{}
  for(const e of [...kept,...queue.values()]){
   try{await book(e);queue.delete(e.key);if(kept.some(x=>x.key===e.key))await change('settings',doc=>doc.pending.some(x=>x.key===e.key)?[{op:'pending_delete',key:e.key}]:[]);}
   catch{queue.set(e.key,e);}}
  const t=today();
  // (a) recurring PT packages -> one draft per due date
  await change('settings',doc=>{
   const muts=[];
   for(const c of doc.clients){if(!c.package)continue;let next=c.package.next,n=0;
    while(next<=t&&n<12){n++;
     muts.push({op:'draft_put',record:{id:'r-'+c.id.slice(-20)+'-'+next.replace(/-/g,''),number:null,client:c.id,client_snapshot:snapshot(c),date:t,
      due:I.addDays(t,doc.settings.payment_days),lines:[{text:c.package.text,qty:1,price:c.package.price}],vat_rate:doc.settings.pt_vat_rate,
      status:'draft',paid_on:null,credit_of:null,credited_by:null,sent_at:null}});
     next=I.nextDate(next,c.package.cycle,c.package.anchor);}
    if(n)muts.push({op:'client_put',record:{...c,package:{...c.package,next}}});}
   return muts;
  });
  // (b) btw reminder from 7 days before the deadline
  await change('settings',doc=>{
   const due=shiftPeriod(T.periodOf(t,doc.settings.vat_period),-1),deadline=T.deadline(due),k=noticeKey(due),name=label(due).toUpperCase();
   if(doc.notices.includes(k)||t<I.addDays(deadline,-7)||t>deadline)return [];
   return [{op:'notice_put',key:k},{op:'outbox_put',record:{id:rid('m'),to:doc.settings.email||'eigenaar',subject:`Btw-aangifte ${name} uiterlijk ${deadline}`,
    body:`Je btw-aangifte over ${name} moet uiterlijk ${deadline} binnen zijn. In de app staat onder Geld → Btw-hulp welk bedrag in welk vakje hoort.`,at:now()}}];
  });
 }

 // ---- 9D bank: read the bank file, propose, link, undo ----
 async function bankImport(b){
  const p=B.parse(b.text);if(!p.ok)fail(p.code);
  const seen=new Map(),byYear=new Map(),t=now();
  for(const r of p.rows){const k=JSON.stringify(r),n=seen.get(k)||0;seen.set(k,n+1);
   const rec={id:B.hashOf(r,n),...r,status:'open',link:null,at:t};
   if(!byYear.has(yearKey(r.date)))byYear.set(yearKey(r.date),[]);byYear.get(yearKey(r.date)).push(rec);}
  let added=0;
  for(const [key,recs] of byYear){
   let fresh=[];
   await change(key,doc=>{const have=new Set((doc.bank||[]).map(x=>x.id));fresh=recs.filter(x=>!have.has(x.id));
    return fresh.length?[{op:'bank_add',records:fresh}]:[];});
   added+=fresh.length;}
  return {ok:true,format:p.format,added,skipped:p.rows.length-added};
 }
 async function allBank(st=store){const out=[];for(const y of await st.years())for(const x of (await st.load('y'+y)).bank||[])out.push(x);return out;}
 const linkedIds=lines=>new Set(lines.filter(x=>x.link).map(x=>x.link.id));
 async function bankLink(b){
  const f=await findIn('bank',b.id);if(!f||f.item.status!=='open')fail('request_invalid');
  const line=f.item;let link=null,status=b.action;
  if(b.action==='invoice'){
   const g=await findIn('invoices',b.target);
   // Same amount (a credit note is negative). Already paid: only tie the line, the invoice stays as it is.
   if(!g||I.totals(g.item.lines,g.item.vat_rate).gross!==line.amount||linkedIds(await allBank()).has(g.item.id))fail('request_invalid');
   const markPaid=g.item.status==='sent'&&!g.item.credited_by;
   if(!markPaid&&g.item.status!=='paid')fail('request_invalid');
   if(markPaid)await change(g.key,doc=>{const x=doc.invoices.find(i=>i.id===g.item.id);if(x.status!=='sent'||x.credited_by)fail('request_invalid');return [{op:'invoice_paid',id:x.id,paid_on:line.date}];});
   link={kind:'invoice',id:g.item.id,created:markPaid};status='linked';
  }else if(b.action==='entry'){
   const g=await findIn('entries',b.target);
   if(!g||g.item.dir!==(line.amount>0?'in':'out')||linkedIds(await allBank()).has(g.item.id))fail('request_invalid');
   link={kind:'entry',id:g.item.id,created:false};status='linked';
  }else if(b.action==='new'){
   const cat=T.CATEGORIES[b.category];
   if(!cat||cat.dir!==(line.amount>0?'in':'out')||!['app','pt','shared'].includes(b.part))fail('request_invalid');
   if(b.share_app!==undefined&&b.share_app!==null&&(!Number.isInteger(b.share_app)||b.share_app<0||b.share_app>100))fail('request_invalid');
   const s=await settings();
   await assertOpen(line.date);
   const net=Math.abs(line.amount)-T.vatOf(Math.abs(line.amount),cat.mode).vat;
   if(b.category==='investering'&&net<45000)fail('asset_small');
   const record={id:rid('e'),date:line.date,dir:cat.dir,amount:Math.abs(line.amount),mode:cat.mode,category:b.category,part:b.part,
    share_app:b.part==='app'?100:b.part==='pt'?0:Number.isInteger(b.share_app)?b.share_app:s.settings.share_app,text:[line.name,line.text].filter(Boolean).join(' – ').slice(0,120),file:null,source:null,source_key:null,at:now()};
   await change(yearKey(record.date),()=>[{op:'entry_put',record}]);
   link={kind:'entry',id:record.id,created:true};status='linked';
   if(b.category==='investering')await change('settings',()=>[{op:'asset_put',record:{id:'a_'+record.id,name:record.text.slice(0,80),date:record.date,price:net,years:5,rest:0,
    part:record.part,share_app:record.share_app,gone:null}}]);
   if(b.remember===true&&cat.dir==='out'&&line.name.trim().length>=2)
    await change('settings',()=>[{op:'rule_put',record:{match:line.name.trim().toLowerCase().slice(0,60),category:b.category,part:b.part}}]);
  }else if(!['private','transfer'].includes(b.action))fail('request_invalid');
  await change(f.key,doc=>{const x=(doc.bank||[]).find(y=>y.id===line.id);if(!x||x.status!=='open')fail('request_invalid');
   return [{op:'bank_put',record:{...x,status,link}}];});
  return {ok:true};
 }
 async function bankUndo(b){
  const f=await findIn('bank',b.id);if(!f||f.item.status==='open')fail('request_invalid');
  const l=f.item.link;
  if(l?.kind==='invoice'&&l.created){const g=await findIn('invoices',l.id);
   if(g&&g.item.status==='paid'&&!g.item.credited_by)await change(g.key,doc=>doc.invoices.find(i=>i.id===l.id).status==='paid'?[{op:'invoice_unpaid',id:l.id}]:[]);}
  if(l?.kind==='entry'&&l.created){const g=await findIn('entries',l.id);
   if(g){await assertOpen(g.item.date);await change(g.key,doc=>doc.entries.some(e=>e.id===l.id)?[{op:'entry_delete',id:l.id}]:[]);}
   await change('settings',doc=>(doc.assets||[]).some(a=>a.id==='a_'+l.id)?[{op:'asset_delete',id:'a_'+l.id}]:[]);}
  await change(f.key,doc=>{const x=(doc.bank||[]).find(y=>y.id===b.id);return x&&x.status!=='open'?[{op:'bank_put',record:{...x,status:'open',link:null}}]:[];});
  return {ok:true};
 }
 async function bankView(doc,period,s,invoices,st=store){
  const lines=await allBank(st),linked=linkedIds(lines);
  const open=lines.filter(x=>x.status==='open').length;
  const entries=[];for(const y of await st.years())entries.push(...(await st.load('y'+y)).entries);
  const byId=new Map(entries.map(e=>[e.id,e])),invById=new Map(invoices.map(i=>[i.id,i]));
  const label=x=>x.kind==='invoice'?`Factuur ${invById.get(x.id)?.number} ${invById.get(x.id)?.status==='paid'?'was al betaald':invById.get(x.id)?.credit_of?'terugbetaald':'betaald'}`:x.kind==='entry'?`Hoort bij: ${byId.get(x.id)?.text||'regel'}`
   :x.kind==='transfer'?'Stripe-uitbetaling (al geteld)':x.kind==='private'?'Privé (telt niet mee)':T.CATEGORIES[x.category].label;
  // Open lines of any period (so Te doen and Bank agree); done lines of this period.
  const rows=lines.filter(x=>x.status==='open'||T.inPeriod(x.date,period)).sort((a,c)=>a.date<c.date?1:a.date>c.date?-1:0).map(x=>{
   const linkText=x.link?(x.link.kind==='invoice'?`Factuur ${invById.get(x.link.id)?.number||''} betaald`:`Regel: ${byId.get(x.link.id)?.text||'verwijderd'}`):null;
   return {...x,linkText,suggest:x.status==='open'?B.suggest(x,{invoices,entries,rules:s.rules||[],linked}).map(y=>({...y,label:label(y)})):[]};});
  return {open,rows};
 }

 // ---- 9D bezittingen en jaaroverzicht ----
 async function assetSave(b){
  const r=b.record;if(!r||typeof r!=='object')fail('request_invalid');
  const s=await settings(),part=r.part;
  const record={id:typeof r.id==='string'?r.id:rid('a'),name:String(r.name||'').trim(),date:date(r.date),price:r.price,years:Number.isInteger(r.years)?r.years:5,
   rest:Number.isInteger(r.rest)?r.rest:0,part,share_app:part==='app'?100:part==='pt'?0:Number.isInteger(r.share_app)?r.share_app:s.settings.share_app,gone:r.gone||null};
  await change('settings',()=>[{op:'asset_put',record}]);
  return {ok:true,id:record.id};
 }
 async function yearData(b){
  const year=b.year,side=b.side;
  if(!Number.isInteger(year)||year<2000||year>2099||!['app','pt','all'].includes(side))fail('request_invalid');
  const s=await settings(),docs=[];for(const y of await store.years())if(y<=year)docs.push(await store.load('y'+y));
  const entries=docs.flatMap(d=>d.entries),trips=docs.flatMap(d=>d.trips),assets=(s.assets||[]).filter(a=>a.date.slice(0,4)<=String(year));
  const report=Y.report({entries,trips,assets,year,side,kmRate:s.settings.km_rate});
  // The state on 31 December (or today, during the year): invoices not yet paid then, and btw not yet due then.
  const t=today(),end=year+'-12-31',ref=t<end?t:end;
  const open=docs.flatMap(d=>d.invoices).filter(i=>i.date<=end&&!i.credited_by&&!i.credit_of&&(i.status==='sent'||(i.status==='paid'&&i.paid_on>end)));
  let vat=0;for(let n=1;n<=4;n++){const p={kind:'quarter',year,n};if(T.periodRange(p).from>ref||T.deadline(p)<ref)continue;
   vat+=T.vatReturn(entries,p).filed.total;}
  return {report,assets:assets.map(a=>({...a,depreciation:Y.depreciation(a,year),value:Y.value(a,year)})),
   balance:{receivable:open.reduce((x,i)=>x+I.totals(i.lines,i.vat_rate).gross,0),assets:assets.reduce((x,a)=>x+Y.value(a,year),0),vat},today:t};
 }
 async function yearExport(b){
  const y=await yearData(b),r=y.report,m=CSV.money,line=(a,v)=>`"${a.replace(/"/g,'""')}";${m(v)}`;
  const rows=['"Onderdeel";"Bedrag (euro)"',line('Omzet zonder btw',r.omzet),line('Kosten zonder btw',r.kosten),
   ...y.assets.filter(a=>a.depreciation).map(a=>line('Afschrijving '+a.name,a.depreciation)),line('Afschrijving totaal',r.afschrijving),
   line(`Kilometers (${r.km} km)`,r.kmAftrek),line('Winst',r.winst),line('Nog te ontvangen (open facturen)',y.balance.receivable),
   line('Waarde bezittingen eind jaar',y.balance.assets),line('Btw nog af te dragen',y.balance.vat)];
  return {ok:true,filename:`fitmetzorge-${SIDE_FILE[b.side]}-jaar-${b.year}.csv`,text:'\uFEFF'+rows.join('\r\n')+'\r\n'};
 }
 const H={
  geld_read:read,geld_entry_save:saveEntry,geld_entry_delete:b=>deleteFrom('entries','entry_delete',b),
  geld_trip_save:saveTrip,geld_trip_delete:b=>deleteFrom('trips','trip_delete',b),geld_client_save:saveClient,
  geld_asset_save:assetSave,
  async geld_asset_delete(b){if(typeof b.id!=='string')fail('request_invalid');await change('settings',doc=>(doc.assets||[]).some(a=>a.id===b.id)?[{op:'asset_delete',id:b.id}]:[]);return {ok:true};},
  async geld_year(b){return {ok:true,...await yearData(b)};},geld_year_export:yearExport,
  geld_invoice_save:saveDraft,geld_bank_import:bankImport,geld_bank_link:bankLink,geld_bank_undo:bankUndo,
  async geld_invoice_delete(b){const s=await settings();
   if(!s.drafts.some(d=>d.id===b.id)){if(await findIn('invoices',b.id))fail('invoice_sent');fail('not_found');}
   await change('settings',()=>[{op:'draft_delete',id:b.id}]);return {ok:true};},
  geld_invoice_send:b=>send(b.id),geld_invoice_paid:paid,geld_invoice_unpaid:unpaid,geld_invoice_credit:credit,
  async geld_settings_save(b){if(!b.record||typeof b.record!=='object')fail('request_invalid');
   await change('settings',doc=>{const record={...doc.settings};for(const k of Object.keys(S.SETTINGS))if(b.record[k]!==undefined)record[k]=typeof b.record[k]==='string'?b.record[k].trim():b.record[k];
    return [{op:'settings_put',record}];});return {ok:true};},
  async geld_close(b){await change('settings',()=>[{op:'closed_put',key:b.key}]);return {ok:true};},
  async geld_reopen(b){await change('settings',()=>[{op:'closed_delete',key:b.key}]);return {ok:true};},
  async geld_file_put(b){return {ok:true,id:(await store.filePut({name:b.name,mime:b.mime,data:b.data})).id};},
  async geld_file_get(b){if(typeof b.id!=='string')fail('request_invalid');return {ok:true,...await store.fileGet(b.id)};},
  async geld_export(b){
   if(!periodOk(b.period)||!['app','pt','all'].includes(b.side))fail('request_invalid');
   const {rows}=await rowsFor(b.period,b.side);
   return {ok:true,filename:`fitmetzorge-${SIDE_FILE[b.side]}-${label(b.period)}.csv`,text:CSV.toCsv([...rows].reverse())};
  }
 };
 async function handle(actor,body){
  const op=body?.operation;
  if(!OPS.includes(op))return {ok:false,code:'request_invalid'};
  if(actor!==ownerActor)return {ok:false,code:'owner_only'};
  try{return await H[op](body);}
  catch(e){const c=e.message==='mutation_invalid'||e.message==='duplicate'?'request_invalid':e.message;return {ok:false,code:KNOWN.has(c)?c:'store_unavailable'};}
 }
 return Object.freeze({OPS,handle,tick,recordApp,change,shiftPeriod});
}
module.exports=Object.freeze({create,OPS,shiftPeriod,periodOk});
