'use strict';
// AI-tegoed meter at the server's dispatch. Only when an AI provider is on does an
// operation with a cost (rules.COST) check the credit first and take it after a
// successful result. 'off' (default): Youri AI runs on fixed rules and costs nothing.
// 'sim' (local test only): a simulated Claude, no network, no key. A real Claude
// provider comes only after Youri's separate yes (it costs money per call).
const T=require('./rules.cjs');
const modeFrom=env=>env&&env.FMZ_AI_PROVIDER==='sim'?'sim':'off';
function create({mode='off',check,spend,notify=async()=>{}}){
 async function run(actor,op,fn){
  if(mode==='off')return fn({ai:false});
  if(!T.costFor(op))return fn({ai:false});
  const pre=await check(actor,op).catch(()=>({ok:false,code:'store_unavailable'}));
  const r=await fn({ai:pre.ok});
  if(!r||r.ok===false||r.code)return r;
  if(!pre.ok)return {...r,ai:{paused:true,code:pre.code}};
  const s=await spend(actor,op);
  if(s.ok&&s.notice)notify(actor).catch(()=>{});
  return {...r,ai:s.ok?{provider:'claude_sim',cost:s.cost,left:s.left}:{paused:true,code:s.code}};
 }
 return Object.freeze({mode,run});
}
module.exports=Object.freeze({create,modeFrom});
