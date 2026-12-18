'use strict';
// fotocheck_v1 wiring for the durable LOCAL front. Uses billing's (simulated) clock.
const S=require('./store.cjs'),Svc=require('./service.cjs'),P=require('./provider.cjs');
function create({fotocheckStore=null,store:givenStore=null,billing,key=null,ownerActor,provider=P.deterministic,now=null}){
 const store=givenStore||(fotocheckStore?S.remote(fotocheckStore):S.memory());
 const svc=Svc.create({store,billing,key,ownerActor,provider,now:now||(()=>billing.stripe.sim.now())});
 async function handle(actor,raw){
  const input=raw?.input&&typeof raw.input==='object'&&!Array.isArray(raw.input)?raw.input:{};
  const {workspace:_w,version:_v,input:_i,...flat}=raw&&typeof raw==='object'?raw:{};
  return svc.handle(actor,{...flat,...input,operation:raw?.operation});
 }
 return Object.freeze({OPS:svc.OPS,handle,sweep:svc.sweep,store});
}
module.exports=Object.freeze({create});
