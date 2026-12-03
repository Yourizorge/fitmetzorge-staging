'use strict';
// Explicit new reminder-only synthetic fixtures. No registry/Auth writes.
// Preview must register these exact names and bind actual view actor/workspace.
const D=require('./domain.cjs'),{DAY,view:entitlementView}=require('./access_policy.cjs');
const CLOCK=Date.UTC(2026,9,1,19),ISSUED=Date.UTC(2026,9,1,18),EXPIRES=Date.UTC(2026,9,2,0);
const kinds={reminderdue:'due',remindertrialfinal:'trial_final',remindertrialbefore:'trial_before',remindertrialexpired:'trial_expired'};
const ACCOUNT_SCENARIOS=Object.freeze(Object.fromEntries(Object.entries(kinds).flatMap(([prefix,kind])=>Array.from({length:6},(_,i)=>[prefix+(i+1),Object.freeze({kind,route:'B',clock:CLOCK})]))));
function seed(s,scenario){
 if(typeof scenario!=='string'||!Object.hasOwn(ACCOUNT_SCENARIOS,scenario))throw Error('reminder_fixture_account');
 const original=D.initial('B');
 // Never reseed a used account, corrected source or an unrelated initial shape.
 if(!s||s.route!=='B'||D.hash(s)!==D.hash(original))throw Error('reminder_fixture_pristine');
 const result=structuredClone(s),kind=ACCOUNT_SCENARIOS[scenario].kind;
 result.clock=CLOCK;result.pair.clock=CLOCK;result.recovery.clock=CLOCK;
 result.pair.revision++;
 for(const x of [result.pair.link,result.pair.training,result.pair.nutrition]){x.at=ISSUED;x.expires=EXPIRES;}
 result.pair.link.version++;result.pair.training.revision++;result.pair.nutrition.revision++;
 result.recovery.sources={version:s.recovery.sources.version+1,issued:ISSUED,expires:EXPIRES};
 result.recovery.agenda.version++;
 result.recovery.agenda.checkin={...result.recovery.agenda.checkin,id:'syn-reminder-checkin-'+scenario,date:'2026-10-01',at:'19:00',origin:'explicit new synthetic reminder appointment; original UTC, not an amended historical claim'};
 // Physical plans, cadence, source rules, records and historical snapshots stay intact.
 result.sourceRevision++;result.sourceGeneration++;
 result.sourceHash=D.hash({pair:result.pair,recovery:result.recovery,records:result.records,health:result.healthLatch});
 result.reminderFixture={id:'reminder-fixture-20261203',version:1,account:scenario,kind,synthetic_only:true,original_initial_sha256:D.hash(s),clock:CLOCK,issuedAt:ISSUED,expiresAt:EXPIRES,original_fixture_rewritten:false,scope:'reminder_only_not_physical_or_medical_validation'};
 if(kind!=='due'){
  const end=kind==='trial_expired'?CLOCK:kind==='trial_before'?Date.UTC(2026,9,2,21):Date.UTC(2026,9,1,21);
  result.accessSource={synthetic_only:true,verified:true,id:'synthetic-entitlement-'+scenario,version:1,
   grants:[{id:'synthetic-trial-'+scenario,kind:'trial',tier:'ai',start:end-30*DAY,end,revoked:false}]};
  entitlementView(result.accessSource,result.clock);
 }
 return result;
}
module.exports=Object.freeze({ACCOUNT_SCENARIOS,CLOCK,ISSUED,EXPIRES,seed});
