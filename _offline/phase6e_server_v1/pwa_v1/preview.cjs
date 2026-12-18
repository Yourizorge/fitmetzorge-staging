'use strict';
// Fase 12 screenshot preview: the REAL durable front (durable_local_front.cjs) with
// memory stores, in front of a tiny fake backend that serves one synthetic member
// (or the synthetic owner). No PostgreSQL, no _lokaal files, no network services.
// Main: node pwa_v1/preview.cjs --port=18793   (login: member2@example.invalid / fixture-only)
const http=require('node:http');
const D=require('../domain.cjs');
const ACCOUNTS=Object.freeze({
 'member2@example.invalid':'16000000-0000-4000-8000-000000000002',
 'youri@example.invalid':'16000000-0000-4000-8000-000000000009'
});

function fakeBackend(){
 const sessions=new Map();
 const state=D.view(D.initial('B'));
 const views=actor=>[{actor,workspace:'16100000-0000-4000-8000-000000000001',role:'member',version:1,
  capabilities:{registration12:false,full_day21:false},durable:true,hosted:false,state}];
 return http.createServer((req,res)=>{
  let raw='';req.on('data',c=>raw+=c);req.on('end',()=>{
   const send=(s,v,h={})=>{res.writeHead(s,{'Content-Type':'application/json',...h});res.end(JSON.stringify(v));};
   const sid=/fmz_preview=([a-z0-9]+)/.exec(req.headers.cookie||'')?.[1],actor=sid&&sessions.get(sid);
   if(req.url==='/api/login'){
    let body={};try{body=JSON.parse(raw);}catch{}
    const who=ACCOUNTS[String(body.email||'').toLowerCase()];
    if(!who||body.password!=='fixture-only')return send(401,{code:'login_required'});
    const id=require('node:crypto').randomBytes(12).toString('hex');sessions.set(id,who);
    return send(200,{ok:true},{'Set-Cookie':'fmz_preview='+id+'; HttpOnly; SameSite=Strict; Path=/'});
   }
   if(req.url==='/api/logout'){if(sid)sessions.delete(sid);return send(200,{ok:true},{'Set-Cookie':'fmz_preview=; Max-Age=0; Path=/'});}
   if(!actor)return send(403,{code:'login_required'});
   if(req.url==='/api/today')return send(200,{csrf:'p'.repeat(24),views:views(actor)});
   if(req.url==='/api/action')return send(409,{code:'version_conflict'});
   send(404,{code:'route'});
  });
 });
}

async function start(port){
 const backend=fakeBackend();
 await new Promise(r=>backend.listen(0,'127.0.0.1',r));
 const {createServer}=require('../durable_local_front.cjs');
 const front=createServer({backendPort:backend.address().port});
 await new Promise(r=>front.listen(port,'127.0.0.1',r));
 return {front,backend,close:()=>{front.close();backend.close();}};
}
module.exports={start,fakeBackend};
if(require.main===module){
 const port=Number((process.argv.find(a=>a.startsWith('--port='))||'--port=18793').split('=')[1]);
 start(port).then(()=>console.log('Fase 12 preview: http://127.0.0.1:'+port+'/  (member2@example.invalid / fixture-only)'));
}
