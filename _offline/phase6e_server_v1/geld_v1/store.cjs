'use strict';
// Storage contract for geld_v1 (LOCAL durable app, owner only). Documents by key:
// 'settings' (bedrijfsgegevens, klanten, concepten, afgesloten kwartalen, outbox)
// and 'y<YYYY>' (regels, kilometers en verstuurde facturen van dat jaar).
// The pure apply() lives HERE only; geld_v1/geld_store.py stores the result with
// an optimistic revision check (private stdin pipe, tag {"geld":1}).
const T=require('./tax.cjs');
const fail=code=>{throw Error(code);};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>=946684800000&&x<4133980800000;
const str=(x,max,min=0)=>typeof x==='string'&&x.length>=min&&x.length<=max;
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
function date(x){
 if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;
 const d=new Date(x+'T00:00:00Z');return !isNaN(d)&&d.toISOString().slice(0,10)===x&&x>='2000-01-01'&&x<='2099-12-31';
}
const KEY=/^(settings|y\d{4})$/;
const LIMITS=Object.freeze({entries:5000,trips:2000,invoices:1000,clients:500,drafts:200,outbox:500,closed:400,notices:400,pending:500,bank:8000,rules:300,assets:500});
const SETTINGS={company:'',address:'',kvk:'',vat_number:'',iban:'',email:'',prefix:'FMZ',start_number:1,vat_period:'quarter',km_rate:23,pt_vat_rate:21,payment_days:14,share_app:50};
const KEYS={
 entry:['id','date','dir','amount','mode','category','part','share_app','text','file','source','source_key','at'],
 trip:['id','date','from','to','km','part','share_app','at'],
 client:['id','actor','name','address','email','package'],
 pkg:['text','price','cycle','anchor','next'],
 invoice:['id','number','client','client_snapshot','date','due','lines','vat_rate','status','paid_on','credit_of','credited_by','sent_at'],
 snapshot:['name','address','email'],line:['text','qty','price'],
 mail:['id','to','subject','body','at'],
 pending:['key','date','kind','amount','actor','plan'],
 bank:['id','date','amount','name','text','account','status','link','at'],link:['kind','id','created'],
 rule:['match','category','part'],
 asset:['id','name','date','price','years','rest','part','share_app','gone']
};
function emptySettings(){return {revision:0,settings:{...SETTINGS},clients:[],drafts:[],closed:[],outbox:[],notices:[],pending:[],rules:[],assets:[]};}
function emptyYear(){return {revision:0,entries:[],trips:[],invoices:[],bank:[]};}
const empty=key=>key==='settings'?emptySettings():emptyYear();

const part=r=>['app','pt','shared'].includes(r.part)&&int(r.share_app,0,100);
function entryOk(r){
 const c=T.CATEGORIES[r.category];
 return exact(r,KEYS.entry)&&id(r.id)&&date(r.date)&&['in','out'].includes(r.dir)&&c&&c.dir===r.dir&&T.MODES.includes(r.mode)&&(r.dir==='out'||!r.mode.endsWith('_reverse')) // reverse charge only on costs
  &&int(r.amount,-1e9,1e9)&&r.amount!==0&&(r.amount>0||r.source!==null)&&part(r)&&str(r.text,120)&&(r.file===null||id(r.file))
  &&[null,'app','invoice'].includes(r.source)&&(r.source_key===null||id(r.source_key))&&ms(r.at);
}
const tripOk=r=>exact(r,KEYS.trip)&&id(r.id)&&date(r.date)&&str(r.from,80,1)&&str(r.to,80,1)&&int(r.km,1,2000)&&part(r)&&ms(r.at);
const pkgOk=p=>p===null||exact(p,KEYS.pkg)&&str(p.text,120,1)&&int(p.price,1,1e8)&&['4w','month'].includes(p.cycle)&&int(p.anchor,1,31)&&date(p.next);
const clientOk=r=>exact(r,KEYS.client)&&id(r.id)&&(r.actor===null||id(r.actor))&&str(r.name,80,1)&&str(r.address,200)&&str(r.email,120)&&pkgOk(r.package);
const lineOk=l=>exact(l,KEYS.line)&&str(l.text,120,1)&&int(l.qty,1,999)&&int(l.price,-1e8,1e8)&&l.price!==0;
function invoiceOk(r,status){
 return exact(r,KEYS.invoice)&&id(r.id)&&id(r.client)&&exact(r.client_snapshot,KEYS.snapshot)&&str(r.client_snapshot.name,80,1)
  &&str(r.client_snapshot.address,200)&&str(r.client_snapshot.email,120)&&date(r.date)&&date(r.due)&&Array.isArray(r.lines)
  &&r.lines.length>=1&&r.lines.length<=30&&r.lines.every(lineOk)&&[21,9,0].includes(r.vat_rate)&&r.status===status
  &&r.paid_on===null&&(r.credit_of===null||id(r.credit_of))&&r.credited_by===null
  &&(status==='draft'?r.number===null&&r.sent_at===null:typeof r.number==='string'&&/^[A-Z]{1,6}-\d{4}-\d{1,6}$/.test(r.number)&&date(r.sent_at));
}
function settingsOk(r){
 return exact(r,Object.keys(SETTINGS))&&['company','address','kvk','vat_number','iban','email'].every(k=>str(r[k],200))
  &&/^[A-Z]{1,6}$/.test(r.prefix)&&int(r.start_number,1,999999)&&['month','quarter','year'].includes(r.vat_period)
  &&int(r.km_rate,0,200)&&[21,9].includes(r.pt_vat_rate)&&int(r.payment_days,0,90)&&int(r.share_app,0,100);
}
const pendingOk=r=>exact(r,KEYS.pending)&&id(r.key)&&date(r.date)&&['payment','refund','fee'].includes(r.kind)&&int(r.amount,-1e9,1e9)&&r.amount!==0
  &&(r.actor===null||id(r.actor))&&(r.plan===null||str(r.plan,20));
// 9D: a bank line is open, linked (to an invoice or an entry), private or a transfer (Stripe payout).
const linkOk=l=>exact(l,KEYS.link)&&['invoice','entry'].includes(l.kind)&&id(l.id)&&typeof l.created==='boolean'; // created: this link made the entry, or marked the invoice paid (undo reverses only that)
const bankOk=r=>exact(r,KEYS.bank)&&id(r.id)&&date(r.date)&&int(r.amount,-1e11,1e11)&&r.amount!==0&&str(r.name,140)&&str(r.text,140)&&(r.name||r.text)&&str(r.account,40)
  &&['open','linked','private','transfer'].includes(r.status)&&(r.status==='linked'?r.link!==null&&linkOk(r.link):r.link===null)&&ms(r.at);
const ruleOk=r=>exact(r,KEYS.rule)&&str(r.match,60,2)&&r.match===r.match.toLowerCase()&&T.CATEGORIES[r.category]?.dir==='out'&&['app','pt','shared'].includes(r.part);
// Bedrijfsmiddelen: afschrijven vanaf € 450 zonder btw, 5 tot 10 jaar (max 20% per jaar).
const assetOk=r=>exact(r,KEYS.asset)&&id(r.id)&&str(r.name,80,1)&&date(r.date)&&int(r.price,45000,1e9)&&int(r.years,5,10)&&int(r.rest,0,r.price-1)
  &&part(r)&&(r.gone===null||date(r.gone)&&r.gone>=r.date);
const mailOk=r=>exact(r,KEYS.mail)&&id(r.id)&&str(r.to,120,1)&&str(r.subject,200,1)&&str(r.body,4000)&&ms(r.at);
const ONLY={settings:['rule_put','asset_put','asset_delete','settings_put','client_put','draft_put','draft_delete','closed_put','closed_delete','outbox_put','notice_put','pending_put','pending_delete'],
 year:['bank_add','bank_put','entry_put','entry_delete','trip_put','trip_delete','invoice_issue','invoice_paid','invoice_unpaid','invoice_credited']};
function check(key,m){
 if(!m||typeof m!=='object')fail('mutation_invalid');
 const allowed=key==='settings'?ONLY.settings:ONLY.year;
 const ok=allowed.includes(m.op)&&(()=>{switch(m.op){
  case 'settings_put':return exact(m,['op','record'])&&settingsOk(m.record);
  case 'client_put':return exact(m,['op','record'])&&clientOk(m.record);
  case 'draft_put':return exact(m,['op','record'])&&invoiceOk(m.record,'draft');
  case 'draft_delete':case 'entry_delete':case 'trip_delete':return exact(m,['op','id'])&&id(m.id);
  case 'closed_put':case 'closed_delete':return exact(m,['op','key'])&&/^\d{4}-Q[1-4]$/.test(m.key);
  case 'outbox_put':return exact(m,['op','record'])&&mailOk(m.record);
  case 'notice_put':return exact(m,['op','key'])&&id(m.key);
  case 'entry_put':return exact(m,['op','record'])&&entryOk(m.record);
  case 'trip_put':return exact(m,['op','record'])&&tripOk(m.record);
  case 'invoice_issue':return exact(m,['op','record'])&&invoiceOk(m.record,'sent');
  case 'invoice_paid':return exact(m,['op','id','paid_on'])&&id(m.id)&&date(m.paid_on);
  case 'invoice_unpaid':return exact(m,['op','id'])&&id(m.id);
  case 'pending_put':return exact(m,['op','record'])&&pendingOk(m.record);
  case 'pending_delete':return exact(m,['op','key'])&&id(m.key);
  case 'invoice_credited':return exact(m,['op','id','by'])&&id(m.id)&&id(m.by);
  case 'bank_add':return exact(m,['op','records'])&&Array.isArray(m.records)&&m.records.length>=1&&m.records.length<=3000&&m.records.every(r=>bankOk(r)&&r.status==='open');
  case 'bank_put':return exact(m,['op','record'])&&bankOk(m.record);
  case 'rule_put':return exact(m,['op','record'])&&ruleOk(m.record);
  case 'asset_put':return exact(m,['op','record'])&&assetOk(m.record);
  case 'asset_delete':return exact(m,['op','id'])&&id(m.id);
 }})();
 if(!ok)fail('mutation_invalid');
}
const cap=(list,name)=>{if(list.length>LIMITS[name])fail('store_capacity');};
const upsert=(list,r)=>{const i=list.findIndex(x=>x.id===r.id);if(i<0)list.push(r);else list[i]=r;};
const remove=(list,rid)=>{const i=list.findIndex(x=>x.id===rid);if(i<0)fail('not_found');list.splice(i,1);};
function apply(doc,key,mutations){
 if(!KEY.test(key)||!Array.isArray(mutations)||!mutations.length||mutations.length>50)fail('mutation_invalid');
 const s=structuredClone(doc);
 for(const m of mutations){check(key,m);const r=m.record&&structuredClone(m.record);
  switch(m.op){
   case 'settings_put':s.settings=r;break;
   case 'client_put':upsert(s.clients,r);cap(s.clients,'clients');break;
   case 'draft_put':upsert(s.drafts,r);cap(s.drafts,'drafts');break;
   case 'draft_delete':remove(s.drafts,m.id);break;
   case 'closed_put':if(!s.closed.includes(m.key))s.closed.push(m.key);cap(s.closed,'closed');break;
   case 'closed_delete':s.closed=s.closed.filter(k=>k!==m.key);break;
   case 'outbox_put':s.outbox.push(r);if(s.outbox.length>LIMITS.outbox)s.outbox.shift();break;
   case 'notice_put':if(!s.notices.includes(m.key))s.notices.push(m.key);cap(s.notices,'notices');break;
   case 'entry_put':
    if(r.source_key!==null&&s.entries.some(x=>x.source_key===r.source_key&&x.id!==r.id))fail('duplicate');
    upsert(s.entries,r);cap(s.entries,'entries');break;
   case 'entry_delete':remove(s.entries,m.id);break;
   case 'trip_put':upsert(s.trips,r);cap(s.trips,'trips');break;
   case 'trip_delete':remove(s.trips,m.id);break;
   case 'invoice_issue':
    if(s.invoices.some(x=>x.id===r.id||x.number===r.number))fail('store_conflict');
    s.invoices.push(r);cap(s.invoices,'invoices');break;
   case 'invoice_paid':{const x=s.invoices.find(i=>i.id===m.id);if(!x||x.status!=='sent')fail('mutation_invalid');x.status='paid';x.paid_on=m.paid_on;break;}
   case 'invoice_unpaid':{const x=s.invoices.find(i=>i.id===m.id);if(!x||x.status!=='paid'||x.credited_by)fail('mutation_invalid');x.status='sent';x.paid_on=null;break;}
   case 'pending_put':if(!s.pending.some(x=>x.key===r.key))s.pending.push(r);cap(s.pending,'pending');break;
   case 'pending_delete':s.pending=s.pending.filter(x=>x.key!==m.key);break;
   case 'bank_add':{s.bank=s.bank||[];const have=new Set(s.bank.map(x=>x.id));for(const x of m.records)if(!have.has(x.id)){have.add(x.id);s.bank.push(structuredClone(x));}cap(s.bank,'bank');break;}
   case 'bank_put':{s.bank=s.bank||[];const i=s.bank.findIndex(x=>x.id===r.id);if(i<0)fail('not_found');s.bank[i]=r;break;}
   case 'rule_put':{s.rules=s.rules||[];const i=s.rules.findIndex(x=>x.match===r.match);if(i<0)s.rules.push(r);else s.rules[i]=r;cap(s.rules,'rules');break;}
   case 'asset_put':s.assets=s.assets||[];upsert(s.assets,r);cap(s.assets,'assets');break;
   case 'asset_delete':s.assets=s.assets||[];remove(s.assets,m.id);break;
   case 'invoice_credited':{const x=s.invoices.find(i=>i.id===m.id);if(!x||x.credited_by)fail('mutation_invalid');x.credited_by=m.by;break;}
  }
 }
 s.revision=doc.revision+1;
 return s;
}
const MIMES=['image/jpeg','image/png','image/webp','application/pdf'];
const MAX_FILE=5*1024*1024;
function fileCheck({name,mime,data}){
 if(!str(name,120,1)||!MIMES.includes(mime)||typeof data!=='string'||!/^[A-Za-z0-9+/]*={0,2}$/.test(data))fail('file_invalid');
 if(Buffer.from(data,'base64').length>MAX_FILE)fail('file_invalid');
}
function memory(){
 const docs=new Map(),files=new Map();let n=0;
 return Object.freeze({kind:'process_memory',
  async load(key){if(!KEY.test(key))fail('request_invalid');return structuredClone(docs.get(key)||empty(key));},
  async apply(key,revision,mutations){
   const current=docs.get(key)||empty(key);if(current.revision!==revision)fail('store_conflict');
   const next=apply(current,key,mutations);docs.set(key,next);return next.revision;},
  async years(){return [...docs.keys()].filter(k=>k!=='settings').map(k=>Number(k.slice(1))).sort();},
  async filePut(f){fileCheck(f);const fid='f'+(++n)+'-'+Date.now().toString(36);files.set(fid,{name:f.name,mime:f.mime,data:f.data});return {id:fid};},
  async fileGet(fid){const f=files.get(fid);if(!f)fail('not_found');return {...f};}
 });
}
// call(request) -> Promise<reply>; requests as in geld_v1/geld_store.py.
function remote(call){
 if(typeof call!=='function')fail('store_transport');
 const need=r=>{if(!r||r.ok!==true)fail(['store_conflict','file_invalid','not_found'].includes(r?.code)?r.code:'store_unavailable');return r;};
 const load=async key=>{if(!KEY.test(key))fail('request_invalid');const r=need(await call({op:'load',key}));return r.doc?{...empty(key),...r.doc}:empty(key);};
 return Object.freeze({kind:'postgresql',load,
  async apply(key,revision,mutations){
   const current=await load(key);if(current.revision!==revision)fail('store_conflict');
   const next=apply(current,key,mutations);need(await call({op:'put',key,revision,doc:next}));return next.revision;},
  async years(){return need(await call({op:'years'})).years;},
  async filePut(f){fileCheck(f);return {id:need(await call({op:'file_put',...f})).file};},
  async fileGet(fid){const r=need(await call({op:'file_get',file:fid}));return {name:r.name,mime:r.mime,data:r.data};}
 });
}
module.exports=Object.freeze({LIMITS,SETTINGS,emptySettings,emptyYear,empty,check,apply,memory,remote,date,MIMES,MAX_FILE});
