'use strict';
// geld_v1 rekenregels (pure). Bedragen in hele centen; datums als 'YYYY-MM-DD'
// (kalenderdag Europe/Amsterdam), zodat kwartaalgrenzen niet van tijdzones afhangen.
const MODES=Object.freeze(['nl21','nl9','none','eu_reverse','noneu_reverse']);
const C=(dir,mode,label)=>Object.freeze({dir,mode,label});
const CATEGORIES=Object.freeze({
 app_abonnement:C('in','nl21','App-abonnementen'),pt:C('in','nl21','Personal training'),overig_in:C('in','nl21','Overige inkomsten'),
 huur:C('out','nl21','Zaal of huur'),materiaal:C('out','nl21','Materiaal en apparatuur'),telefoon:C('out','nl21','Telefoon en internet'),
 software:C('out','nl21','Software en apps'),ai:C('out','noneu_reverse','AI-kosten'),reclame:C('out','nl21','Reclame'),
 opleiding:C('out','nl21','Opleiding'),reis_ov:C('out','nl9','Openbaar vervoer'),verzekering:C('out','none','Verzekering'),
 bank:C('out','none','Bankkosten'),stripe:C('out','none','Stripe-kosten'),overig_uit:C('out','nl21','Overige kosten'),
 // A large purchase: the btw is reclaimed now, the price is written off (bezittingen), so it is no cost in the year report.
 investering:C('out','nl21','Bezitting (vanaf € 450 zonder btw)')
});
// Half away from zero, also for negative amounts (refunds, credit invoices).
const round=x=>Math.sign(x)*Math.round(Math.abs(x));
const reverse=mode=>mode==='eu_reverse'||mode==='noneu_reverse';

function vatOf(amount,mode){
 if(reverse(mode))return {gross:amount,net:amount,vat:round(amount*21/100),reverse:true};
 const vat=mode==='nl21'?round(amount*21/121):mode==='nl9'?round(amount*9/109):0;
 return {gross:amount,net:amount-vat,vat,reverse:false};
}
// The App and PT share of one entry; PT gets the remainder so both add up exactly.
function parts(e){
 const v=vatOf(e.amount,e.mode),share=e.part==='app'?100:e.part==='pt'?0:e.share_app;
 const app={gross:round(v.gross*share/100),vat:round(v.vat*share/100)};
 return {app,pt:{gross:v.gross-app.gross,vat:v.vat-app.vat}};
}
const pad=n=>String(n).padStart(2,'0');
const lastDay=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate();
function months(p){return p.kind==='year'?[1,12]:p.kind==='quarter'?[p.n*3-2,p.n*3]:[p.n,p.n];}
function periodRange(p){const [a,b]=months(p);return {from:`${p.year}-${pad(a)}-01`,to:`${p.year}-${pad(b)}-${pad(lastDay(p.year,b))}`};}
function inPeriod(date,p){const r=periodRange(p);return date>=r.from&&date<=r.to;}
function periodOf(date,kind){
 const y=Number(date.slice(0,4)),m=Number(date.slice(5,7));
 return kind==='year'?{kind,year:y}:kind==='quarter'?{kind,year:y,n:Math.ceil(m/3)}:{kind,year:y,n:m};
}
function deadline(p){
 if(p.kind==='year')return `${p.year+1}-03-31`; // jaaraangifte
 const end=months(p)[1];let y=p.year,m=end+1;if(m>12){m=1;y++;}
 return `${y}-${pad(m)}-${pad(lastDay(y,m))}`;
}
function side(e,s){const p=parts(e);return s==='app'?p.app:s==='pt'?p.pt:{gross:p.app.gross+p.pt.gross,vat:p.app.vat+p.pt.vat};}
function summary(entries,s,period){
 let inn=0,out=0,vat=0,count=0;
 for(const e of entries){if(!inPeriod(e.date,period))continue;count++;
  const x=side(e,s);
  if(e.dir==='in'){inn+=x.gross;vat+=x.vat;}
  else{out+=x.gross;if(!reverse(e.mode))vat-=x.vat;} // reverse charge: owed and deducted, nets to 0
 }
 return {in:inn,out,vat,left:inn-out-vat,count};
}
function vatReturn(entries,period){
 const r={r1a:{base:0,vat:0},r1b:{base:0,vat:0},r1e:{base:0},r4a:{base:0,vat:0},r4b:{base:0,vat:0},r5b:0,total:0};
 for(const e of entries){if(!inPeriod(e.date,period))continue;const v=vatOf(e.amount,e.mode);
  if(e.dir==='in'){const box=e.mode==='nl21'?r.r1a:e.mode==='nl9'?r.r1b:null;
   if(box){box.base+=v.net;box.vat+=v.vat;}else r.r1e.base+=v.gross;}
  else{if(e.mode==='noneu_reverse'){r.r4a.base+=v.net;r.r4a.vat+=v.vat;}
   else if(e.mode==='eu_reverse'){r.r4b.base+=v.net;r.r4b.vat+=v.vat;}
   r.r5b+=v.vat;}
 }
 r.total=r.r1a.vat+r.r1b.vat+r.r4a.vat+r.r4b.vat-r.r5b;
 // What goes in the form: whole euros, in the owner's favour (owed amounts down, 5b up);
 // the amount to pay follows from those rounded vakjes, as in the Belastingdienst portal.
 const down=c=>Math.floor(c/100)*100,up=c=>Math.ceil(c/100)*100,b=x=>({base:down(x.base),vat:down(x.vat)});
 const f={r1a:b(r.r1a),r1b:b(r.r1b),r1e:{base:down(r.r1e.base)},r4a:b(r.r4a),r4b:b(r.r4b),r5b:up(r.r5b)};
 f.total=f.r1a.vat+f.r1b.vat+f.r4a.vat+f.r4b.vat-f.r5b;
 r.filed=f;
 return r;
}
function trips(list,period,rate){const km=list.filter(t=>inPeriod(t.date,period)).reduce((s,t)=>s+t.km,0);return {km,amount:km*rate};}
module.exports=Object.freeze({MODES,CATEGORIES,round,vatOf,parts,periodRange,inPeriod,periodOf,deadline,summary,vatReturn,trips});
