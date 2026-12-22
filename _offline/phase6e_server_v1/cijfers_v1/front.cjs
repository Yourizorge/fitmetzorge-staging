'use strict';
// cijfers_v1 wiring for the durable LOCAL front (durable_local_front.cjs). Uses billing's
// (simulated) clock so the owner's 'Testen' time travel moves the weeks too.
const S=require('./store.cjs'),Svc=require('./service.cjs');
function create({cijfersStore=null,store:givenStore=null,billing,geld,ownerActor,members=()=>[],isMember=()=>true,now=null,dbSize=null,dbLimitMb=null,aiTotal=null}){
 const store=givenStore||(cijfersStore?S.remote(cijfersStore):S.memory());
 // Database size: from PostgreSQL through the pipe; the limit is the plan's (FMZ_DB_LIMIT_MB, default 500 = Supabase free).
 const limit=dbLimitMb??(Number(process.env.FMZ_DB_LIMIT_MB)>0?Number(process.env.FMZ_DB_LIMIT_MB):500);
 const svc=Svc.create({store,billing,geld,ownerActor,members,isMember,now:now||(()=>billing.now()),
  dbSize:dbSize||(store.size?()=>store.size():async()=>null),dbLimitMb:limit,
  aiTotal:aiTotal||(async()=>billing.svc?.aiTotal?await billing.svc.aiTotal():null)});
 async function handle(actor,raw){
  const input=raw?.input&&typeof raw.input==='object'&&!Array.isArray(raw.input)?raw.input:{};
  const {workspace:_w,version:_v,input:_i,...flat}=raw&&typeof raw==='object'?raw:{};
  return svc.handle(actor,{...flat,...input,operation:raw?.operation});
 }
 return Object.freeze({OPS:svc.OPS,handle,track:svc.track,reason:svc.reason,tick:svc.tick,store});
}
module.exports=Object.freeze({create});
