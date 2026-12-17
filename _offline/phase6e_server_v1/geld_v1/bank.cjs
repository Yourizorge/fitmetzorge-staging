'use strict';
// geld_v1 bank (pure): read the CSV file the owner downloads from the bank, and propose what
// each bank line is. Amounts in cents (positive = money in), dates 'YYYY-MM-DD'.
const crypto=require('node:crypto');
const MAX_TEXT=2*1024*1024,MAX_ROWS=3000;

function splitLine(line,sep){
 const out=[];let cur='',q=false;
 for(let i=0;i<line.length;i++){const c=line[i];
  if(q){if(c==='"'){if(line[i+1]==='"'){cur+='"';i++;}else q=false;}else cur+=c;}
  else if(c==='"')q=true;else if(c===sep){out.push(cur);cur='';}else cur+=c;}
 out.push(cur);return out.map(x=>x.trim());
}
function cents(s){
 let x=String(s??'').replace(/\s|€/g,'').replace(/^\+/,'');let neg=false;
 if(x.startsWith('-')){neg=true;x=x.slice(1);}
 let m;
 if(/,/.test(x)){if(!(m=/^(\d{1,3}(?:\.\d{3})+|\d+),(\d{1,2})$/.exec(x)))return null;x=m[1].replace(/\./g,'')+'.'+m[2].padEnd(2,'0');}
 else if(!/^\d+(\.\d{1,2})?$/.test(x))return null;
 const [a,b='']=x.split('.');const v=Number(a)*100+Number(b.padEnd(2,'0')||0);
 return Number.isSafeInteger(v)&&v<=1e11?(neg?-v:v):null;
}
function day(s){
 s=String(s??'').trim();let y,m,d,r;
 if((r=/^(\d{4})(\d{2})(\d{2})$/.exec(s))||(r=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s)))[y,m,d]=[r[1],r[2],r[3]];
 else if((r=/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s)))[y,m,d]=[r[3],r[2].padStart(2,'0'),r[1].padStart(2,'0')];
 else return null;
 const iso=`${y}-${m}-${d}`,t=new Date(iso+'T00:00:00Z');
 return !isNaN(t)&&t.toISOString().slice(0,10)===iso&&iso>='2000-01-01'&&iso<='2099-12-31'?iso:null;
}
const clean=s=>String(s??'').replace(/\s+/g,' ').trim().slice(0,140);
// ABN AMRO descriptions: '/TRTP/.../NAME/x/REMI/y/' or 'BEA   NAME  place' style.
function abnParts(desc){
 const t=clean(desc),n=/\/NAME\/([^/]*)/.exec(desc),r=/\/REMI\/([^/]*)/.exec(desc);
 if(n)return {name:clean(n[1]),text:clean(r?r[1]:t)};
 return {name:clean(t.replace(/^(BEA|GEA|SEPA (?:Overboeking|Incasso algemeen doorlopend|iDEAL))\s+/i,'').replace(/,?\s*PAS\d+.*$/i,'')),text:t};
}
const idx=(head,...names)=>{for(const n of names){const i=head.findIndex(h=>h===n);if(i>=0)return i;}return -1;};
const idxLike=(head,re)=>head.findIndex(h=>re.test(h));

function parse(text){
 if(typeof text!=='string'||!text.trim()||text.length>MAX_TEXT)return {ok:false,code:'bank_format'};
 const lines=text.replace(/^﻿/,'').split(/\r?\n/).filter(l=>l.trim());
 if(lines.length-1>MAX_ROWS)return {ok:false,code:'bank_too_big'};
 const first=lines[0],sep=first.includes('\t')?'\t':(first.split(';').length>first.split(',').length?';':',');
 const head=splitLine(first,sep).map(h=>h.toLowerCase());
 let format,map;
 if(sep==='\t'&&head.length>=8&&/^\d{8}$/.test(head[2])){
  format='ABN AMRO';
  map=c=>{const p=abnParts(c.slice(7).join(' '));return {date:day(c[2]),amount:cents(c[6]),name:p.name,text:p.text,account:''};};
  return finish(format,lines.map(l=>splitLine(l,'\t')),map);
 }
 const body=lines.slice(1).map(l=>splitLine(l,sep));
 if(head.includes('af bij')&&head.includes('bedrag (eur)')){
  format='ING';const [d,n,acc,ab,a,msg]=[idx(head,'datum'),idx(head,'naam / omschrijving'),idx(head,'tegenrekening'),idx(head,'af bij'),idx(head,'bedrag (eur)'),idx(head,'mededelingen')];
  map=c=>{const v=cents(c[a]);return {date:day(c[d]),amount:v===null?null:(c[ab].toLowerCase()==='af'?-v:v),name:clean(c[n]),text:clean(c[msg]),account:clean(c[acc])};};
 }else if(head.includes('naam tegenpartij')&&head.includes('omschrijving-1')){
  format='Rabobank';const [d,a,n,acc]=[idx(head,'datum'),idx(head,'bedrag'),idx(head,'naam tegenpartij'),idx(head,'tegenrekening iban/bban')];
  const o=[idx(head,'omschrijving-1'),idx(head,'omschrijving-2'),idx(head,'omschrijving-3')];
  map=c=>({date:day(c[d]),amount:cents(c[a]),name:clean(c[n]),text:clean(o.map(i=>c[i]||'').join(' ')),account:clean(c[acc])});
 }else if(head.includes('interest date')&&head.includes('counterparty')){
  format='bunq';const [d,a,cp,n,ds]=[idx(head,'date'),idx(head,'amount'),idx(head,'counterparty'),idx(head,'name'),idx(head,'description')];
  map=c=>({date:day(c[d]),amount:cents(c[a]),name:clean(c[n]),text:clean(c[ds]),account:clean(c[cp])});
 }else{
  const d=idxLike(head,/^(datum|date|transactiedatum|boekdatum)$/),a=idxLike(head,/^(bedrag|amount|bedrag \(eur\))$/),
   n=idxLike(head,/^(naam|name|tegenpartij|naam tegenpartij|counterparty name)$/),ds=idxLike(head,/^(omschrijving|description|mededelingen|beschrijving)$/),
   dc=idxLike(head,/^(af bij|af\/bij|bij\/af|creditdebet|credit\/debet|debet\/credit|credit debet|debet credit|d\/c|c\/d)$/);
  if(d<0||a<0||(n<0&&ds<0))return {ok:false,code:'bank_format'};
  format='Ander bestand';
  // Some banks (Knab and others) write the amount without a sign and say "D"/"Af" in a separate column.
  map=c=>{let v=cents(c[a]);if(v!==null&&dc>=0)v=/^(af|d|debet|debit)$/i.test(String(c[dc]).trim())?-Math.abs(v):Math.abs(v);
   return {date:day(c[d]),amount:v,name:clean(n>=0?c[n]:c[ds]),text:clean(ds>=0?c[ds]:''),account:''};};
  const r=finish(format,body,map);
  // No sign and no debit/credit column: costs would become income. Refuse rather than guess.
  if(r.ok&&dc<0&&r.rows.length>=5&&r.rows.every(x=>x.amount>0))return {ok:false,code:'bank_format'};
  return r;
 }
 return finish(format,body,map);
}
function finish(format,body,map){
 const rows=[];
 for(const c of body){const r=map(c);if(!r.date||r.amount===null||r.amount===0||!(r.name||r.text))return {ok:false,code:'bank_format'};rows.push(r);}
 return rows.length?{ok:true,format,rows}:{ok:false,code:'bank_format'};
}
const hashOf=(r,seq)=>'b'+crypto.createHash('sha256').update(JSON.stringify([r.date,r.amount,r.name,r.text,r.account,seq])).digest('hex').slice(0,20);

// Known names -> category. Order matters (Google Ads before Google).
const WORDS=[
 [/google ads|meta platforms|facebook|instagram|linkedin/,'reclame'],[/openai|anthropic/,'ai'],
 [/\bkpn\b|vodafone|odido|t-mobile|tele2|ziggo|simyo/,'telefoon'],
 [/\bns\b|ns groep|ov-?chipkaart|arriva|connexxion|qbuzz|\bgvb\b|\bret\b|\bhtm\b/,'reis_ov'],
 [/google|apple|microsoft|adobe|canva|dropbox|notion/,'software'],
 [/verzeker|interpolis|centraal beheer|nationale-nederlanden|achmea|\basr\b/,'verzekering'],
 [/bankkosten|kosten betaal|pakketkosten|kosten zakelijk/,'bank'],
 [/\bhuur\b|zaalhuur|\bzaal\b|sportschool|\bgym\b/,'huur'],
 [/decathlon|bol\.com|coolblue|amazon|sportshop/,'materiaal'],[/opleiding|cursus|academie/,'opleiding']];
// An own rule matches whole words of the name ("ns" is NS Groep, not Hans Jansen); only for money going out.
const esc=t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const ruleFor=(r,rules)=>r.amount<0?rules.find(x=>x.match&&new RegExp('(^|[^a-z0-9à-ÿ])'+esc(x.match)+'($|[^a-z0-9à-ÿ])').test(String(r.name||'').toLowerCase())):undefined;
function guess(r,{rules=[]}={}){
 const all=String(r.name||'').toLowerCase()+' '+String(r.text||'').toLowerCase();
 const own=ruleFor(r,rules);
 if(own)return {category:own.category,part:own.part};
 if(r.amount<0)for(const [re,c] of WORDS)if(re.test(all))return {category:c,part:'shared'};
 return {category:r.amount>0?'overig_in':'overig_uit',part:'shared'};
}
const daysBetween=(a,b)=>Math.abs(Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/864e5;
function suggest(r,{invoices=[],entries=[],rules=[],linked=new Set()}){
 const out=[],all=(String(r.name)+' '+String(r.text)).toLowerCase();
 if(r.amount>0&&/stripe/.test(all))out.push({kind:'transfer',strong:true});
 { // Invoices and credit notes with this amount: still open, or already marked paid (then the link only ties them).
  const inv=invoices.filter(i=>(i.status==='paid'||(i.status==='sent'&&!i.credited_by))&&!linked.has(i.id)&&i.total?.gross===r.amount).map(i=>{
   const words=String(i.client_snapshot?.name||'').toLowerCase().split(/[^a-z0-9à-ÿ]+/).filter(w=>w.length>=3&&!['van','der','den'].includes(w));
   return {kind:'invoice',id:i.id,strong:all.includes(String(i.number).toLowerCase())||words.some(w=>String(r.name).toLowerCase().includes(w))};});
  out.push(...inv.sort((a,b)=>b.strong-a.strong));
 }
 const dir=r.amount>0?'in':'out';
 out.push(...entries.filter(e=>e.dir===dir&&e.source!=='invoice'&&e.amount===Math.abs(r.amount)&&!linked.has(e.id)&&daysBetween(e.date,r.date)<=5)
  .sort((a,b)=>daysBetween(a.date,r.date)-daysBetween(b.date,r.date)).map(e=>({kind:'entry',id:e.id,strong:true})));
 const own=!!ruleFor(r,rules);
 // Supermarket and cash: almost always private. Proposed first (not certain), unless an own rule says otherwise.
 if(!own&&r.amount<0&&/albert heijn|\bjumbo\b|\blidl\b|\baldi\b|\bplus\b|\bdirk\b|\bcoop\b|geldmaat|geldautomaat/.test(all))out.unshift({kind:'private',strong:false});
 out.push({kind:'new',...guess(r,{rules}),strong:own});
 return out;
}
module.exports=Object.freeze({parse,cents,day,hashOf,guess,suggest,MAX_ROWS});
