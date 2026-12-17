'use strict';
// geld_v1 jaaroverzicht and bezittingen (pure). Amounts in cents, dates 'YYYY-MM-DD'.
// Afschrijving: (prijs − restwaarde) gelijk verdeeld over de maanden, te beginnen in de maand
// van aankoop; weg/verkocht = vanaf die maand niet meer. Rounded cumulatively, so the years add
// up to exactly prijs − restwaarde.
const T=require('./tax.cjs');
const idx=d=>Number(d.slice(0,4))*12+Number(d.slice(5,7))-1;
function monthsUsed(a,throughIdx){ // months written off up to and including month index throughIdx
 const start=idx(a.date),total=a.years*12;
 let end=start+total-1;if(a.gone)end=Math.min(end,idx(a.gone)-1);
 return Math.max(0,Math.min(end,throughIdx)-start+1);
}
const cum=(a,k)=>Math.round((a.price-a.rest)*k/(a.years*12));
function depreciation(a,year){return cum(a,monthsUsed(a,year*12+11))-cum(a,monthsUsed(a,year*12-1));}
function value(a,year){
 if(a.gone&&Number(a.gone.slice(0,4))<=year)return 0;
 if(Number(a.date.slice(0,4))>year)return 0;
 return a.price-cum(a,monthsUsed(a,year*12+11));
}
// Part of an amount for one side (app / pt / all), like tax.parts.
function share(amount,x,side){if(side==='all')return amount;const p=T.parts({amount,mode:'none',part:x.part,share_app:x.share_app});return p[side].gross;}
function netOf(e,side){
 const p=T.parts(e),x=side==='all'?{gross:p.app.gross+p.pt.gross,vat:p.app.vat+p.pt.vat}:p[side];
 return x.gross-(e.mode==='eu_reverse'||e.mode==='noneu_reverse'?0:x.vat);
}
function report({entries,trips,assets,year,side,kmRate}){
 const inYear=d=>d.slice(0,4)===String(year);
 let omzet=0,kosten=0;
 for(const e of entries){if(!inYear(e.date)||e.category==='investering')continue;const n=netOf(e,side);if(e.dir==='in')omzet+=n;else kosten+=n;}
 const afschrijving=assets.reduce((s,a)=>s+share(depreciation(a,year),a,side),0);
 const km=trips.filter(t=>inYear(t.date)).reduce((s,t)=>s+share(t.km,t,side),0);
 const kmAftrek=km*kmRate;
 const invested=assets.filter(a=>inYear(a.date)).reduce((s,a)=>s+share(a.price,a,side),0);
 return {year,side,omzet,kosten,afschrijving,km,kmAftrek,winst:omzet-kosten-afschrijving-kmAftrek,invested};
}
// Binnen / uit per month (with btw, as on the bank), the last n months up to and including ym.
function months(entries,side,ym,n){
 const end=Number(ym.slice(0,4))*12+Number(ym.slice(5,7))-1,out=[];
 for(let i=end-n+1;i<=end;i++){const y=Math.floor(i/12),m=i%12+1;out.push({ym:`${y}-${String(m).padStart(2,'0')}`,in:0,out:0});}
 for(const e of entries){const k=out.find(x=>x.ym===e.date.slice(0,7));if(!k)continue;
  const p=T.parts(e),g=side==='all'?p.app.gross+p.pt.gross:p[side].gross;k[e.dir]+=g;}
 return out;
}
module.exports=Object.freeze({depreciation,value,report,months});
