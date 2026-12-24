'use strict';
// winkel_v1/google.cjs: controle van Play Store-abonnementen via de Google Play Developer API (subscriptionsv2).
// De app geeft alleen een purchaseToken; wat het abonnement is, vragen wij zelf aan Google met Youri's
// service-account (JSON-sleutel uit de Play Console, nooit in git). Een melding van Google (RTDN) is voor ons
// alleen een seintje om opnieuw te vragen: die geeft zelf nooit toegang.
const crypto=require('node:crypto');
const {PRODUCTS}=require('./apple.cjs');
const fail=code=>{throw Error(code);};
const API='https://androidpublisher.googleapis.com/androidpublisher/v3/applications/';
const SCOPE='https://www.googleapis.com/auth/androidpublisher';
const b64u=b=>Buffer.from(b).toString('base64').replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_');
const tokenOk=t=>typeof t==='string'&&/^[A-Za-z0-9._:-]{10,1000}$/.test(t);
const idFor=t=>'google:'+crypto.createHash('sha256').update(t).digest('hex');
// Toestand bij Google -> onze status. CANCELED = opgezegd maar betaald tot expiryTime.
const STATE={SUBSCRIPTION_STATE_ACTIVE:'active',SUBSCRIPTION_STATE_CANCELED:'active',SUBSCRIPTION_STATE_IN_GRACE_PERIOD:'grace',
 SUBSCRIPTION_STATE_ON_HOLD:'expired',SUBSCRIPTION_STATE_PAUSED:'expired',SUBSCRIPTION_STATE_EXPIRED:'expired',SUBSCRIPTION_STATE_PENDING:'expired'};

// toRecord(antwoord,{token,account,now}) -> {record,linked,acknowledged}. account: verwacht koppel-ID (null = niet controleren).
function toRecord(s,{token,account=null,now=Date.now(),environments=['production','sandbox']}){
 if(!s||typeof s!=='object'||!Array.isArray(s.lineItems)||!s.lineItems.length)fail('google_purchase');
 const li=s.lineItems[0],p=PRODUCTS[li.productId];if(!p)fail('google_product');
 const acc=s.externalAccountIdentifiers?.obfuscatedExternalAccountId??null;
 // Zonder koppel-ID (de Android-app kan het mogelijk niet meegeven) telt het token zelf; de service geeft het dan alleen
 // aan het eerste lid dat het instuurt. Een ander koppel-ID dan dat van dit lid: geweigerd.
 if(account!==null&&acc!==null&&String(acc).toLowerCase()!==account.toLowerCase())fail('google_account');
 const env=s.testPurchase?'sandbox':'production';if(!environments.includes(env))fail('google_environment');
 const end=Date.parse(li.expiryTime);if(!Number.isFinite(end))fail('google_purchase');
 let status=STATE[s.subscriptionState];if(!status)fail('google_purchase');
 if(status==='active'&&end<=now)status='expired';
 const start=Date.parse(s.startTime);
 const record={id:idFor(token),store:'google',product:li.productId,plan:p[0],interval:p[1],status,period_end:end,
  auto_renew:s.subscriptionState!=='SUBSCRIPTION_STATE_CANCELED'&&li.autoRenewingPlan?.autoRenewEnabled!==false,
  first_at:Number.isFinite(start)?Math.min(start,end-1):Math.min(now,end-1),environment:env};
 return {record,linked:tokenOk(s.linkedPurchaseToken)?idFor(s.linkedPurchaseToken):null,
  acknowledged:s.acknowledgementState==='ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',account:acc?String(acc).toLowerCase():null};
}

// create({serviceAccount,pakket,fetch,now}): serviceAccount = geparste JSON-sleutel {client_email,private_key,token_uri}.
function create({serviceAccount,pakket='nl.fitmetzorge.app',fetch=globalThis.fetch,now=()=>Date.now()}={}){
 if(!serviceAccount?.client_email||!serviceAccount?.private_key)return null; // nog geen sleutel: Google-betalingen uit
 const tokenUri=serviceAccount.token_uri||'https://oauth2.googleapis.com/token';
 let cached=null;
 async function access(){
  if(cached&&cached.until>now()+60000)return cached.token;
  const iat=Math.floor(now()/1000);
  const head=b64u(JSON.stringify({alg:'RS256',typ:'JWT'})),body=b64u(JSON.stringify({iss:serviceAccount.client_email,scope:SCOPE,aud:tokenUri,iat,exp:iat+3600}));
  const sig=b64u(crypto.sign('sha256',Buffer.from(head+'.'+body),serviceAccount.private_key));
  const r=await fetch(tokenUri,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
   body:'grant_type='+encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')+'&assertion='+head+'.'+body+'.'+sig});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||typeof j.access_token!=='string')fail('google_auth');
  cached={token:j.access_token,until:now()+(Number(j.expires_in)||3600)*1000};
  return cached.token;
 }
 async function call(method,url){
  const r=await fetch(url,{method,headers:{Authorization:'Bearer '+await access()}});
  if(r.status===404||r.status===410||r.status===400)fail('google_purchase');
  if(!r.ok)fail('google_unavailable');
  return method==='GET'?await r.json():null;
 }
 return Object.freeze({
  async check(token,{account=null,environments}={}){
   if(!tokenOk(token))fail('request_invalid');
   const s=await call('GET',API+encodeURIComponent(pakket)+'/purchases/subscriptionsv2/tokens/'+encodeURIComponent(token));
   return toRecord(s,{token,account,now:now(),environments});
  },
  // Zonder bevestiging binnen 3 dagen betaalt Google de klant terug.
  async acknowledge(product,token){
   if(!PRODUCTS[product]||!tokenOk(token))fail('request_invalid');
   await call('POST',API+encodeURIComponent(pakket)+'/purchases/subscriptions/'+encodeURIComponent(product)+'/tokens/'+encodeURIComponent(token)+':acknowledge');
  }
 });
}

// RTDN (Pub/Sub push): {message:{data:base64(JSON)}} -> {token,type} of null.
function fromPush(body){
 try{
  const d=JSON.parse(Buffer.from(String(body?.message?.data||''),'base64').toString('utf8'));
  const n=d.subscriptionNotification;if(!n||!tokenOk(n.purchaseToken))return null;
  return {token:n.purchaseToken,type:Number(n.notificationType),pakket:String(d.packageName||'')};
 }catch{return null;}
}
// notificationType 12 = SUBSCRIPTION_REVOKED (terugbetaald/ingetrokken): toegang direct weg.
const REVOKED=12;

module.exports=Object.freeze({STATE,REVOKED,idFor,toRecord,create,fromPush});
