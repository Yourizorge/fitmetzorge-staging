'use strict';
// winkel_v1 in de echte server: leden-acties via /api/extensions, meldingsroutes zonder Origin, en de schakelaar FMZ_BETALEN.
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {createServer}=require('../durable_local_front.cjs');
const ACTOR='16000000-0000-4000-8000-0000000000e1';
function fakeBackend(){
 return http.createServer((req,res)=>{let raw='';req.on('data',c=>raw+=c);req.on('end',()=>{
  const send=(s,v)=>{res.writeHead(s,{'Content-Type':'application/json'});res.end(JSON.stringify(v));};
  if(req.url==='/api/today')return send(200,{csrf:'c'.repeat(16),views:[{actor:ACTOR,workspace:'w1',role:'member',state:{},capabilities:{}}]});
  send(404,{code:'route'});});});
}
const listen=s=>new Promise(r=>s.listen(0,'127.0.0.1',()=>r(s.address().port)));
function call(port,method,url,body,{origin=true}={}){
 return new Promise((resolve,reject)=>{
  const data=body===undefined?'':JSON.stringify(body),host='127.0.0.1:'+port;
  const headers={Host:host,Cookie:'fmz_local=ok','X-CSRF':'c'.repeat(16),'Content-Type':'application/json','Content-Length':Buffer.byteLength(data)};
  if(origin)headers.Origin='http://'+host;
  const req=http.request({host:'127.0.0.1',port,method,path:url,headers},res=>{let raw='';res.on('data',c=>raw+=c);res.on('end',()=>resolve({status:res.statusCode,json:(()=>{try{return JSON.parse(raw);}catch{return raw;}})()}));});
  req.on('error',reject);req.end(data);
 });
}
async function boot(t,env={}){
 const keep={};for(const k of Object.keys(env)){keep[k]=process.env[k];process.env[k]=env[k];}
 t.after(()=>{for(const k of Object.keys(keep)){if(keep[k]===undefined)delete process.env[k];else process.env[k]=keep[k];}});
 const b=fakeBackend(),bport=await listen(b);t.after(()=>b.close());
 const f=createServer({backendPort:bport}),port=await listen(f);t.after(()=>f.close());
 return port;
}
const ext=(port,operation,input={})=>call(port,'POST','/api/extensions',{operation,input,workspace:'w1'});

test('standaard (stripe): winkel_info werkt, Stripe-betalen blijft zoals het was',async t=>{
 const port=await boot(t,{FMZ_BETALEN:''});
 const r=await ext(port,'winkel_info');
 assert.equal(r.status,200);assert.equal(r.json.ok,true);assert.equal(r.json.betalen,'stripe');assert.match(r.json.koppelId,/^[0-9a-f-]{36}$/);assert.equal(r.json.google,false);
 const c=await ext(port,'billing_checkout_start',{plan:'pro',interval:'month'});
 assert.notEqual(c.json.code,'store_only');
 assert.equal((await ext(port,'winkel_google',{product:'fmz_pro_maand',token:'tok.abcdefghijkl'})).json.code,'store_unavailable');
 assert.equal((await ext(port,'winkel_apple',{jws:'a.b.c'})).json.code,'apple_jws');
});
test('FMZ_BETALEN=winkels: Stripe verkoopt niets meer (abonnement en extra AI-tegoed)',async t=>{
 const port=await boot(t,{FMZ_BETALEN:'winkels'});
 assert.equal((await ext(port,'billing_checkout_start',{plan:'pro',interval:'month'})).json.code,'store_only');
 assert.equal((await ext(port,'billing_ai_pack_checkout',{})).json.code,'store_only');
 assert.equal((await ext(port,'winkel_info')).json.betalen,'winkels');
 const rd=await ext(port,'billing_read');assert.equal(rd.json.ok,true);assert.equal(rd.json.betalen,'winkels'); // lezen blijft
});
test('meldingsroutes: zonder Origin bereikbaar, nep-melding 400, Google zonder sleutel 403, alleen POST',async t=>{
 const port=await boot(t,{FMZ_BETALEN:''});
 assert.equal((await call(port,'POST','/api/winkel/apple',{signedPayload:'x.y.z'},{origin:false})).status,400);
 assert.equal((await call(port,'POST','/api/winkel/google?k=iets',{message:{data:''}},{origin:false})).status,403);
 assert.equal((await call(port,'GET','/api/winkel/apple',undefined,{origin:false})).status,405);
});
