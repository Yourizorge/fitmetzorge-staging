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
 // Testklanten 2026-12-22: a new account is not in the copy yet ("Goedenavond" without a name for up to 30 s): an unknown
 // member refreshes the copy sooner (at most every 3 s), so the next read has the name.
 const miss=actor=>{if(!byId.has(actor)&&now()-loadedAt>=Math.min(ttl,3000)&&!running)refresh().catch(()=>{});else touch();};
 return {
  refresh,
  idle:()=>running?running.catch(()=>{}):Promise.resolve(),
  // Before a member's own screen is read: wait (briefly) for a fresh copy when the member is not in it yet.
  async ensure(actor){if(byId.has(actor)||now()-loadedAt<Math.min(ttl,3000))return;try{await refresh();}catch{}},
  nameFor(actor){miss(actor);return byId.get(actor)?.name||'Lid '+String(actor).slice(-4);},
  emailFor(actor){miss(actor);return byId.get(actor)?.email||null;},
  actors(){touch();return [...byId.keys()];},
 };
}
module.exports={createCache};
