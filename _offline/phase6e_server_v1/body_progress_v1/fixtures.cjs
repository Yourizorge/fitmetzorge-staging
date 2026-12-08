'use strict';
// Only bounded fictional readings, never taken from intake or real member records.
const {sourceHash,MEASURE_FIELDS}=require('./adapter.cjs');
function fromView(view,options){
  const s=view?.state;
  if(!options||Object.keys(options).length!==1||typeof options.session!=='string'||!options.session||options.session.length>160||
    view?.role!=='member'||view.hosted!==false||view.durable!==false||view.capabilities?.registration12!==false||
    s?.synthetic_only!==true||s.server_candidate!==true||!['A','B'].includes(s.route)||
    typeof view.actor!=='string'||!view.actor||typeof view.workspace!=='string'||!view.workspace||
    !Number.isSafeInteger(view.version)||view.version<0||view.version>=Number.MAX_SAFE_INTEGER||view.version!==s.revision||
    !Number.isSafeInteger(s.clock)||s.clock<0||!['metric','imperial'].includes(s.preferences?.units)||
    typeof s.consent!=='boolean'||!(s.consentExpires===null||Number.isSafeInteger(s.consentExpires)))throw Error('fixture_scope');
  const observedAt=s.clock,today=new Date(observedAt).toISOString().slice(0,10),midnight=Date.parse(today+'T00:00:00Z');
  const date=days=>new Date(midnight-days*86400000).toISOString().slice(0,10);
  const updated=days=>new Date(midnight-days*86400000+12*3600000).toISOString();
  const weight=(suffix,days,weight_kg)=>({id:'b0000000-0000-4000-8000-'+suffix,log_date:date(days),updated_at:updated(days),weight_kg,notes:null});
  const measurement=(suffix,days,values)=>({id:'c0000000-0000-4000-8000-'+suffix,log_date:date(days),updated_at:updated(days),
    ...Object.fromEntries(MEASURE_FIELDS.map(f=>[f,null])),...values,notes:null});
  const consent=s.consent===true&&(s.consentExpires===null||s.consentExpires>observedAt);
  const source={synthetic_only:true,role:'member',id:'phase5-body-progress-v1',contract:'20260901-phase5-unit-switch1',
    version:view.version+1,actor:view.actor,workspace:view.workspace,session:options.session,viewVersion:view.version,observedAt,consent,
    dashboard:{access:'free',history_window_days:30,history_locked:false,timezone_name:'UTC',unit_system:s.preferences.units,
      today,window_start:date(29),window_end:today,
      weights:[weight('000000000001',2,75.5),weight('000000000002',1,75.25)],
      measurements:[measurement('000000000001',2,{waist_cm:82,chest_cm:96,hips_cm:98}),
        measurement('000000000002',1,{waist_cm:81.5,upper_arm_left_cm:31,upper_arm_right_cm:31.5,thigh_left_cm:52,thigh_right_cm:52.5})]}};
  const expected={actor:view.actor,workspace:view.workspace,session:options.session,viewVersion:view.version,sourceVersion:source.version,
    sourceHash:sourceHash(source),now:observedAt,consent};
  return {source,expected};
}
module.exports=Object.freeze({fromView});
