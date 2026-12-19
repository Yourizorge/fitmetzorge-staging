'use strict';
// Provider seam for later LLM enrichment of Youri AI explanations.
//
// Contract (stable, so a future server-side Claude adapter can be dropped in):
//   provider.kind            'deterministic' | 'disabled_llm'
//   provider.external        boolean, true only for a real network provider
//   provider.enrich(request) -> Promise<{ok:true, texts:{[exerciseId]:string}, summary:string}
//                                      | {ok:false, reason:string}>
//   request = {
//     purpose: 'little_time_explanation',
//     language: 'nl'|'en'|'de',
//     proposal: <frozen result of little_time.shorten>,   // already validated
//   }
//
// Rules a real adapter MUST keep (Decisions 0033-0038, PHASE6B):
//  - server-only (Edge), never called from the browser; secrets never leave it;
//  - Claude only (Youri's decision 2026-12-18), through the official Anthropic SDK,
//    structured output with a strict JSON schema, no tools; never another provider;
//  - only after separate versioned ai_processing consent, adult, AI entitlement,
//    AI-tegoed left (ai_tegoed_v1: checked before, taken after a good answer),
//    and the real-member privacy gate is open;
//  - it may only REWORD explanations. Sets/reps/load/rest/exercise choice come
//    from the deterministic result and are re-checked with checkNoIncrease;
//    any mismatch or failure falls back to the deterministic texts.
// This file makes NO network call and holds NO key.
const deterministic=Object.freeze({
 kind:'deterministic',external:false,
 async enrich(){return {ok:false,reason:'deterministic_texts_used'};}
});
// Placeholder for the future adapter. It refuses unconditionally.
const disabledLlm=Object.freeze({
 kind:'disabled_llm',external:false,
 async enrich(){return {ok:false,reason:'provider_disabled_no_external_ai'};}
});
// Synchronous deterministic texts; what the candidate serves today.
function deterministicExplanation(proposal){
 return {source:'deterministic',summary:proposal.summary,texts:Object.fromEntries(proposal.exercises.map(e=>[e.id,e.explanation]))};
}
// Future asynchronous server path. Every failure returns the deterministic texts.
async function explain(provider,proposal,language){
 const fallback=deterministicExplanation(proposal);
 if(!provider||typeof provider.enrich!=='function')return fallback;
 try{
  const r=await provider.enrich({purpose:'little_time_explanation',language,proposal});
  if(!r||r.ok!==true||typeof r.summary!=='string'||!r.texts||typeof r.texts!=='object')return fallback;
  const ids=proposal.exercises.map(e=>e.id).sort().join('|');
  if(Object.keys(r.texts).sort().join('|')!==ids||!Object.values(r.texts).every(t=>typeof t==='string'&&t.length>0&&t.length<=400))return fallback;
  return {source:provider.kind,summary:r.summary.slice(0,600),texts:{...r.texts}};
 }catch{return fallback;}
}
module.exports=Object.freeze({deterministic,disabledLlm,explain,deterministicExplanation});
