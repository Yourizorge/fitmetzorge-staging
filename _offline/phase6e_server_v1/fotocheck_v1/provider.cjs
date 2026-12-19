'use strict';
// Provider seam for the photo review. Contract (a real adapter must keep it):
//   provider.kind 'deterministic' | 'claude'
//   provider.review({prev:{id,photos:()=>Promise<[{pose,mime,data}]>}|null, cur:{same}, lang}) -> Promise<review>
//   The reply is ALWAYS re-checked with rules.checkReview before it is stored or shown.
// Rules for a real adapter (only after Youri's explicit yes; costs money per review):
//  - server-only; key never in the browser or in git; no member name or id in the request;
//  - only the two sets of that member; no storage at the provider where that can be switched off;
//  - monthly budget cap; on any failure: 'review_unavailable', never a guess.
// claude(): the real adapter (spec 2026-12-19-ai-coach-design.md, Fotocheck). It only gets the photo
// sets; the key lives in the SDK client made from _lokaal/claude.env. choose(): Claude only for
// members who ticked "ook mijn foto's laten beoordelen"; everyone else stays on the fixed rules.
const R=require('./rules.cjs');
const L=require('../youri_ai_v1/exercise_library.cjs');
const deterministic=Object.freeze({kind:'deterministic',async review({prev,cur,lang}){return R.deterministicReview(prev,cur,lang);}});
const LANG={nl:'Dutch',en:'English',de:'German'};
const POINT={type:'object',additionalProperties:false,required:['muscle','text'],properties:{muscle:{type:'string',enum:[...R.MUSCLES]},text:{type:'string'}}};
const SCHEMA={type:'object',additionalProperties:false,required:['grown','behind','composition','tips','note'],properties:{
 grown:{type:'array',items:POINT},behind:{type:'array',items:POINT},composition:{type:'string',enum:[...R.COMPOSITION]},
 tips:{type:'array',items:{type:'object',additionalProperties:false,required:['exercise','text'],properties:{exercise:{type:'string',enum:Object.keys(L.EXERCISES)},text:{type:'string'}}}},
 note:{type:'string'}}};
const SYSTEM=`You are Youri AI, the coach in the FitMetZorge app of personal trainer Youri Zorge. A member sends progress photos (front, side, back) to compare with their previous set. Be warm, honest and short, like a good personal trainer.
Rules:
- Only judge visible training progress and posture: which muscle groups look more developed (grown), which could use more work (behind), and whether the body overall looks drier, the same, or carries a bit more fat ("unclear" when the photos do not allow it).
- Never give numbers or estimates of weight, body fat, BMI or sizes, never units like kg or percent, and never judge looks or attractiveness (no words like thin, fat, beautiful, ugly, sexy).
- Never comment on anything other than training progress and posture. If the photos are not usable (not a person, unclear, clothes hide everything), say so kindly in the note, keep grown and behind empty and use composition "unclear".
- At most 3 items in grown and 3 in behind, each text at most 160 characters. Give 2 or 3 tips, each tied to one exercise from the list and at most 160 characters. The note is at most 200 characters.
- With no previous set this is the starting point: grown and behind stay empty, composition "unclear", tips to start well.
- Write in the language you are told. No medical advice.`;
function claude({client,model,effort='low',onUsage=async()=>{}}){
 if(!client||!model)throw Error('claude_config');
 async function review({prev,cur,lang,actor}){
  const content=[{type:'text',text:'Language: '+(LANG[lang]||LANG.nl)+'. '+(prev?'Previous set first, then the new set.':'This is the first set (starting point).')}];
  for(const [label,s] of prev?[['Previous',prev],['New',cur]]:[['New',cur]])
   for(const ph of await s.photos()){content.push({type:'text',text:label+' set, '+ph.pose+':'});content.push({type:'image',source:{type:'base64',media_type:ph.mime,data:ph.data}});}
  const res=await client.beta.messages.create({model,max_tokens:2000,betas:['server-side-fallback-2026-07-01'],fallbacks:'default',
   output_config:{effort,format:{type:'json_schema',schema:SCHEMA}},system:SYSTEM,messages:[{role:'user',content}]});
  const u=res?.usage||{};if(actor)onUsage(actor,{input:(u.input_tokens||0)+(u.cache_read_input_tokens||0)+(u.cache_creation_input_tokens||0),output:u.output_tokens||0}).catch(()=>{});
  if(res?.stop_reason!=='end_turn')throw Error('claude_'+(res?.stop_reason||'none'));
  return JSON.parse((res.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('')); // the service re-checks it
 }
 return Object.freeze({kind:'claude',model,review});
}
// With Claude the review costs fotocheck_review (5 actions) from the AI credit: checked before,
// spent only after a valid answer. Credit empty: the fixed rules, and nothing goes to Claude.
function choose({claude:real,photosAllowed,check=async()=>({ok:true}),spend=async()=>({ok:true})}){
 return Object.freeze({kind:real?'claude':'deterministic',async review(args){
  if(real&&args.actor&&await photosAllowed(args.actor)&&(await check(args.actor,'fotocheck_review').catch(()=>({ok:false}))).ok){
   const r=await real.review(args);
   if(R.checkReview(r).ok){const paid=await spend(args.actor,'fotocheck_review').catch(()=>({ok:false}));if(!paid?.ok)throw Error('ai_credit_empty');}
   return r;}
  return deterministic.review(args);}});
}
module.exports=Object.freeze({deterministic,claude,choose,SYSTEM,SCHEMA});
