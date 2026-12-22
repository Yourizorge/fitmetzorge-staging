'use strict';
// PT only through a code from Youri (plan 2026-12-20, task 8): create, list, revoke, redeem.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs'),{createStripe}=require('./stripe.cjs'),W=require('./webhooks.cjs'),Svc=require('./service.cjs');
const DAY=86400000,T0=Date.UTC(2026,11,20,12),OWNER='owner-1',M='m1',M2='m2';
function setup(){
 const store=S.memory(),notes=[],packages=[];let t=T0,stripe;
 stripe=createStripe({driver:'sim',now:()=>t,secret:'whsec_test_local_pt',baseUrl:'http://h',onEvent:async(raw,h)=>{await W.handleEvent({store,stripe},stripe.verify(raw,h));}});
 const svc=Svc.create({store,stripe,now:()=>t,ownerActor:OWNER,origin:'http://h',notifyOwner:n=>notes.push(n),nameFor:a=>a==='m1'?'Anna':a,
  onPtCode:async x=>{packages.push(x);}});
 const call=(actor,operation,extra={})=>svc.handle(actor,{operation,language:'nl',...extra});
 return {store,svc,call,notes,packages,travel:ms=>{t+=ms;}};
}
const PKG={text:'Personal training',price:12900,cycle:'4w'};
const shape=/^FMZ-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;

test('create returns code once and list hides it',async()=>{
 const s=setup();
 const r=await s.call(OWNER,'owner_pt_code_create',{label:'Anna',package:null});
 assert.equal(r.ok,true);assert.match(r.code,shape);assert.equal(typeof r.id,'string');
 const l=await s.call(OWNER,'owner_pt_codes');
 assert.equal(l.ok,true);assert.equal(l.codes.length,1);
 const c=l.codes[0];
 assert.deepEqual(Object.keys(c).sort(),['created','expires','id','label','package','revoked','usedAt','usedBy'].sort());
 assert.equal(c.expires-c.created,30*DAY);assert.equal(JSON.stringify(l).includes(r.code.slice(4,8)+r.code.slice(9)),false);
 const doc=JSON.stringify(await s.store.load(S.OWNER_DOC));
 assert.equal(doc.includes(r.code.slice(4,8)+r.code.slice(9)),false,'only the hash is stored');
});
test('redeem grants coaching and saves package',async()=>{
 const s=setup();
 const {code}=await s.call(OWNER,'owner_pt_code_create',{label:'Anna 2x per week',package:PKG});
 assert.deepEqual(await s.call(M,'billing_pt_code_redeem',{code}),{ok:true});
 const st=await s.store.load(M);
 assert.equal(st.grants.filter(g=>g.kind==='personal_coaching'&&g.tier==='ai'&&g.end===null).length,1);
 assert.deepEqual(s.packages,[{actor:M,package:PKG}]);
 const l=(await s.call(OWNER,'owner_pt_codes')).codes[0];
 assert.equal(l.usedBy,M);assert.equal(l.usedAt,T0);
 assert.equal(s.notes.length,1);assert.equal(s.notes[0].kind,'pt_code_used');
 const ov=await s.call(OWNER,'owner_overview');
 assert.equal(ov.outbox[0].kind,'pt_code_used');assert.match(ov.outbox[0].subject+ov.outbox[0].body,/Anna heeft PT-code 'Anna 2x per week' gebruikt/);
});
test("redeem normalises 'fmz 7k2q 9xpa'",async()=>{
 const s=setup();
 const {code}=await s.call(OWNER,'owner_pt_code_create',{label:'x',package:null});
 const messy=' '+code.toLowerCase().replace(/-/g,' ').replace(/0/g,'o').replace(/1/g,'l')+' ';
 assert.deepEqual(await s.call(M,'billing_pt_code_redeem',{code:messy}),{ok:true});
 const s2=setup();
 const b=await s2.call(OWNER,'owner_pt_code_create',{label:'y',package:null});
 assert.deepEqual(await s2.call(M,'billing_pt_code_redeem',{code:b.code.slice(4).replace('-','').replace(/1/g,'I')}),{ok:true},'prefix optional, I reads as 1');
});
test('used code invalid',async()=>{
 const s=setup();const {code}=await s.call(OWNER,'owner_pt_code_create',{label:'x',package:null});
 await s.call(M,'billing_pt_code_redeem',{code});
 assert.equal((await s.call(M2,'billing_pt_code_redeem',{code})).code,'pt_code_invalid');
 assert.equal((await s.store.load(M2)).grants.length,0);
});
test('revoked invalid',async()=>{
 const s=setup();const {code,id}=await s.call(OWNER,'owner_pt_code_create',{label:'x',package:null});
 assert.deepEqual(await s.call(OWNER,'owner_pt_code_revoke',{id}),{ok:true});
 assert.equal((await s.call(M,'billing_pt_code_redeem',{code})).code,'pt_code_invalid');
 assert.equal((await s.call(OWNER,'owner_pt_codes')).codes[0].revoked,true);
 assert.equal((await s.call(OWNER,'owner_pt_code_revoke',{id:'nope'})).code,'not_found');
});
test('expired after 30 days invalid',async()=>{
 const s=setup();const {code}=await s.call(OWNER,'owner_pt_code_create',{label:'x',package:null});
 s.travel(30*DAY+1);
 assert.equal((await s.call(M,'billing_pt_code_redeem',{code})).code,'pt_code_invalid');
});
test('5 wrong attempts lock',async()=>{
 const s=setup();const {code}=await s.call(OWNER,'owner_pt_code_create',{label:'x',package:null});
 for(let i=0;i<5;i++)assert.equal((await s.call(M,'billing_pt_code_redeem',{code:'FMZ-AAAA-AAA'+i})).code,'pt_code_invalid');
 assert.equal((await s.call(M,'billing_pt_code_redeem',{code})).code,'pt_code_locked','even the right code waits');
 assert.deepEqual(await s.call(M2,'billing_pt_code_redeem',{code}),{ok:true},'per member');
 s.travel(60*60*1000+1);
 const b=await s.call(OWNER,'owner_pt_code_create',{label:'y',package:null});
 assert.deepEqual(await s.call(M,'billing_pt_code_redeem',{code:b.code}),{ok:true},'after an hour it works again');
});
test('member cannot call owner ops',async()=>{
 const s=setup();
 for(const op of ['owner_pt_code_create','owner_pt_code_revoke','owner_pt_codes'])
  assert.equal((await s.call(M,op,{label:'x',package:null,id:'x'})).code,'owner_only');
});
test('pt_request op removed',async()=>{
 const s=setup();
 assert.equal((await s.call(M,'billing_pt_request',{goal:'Fit',days:[],note:'',contactOk:true})).code,'request_invalid');
});
test('already_pt',async()=>{
 const s=setup();
 await s.call(OWNER,'owner_pt_add',{actor:M,migration:true});
 const {code}=await s.call(OWNER,'owner_pt_code_create',{label:'x',package:null});
 assert.equal((await s.call(M,'billing_pt_code_redeem',{code})).code,'already_pt');
 assert.equal((await s.call(OWNER,'owner_pt_codes')).codes[0].usedBy,null,'the code stays usable');
});
test('create validates label and package',async()=>{
 const s=setup();
 for(const bad of [{label:'',package:null},{label:'x'.repeat(81),package:null},{label:'x',package:{...PKG,price:0}},{label:'x',package:{...PKG,cycle:'week'}},{label:'x',package:{...PKG,text:''}}])
  assert.equal((await s.call(OWNER,'owner_pt_code_create',bad)).code,'request_invalid',JSON.stringify(bad));
});
test('front: a used code with a package becomes one Geld client, then the coach updates',async()=>{
 const Geld=require('../geld_v1/front.cjs'),BF=require('./front.cjs'),A='16000000-0000-4000-8000-00000000aaaa';
 const geld=Geld.create({ownerActor:BF.OWNER_ACTOR,nameFor:()=>'Anna',emailFor:()=>'anna@example.invalid',now:()=>T0});
 let ticks=0;
 const billing=BF.create({now:()=>T0,nameFor:()=>'Anna',onPtCode:async x=>{await geld.savePtPackage(x.actor,x.package);ticks++;}});
 await geld.savePtPackage(A,null);
 const {code}=await billing.handle(BF.OWNER_ACTOR,{operation:'owner_pt_code_create',input:{label:'Anna',package:PKG}});
 assert.deepEqual(await billing.handle(A,{operation:'billing_pt_code_redeem',input:{code}}),{ok:true});
 const clients=(await geld.store.load('settings')).clients.filter(c=>c.actor===A);
 assert.equal(clients.length,1);
 assert.deepEqual(clients[0].package,{text:'Personal training',price:12900,cycle:'4w',anchor:20,next:'2026-12-20'});
 assert.equal(clients[0].email,'anna@example.invalid');assert.equal(ticks,1);
});
