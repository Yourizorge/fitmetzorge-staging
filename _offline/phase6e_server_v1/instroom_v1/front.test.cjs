'use strict';
// instroom_v1 wired into the front: /api/teller takes the website's Origin (CORS) or the app's own, keeps the Host
// check, never touches the backend; the app page loads the counter script and the server serves it.
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {createServer}=require('../durable_local_front.cjs');

const HOST='app.fitmetzorge.example',ORIGIN='https://'+HOST,SITE='https://www.fitmetzorge.com';
const HOSTED=Object.freeze({publicOrigin:ORIGIN,host:HOST,port:10000,proef:false,stripeKey:'sk_test_abcdefghij12',claudeKey:null,fotoKey:null});
const fakeStripe=()=>({sim:null,pollEvents:async()=>{},verify:()=>{throw Error('signature');}});
const listen=s=>new Promise(r=>s.listen(0,'127.0.0.1',()=>r(s.address().port)));

function request(port,{method='POST',host=HOST,origin=SITE,body,path:url='/api/teller',type='text/plain'}={}){
 return new Promise((resolve,reject)=>{
  const headers={Host:host};if(origin)headers.Origin=origin;
  let data;if(body!==undefined){data=typeof body==='string'?body:JSON.stringify(body);headers['Content-Type']=type;headers['Content-Length']=Buffer.byteLength(data);}
  if(method==='OPTIONS'){headers['Access-Control-Request-Method']='POST';headers['Access-Control-Request-Headers']='content-type';}
  const req=http.request({host:'127.0.0.1',port,method,path:url,headers},res=>{let raw='';res.on('data',c=>raw+=c);
   res.on('end',()=>{let json=null;try{json=JSON.parse(raw);}catch{}resolve({status:res.statusCode,headers:res.headers,json,raw});});});
  req.on('error',reject);req.end(data);
 });
}
async function setup(t){
 const seen=[];
 const backend=http.createServer((req,res)=>{seen.push(req.url);res.writeHead(404,{'Content-Type':'application/json'});res.end('{"code":"route"}');});
 const bport=await listen(backend);t.after(()=>backend.close());
 const front=createServer({backendPort:bport,hosted:HOSTED,stripe:fakeStripe(),publicOrigin:ORIGIN,contactSend:null});
 const fport=await listen(front);t.after(()=>{front.closeAllConnections();front.close();});
 return {fport,seen};
}

test('the website and the app itself can count; preflight works; the backend is never asked',async t=>{
 const {fport,seen}=await setup(t);
 const pre=await request(fport,{method:'OPTIONS'});
 assert.equal(pre.status,204);assert.equal(pre.headers['access-control-allow-origin'],SITE);
 const r=await request(fport,{body:{stap:'bezoek',bron:'instagram'}});
 assert.equal(r.status,200);assert.deepEqual(r.json,{ok:true});assert.equal(r.headers['access-control-allow-origin'],SITE);
 assert.equal(r.headers['cache-control'],'no-store');
 const own=await request(fport,{origin:ORIGIN,body:{stap:'beginscherm'}});
 assert.equal(own.status,200);assert.equal(own.headers['access-control-allow-origin'],undefined);
 assert.ok(!seen.includes('/api/teller'));
});

test('wrong Host, a foreign Origin or something off the list is refused',async t=>{
 const {fport}=await setup(t);
 assert.equal((await request(fport,{host:'evil.example',body:{stap:'bezoek',bron:'overig'}})).status,403);
 assert.equal((await request(fport,{origin:'https://evil.example',body:{stap:'bezoek',bron:'overig'}})).status,403);
 assert.equal((await request(fport,{body:{stap:'betaald',bron:'overig'}})).status,400);
 assert.equal((await request(fport,{body:'x'.repeat(2000)})).status,413);
});

test('the app page loads the counter after the Open-in-browser helper, and the server serves it',async t=>{
 const {fport}=await setup(t);
 const page=await request(fport,{method:'GET',path:'/',origin:null});
 assert.equal(page.status,200);
 const ob=page.raw.indexOf('/pwa_v1/openbrowser.js'),tel=page.raw.indexOf('/instroom_v1/teller.js');
 assert.ok(ob>0&&tel>ob,'teller.js after openbrowser.js');
 assert.ok(page.raw.includes('/owner_v1/instroom.js'));
 const js=await request(fport,{method:'GET',path:'/instroom_v1/teller.js',origin:null});
 assert.equal(js.status,200);assert.equal(js.headers['content-type'],'text/javascript');
 assert.equal(js.raw,fs.readFileSync(path.join(__dirname,'teller.js'),'utf8'));
});
