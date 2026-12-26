'use strict';
// winkel_v1/apple.cjs: controle van App Store-aankopen (StoreKit 2) en App Store Server Notifications V2.
// Alles wat Apple stuurt is een JWS met de certificaatketen in de header (x5c). Wij vertrouwen alleen een keten die
// eindigt in de vastgepinde Apple Root CA - G3 (AppleRootCA-G3.cer, van apple.com/certificateauthority), met de
// Apple-OID's op tussen- en eindcertificaat, en een geldige ES256-handtekening. Pas daarna lezen we de inhoud.
const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const {X509Certificate}=crypto;
const fail=code=>{throw Error(code);};
// Apple-OID's: Mac App Store Receipt Signing (eindcertificaat) en Apple WWDR (tussencertificaat).
const OID_LEAF='1.2.840.113635.100.6.11.1',OID_INTER='1.2.840.113635.100.6.2.1';
// Kleine DER-lezer: de OID's van de extensies van een certificaat (tbsCertificate [3] -> Extension -> extnID).
function tlv(b,p){if(p+2>b.length)throw Error('der');let len=b[p+1],off=p+2;
 if(len&0x80){const n=len&0x7f;if(n<1||n>4)throw Error('der');len=0;for(let i=0;i<n;i++)len=len*256+b[off+i];off+=n;}
 if(off+len>b.length)throw Error('der');return {tag:b[p],start:off,end:off+len};}
function kids(b,node){const out=[];for(let p=node.start;p<node.end;){const k=tlv(b,p);out.push(k);p=k.end;}return out;}
function oidText(b){const v=[Math.floor(b[0]/40),b[0]%40];let x=0;for(let i=1;i<b.length;i++){x=x*128+(b[i]&0x7f);if(!(b[i]&0x80)){v.push(x);x=0;}}return v.join('.');}
function extensionOids(der){
 try{const tbs=kids(der,tlv(der,0))[0],ext=kids(der,tbs).find(k=>k.tag===0xa3);if(!ext)return [];
  return kids(der,kids(der,ext)[0]).map(e=>kids(der,e)[0]).filter(o=>o.tag===0x06).map(o=>oidText(der.subarray(o.start,o.end)));}
 catch{return [];}
}
const APPLE_ROOT=new X509Certificate(fs.readFileSync(path.join(__dirname,'AppleRootCA-G3.cer')));
const APPLE_ROOT_SHA256='63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79';
if(APPLE_ROOT.fingerprint256!==APPLE_ROOT_SHA256)fail('apple_root_mismatch');

const PRODUCTS=Object.freeze({fmz_pro_maand:['pro','month'],fmz_pro_jaar:['pro','year'],fmz_ai_maand:['ai','month'],fmz_ai_jaar:['ai','year']});
const b64u=s=>Buffer.from(String(s).replace(/-/g,'+').replace(/_/g,'/'),'base64');
const json=b=>{try{return JSON.parse(b.toString('utf8'));}catch{fail('apple_jws');}};
const valid=(c,now)=>Date.parse(c.validFrom)<=now&&now<=Date.parse(c.validTo);

// verifyJws(jws,{roots,now}) -> payload. roots: vertrouwde root-certificaten (standaard alleen Apple Root CA - G3).
function verifyJws(jws,{roots=[APPLE_ROOT],now=Date.now()}={}){
 if(typeof jws!=='string'||jws.length>64000)fail('apple_jws');
 const parts=jws.split('.');if(parts.length!==3)fail('apple_jws');
 const head=json(b64u(parts[0]));
 if(head.alg!=='ES256'||!Array.isArray(head.x5c)||head.x5c.length!==3)fail('apple_jws');
 let leaf,inter,root;
 try{[leaf,inter,root]=head.x5c.map(x=>new X509Certificate(Buffer.from(x,'base64')));}catch{fail('apple_chain');}
 // De root in de header moet byte voor byte een van onze vertrouwde roots zijn.
 if(!roots.some(r=>r.raw.equals(root.raw)))fail('apple_chain');
 if(!inter.verify(root.publicKey)||!leaf.verify(inter.publicKey))fail('apple_chain');
 if(!extensionOids(inter.raw).includes(OID_INTER)||!extensionOids(leaf.raw).includes(OID_LEAF))fail('apple_chain');
 // ES256 betekent: eindcertificaat met een EC P-256-sleutel (een RSA-sleutel zou anders ook 'kloppen'); tussen = CA, eind niet.
 const kd=leaf.publicKey.asymmetricKeyDetails||{};
 if(leaf.publicKey.asymmetricKeyType!=='ec'||kd.namedCurve!=='prime256v1'||inter.ca!==true||leaf.ca!==false)fail('apple_chain');
 if(![leaf,inter,root].every(c=>valid(c,now)))fail('apple_chain');
 const sig=b64u(parts[2]);
 const ok=crypto.verify('sha256',Buffer.from(parts[0]+'.'+parts[1]),{key:leaf.publicKey,dsaEncoding:'ieee-p1363'},sig);
 if(!ok)fail('apple_signature');
 return json(b64u(parts[1]));
}

// fromTransaction(payload,{bundle,environments,token,now}) -> store_sub-record (zonder auto_renew uit renewal-info).
// token: het koppel-ID van het lid (appAccountToken); null = niet controleren (melding: we zoeken het lid juist zo op).
function fromTransaction(t,{bundle,environments,token=null,now=Date.now(),renewal=null}){
 if(!t||typeof t!=='object')fail('apple_transaction');
 if(t.bundleId!==bundle)fail('apple_bundle');
 const env=String(t.environment||'').toLowerCase();
 if(!environments.includes(env))fail('apple_environment');
 const p=PRODUCTS[t.productId];if(!p)fail('apple_product');
 if(token!==null&&String(t.appAccountToken||'').toLowerCase()!==token.toLowerCase())fail('apple_account');
 const orig=String(t.originalTransactionId||'');if(!/^[0-9]{1,40}$/.test(orig))fail('apple_transaction');
 const expires=Number(t.expiresDate);if(!Number.isSafeInteger(expires))fail('apple_transaction');
 const grace=Number(renewal?.gracePeriodExpiresDate);
 let status='expired',end=expires;
 if(t.revocationDate)status='revoked';
 else if(expires>now)status='active';
 else if(Number.isSafeInteger(grace)&&grace>now){status='grace';end=grace;}
 const first=Number(t.originalPurchaseDate||t.purchaseDate),bought=Number(t.purchaseDate);
 return {id:'apple:'+orig,store:'apple',product:t.productId,plan:p[0],interval:p[1],status,period_end:end,
  auto_renew:renewal?Number(renewal.autoRenewStatus)===1:status==='active',first_at:Number.isSafeInteger(first)?first:Math.min(now,expires),environment:env==='production'?'production':'sandbox',
  ...(Number.isSafeInteger(bought)&&bought>0?{bought_at:bought}:{})}; // bought_at: begin van deze betaalde periode; bepaalt welke informatie nieuwer is
}

// fromNotification(signedPayload,opts) -> {uuid,type,record,token}. Gooit bij een ongeldige melding.
function fromNotification(signedPayload,{roots,now=Date.now(),bundle,environments}){
 const n=verifyJws(signedPayload,{roots,now});
 const d=n.data||{};
 if(!d.signedTransactionInfo)return {uuid:String(n.notificationUUID||''),type:String(n.notificationType||''),record:null,token:null};
 const t=verifyJws(d.signedTransactionInfo,{roots,now});
 const renewal=d.signedRenewalInfo?verifyJws(d.signedRenewalInfo,{roots,now}):null;
 const record=fromTransaction(t,{bundle,environments,token:null,now,renewal});
 // REFUND / REVOKE: Apple zet ook revocationDate in de transactie; voor de zekerheid ook op het type.
 if(['REFUND','REVOKE'].includes(n.notificationType))record.status='revoked';
 return {uuid:String(n.notificationUUID||''),type:String(n.notificationType||''),record,token:t.appAccountToken?String(t.appAccountToken).toLowerCase():null};
}

module.exports=Object.freeze({PRODUCTS,APPLE_ROOT,extensionOids,verifyJws,fromTransaction,fromNotification});
