'use strict';
// contact_v1 wired into the front: /api/website-contact takes the website's Origin (not the app's),
// keeps the Host check, uses the real client address for its limit and never touches the backend.
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {createServer}=require('../durable_local_front.cjs');

const HOST='app.fitmetzorge.example',ORIGIN='https://'+HOST,SITE='https://www.fitmetzorge.com';
const HOSTED=Object.freeze({publicOrigin:ORIGIN,host:HOST,port:10000,proef:false,stripeKey:'sk_test_abcdefghij12',claudeKey:null,fotoKey:null});
const fakeStripe=()=>({sim:null,pollEvents:async()=>{},verify:()=>{throw Error('signature');}});
const listen=s=>new Promise(r=>s.listen(0,'127.0.0.1',()=>r(s.address().port)));
const FORM={type:'intake',naam:'Jan Jansen',email:'jan@example.nl',telefoon:'0612345678',doel:'Sterker worden',website:''};

function request(port,{method='POST',host=HOST,origin=SITE,body,xff,type='application/json'}={}){
 return new Promise((resolve,reject)=>{
  const headers={Host:host};if(origin)headers.Origin=origin;if(xff)headers['X-Forwarded-For']=xff;
  let data;if(body!==undefined){data=JSON.stringify(body);headers['Content-Type']=type;headers['Content-Length']=Buffer.byteLength(data);}
  if(method==='OPTIONS'){headers['Access-Control-Request-Method']='POST';headers['Access-Control-Request-Headers']='content-type';}
  const req=http.request({host:'127.0.0.1',port,method,path:'/api/website-contact',headers},res=>{let raw='';res.on('data',c=>raw+=c);
   res.on('end',()=>{let json=null;try{json=JSON.parse(raw);}catch{}resolve({status:res.statusCode,headers:res.headers,json});});});
  req.on('error',reject);req.end(data);
 });
}
async function setup(t,{contactSend}={}){
 const seen=[];
 const backend=http.createServer((req,res)=>{seen.push(req.url);res.writeHead(404,{'Content-Type':'application/json'});res.end('{"code":"route"}');});
 const bport=await listen(backend);t.after(()=>backend.close());
 const front=createServer({backendPort:bport,hosted:HOSTED,stripe:fakeStripe(),publicOrigin:ORIGIN,...(contactSend!==undefined?{contactSend}:{})});
 const fport=await listen(front);t.after(()=>{front.closeAllConnections();front.close();});
 return {fport,seen};
}

test('preflight and POST from the website reach contact_v1 (not the app Origin check)',async t=>{
 const sent=[];const {fport,seen}=await setup(t,{contactSend:async m=>{sent.push(m);return {ok:true};}});
 const pre=await request(fport,{method:'OPTIONS'});
 assert.equal(pre.status,204);assert.equal(pre.headers['access-control-allow-origin'],SITE);
 const r=await request(fport,{body:FORM});
 assert.equal(r.status,200);assert.deepEqual(r.json,{ok:true});assert.equal(r.headers['access-control-allow-origin'],SITE);
 assert.equal(r.headers['cache-control'],'no-store');
 assert.equal(sent.length,1);assert.equal(sent[0].to,'info@fitmetzorge.com');
 assert.ok(!seen.includes('/api/website-contact'));
});

test('wrong Host or a foreign Origin is refused',async t=>{
 const sent=[];const {fport}=await setup(t,{contactSend:async m=>{sent.push(m);return {ok:true};}});
 assert.equal((await request(fport,{body:FORM,host:'evil.example'})).status,403);
 assert.equal((await request(fport,{body:FORM,origin:'https://evil.example'})).status,403);
 assert.equal((await request(fport,{body:FORM,origin:ORIGIN})).status,403); // the app itself has no reason to post here
 assert.equal(sent.length,0);
});

test('without Brevo settings the answer is mail_off',async t=>{
 const {fport}=await setup(t,{contactSend:null});
 const r=await request(fport,{body:FORM});
 assert.equal(r.status,503);assert.equal(r.json.code,'mail_off');
});

test('the limit uses the last X-Forwarded-For address',async t=>{
 const {fport}=await setup(t,{contactSend:async()=>({ok:true})});
 for(let i=0;i<5;i++)assert.equal((await request(fport,{body:FORM,xff:'10.0.0.'+i+', 203.0.113.9'})).status,200);
 assert.equal((await request(fport,{body:FORM,xff:'10.0.0.99, 203.0.113.9'})).status,429);
 assert.equal((await request(fport,{body:FORM,xff:'203.0.113.10'})).status,200);
});
