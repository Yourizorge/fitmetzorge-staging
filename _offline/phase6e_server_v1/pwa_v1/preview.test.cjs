'use strict';
// Fase 12 preview: the real durable front over a fake synthetic backend (screenshots only).
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {start}=require('./preview.cjs');

function call(port,method,url,body,cookie){
 return new Promise((resolve,reject)=>{
  const host='127.0.0.1:'+port,data=body===undefined?undefined:JSON.stringify(body);
  const headers={Host:host};if(cookie)headers.Cookie=cookie;
  if(data!==undefined){headers.Origin='http://'+host;headers['Content-Type']='application/json';headers['Content-Length']=Buffer.byteLength(data);}
  const req=http.request({host:'127.0.0.1',port,method,path:url,headers},res=>{let raw='';res.on('data',c=>raw+=c);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,raw}));});
  req.on('error',reject);req.end(data);
 });
}

test('preview signs in a synthetic member and serves an eligible member view',async t=>{
 const p=await start(0);t.after(()=>p.close());
 const port=p.front.address().port;
 assert.equal((await call(port,'POST','/api/login',{email:'member2@example.invalid',password:'wrong'})).status,401);
 const login=await call(port,'POST','/api/login',{email:'member2@example.invalid',password:'fixture-only'});
 assert.equal(login.status,200);
 const cookie=String(login.headers['set-cookie']).split(';')[0];
 const today=await call(port,'GET','/api/today',undefined,cookie);
 assert.equal(today.status,200);
 const view=JSON.parse(today.raw).views[0];
 assert.equal(view.role,'member');assert.equal(view.state.consent,true);assert.ok(view.state.records.length>0);
 assert.equal((await call(port,'GET','/api/today')).status,403);
});
