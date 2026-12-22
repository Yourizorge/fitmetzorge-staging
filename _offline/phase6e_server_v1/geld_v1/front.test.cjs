'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const GF=require('./front.cjs'),BF=require('../billing_v1/front.cjs'),C=require('../billing_v1/copy.cjs');
const OWNER=BF.OWNER_ACTOR,M='16000000-0000-4000-8000-000000000001';
const names={[M]:'member@example.invalid',[OWNER]:'youri@example.invalid'};
function setup(){
 const geld=GF.create({nameFor:a=>names[a]||null,ownerActor:OWNER});
 const billing=BF.create({nameFor:a=>names[a]||null,knownActors:()=>Object.keys(names),onMoney:geld.recordApp});
 geld.useBilling(billing);
 return {geld,billing};
}
const Q=()=>{const d=new Date();return {kind:'quarter',year:Number(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric'}).format(d)),n:Math.ceil(Number(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',month:'2-digit'}).format(d))/3)};};

test('owner reads through {operation,input}; members are refused',async()=>{
 const {geld}=setup();
 const r=await geld.handle(OWNER,{workspace:'w',version:1,operation:'geld_read',input:{period:Q(),side:'all'}});
 assert.equal(r.ok,true,JSON.stringify(r));
 assert.equal((await geld.handle(M,{operation:'geld_read',input:{period:Q(),side:'all'}})).code,'owner_only');
});
test('an app payment shows up as an app row; PT members are offered as clients',async()=>{
 const {geld,billing}=setup();
 const s=await billing.handle(M,{operation:'billing_checkout_start',plan:'ai',interval:'month',consent:{immediateStart:true,textVersion:C.CONSENT_VERSION}});
 await billing.route({method:'POST',url:'/billing/sim/complete',headers:{}},JSON.stringify({session:s.url.split('/').pop(),method:'card',outcome:'paid'}));
 await billing.handle(OWNER,{operation:'owner_pt_add',actor:M,end:null,migration:true});
 const r=await geld.handle(OWNER,{operation:'geld_read',input:{period:Q(),side:'app'}});
 assert.ok(r.rows.some(x=>x.category==='app_abonnement'&&x.amount===1999));
 assert.deepEqual(r.ptMembers,[{actor:M,name:'member@example.invalid',email:'member@example.invalid'}]);
});
test('a 4 MiB receipt is accepted',async()=>{
 const {geld}=setup();
 const r=await geld.handle(OWNER,{operation:'geld_file_put',input:{name:'bon.jpg',mime:'image/jpeg',data:Buffer.alloc(4*1024*1024,1).toString('base64')}});
 assert.equal(r.ok,true,JSON.stringify(r));
});
test('review: a bank file up to 2 MB may be sent; other requests stay small',()=>{
 assert.equal(GF.bodyLimit('geld_bank_import')>=2*1024*1024+200000,true);
 assert.equal(GF.bodyLimit('geld_entry_save'),131072);
 assert.equal(GF.bodyLimit('geld_file_put'),Infinity);
});
