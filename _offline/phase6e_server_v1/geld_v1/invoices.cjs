'use strict';
// geld_v1 factuurregels (pure). Prijzen inclusief btw, in centen.
// Nummer FMZ-JJJJ-n: oplopend zonder gaten per jaar; concepten hebben geen nummer;
// een verstuurde factuur wordt nooit gewijzigd, alleen gecrediteerd.
const {round}=require('./tax.cjs');
function totals(lines,vatRate){
 const gross=lines.reduce((s,l)=>s+l.qty*l.price,0);
 const vat=round(gross*vatRate/(100+vatRate));
 return {gross,net:gross-vat,vat};
}
function nextNumber(prefix,year,startN,issued){
 const head=`${prefix}-${year}-`;let max=startN-1;
 for(const n of issued){if(!n.startsWith(head))continue;const k=Number(n.slice(head.length));if(Number.isSafeInteger(k)&&k>max)max=k;}
 return head+(max+1);
}
function status(inv,today){
 if(inv.status==='draft')return 'concept';
 if(inv.credited_by)return 'gecrediteerd';
 if(inv.status==='paid')return 'betaald';
 return inv.due<today&&!inv.credit_of?'te_laat':'open'; // a credit note is never late
}
function creditOf(inv,id,today){
 return {id,number:null,client:inv.client,client_snapshot:{...inv.client_snapshot},date:today,due:today,
  lines:inv.lines.map(l=>({text:`Creditering van ${inv.number}: ${l.text}`.slice(0,120),qty:l.qty,price:-l.price})),
  vat_rate:inv.vat_rate,status:'draft',paid_on:null,credit_of:inv.id,credited_by:null,sent_at:null};
}
const pad=n=>String(n).padStart(2,'0');
const parse=d=>[Number(d.slice(0,4)),Number(d.slice(5,7)),Number(d.slice(8,10))];
const fmt=dt=>`${dt.getUTCFullYear()}-${pad(dt.getUTCMonth()+1)}-${pad(dt.getUTCDate())}`;
function addDays(date,n){const [y,m,d]=parse(date);return fmt(new Date(Date.UTC(y,m-1,d+n)));}
function nextDate(date,cycle,anchor){
 if(cycle==='4w')return addDays(date,28);
 let [y,m]=parse(date);m++;if(m>12){m=1;y++;}
 const last=new Date(Date.UTC(y,m,0)).getUTCDate();
 return `${y}-${pad(m)}-${pad(Math.min(anchor,last))}`;
}
function dueRecurring(clients,today){return clients.filter(c=>c.package&&c.package.next<=today).map(c=>({clientId:c.id,date:c.package.next}));}
module.exports=Object.freeze({totals,nextNumber,status,creditOf,nextDate,dueRecurring,addDays});
