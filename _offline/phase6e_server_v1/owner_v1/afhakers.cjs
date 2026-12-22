'use strict';
// owner_v1: "Wie haakt af" and "Proef loopt deze week af" (wens-meldingen, approved by Youri 2026-12-22), shown on
// #eigenaar/week. Owner only.
//  - Wie haakt af: members and PT clients with nothing logged or trained for 7+ days, with their last activity.
//    What happens next is shown per person, nothing is sent from here:
//      PT client: the PT-assistent makes a short concept ('stil') that Youri sends/edits/throws away on the same page
//                 (only with data sharing + AI consent; else Youri writes himself);
//      Youri AI (tier 'ai', not PT): the AI coach sends one friendly nudge itself (duwtjes 'stil', at most 1 per 14 days);
//      other members: no automatic action.
//  - Proef loopt deze week af: members whose 30-day trial ends within 7 days.
// Health data never shows here: only names, package, days and dates.
const S=require('../member_v1/store.cjs'),D=require('../youri_coach_v1/duwtjes.cjs');
const OPS=Object.freeze(['owner_afhakers']);
const DAY=864e5,QUIET=7,TRIAL_DAYS=30;
const amsDay=ms=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);
const isDay=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
const diff=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/DAY);
const KIND={'Personal Coaching':'pt','Youri AI':'ai'};

// members(): rows of coach_members ({member,name,plan,since,trial_end,last_active}); clients(): [{member,consent}] of PT.
function create({store,members=async()=>[],clients=async()=>[],ownerActor,now=()=>Date.now()}){
 async function overview(){
  const t=now(),today=amsDay(t),rows=await members(),pts=new Map((await clients().catch(()=>[])).map(c=>[c.member,!!c.consent]));
  const stil=[],proef=[];
  for(const r of rows){
   if(!r||!S.KEY.test(String(r.member))||r.member===ownerActor)continue;
   const soort=pts.has(r.member)?'pt':KIND[r.plan]||'lid';
   // Trial ending within 7 days (still running).
   if(Number.isFinite(r.trial_end)&&r.trial_end>t&&r.trial_end-t<=7*DAY)
    proef.push({member:r.member,name:r.name,plan:r.plan,end:amsDay(r.trial_end),daysLeft:Math.max(1,Math.ceil((r.trial_end-t)/DAY))});
   let doc=null;try{doc=await store.load(r.member);}catch{doc=null;}
   const last=[r.last_active,doc?D.lastActive(doc):null].filter(isDay).sort().at(-1)||null;
   // Start of membership: known start, or the trial start; never-active members count from there.
   const start=isDay(r.since)?r.since:Number.isFinite(r.since)?amsDay(r.since):Number.isFinite(r.trial_end)?amsDay(r.trial_end-TRIAL_DAYS*DAY):null;
   const from=last||start;if(!from)continue;
   const days=diff(from,today);if(days<QUIET)continue;
   let actie='geen';
   if(soort==='pt'){
    const drafts=Array.isArray(doc?.assistent?.drafts)?doc.assistent.drafts:[];
    actie=!pts.get(r.member)?'geen_inzage':!doc?.ai?.consent?'geen_toestemming':drafts.some(x=>x.kind==='stil'&&x.msg==='open')?'concept_klaar'
     :drafts.some(x=>x.kind==='stil'&&x.msg==='sent'&&t-x.at<QUIET*DAY)?'concept_verstuurd':'concept_volgt';
   }else if(soort==='ai'){
    const n=(Array.isArray(doc?.nudges)?doc.nudges:[]).filter(x=>x.kind==='stil').at(-1);
    actie=!doc?.ai?.consent?'geen_toestemming':n&&t-n.at<14*DAY?'duwtje_verstuurd':'duwtje_volgt';
    if(actie==='duwtje_verstuurd')stil.push({member:r.member,name:r.name,soort,plan:r.plan,lastActive:last,days,actie,duwtje:amsDay(n.at)});
   }
   if(actie!=='duwtje_verstuurd')stil.push({member:r.member,name:r.name,soort,plan:r.plan,lastActive:last,days,actie});
  }
  stil.sort((a,b)=>b.days-a.days||a.name.localeCompare(b.name));proef.sort((a,b)=>a.daysLeft-b.daysLeft||a.name.localeCompare(b.name));
  return {ok:true,today,stil,proef};
 }
 async function handle(actor,body){
  if(!OPS.includes(body?.operation))return {ok:false,code:'request_invalid'};
  if(actor!==ownerActor)return {ok:false,code:'owner_only'};
  try{return await overview();}catch{return {ok:false,code:'store_unavailable'};}
 }
 return Object.freeze({OPS,handle,overview});
}
module.exports=Object.freeze({OPS,create});
