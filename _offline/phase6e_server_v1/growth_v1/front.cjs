'use strict';
// growth_v1 wiring for the durable LOCAL front (durable_local_front.cjs).
// Uses billing's (simulated) clock so the owner's 'Testen' time travel moves both.
const S=require('./store.cjs'),Svc=require('./service.cjs');

function create({growthStore=null,store:givenStore=null,billing,phaseFor=()=>null,ownerActor,nameFor=()=>null,now=null,randomBytes}){
 const store=givenStore||(growthStore?S.remote(growthStore):S.memory());
 const svc=Svc.create({store,billing,phaseFor,ownerActor,nameFor,now:now||(()=>billing.stripe.sim.now()),...(randomBytes?{randomBytes}:{})});
 async function handle(actor,raw){
  // The app sends {workspace,version,operation,input}; operations read flat fields.
  const input=raw?.input&&typeof raw.input==='object'&&!Array.isArray(raw.input)?raw.input:{};
  const {workspace:_w,version:_v,input:_i,...flat}=raw&&typeof raw==='object'?raw:{};
  return svc.handle(actor,{...flat,...input,operation:raw?.operation});
 }
 return Object.freeze({OPS:svc.OPS,handle,record:svc.record,tick:svc.tick,simShift:svc.simShift,store});
}
module.exports=Object.freeze({create});
