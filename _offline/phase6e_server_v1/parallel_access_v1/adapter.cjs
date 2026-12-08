'use strict';
// Local/synthetic projection only. The caller must independently select expected.
// A digest proves equality, never issuer authority, authentication or a grant.
const {createHash}=require('node:crypto');
const account=require('../account_center.cjs');
const reminders=require('../reminder_policy.cjs');
const MIN=Date.UTC(2000,0,1), MAX=Date.UTC(2101,0,1);
const keys=(value,names)=>value!==null&&typeof value==='object'&&
  Object.getPrototypeOf(value)===Object.prototype&&
  Reflect.ownKeys(value).length===names.length&&names.every(name=>{
    const d=Object.getOwnPropertyDescriptor(value,name);return d&&d.enumerable&&Object.hasOwn(d,'value');
  });
const text=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const version=x=>Number.isSafeInteger(x)&&x>0;
const stamp=x=>Number.isSafeInteger(x)&&x>=MIN&&x<MAX;
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function freeze(value){if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;}
function canonical(value){
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  if(value!==null&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
  return JSON.stringify(value);
}
function validEnvelope(e){
  if(!keys(e,['scope','issuedAt','expiresAt','source'])||
    !keys(e.scope,['synthetic_only','actor','workspace'])||e.scope.synthetic_only!==true||
    !text(e.scope.actor)||!text(e.scope.workspace)||!stamp(e.issuedAt)||!stamp(e.expiresAt)||e.expiresAt<=e.issuedAt)return false;
  const s=e.source;
  if(!keys(s,['id','version','synthetic_only','verified','grants'])||!text(s.id)||!version(s.version)||
    s.synthetic_only!==true||s.verified!==true||!Array.isArray(s.grants)||s.grants.length>64||
    Object.getPrototypeOf(s.grants)!==Array.prototype||Reflect.ownKeys(s.grants).length!==s.grants.length+1)return false;
  for(let i=0;i<s.grants.length;i++){
    const d=Object.getOwnPropertyDescriptor(s.grants,String(i));if(!d||!Object.hasOwn(d,'value'))return false;
    const g=d.value;
    if(!keys(g,['id','kind','tier','start','end','revoked'])||!text(g.id)||!text(g.kind)||
      !['free','pro','ai'].includes(g.tier)||!stamp(g.start)||!stamp(g.end)||g.end<=g.start||typeof g.revoked!=='boolean')return false;
  }
  return true;
}
// Fixture/producer utility. Calling this does NOT admit a source.
function digest(envelope){
  if(!validEnvelope(envelope))throw new Error('source_shape_invalid');
  return createHash('sha256').update(canonical(envelope),'utf8').digest('hex');
}
const flags=Object.freeze({read_only:true,synthetic_only:true,server_authorized:false,
  external_ai_enabled:false,payment_action_allowed:false,trial_creation_allowed:false,
  automatic_renewal:false,storage_written:false,history_modified:false});
function project({envelope=null,expected=null,now,preferences}={}){
  const unknown=reason=>freeze({...flags,status:'UNKNOWN',reason,tier:null,projection:null,trial_notice:null});
  if(!stamp(now))return unknown('clock_invalid');
  if(!keys(expected,['actor','workspace','sourceId','version','sha256'])||!text(expected.actor)||
    !text(expected.workspace)||!text(expected.sourceId)||!version(expected.version)||!hex(expected.sha256))return unknown('expected_binding_missing_or_invalid');
  if(envelope===null)return unknown('source_missing');
  if(!validEnvelope(envelope))return unknown('source_shape_invalid');
  if(envelope.scope.actor!==expected.actor)return unknown('actor_mismatch');
  if(envelope.scope.workspace!==expected.workspace)return unknown('workspace_mismatch');
  const s=envelope.source;
  if(s.id!==expected.sourceId)return unknown('source_id_mismatch');
  if(s.version<expected.version)return unknown('source_stale');
  if(s.version>expected.version)return unknown('source_version_unselected');
  if(digest(envelope)!==expected.sha256)return unknown('source_content_conflict');
  if(now<envelope.issuedAt)return unknown('source_not_yet_valid');
  if(now>=envelope.expiresAt)return unknown('source_expired');
  // Existing access code owns duration, priority, notices, expiry and fallback.
  const projection=account.access(s,now);
  if(projection.status!=='verified_synthetic')return unknown('entitlement_policy_invalid');
  let trialNotice;
  try{trialNotice=reminders.finalTrialDay({preferences,entitlementSource:s,now});}
  catch{trialNotice={visible:false,reason:'preferences_invalid',automatic_actions_allowed:false};}
  // A future fallback is a conditional calculation over THIS snapshot, not a
  // cached right. Never serve it in place of a fresh project() at that time.
  return freeze({...flags,status:'PROJECTED_SYNTHETIC',reason:'matching_current_synthetic_source',
    tier:projection.policy.tier,evaluated_at:now,
    binding:{...expected,issuedAt:envelope.issuedAt,expiresAt:envelope.expiresAt},
    projection,trial_notice:trialNotice,fallback_is_snapshot_projection:true});
}
module.exports=Object.freeze({project,digest});
