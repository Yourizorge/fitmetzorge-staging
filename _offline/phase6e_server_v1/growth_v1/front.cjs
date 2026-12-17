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
 return Object.freeze({OPS:svc.OPS,handle,record:svc.record,tick:svc.tick,simShift:svc.simShift,summary:svc.summary,store});
}
// Sets completed in the workout this action just closed (0 when nothing new closed).
function setsDone(action,before,after){
 const list=(v,k)=>Array.isArray(k==='finish12'?v?.state?.session12?.closures:v?.state?.workoutClosures)?(k==='finish12'?v.state.session12.closures:v.state.workoutClosures):[];
 if(action!=='finish12'&&action!=='finish_workout')return 0;
 const a=list(after,action),b=list(before,action);
 if(a.length<=b.length)return 0;
 const last=a.at(-1),n=action==='finish12'?last?.completed:last?.summary?.recorded;
 return Number.isSafeInteger(n)&&n>0?n:0;
}
// Completed sets in a Youri AI day registration entry.
const daySets=entry=>(Array.isArray(entry?.exercises)?entry.exercises:[]).reduce((n,x)=>n+(Array.isArray(x?.sets)?x.sets.filter(s=>s?.completed===true).length:0),0);
module.exports=Object.freeze({create,setsDone,daySets});
