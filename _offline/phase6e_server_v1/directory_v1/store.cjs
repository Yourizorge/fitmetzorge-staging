'use strict';
// directory_v1: the online member list (name + e-mail), kept by directory_v1/directory_store.py
// behind the private pipe (tag {"directory":1}). The front's name/e-mail lookups are synchronous,
// so online they read a cached copy that refreshes in the background (at most every `ttl` ms).
function createCache({directoryStore,ttl=30000,now=Date.now}){
 let byId=new Map(),loadedAt=-Infinity,running=null;
 function refresh(){
  if(running)return running;
  running=(async()=>{
   try{
    const r=await directoryStore({op:'member_list'});
    if(!r||r.ok!==true||!Array.isArray(r.members))throw Error('store_unavailable');
    byId=new Map(r.members.map(m=>[m.user_id,m]));loadedAt=now();
   }finally{running=null;}
  })();
  return running;
 }
 const touch=()=>{if(now()-loadedAt>=ttl&&!running)refresh().catch(()=>{});};
 return {
  refresh,
  idle:()=>running?running.catch(()=>{}):Promise.resolve(),
  nameFor(actor){touch();return byId.get(actor)?.name||'Lid '+String(actor).slice(-4);},
  emailFor(actor){touch();return byId.get(actor)?.email||null;},
  actors(){touch();return [...byId.keys()];},
 };
}
module.exports={createCache};
