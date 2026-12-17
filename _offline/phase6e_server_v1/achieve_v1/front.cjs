'use strict';
// achieve_v1 wiring for the durable LOCAL front (durable_local_front.cjs).
// Uses billing's (simulated) clock so the owner's 'Testen' time travel moves everything.
const S=require('./store.cjs'),Svc=require('./service.cjs');

function create({achieveStore=null,store:givenStore=null,billing,growth,healthFor,isMember,youriCount,ownerActor,nameFor,now=null}){
 const store=givenStore||(achieveStore?S.remote(achieveStore):S.memory());
 const svc=Svc.create({store,billing,growth,healthFor,isMember,youriCount,ownerActor,nameFor,now:now||(()=>billing.stripe.sim.now())});
 async function handle(actor,raw){
  // The app sends {workspace,version,operation,input}; operations read flat fields.
  const input=raw?.input&&typeof raw.input==='object'&&!Array.isArray(raw.input)?raw.input:{};
  const {workspace:_w,version:_v,input:_i,...flat}=raw&&typeof raw==='object'?raw:{};
  return svc.handle(actor,{...flat,...input,operation:raw?.operation});
 }
 return Object.freeze({OPS:svc.OPS,handle,touch:svc.touch,tick:svc.tick,simShift:svc.simShift,countFor:svc.countFor,notice:svc.notice,store});
}
module.exports=Object.freeze({create});
