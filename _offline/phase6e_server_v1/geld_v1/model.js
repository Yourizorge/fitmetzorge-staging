'use strict';
// geld_v1 screen helpers (pure): amounts as people type them, labels, periods.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZGeldModel=api;})(globalThis,()=>{
 const MONTHS=['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
 const MAX=999999999;
 // '12,50' '12.50' '1.234,56' '€ 5' -> cents. Refuses 0, negatives and '1,234' (ambiguous).
 function parseEuro(text){
  const s=String(text??'').replace(/€/g,'').replace(/\s+/g,'');
  let euros,cents='';
  let m=/^(\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(s);
  if(m){euros=m[1].replace(/\./g,'');cents=m[2]||'';}
  else if((m=/^(\d+)(?:,(\d{1,2}))?$/.exec(s))||(m=/^(\d+)\.(\d{1,2})$/.exec(s))){euros=m[1];cents=m[2]||'';}
  else return {ok:false};
  const value=Number(euros)*100+Number(cents.padEnd(2,'0')||0);
  if(!Number.isSafeInteger(value)||value<1||value>MAX)return {ok:false};
  return {ok:true,cents:value};
 }
 function euro(c){
  const a=Math.abs(c),whole=String(Math.floor(a/100)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
  return (c<0?'−':'')+'€ '+whole+','+String(a%100).padStart(2,'0');
 }
 // A discount as one negative line: a percentage of the gross total, or a fixed amount.
 // null when it is not a positive whole amount below the total (an invoice never goes to 0 or below).
 function discountLine(lines,d){
  const gross=(lines||[]).reduce((s,l)=>s+l.qty*l.price,0);
  let off;
  if(d?.kind==='pct'){const v=Number(d.value);if(!Number.isFinite(v)||v<=0||v>=100)return null;off=Math.round(gross*v/100);}
  else if(d?.kind==='eur')off=d.cents;
  if(!Number.isSafeInteger(off)||off<1||off>=gross)return null;
  return {text:d.kind==='pct'?`Korting ${String(d.value).replace('.',',')}%`:'Korting',qty:1,price:-off};
 }
 const periodLabel=p=>p.kind==='year'?String(p.year):p.kind==='quarter'?`${p.n}e kwartaal ${p.year}`:`${MONTHS[p.n-1]} ${p.year}`;
 function shiftPeriod(p,d){
  if(p.kind==='year')return {kind:'year',year:p.year+d};
  const per=p.kind==='quarter'?4:12;let n=p.n+d,y=p.year;while(n<1){n+=per;y--;}while(n>per){n-=per;y++;}
  return {kind:p.kind,year:y,n};
 }
 function periodFor(date,kind){
  const y=Number(date.slice(0,4)),m=Number(date.slice(5,7));
  return kind==='year'?{kind,year:y}:kind==='quarter'?{kind,year:y,n:Math.ceil(m/3)}:{kind,year:y,n:m};
 }
 // Wissel van periodesoort: blijf bij vandaag als die in de getoonde periode valt, anders bij het dichtstbijzijnde eind.
 function periodSwitch(p,kind,today){
  const sm=p.kind==='year'?1:p.kind==='quarter'?p.n*3-2:p.n,em=p.kind==='year'?12:p.kind==='quarter'?p.n*3:p.n;
  const pad=n=>String(n).padStart(2,'0'),from=`${p.year}-${pad(sm)}-01`,to=`${p.year}-${pad(em)}-31`;
  return periodFor(today<from?from:today>to?to:today,kind);
 }
 // Btw gaat per kwartaal: kies je daar Jaar of Maand, dan ga je naar het scherm dat die periode toont.
 const viewForKind=(view,kind)=>view==='btw'&&kind!=='quarter'?(kind==='year'?'jaar':'overzicht'):view;
 const longDate=d=>`${Number(d.slice(8,10))} ${MONTHS[Number(d.slice(5,7))-1]} ${d.slice(0,4)}`;
 const SHORT=['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
 const shortDate=d=>`${Number(d.slice(8,10))} ${SHORT[Number(d.slice(5,7))-1]}`;
 const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(Date.now());
 return {parseEuro,euro,discountLine,periodLabel,shiftPeriod,periodFor,periodSwitch,viewForKind,longDate,shortDate,today,MONTHS,SHORT};
});
