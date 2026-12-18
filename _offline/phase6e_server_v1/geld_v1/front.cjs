'use strict';
// geld_v1 wiring for the durable LOCAL front (durable_local_front.cjs). Owner only.
// Created before billing_v1 so billing can hand its money events to recordApp;
// useBilling(billing) then gives access to the members with Personal Coaching.
const S=require('./store.cjs'),Svc=require('./service.cjs');
// Largest request body per operation: receipts and bank files are bigger than the rest.
const bodyLimit=op=>op==='geld_file_put'?Infinity:op==='geld_bank_import'?3*1024*1024:op==='fotocheck_put'?512*1024:131072;
const amsDay=ms=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);

function create({geldStore=null,store:givenStore=null,ownerActor,nameFor=()=>null,emailFor=nameFor,now=()=>Date.now()}){
 const store=givenStore||(geldStore?S.remote(geldStore):S.memory());
 let billing=null;
 async function ptClients(){
  if(!billing)return [];const t=now();
  return (await billing.store.list()).filter(m=>m.state.grants.some(g=>g.kind==='personal_coaching'&&!g.revoked&&(g.end===null||g.end>t)))
   .map(m=>({actor:m.actor,name:nameFor(m.actor)||'Lid',email:emailFor(m.actor)||''}));
 }
 const svc=Svc.create({store,now,today:()=>amsDay(now()),ownerActor,nameFor,ptClients});
 async function handle(actor,raw){
  // The app sends {workspace,version,operation,input}; operations read flat fields.
  const input=raw?.input&&typeof raw.input==='object'&&!Array.isArray(raw.input)?raw.input:{};
  const {workspace:_w,version:_v,input:_i,...flat}=raw&&typeof raw==='object'?raw:{};
  return svc.handle(actor,{...flat,...input,operation:raw?.operation});
 }
 return Object.freeze({OPS:svc.OPS,handle,tick:svc.tick,recordApp:svc.recordApp,useBilling:b=>{billing=b;},store});
}
module.exports=Object.freeze({create,amsDay,bodyLimit});
