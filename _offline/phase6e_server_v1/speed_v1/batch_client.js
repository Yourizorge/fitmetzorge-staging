'use strict';
// speed_v1: fewer round trips on a phone network. Reads asked within a few milliseconds go to
// /api/extensions as one 'batch' request (the server answers each read as it would alone);
// the same read asked again while the first is on its way shares that answer.
// Writes always go alone and make later reads ask fresh. No data is kept after an answer.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZBatch=api;})(globalThis,()=>{
 // The server's list (durable_local_front.cjs BATCH_READS) decides; this one only picks what to group.
 const READS=new Set(['member_read','billing_read','achieve_read','agenda_mine','youri_notify_read','coach_consent_read',
  'coach_photo_mine','fotocheck_read','youri_day_read','member_chat_read','coach_read','youri_onboarding_read']);
 function create({send,reads=READS,windowMs=12,setTimer=(f,ms)=>setTimeout(f,ms)}){
  let queue=[],timer=null;const shared=new Map();
  const single=async body=>{const r=await send(body);if(r.status!==200)throw Error('unavailable');return r.json;};
  async function flush(){
   const items=queue;queue=[];timer=null;
   const groups=new Map();
   for(const it of items){const g=it.body.workspace+'|'+it.body.version;if(!groups.has(g))groups.set(g,[]);groups.get(g).push(it);}
   for(const group of groups.values()){
    if(group.length===1){const it=group[0];single(it.body).then(it.resolve,it.reject);continue;}
    const first=group[0].body;
    send({workspace:first.workspace,version:first.version,operation:'batch',input:{ops:group.map(it=>({operation:it.body.operation,input:it.body.input}))}})
     .then(r=>{
      if(r.status!==200||!Array.isArray(r.json?.results)||r.json.results.length!==group.length){
       for(const it of group)single(it.body).then(it.resolve,it.reject); // a server without batch
       return;}
      r.json.results.forEach((x,i)=>x?.status===200?group[i].resolve(x.body):group[i].reject(Error('unavailable')));
     },()=>{for(const it of group)it.reject(Error('unavailable'));});
   }
  }
  function ask(body){
   if(!reads.has(body.operation)){shared.clear();return single(body);}
   const key=body.workspace+'|'+body.version+'|'+body.operation+'|'+JSON.stringify(body.input||{});
   if(shared.has(key))return shared.get(key);
   const promise=new Promise((resolve,reject)=>{queue.push({body,resolve,reject});if(!timer)timer=setTimer(flush,windowMs);});
   shared.set(key,promise);
   const done=()=>{if(shared.get(key)===promise)shared.delete(key);};promise.then(done,done);
   return promise;
  }
  return {ask,reset(){shared.clear();}};
 }
 // Eén verzoek naar /api/extensions, bestand tegen "app even weg en terug" (testklant 2026-12-26):
 // - de eerste aanvraag na terugkomen kan op een dode verbinding mislukken: veilige verzoeken gaan één keer opnieuw;
 // - weigert de server de csrf (of is de login verlopen), dan één keer /api/today: zelfde lid -> nieuwe csrf en
 //   nog één poging; geen login of een ander lid -> onSignedOut (naar inloggen), nooit een dood scherm.
 const SAFE=new Set([...READS,'batch','member_set','member_set_remove','member_meal']);
 async function post({fetch,url='/api/extensions',body,getCsrf,setCsrf,getActor,wait=ms=>new Promise(r=>setTimeout(r,ms)),onSignedOut=()=>{}}){
  const send=()=>fetch(url,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF':getCsrf()},body:JSON.stringify(body)});
  let res;
  try{res=await send();}catch(e){if(!SAFE.has(body?.operation))throw e;await wait(800);res=await send();}
  if(res.status!==401&&res.status!==403)return res;
  let code=null;try{code=(await res.clone().json())?.code??null;}catch{}
  if(res.status===403&&code!=='csrf')return res;
  let t=null;try{t=await fetch('/api/today',{method:'GET',credentials:'same-origin'});}catch{return res;}
  if(t.status===401||t.status===403){onSignedOut();return res;}
  if(!t.ok)return res;
  let j=null;try{j=await t.json();}catch{return res;}
  const actor=getActor?.();
  if(typeof j?.csrf!=='string'||!j.csrf||!Array.isArray(j.views)||!j.views.length||(actor&&j.views[0]?.actor!==actor)){onSignedOut();return res;}
  setCsrf(j.csrf);
  return send();
 }
 return {create,post,READS};
});
