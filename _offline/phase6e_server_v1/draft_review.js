(function(root){
'use strict';
const Q=typeof module==='object'?require('./draft_queue.js'):root.FMZDraftQueue;
// A changed GET is not a rejection of the old POST. Only its confirmed,
// exact version_conflict permits review; unknown commits keep the old key.
const grants=new WeakMap(),plans=new WeakMap();
async function conflict(envelope,error){
 if(error?.confirmed!==true||error.message!=='version_conflict')return null;
 const e=await Q.checked(envelope);
 if(e.payload.request.action!=='recovery')return null;
 const grant=Object.freeze({});grants.set(grant,e.hash);return grant;
}
function rowFor(e,view){
 const rows=view.state.recovery?.rows;
 if(!Array.isArray(rows))throw Error('draft_review_source');
 const matches=rows.filter(r=>r.id===e.payload.request.data.id);
 if(matches.length!==1)throw Error('draft_review_source');
 const row=matches[0],max=row.metric==='sleep'?1440:10,min=row.metric==='sleep'?0:1;
 // These are the existing recovery metrics, not new interpretation rules.
 if(!['sleep','recovery'].includes(row.metric)||!Number.isSafeInteger(row.version)||row.version<0)throw Error('draft_review_source');
 for(const value of [row.value,e.payload.request.data.value])if(value!==null&&(!Number.isSafeInteger(value)||value<min||value>max))throw Error('draft_review_source');
 if(!Number.isSafeInteger(row.day)||!Number.isFinite(new Date(row.day).getTime())||row.unit!==(row.metric==='sleep'?'min':'score_1_10'))throw Error('draft_review_source');
 return {id:row.id,metric:row.metric,day:row.day,unit:row.unit,version:row.version,value:row.value};
}
async function compare(envelope,view,grant){
 const e=await Q.checked(envelope);view=structuredClone(view);
 if(grants.get(grant)!==e.hash)throw Error('draft_review_unconfirmed');
 if(await Q.inspect(e,view)!=='changed'||view.version<=e.payload.version)throw Error('draft_review_changed');
 const row=rowFor(e,view);
 const boundary=await Q.create(view,{...e.payload,version:view.version,request:{action:'recovery',data:{id:row.id,version:row.version,value:e.payload.request.data.value}}});
 const plan=Object.freeze({metric:row.metric,day:row.day,stored:row.value,draft:e.payload.request.data.value,version:view.version});
 plans.set(plan,{e,boundary,row,grant});return plan;
}
async function rebase(plan,latest,requestId){
 latest=structuredClone(latest);
 const saved=plans.get(plan);if(!saved)throw Error('draft_review_unconfirmed');
 const again=await compare(saved.e,latest,saved.grant),next=plans.get(again);
 if(next.boundary.hash!==saved.boundary.hash||JSON.stringify(next.row)!==JSON.stringify(saved.row))throw Error('draft_review_changed');
 if(requestId===saved.e.payload.request_id)throw Error('draft_review_request');
 return Q.create(latest,{...next.boundary.payload,request_id:requestId});
}
const api={conflict,compare,rebase};
if(typeof module==='object')module.exports=api;else root.FMZDraftReview=api;
})(globalThis);
