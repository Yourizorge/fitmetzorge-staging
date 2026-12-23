'use strict';
// instroom_v1 service (r10 meting): the public counter /api/teller (website + app) and the owner read.
// Privacy (hard rules, see rules.cjs): only daily counters. The counter takes {stap, bron} from a fixed list.
// - CORS only for https://www.fitmetzorge.com and https://fitmetzorge.com; the app itself posts same-origin.
// - Limit per visitor like contact_v1, but the address is never kept: the limiter only sees a keyed hash
//   (random key that exists only in this process' memory), and only for the limit window: 10 per 10 minutes per step,
//   and at most 3 visits per visitor per day. Past that, or past the total cap, the answer is 204: silently not counted
//   (a real visitor never sees an error). The limiter map is bounded (maxKeys).
// - Op beginscherm: only from the app itself, and only counted when the server says the signed-in account is recent
//   (recent(): trial or first payment within 14 days, see durable_local_front.cjs). The session is only used for that
//   yes/no; nothing about the person is kept.
// - Counts wait in memory (a handful of numbers) and are written at most once a minute, or before a read.
const crypto=require('node:crypto');
const R=require('./rules.cjs');
const ORIGINS=Object.freeze(['https://www.fitmetzorge.com','https://fitmetzorge.com']);
const BODY_LIMIT=256;
const LIMITS=Object.freeze({perIp:10,windowMs:600000,visitsPerDay:3,total:5000,totalMs:3600000,maxKeys:20000});
const DAY=864e5;
const OPS=Object.freeze(['instroom_read']);
const PERIODS=Object.freeze([7,30]);

// Reads at most max bytes; null when the body is larger.
function readSmall(req,max=BODY_LIMIT){
 return new Promise(resolve=>{
  const parts=[];let size=0,over=false;
  req.on('data',c=>{if(over)return;size+=c.length;if(size>max){over=true;parts.length=0;try{req.destroy();}catch{}resolve(null);return;}parts.push(c);});
  req.on('end',()=>resolve(over?null:Buffer.concat(parts).toString('utf8')));
  req.on('error',()=>resolve(null));
 });
}

// billing: {list: async () => [{actor, state}]} (billing_v1 store); store: instroom_v1/store.cjs.
function create({store,billing,ownerActor,now=()=>Date.now(),origins=ORIGINS,limits:given=LIMITS,log=()=>{}}){
 const limits={...LIMITS,...given};
 const say=line=>{try{log(line);}catch{}};
 const secret=crypto.randomBytes(32); // memory only; a restart forgets every limiter key
 const hits=new Map();
 const blind=ip=>crypto.createHmac('sha256',secret).update(String(ip||'?')).digest('hex').slice(0,24);
 const take=(key,max,windowMs)=>{
  const t=now(),list=(hits.get(key)||[]).filter(x=>t-x<windowMs);
  if(list.length>=max){hits.set(key,list);return false;}
  list.push(t);hits.set(key,list);
  if(hits.size>limits.maxKeys)for(const k of hits.keys()){if(k==='*')continue;hits.delete(k);if(hits.size<=Math.floor(limits.maxKeys/2))break;}
  return true;
 };
 const answer=(status,json,headers={})=>({status,headers:{'Cache-Control':'no-store',...headers},json});

 // Buffer of not yet written counts: {day: {key: n}}.
 let pending={};
 const count=(key,day=R.amsDay(now()))=>{const d=pending[day]||(pending[day]={});d[key]=(d[key]||0)+1;};
 let queue=Promise.resolve();
 const serial=fn=>{const p=queue.then(fn,fn);queue=p.catch(()=>{});return p;};
 function flush(){
  return serial(async()=>{
   const batch=pending;pending={};
   try{
    for(let i=0;i<4;i++){
     const doc=await store.load();
     const muts=[...(doc.since?[]:[{op:'start',day:R.amsDay(now())}]),...Object.entries(batch).sort().map(([day,counts])=>({op:'add',day,counts}))];
     if(!muts.length)return;
     try{await store.apply(doc.revision,muts);return;}catch(e){if(e?.message!=='store_conflict')throw e;}
    }
    throw Error('store_conflict');
   }catch(e){ // keep the counts for the next try
    for(const [day,counts] of Object.entries(batch))for(const [k,n] of Object.entries(counts)){const d=pending[day]||(pending[day]={});d[k]=(d[k]||0)+n;}
    throw e;
   }
  });
 }

 // {method, origin, contentType, raw (string, or null when too large), ip, appOrigin} -> {status, headers, json}
 // recent: async () => true when the signed-in account of this request is recent (only asked for 'beginscherm').
 async function respond({method,origin,contentType,raw,ip,appOrigin,recent=null}){
  const site=typeof origin==='string'&&origins.includes(origin),self=typeof origin==='string'&&!!appOrigin&&origin===appOrigin;
  if(!site&&!self)return answer(403,{ok:false,code:'origin'},{Vary:'Origin'});
  const h=site?{'Access-Control-Allow-Origin':origin,Vary:'Origin'}:{};
  if(method==='OPTIONS')return {status:204,headers:{...h,'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type',
   'Access-Control-Max-Age':'600','Cache-Control':'no-store'},json:null};
  if(method!=='POST')return answer(405,{ok:false,code:'method'},{...h,Allow:'POST, OPTIONS'});
  const who=blind(ip),step=(()=>{try{return JSON.parse(raw).stap;}catch{return null;}})();
  if(!take('ip|'+who+'|'+(R.STEPS.includes(step)||step==='knop'?step:'?'),limits.perIp,limits.windowMs))return answer(429,{ok:false,code:'rate_limited'},h);
  if(raw===null||raw===undefined||Buffer.byteLength(String(raw))>BODY_LIMIT)return answer(413,{ok:false,code:'request_size'},h);
  if(!/^(application\/json|text\/plain)\s*(;|$)/i.test(String(contentType||'')))return answer(415,{ok:false,code:'content_type'},h);
  let body;try{body=JSON.parse(raw);}catch{return answer(400,{ok:false,code:'invalid'},h);}
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>k!=='stap'&&k!=='bron'))return answer(400,{ok:false,code:'invalid'},h);
  const key=R.key(body.stap,body.bron);
  if(!key||(body.stap==='beginscherm'&&body.bron!==undefined&&!R.SOURCES.includes(body.bron)))return answer(400,{ok:false,code:'invalid'},h);
  const quiet={status:204,headers:{'Cache-Control':'no-store',...h},json:null};
  if(key==='beginscherm'){
   if(site)return answer(400,{ok:false,code:'invalid'},h);
   let ok=false;try{ok=typeof recent==='function'&&await recent()===true;}catch{ok=false;}
   if(!ok)return answer(200,{ok:true,counted:false},h);
  }
  if(body.stap==='bezoek'&&!take('dag|'+who+'|'+R.amsDay(now()),limits.visitsPerDay,DAY))return quiet;
  if(!take('*',limits.total,limits.totalMs))return quiet;
  count(key);
  return answer(200,{ok:true},h);
 }
 async function serve(req,res,ip,appOrigin,{recent=null}={}){
  const raw=req.method==='POST'?await readSmall(req,BODY_LIMIT):'';
  if(raw===null&&req.destroyed)return; // too large: the connection is already closed, nothing more is read
  const r=await respond({method:req.method,origin:req.headers.origin,contentType:req.headers['content-type'],raw,ip,appOrigin,recent});
  if(r.json===null){res.writeHead(r.status,r.headers);return res.end();}
  res.writeHead(r.status,{'Content-Type':'application/json',...r.headers});res.end(JSON.stringify(r.json));
 }

 async function read(){
  await flush();
  const t=now(),doc=await store.load(),docs=await billing.list();
  const periods={};for(const days of PERIODS)periods[String(days)]=R.funnel(doc,docs,{now:t,days,ownerActor});
  return {ok:true,today:R.amsDay(t),since:doc.since,periods};
 }
 async function handle(actor,body){
  if(!OPS.includes(body?.operation))return {ok:false,code:'request_invalid'};
  if(actor!==ownerActor)return {ok:false,code:'owner_only'};
  try{return await read();}catch{return {ok:false,code:'store_unavailable'};}
 }
 const tick=()=>flush().catch(e=>say('instroom: wegschrijven lukte niet ('+String(e?.message||'fout').replace(/[^\w]/g,'').slice(0,30)+'), volgende keer opnieuw'));
 return Object.freeze({OPS,respond,serve,handle,flush,tick,limiterKeys:()=>[...hits.keys()]});
}
module.exports=Object.freeze({ORIGINS,BODY_LIMIT,LIMITS,OPS,PERIODS,ROUTE:'/api/teller',readSmall,create});
