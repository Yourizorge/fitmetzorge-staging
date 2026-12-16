'use strict';
// Optional synthetic, process-memory sidecar. Never a real reward grant or storage.
const L=require('./rewards_ledger.cjs');
const exact=(x,n)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...n].sort().join('|');
function create(model,{now=()=>Date.now()}={}){
 const ledgers=new Map(),blocked=new Set(),notifications=new Map(),seededWorkspaces=new Set(),excludedSources=new Set();
 function rememberSeeds(v){
  if(seededWorkspaces.has(v.workspace)||v.capabilities.journey12)return;
  seededWorkspaces.add(v.workspace);
  for(const row of v.state.recovery?.rows||[])if(row.value!==null)
   excludedSources.add(v.workspace+':'+row.id);
 }
 const display=(s,time)=>({...L.view(s,time),storage:'process_memory',availability:{meals:false,own_workouts:false,workouts:true,checkins:true}});
 function viewFor(account,body){
  if(!model.accounts.includes(account))throw Error('login_required');
  const v=model.views(account).find(x=>x.workspace===body?.workspace);
  if(!v||v.role!=='member'||v.version!==body.version)throw Error('reward_scope');
  rememberSeeds(v);
  return v;
 }
 function ledger(actor){if(blocked.has(actor))throw Error('reward_unverified');return ledgers.get(actor)||L.initial({actor,zone:null});}
 function perform(account,body){
  if(!exact(body,['workspace','version','operation','input']))throw Error('reward_payload');
  const v=viewFor(account,body),time=now();let s=ledger(v.actor);
  if(body.operation==='rewards_read'){if(!exact(body.input,[]))throw Error('reward_payload');return display(s,time);}
  if(body.operation==='rewards_receipt'){
   if(!exact(body.input,['requestId'])||typeof body.input.requestId!=='string')throw Error('reward_payload');
   const n=notifications.get(v.actor+':'+body.input.requestId);
   return {synthetic_only:true,actor:v.actor,workspace:v.workspace,version:v.version,requestId:body.input.requestId,
    badgeIds:n&&n.workspace===v.workspace&&n.version===v.version?[...n.badgeIds]:[]};
  }
  if(v.state.consent!==true)throw Error('consent');
  if(body.operation==='rewards_open'){
   if(!exact(body.input,['requestId']))throw Error('reward_payload');
   s=L.open(s,{actor:v.actor,requestId:body.input.requestId},time);
  }else if(body.operation==='rewards_zone'){
   if(!exact(body.input,['zone','requestId']))throw Error('reward_payload');
   s=L.chooseZone(s,{actor:v.actor,zone:body.input.zone},time);
   s=L.open(s,{actor:v.actor,requestId:body.input.requestId},time);
  }else throw Error('reward_scope');
  ledgers.set(v.actor,s);return display(s,time);
 }
 function after(account,before,body,ack){
  // Called only by the fixture server, never by a browser-authority payload.
  if(ack?.idempotent===true||!before||before.role!=='member')return;
  const actor=before.actor;
  try{
   rememberSeeds(before);
   const after=model.views(account).find(x=>x.workspace===before.workspace);
   if(!after||after.actor!==actor||body.workspace!==before.workspace||body.version!==before.version||ack.version!==after.version)throw Error('reward_binding');
   if(after.version===before.version)return;
   if(after.version!==before.version+1)throw Error('reward_version');
   if(after.state.consent!==true)return;
   const a=body.request.action,time=now();let event=null;
   if(a==='finish12'&&before.capabilities.journey12&&after.state.session12.status==='finished'&&after.state.session12.closures.length===before.state.session12.closures.length+1){
    // This historical workspace is ONE session. Reopening/correcting it cannot
    // create a second distinct workout merely through a new registration hash.
    event={category:'workouts',id:before.workspace,revision:after.version,valid:true};
   }else if(a==='start12'&&before.capabilities.journey12&&before.state.session12.status==='finished'){
    event={category:'workouts',id:before.workspace,revision:after.version,valid:false};
   }else if(a==='recovery'){
    const row=after.state.recovery.rows.find(x=>x.id===body.request.data.id),old=before.state.recovery.rows.find(x=>x.id===body.request.data.id);
    if(!row||!old||row.version!==old.version+1)throw Error('reward_source');
    event={category:'checkins',id:before.workspace+':'+row.id,revision:row.version,valid:row.value!==null};
    if(excludedSources.has(event.id))return;
   }
   if(!event)return;
   const old=ledger(actor);
   // Clearing a pre-seeded fixture row never counted by this sidecar is not a
   // deletion of an earned source and must not invent one or block future rewards.
   if(!event.valid&&!old.sources.some(x=>x.category===event.category&&x.id===event.id))return;
   const known=new Set(L.view(old,time).badges.filter(x=>x.earned).map(x=>x.id));
   const s=L.record(old,{actor,...event,at:time},time);
   const badgeIds=L.view(s,time).badges.filter(x=>x.earned&&!known.has(x.id)).map(x=>x.id);
   ledgers.set(actor,s);
   notifications.set(actor+':'+body.request_id,{workspace:before.workspace,version:after.version,badgeIds});
  }catch{blocked.add(actor);} // No successful reward claim after uncertain source.
 }
 const api={perform,after};registry.set(model,api);return api;
}
// Youri AI notifications read earned badges (milestones) of the same model.
const registry=new WeakMap();
const forModel=model=>registry.get(model)||null;
module.exports={create,forModel};
