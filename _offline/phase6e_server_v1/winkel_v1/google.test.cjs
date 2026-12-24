'use strict';
// Google Play-abonnementen: wij vragen Google zelf wat het abonnement is (nagebootst), en bevestigen de aankoop.
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const G=require('./google.cjs');
const NOW=Date.UTC(2027,1,10),DAY=86400000,ACC='4f1b2c3d-1111-4222-8333-444455556666',TOKEN='tok.abcdefghijklmnop-123';
const iso=ms=>new Date(ms).toISOString();
const sub=(x={},li={})=>({startTime:iso(NOW-40*DAY),subscriptionState:'SUBSCRIPTION_STATE_ACTIVE',acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',
 externalAccountIdentifiers:{obfuscatedExternalAccountId:ACC},lineItems:[{productId:'fmz_pro_jaar',expiryTime:iso(NOW+300*DAY),autoRenewingPlan:{autoRenewEnabled:true},...li}],...x});
const {privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
const SA={client_email:'fmz@test.iam.gserviceaccount.com',private_key:privateKey.export({type:'pkcs8',format:'pem'}),token_uri:'https://oauth2.example/token'};
function fakeFetch(answer){
 const calls=[];
 const f=async(url,o)=>{calls.push({url,method:o.method,auth:o.headers?.Authorization,body:o.body});
  if(url===SA.token_uri)return {ok:true,status:200,json:async()=>({access_token:'at-1',expires_in:3600})};
  if(o.method==='GET')return typeof answer==='number'?{ok:false,status:answer,json:async()=>({})}:{ok:true,status:200,json:async()=>answer};
  return {ok:true,status:200,json:async()=>({})};};
 f.calls=calls;return f;
}

test('actief jaarabonnement Pro; id is een hash van het token (token zelf niet opgeslagen)',async()=>{
 const f=fakeFetch(sub()),g=G.create({serviceAccount:SA,fetch:f,now:()=>NOW});
 const r=await g.check(TOKEN,{account:ACC});
 assert.deepEqual(r.record,{id:'google:'+crypto.createHash('sha256').update(TOKEN).digest('hex'),store:'google',product:'fmz_pro_jaar',plan:'pro',interval:'year',
  status:'active',period_end:NOW+300*DAY,auto_renew:true,first_at:NOW-40*DAY,environment:'production'});
 assert.equal(r.acknowledged,false);
 assert.match(f.calls[1].url,/applications\/nl\.fitmetzorge\.app\/purchases\/subscriptionsv2\/tokens\/tok\.abcdefghijklmnop-123$/);
 assert.equal(f.calls[1].auth,'Bearer at-1');
 const jwt=new URLSearchParams(f.calls[0].body).get('assertion').split('.');
 assert.equal(JSON.parse(Buffer.from(jwt[1],'base64url')).scope,'https://www.googleapis.com/auth/androidpublisher');
 await g.check(TOKEN,{account:ACC});assert.equal(f.calls.filter(c=>c.url===SA.token_uri).length,1,'toegangstoken hergebruikt');
});
test('ander lid, onbekend product, test-aankoop in productie: geweigerd',async()=>{
 const run=(s,o={})=>G.create({serviceAccount:SA,fetch:fakeFetch(s),now:()=>NOW}).check(TOKEN,{account:ACC,...o});
 await assert.rejects(run(sub({externalAccountIdentifiers:{obfuscatedExternalAccountId:'ander'}})),/google_account/);
 await assert.rejects(run(sub({},{productId:'fmz_goud'})),/google_product/);
 await assert.rejects(run(sub({testPurchase:{}}),{environments:['production']}),/google_environment/);
 await assert.rejects(run(404),/google_purchase/);
 await assert.rejects(run(503),/google_unavailable/);
 await assert.rejects(run(sub()).then(()=>G.create({serviceAccount:SA,fetch:fakeFetch(sub()),now:()=>NOW}).check('kort')),/request_invalid/);
});
test('zonder koppel-ID (Android-app kan het niet meegeven): geldig voor wie het token instuurt; een ander koppel-ID blijft geweigerd',()=>{
 const r=G.toRecord(sub({externalAccountIdentifiers:undefined}),{token:TOKEN,account:ACC,now:NOW});
 assert.equal(r.record.status,'active');assert.equal(r.account,null);
 assert.throws(()=>G.toRecord(sub({externalAccountIdentifiers:{obfuscatedExternalAccountId:'ander'}}),{token:TOKEN,account:ACC,now:NOW}),/google_account/);
});
test('toestanden: opgezegd loopt af, grace, on hold en verlopen',()=>{
 const st=(state,li)=>G.toRecord(sub({subscriptionState:state},li),{token:TOKEN,now:NOW}).record;
 assert.deepEqual([st('SUBSCRIPTION_STATE_CANCELED').status,st('SUBSCRIPTION_STATE_CANCELED').auto_renew],['active',false]);
 assert.equal(st('SUBSCRIPTION_STATE_IN_GRACE_PERIOD').status,'grace');
 assert.equal(st('SUBSCRIPTION_STATE_ON_HOLD').status,'expired');
 assert.equal(st('SUBSCRIPTION_STATE_ACTIVE',{expiryTime:iso(NOW-1)}).status,'expired');
 assert.equal(G.toRecord(sub({linkedPurchaseToken:'oud.token-1234567'}),{token:TOKEN,now:NOW}).linked,G.idFor('oud.token-1234567'));
});
test('bevestigen gaat naar het juiste adres; zonder sleutel staat Google uit',async()=>{
 const f=fakeFetch(sub());await G.create({serviceAccount:SA,fetch:f,now:()=>NOW}).acknowledge('fmz_pro_jaar',TOKEN);
 assert.match(f.calls.at(-1).url,/purchases\/subscriptions\/fmz_pro_jaar\/tokens\/tok\.abcdefghijklmnop-123:acknowledge$/);assert.equal(f.calls.at(-1).method,'POST');
 assert.equal(G.create({}),null);
});
test('melding van Google (Pub/Sub) geeft alleen het token en het soort',()=>{
 const data=Buffer.from(JSON.stringify({packageName:'nl.fitmetzorge.app',subscriptionNotification:{notificationType:12,purchaseToken:TOKEN,subscriptionId:'fmz_pro_jaar'}})).toString('base64');
 assert.deepEqual(G.fromPush({message:{data}}),{token:TOKEN,type:12,pakket:'nl.fitmetzorge.app'});
 assert.equal(G.fromPush({message:{data:'onzin'}}),null);assert.equal(G.REVOKED,12);
});
