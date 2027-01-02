'use strict';
// member_v1 wiring for the durable LOCAL front (durable_local_front.cjs).
// Uses billing's (simulated) clock so the owner's 'Testen' time travel moves everything.
const S=require('./store.cjs'),Svc=require('./service.cjs');

function create({memberStore=null,store:givenStore=null,isClient,isMember,ownerActor,nameFor,notify,now,onWorkoutDone=null,onWorkoutUndone=null,canScan,onHabitFull,onChat=null,koppeling=false,nameReady=null}){
 const store=givenStore||(memberStore?S.remote(memberStore):S.memory());
 const svc=Svc.create({store,isClient,isMember,ownerActor,nameFor,notify,now,onWorkoutDone,onWorkoutUndone,canScan,onHabitFull,onChat,koppeling,nameReady});
 async function handle(actor,raw){
  // The app sends {workspace,version,operation,input}; operations read flat fields.
  const input=raw?.input&&typeof raw.input==='object'&&!Array.isArray(raw.input)?raw.input:{};
  return svc.handle(actor,{...input,operation:raw?.operation});
 }
 return Object.freeze({OPS:svc.OPS,handle,unreadThreads:svc.unreadThreads,store});
}
module.exports=Object.freeze({create});
