'use strict';
// billing_v1/dagen.cjs: gratis dagen op onze eigen server, zonder Stripe (Youri 2026-12-26). Bron: een cadeaucode van Youri,
// loyaliteit of een uitgenodigde vriend. De dagen staan eerst in de spaarpot (day_bank) en worden pas toegang (grant, soort
// 'referral') als er niets loopt dat minstens zo goed is. Zo raakt niemand dagen kwijt die toch al betaald zijn.
// Puur: geen I/O. De winkels rekenen altijd de gewone prijs af; dit geeft alleen toegang.
const R=require('./rules.cjs');
const DAY=R.DAY,MAX_DAYS=90,LATE_RENEWAL_MS=DAY;
const REASONS=Object.freeze({code:'cadeaucode',loyalty:'loyaliteit',referral:'vriend uitgenodigd'});
const saved=state=>(state.day_bank||[]).filter(x=>x.status==='saved');

// Heeft het lid nu al minstens dit niveau door iets anders dan de gespaarde dagen (betaald, proef, PT of gekregen van Youri)?
function covered(state,tier,now){
 const good=t=>R.RANK[t]>=R.RANK[tier],own=new Set((state.day_bank||[]).map(x=>'grant-'+x.id));
 // Winkel: een verlengend abonnement kan net over de einddatum zijn voordat de verlenging bij ons binnen is.
 if((state.store_subs||[]).some(s=>['active','grace'].includes(s.status)&&good(s.plan)&&now<s.period_end+(s.auto_renew?LATE_RENEWAL_MS:0)))return true;
 return R.grantsFor(state).some(g=>!own.has(g.id)&&!g.revoked&&good(g.tier)&&g.start<=now&&now<g.end);
}
// Mutaties die de spaarpot gelijktrekken: lopende gratis dagen pauzeren zodra iets anders minstens hetzelfde geeft (de rest
// blijft bewaard), en anders de oudste gespaarde dagen laten ingaan. Er loopt per niveau hooguit één tegelijk.
function settle(state,now){
 const out=[],running=[];let grants=state.grants.length;
 for(const x of (state.day_bank||[]).filter(y=>y.status==='started')){
  const g=state.grants.find(y=>y.id===x.id);if(!g||g.revoked||g.end<=now)continue;
  if(covered(state,x.tier,now)){out.push({op:'bank_pause',id:x.id,days:Math.min(x.days,Math.ceil((g.end-Math.max(now,g.start))/DAY))});grants--;}
  else running.push(x.tier);
 }
 for(const x of [...saved(state)].sort((a,b)=>a.at-b.at)){
  if(covered(state,x.tier,now)||running.some(t=>R.RANK[t]>=R.RANK[x.tier])||grants>=50)continue;
  running.push(x.tier);grants++;
  out.push({op:'grant_put',record:{id:x.id,kind:'referral',tier:x.tier,start:now,end:now+x.days*DAY,revoked:false,reason:REASONS[x.source]}},{op:'bank_start',id:x.id,at:now});
 }
 return out;
}
const entry=({id,source,tier,days,at})=>({id,source,tier,days,at,status:'saved',started_at:null});
const has=(state,id)=>(state.day_bank||[]).some(x=>x.id===id)||state.grants.some(g=>g.id===id);
module.exports=Object.freeze({MAX_DAYS,REASONS,covered,settle,saved,entry,has});
