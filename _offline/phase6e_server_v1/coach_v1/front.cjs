'use strict';
// coach_v1 wiring for the durable LOCAL front (durable_local_front.cjs).
// Uses billing's (simulated) clock so the owner's 'Testen' time travel moves everything.
const S=require('./store.cjs'),Svc=require('./service.cjs');

function create({coachStore=null,store:givenStore=null,billing,growth,achieve,geld=null,memberView=null,ownerActor,nameFor,langFor,now=null}){
 const store=givenStore||(coachStore?S.remote(coachStore):S.memory());
 // In the app the consent-checked view comes from the Python store (pipe op member_view).
 const view=memberView||(typeof store.memberView==='function'?store.memberView:async()=>({ok:false,code:'no_relation'}));
 const svc=Svc.create({store,billing,growth,achieve,geld,memberView:view,ownerActor,nameFor,langFor,now:now||(()=>billing.now())});
 async function handle(actor,raw){
  // The app sends {workspace,version,operation,input}; operations read flat fields.
  const input=raw?.input&&typeof raw.input==='object'&&!Array.isArray(raw.input)?raw.input:{};
  const {workspace:_w,version:_v,input:_i,...flat}=raw&&typeof raw==='object'?raw:{};
  return svc.handle(actor,{...flat,...input,operation:raw?.operation});
 }
 return Object.freeze({OPS:svc.OPS,handle,tick:svc.tick,agendaTick:svc.agendaTick,simShift:svc.simShift,store,isClient:svc.isClient,useChat:svc.useChat});
}
module.exports=Object.freeze({create});
