'use strict';
// Youri AI feature gate. Reuses the existing read-only access adapter
// (parallel_access_v1 -> account_center -> access_policy). It never grants,
// creates trials or starts billing. Anything other than a verified, current
// synthetic 'ai' tier projection is LOCKED; unknown is never treated as access.
const A=require('../parallel_access_v1/adapter.cjs');

// Order matters: entitlement first (paid feature), then consent, safety,
// route and workspace scope. Each reason maps to fixed UI copy.
// allowRouteA (day coaching, owner decision OB-9): a PT client may confirm a
// ONE-DAY change themselves; permanent plan changes stay with the trainer.
// Slice-1 callers keep the original Route A block (default false).
function gate({view,envelope=null,expected=null,now,allowRouteA=false}){
 const locked=(reason,extra={})=>Object.freeze({status:'locked',reason,tier:null,...extra});
 const blocked=(reason,tier)=>Object.freeze({status:'blocked',reason,tier});
 if(!view||view.role!=='member')return locked('not_member');
 // The registratie12 workout workspace is not a plan workspace. The durable
 // local backend omits the flag on plan workspaces instead of sending false.
 if(view.capabilities?.registration12===true)return locked('unsupported_workspace');
 const access=A.project({envelope,expected,now,preferences:null});
 if(access.status!=='PROJECTED_SYNTHETIC')return locked('entitlement_unknown',{detail:access.reason});
 if(access.tier!=='ai')return locked('entitlement_not_ai',{detail:access.tier});
 const s=view.state;
 if(s?.consent!==true)return blocked('consent','ai');
 // Existing health latch: no physical proposals at all (Decision 0033/D1).
 if(s.healthLatch===true)return blocked('safety','ai');
 // Route A plans carry no rule-bound timing; Youri may not pick a rule itself
 // (Decision 0047 W1). Slice 1 therefore offers nothing for PT clients yet.
 if(s.route!=='B'&&!(allowRouteA&&s.route==='A'))return blocked('route_a_not_in_slice1','ai');
 const trial=access.projection?.trial;
 return Object.freeze({status:'available',reason:'entitlement_ai',tier:'ai',route:s.route,
  trial:trial?{status:trial.status,end:trial.end}:null,source_version:access.projection.source.version});
}
module.exports=Object.freeze({gate});
