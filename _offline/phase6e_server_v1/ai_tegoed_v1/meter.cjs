'use strict';
// AI-tegoed meter at the server's dispatch. Only when an AI provider is on does an
// operation with a cost (rules.COST) check the credit first and take it after a
// successful result. 'off' (default): Youri AI runs on fixed rules and costs nothing.
// 'sim' (local test only): a simulated Claude, no network, no key.
// 'claude': real Claude (Youri's yes 2026-12-19). enrich(op,result,body) lets Claude
// reword the rules' answer; credit is used only when Claude really did ({used:true}).
// When Claude fails, the rules' answer comes and nothing is used.
const T=require('./rules.cjs');
const modeFrom=env=>['sim','claude'].includes(env?.FMZ_AI_PROVIDER)?env.FMZ_AI_PROVIDER:'off';
function create({mode='off',check,spend,notify=async()=>{},enrich=null}){
 async function run(actor,op,fn,body){
  if(mode==='off')return fn({ai:false});
  if(!T.costFor(op))return fn({ai:false});
  const pre=await check(actor,op).catch(()=>({ok:false,code:'store_unavailable'}));
  let r=await fn({ai:pre.ok});
  if(!r||r.ok===false||r.code)return r;
  if(!pre.ok)return {...r,ai:{paused:true,code:pre.code}};
  if(mode==='claude'){
   const e=enrich?await enrich(op,r,body,actor).catch(()=>null):null;
   if(!e||e.used!==true)return {...r,ai:{provider:'rules'}};
   r=e.result;
  }
  const s=await spend(actor,op);
  if(s.ok&&s.notice)notify(actor).catch(()=>{});
  return {...r,ai:s.ok?{provider:mode==='claude'?'claude':'claude_sim',cost:s.cost,left:s.left}:{paused:true,code:s.code}};
 }
 return Object.freeze({mode,run});
}
module.exports=Object.freeze({create,modeFrom});
