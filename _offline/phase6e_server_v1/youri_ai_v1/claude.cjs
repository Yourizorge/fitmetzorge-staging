'use strict';
// Real Claude for Youri AI (Youri's decision 2026-12-18: Claude only, official
// Anthropic SDK). Server-side only; the key never reaches the browser.
//
// Claude may only REWORD the texts of a proposal that the fixed rules already
// made (summary + per-exercise / dropped explanations) in Youri's voice. Sets,
// reps, load, rest and exercise choice stay exactly as the rules decided; any
// number in Claude's text that was not in the rules' text, a wrong shape, a
// refusal or a network error means: keep the rules' text (and no credit is used).
const SCHEMA={type:'object',additionalProperties:false,required:['summary','explanations'],
 properties:{summary:{type:'string'},explanations:{type:'array',items:{type:'string'}}}};
const LANG={nl:'Dutch',en:'English',de:'German'};
const SYSTEM=[
 'You are Youri AI, the in-app coach of FitMetZorge, written in the voice of Youri, a Dutch personal trainer.',
 'Youri sounds warm, direct and down to earth: short sentences, "je/jij" (informal), encouraging without hype, never guilt or shame.',
 'You get a training proposal that fixed rules already made. Rewrite ONLY its wording so it sounds like Youri talking to this member.',
 'Hard rules: keep the meaning of every text; do not add, drop or change any number, set, rep, weight, time or exercise;',
 'do not add new advice, medical claims, diagnoses or promises; keep the sentence that nothing changes until the member confirms, if it is there;',
 'keep each explanation under 300 characters and the summary under 500; no emoji, no markdown.',
 'Answer in the requested language with JSON: {"summary": string, "explanations": [one string per given explanation, same order]}.'
].join('\n');

const numbers=s=>String(s).match(/\d+(?:[.,]\d+)?/g)||[];
const okText=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;

function keyFrom(text){
 const m=/^ANTHROPIC_API_KEY=(.+)$/m.exec(String(text||''));
 const k=m?m[1].trim():'';
 return k?k:null;
}

// The texts Claude may touch, in a fixed order.
function slots(result){
 const out=[];
 (result.exercises||[]).forEach((e,i)=>{if(typeof e.explanation==='string'&&e.explanation)out.push(['exercises',i]);});
 (result.dropped||[]).forEach((e,i)=>{if(typeof e.explanation==='string'&&e.explanation)out.push(['dropped',i]);});
 return out;
}

function create({client,model,effort='low'}){
 if(!client||!model)throw Error('claude_config');
 async function reword(result,language){
  if(!result||result.status!=='proposal'||typeof result.summary!=='string'||!result.summary)return {ok:false,reason:'nothing_to_reword'};
  const where=slots(result),before=where.map(([k,i])=>result[k][i].explanation);
  const lang=LANG[language]?language:'nl';
  let res;
  try{
   res=await client.beta.messages.create({
    model,max_tokens:4000,
    betas:['server-side-fallback-2026-07-01'],fallbacks:'default',
    output_config:{effort,format:{type:'json_schema',schema:SCHEMA}},
    system:SYSTEM,
    messages:[{role:'user',content:'Language: '+LANG[lang]+'\n'+JSON.stringify({summary:result.summary,explanations:before})}]
   });
  }catch{return {ok:false,reason:'claude_unavailable'};}
  // Tokens cost money even when the answer is refused below: the caller counts them (AI-tegoed).
  const u=res?.usage||{},n=x=>Number.isSafeInteger(x)&&x>=0?x:0;
  const usage={input:n(u.input_tokens),output:n(u.output_tokens),cacheRead:n(u.cache_read_input_tokens),cacheWrite:n(u.cache_creation_input_tokens)};
  if(res?.stop_reason==='refusal')return {ok:false,reason:'claude_refusal',usage};
  if(res?.stop_reason!=='end_turn')return {ok:false,reason:'claude_incomplete',usage};
  const text=(res.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('');
  let out;try{out=JSON.parse(text);}catch{return {ok:false,reason:'claude_bad_json',usage};}
  if(!out||!okText(out.summary,600)||!Array.isArray(out.explanations)||out.explanations.length!==before.length||!out.explanations.every(s=>okText(s,400)))
   return {ok:false,reason:'claude_bad_shape',usage};
  const allowed=new Set([result.summary,...before].flatMap(numbers));
  if(![out.summary,...out.explanations].flatMap(numbers).every(n=>allowed.has(n)))return {ok:false,reason:'claude_changed_numbers',usage};
  const copy=structuredClone(result);
  copy.summary=out.summary.trim();
  where.forEach(([k,i],j)=>{copy[k][i].explanation=out.explanations[j].trim();});
  copy.provider='claude';
  return {ok:true,result:copy,usage};
 }
 return Object.freeze({kind:'claude',external:true,model,reword});
}

// Real client from a key file (_lokaal/claude.env, outside git). Returns null
// when there is no usable key; the key is never logged or returned.
// The SDK client from the key file outside git (null without a key). Also used by the Youri AI-coach.
function sdkClient(key,timeout){
 const Anthropic=require('@anthropic-ai/sdk');
 return new (Anthropic.default||Anthropic)({apiKey:key,maxRetries:2,timeout});
}
function clientFromKeyFile(path,{timeout=30000}={}){
 let key=null;try{key=keyFrom(require('node:fs').readFileSync(path,'utf8'));}catch{}
 return key?sdkClient(key,timeout):null;
}
// Online (FMZ_MODE=hosted) the key is an environment value (FMZ_CLAUDE_KEY), never a file.
function clientFromKey(key,{timeout=30000}={}){
 if(typeof key!=='string'||!/^[A-Za-z0-9_-]{20,300}$/.test(key.trim()))return null; // shape only; never logged
 return sdkClient(key.trim(),timeout);
}
function fromKeyFile(path,{model}){
 const client=clientFromKeyFile(path);
 return client?create({client,model}):null;
}
function fromKey(key,{model}){
 const client=clientFromKey(key);
 return client?create({client,model}):null;
}

module.exports=Object.freeze({create,fromKeyFile,clientFromKeyFile,fromKey,clientFromKey,keyFrom,SYSTEM,SCHEMA});
