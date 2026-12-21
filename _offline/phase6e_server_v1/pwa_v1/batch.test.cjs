'use strict';
// 5G speed: the member app asks its start-up reads in ONE request ('batch') instead of ~15.
// Each read runs through exactly the same handler as on its own; writes are never batched.
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {start}=require('./preview.cjs');

function call(port,method,url,body,cookie,csrf){
 return new Promise((resolve,reject)=>{
  const host='127.0.0.1:'+port,data=body===undefined?undefined:JSON.stringify(body);
  const headers={Host:host};if(cookie)headers.Cookie=cookie;if(csrf)headers['X-CSRF']=csrf;
  if(data!==undefined){headers.Origin='http://'+host;headers['Content-Type']='application/json';headers['Content-Length']=Buffer.byteLength(data);}
  const req=http.request({host:'127.0.0.1',port,method,path:url,headers},res=>{let raw='';res.on('data',c=>raw+=c);res.on('end',()=>{let json=null;try{json=JSON.parse(raw);}catch{}resolve({status:res.statusCode,json});});});
  req.on('error',reject);req.end(data);
 });
}
async function session(t){
 const p=await start(0);t.after(()=>p.close());const port=p.front.address().port;
 const login=await new Promise((resolve,reject)=>{const data=JSON.stringify({email:'member2@example.invalid',password:'fixture-only'}),host='127.0.0.1:'+port;
  const req=http.request({host:'127.0.0.1',port,method:'POST',path:'/api/login',headers:{Host:host,Origin:'http://'+host,'Content-Type':'application/json','Content-Length':Buffer.byteLength(data)}},res=>{res.resume();res.on('end',()=>resolve(res));});req.on('error',reject);req.end(data);});
 const cookie=String(login.headers['set-cookie']).split(';')[0];
 const today=(await call(port,'GET','/api/today',undefined,cookie)).json;
 const v=today.views[0];
 const ask=(operation,input={},csrf=today.csrf)=>call(port,'POST','/api/extensions',{workspace:v.workspace,version:v.version,operation,input},cookie,csrf);
 return {ask};
}
const READS=['member_read','billing_read','achieve_read','agenda_mine','coach_consent_read'];

test('a batch of reads answers each read as it would alone, in order',async t=>{
 const {ask}=await session(t);
 const alone=[];for(const op of READS)alone.push((await ask(op)).json);
 const r=await ask('batch',{ops:READS.map(operation=>({operation,input:{}}))});
 assert.equal(r.status,200);assert.equal(r.json.ok,true);assert.equal(r.json.results.length,READS.length);
 r.json.results.forEach((x,i)=>{assert.equal(x.status,200,READS[i]);assert.deepEqual(Object.keys(x.body).sort(),Object.keys(alone[i]).sort(),READS[i]);});
});

test('a batch refuses writes, unknown operations, nesting and more than 20 reads',async t=>{
 const {ask}=await session(t);
 for(const ops of [[{operation:'member_meal',input:{}}],[{operation:'batch',input:{ops:[]}}],[{operation:'nope',input:{}}],
  Array.from({length:21},()=>({operation:'member_read',input:{}})),[],'x',[{operation:'member_read',input:'x'}]]){
  const r=await ask('batch',{ops});assert.equal(r.status,400,JSON.stringify(ops).slice(0,60));assert.equal(r.json.code,'batch');
 }
});

test('a batch needs the same sign-in and CSRF as a single read',async t=>{
 const {ask}=await session(t);
 assert.equal((await ask('batch',{ops:[{operation:'member_read',input:{}}]},'wrong')).status,403);
});
