'use strict';
// Apple-aankopen: alleen een JWS met een keten tot de vertrouwde root, Apple-OID's en een geldige handtekening telt.
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const A=require('./apple.cjs');
const D=n=>fs.readFileSync(path.join(__dirname,'testdata',n));
const cert=n=>new crypto.X509Certificate(D(n+'.pem'));
const der=n=>cert(n).raw.toString('base64');
const b64u=b=>Buffer.from(b).toString('base64').replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_');
function jws(payload,{leaf='leaf',inter='inter',root='root',key=leaf}={}){
 const h=b64u(JSON.stringify({alg:'ES256',x5c:[der(leaf),der(inter),der(root)]})),p=b64u(JSON.stringify(payload));
 const sig=crypto.sign('sha256',Buffer.from(h+'.'+p),{key:crypto.createPrivateKey(D(key+'.key')),dsaEncoding:'ieee-p1363'});
 return h+'.'+p+'.'+b64u(sig);
}
const ROOTS=[cert('root')],NOW=Date.UTC(2027,1,10),DAY=86400000,TOKEN='4f1b2c3d-1111-4222-8333-444455556666';
const OPTS={bundle:'nl.fitmetzorge.app',environments:['production','sandbox'],token:TOKEN,now:NOW};
const tx=(x={})=>({originalTransactionId:'2000000012345678',transactionId:'2000000099999999',bundleId:'nl.fitmetzorge.app',productId:'fmz_ai_maand',
 purchaseDate:NOW-DAY,originalPurchaseDate:NOW-40*DAY,expiresDate:NOW+29*DAY,appAccountToken:TOKEN,environment:'Production',type:'Auto-Renewable Subscription',...x});

test('de echte Apple Root CA - G3 is vastgepind',()=>{
 assert.equal(A.APPLE_ROOT.fingerprint256,'63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79');
 assert.match(A.APPLE_ROOT.subject,/Apple Root CA - G3/);
});
test('geldige aankoop wordt een actief winkelabonnement',()=>{
 const r=A.fromTransaction(A.verifyJws(jws(tx()),{roots:ROOTS,now:NOW}),OPTS);
 assert.deepEqual(r,{id:'apple:2000000012345678',store:'apple',product:'fmz_ai_maand',plan:'ai',interval:'month',status:'active',period_end:NOW+29*DAY,auto_renew:true,first_at:NOW-40*DAY,environment:'production',bought_at:tx().purchaseDate});
});
test('vervalste ketens en handtekeningen worden geweigerd',()=>{
 assert.throws(()=>A.verifyJws(jws(tx()),{now:NOW}),/apple_chain/); // standaard alleen de echte Apple-root
 assert.throws(()=>A.verifyJws(jws(tx(),{leaf:'nep-leaf',inter:'nep-inter',root:'nep-root'}),{roots:ROOTS,now:NOW}),/apple_chain/);
 assert.throws(()=>A.verifyJws(jws(tx(),{leaf:'nep-leaf'}),{roots:ROOTS,now:NOW}),/apple_chain/); // eind niet door tussen getekend
 assert.throws(()=>A.verifyJws(jws(tx(),{leaf:'leaf-zonder-oid'}),{roots:ROOTS,now:NOW}),/apple_chain/);
 assert.throws(()=>A.verifyJws(jws(tx(),{key:'inter'}),{roots:ROOTS,now:NOW}),/apple_signature/);
 const ok=jws(tx()),[h,,s]=ok.split('.');
 assert.throws(()=>A.verifyJws(h+'.'+b64u(JSON.stringify(tx({productId:'fmz_ai_jaar'})))+'.'+s,{roots:ROOTS,now:NOW}),/apple_signature/);
 for(const bad of ['', 'a.b', 'x.y.z', null])assert.throws(()=>A.verifyJws(bad,{roots:ROOTS,now:NOW}));
});
test('review: eindcertificaat met een RSA-sleutel (geen ES256) wordt geweigerd; OID-extensies worden echt gelezen',()=>{
 assert.throws(()=>A.verifyJws(jws(tx(),{leaf:'leaf-rsa'}),{roots:ROOTS,now:NOW}),/apple_chain/);
 assert.deepEqual(A.extensionOids(cert('leaf').raw).includes('1.2.840.113635.100.6.11.1'),true);
 assert.deepEqual(A.extensionOids(cert('leaf-zonder-oid').raw).includes('1.2.840.113635.100.6.11.1'),false);
 assert.deepEqual(A.extensionOids(cert('inter').raw).includes('1.2.840.113635.100.6.2.1'),true);
});
test('andere app, ander lid, onbekend product of verkeerde omgeving: geweigerd',()=>{
 const v=t=>A.fromTransaction(A.verifyJws(jws(t),{roots:ROOTS,now:NOW}),OPTS);
 assert.throws(()=>v(tx({bundleId:'com.ander.app'})),/apple_bundle/);
 assert.throws(()=>v(tx({appAccountToken:'99999999-1111-4222-8333-444455556666'})),/apple_account/);
 assert.throws(()=>v(tx({productId:'fmz_goud'})),/apple_product/);
 assert.throws(()=>A.fromTransaction(tx({environment:'Sandbox'}),{...OPTS,environments:['production']}),/apple_environment/);
});
test('verlopen, terugbetaald en grace',()=>{
 assert.equal(A.fromTransaction(tx({expiresDate:NOW-DAY}),OPTS).status,'expired');
 assert.equal(A.fromTransaction(tx({revocationDate:NOW-1000}),OPTS).status,'revoked');
 const g=A.fromTransaction(tx({expiresDate:NOW-DAY}),{...OPTS,renewal:{autoRenewStatus:1,gracePeriodExpiresDate:NOW+5*DAY}});
 assert.deepEqual([g.status,g.period_end,g.auto_renew],['grace',NOW+5*DAY,true]);
 assert.equal(A.fromTransaction(tx(),{...OPTS,renewal:{autoRenewStatus:0}}).auto_renew,false);
});
test('melding van Apple (V2): terugbetaling trekt in, lid via appAccountToken',()=>{
 const n=jws({notificationType:'REFUND',notificationUUID:'u-1',data:{bundleId:'nl.fitmetzorge.app',environment:'Production',signedTransactionInfo:jws(tx())}});
 const r=A.fromNotification(n,{roots:ROOTS,now:NOW,bundle:'nl.fitmetzorge.app',environments:['production']});
 assert.equal(r.record.status,'revoked');assert.equal(r.token,TOKEN);assert.equal(r.uuid,'u-1');
 const renew=jws({notificationType:'DID_CHANGE_RENEWAL_STATUS',notificationUUID:'u-2',data:{signedTransactionInfo:jws(tx()),signedRenewalInfo:jws({autoRenewStatus:0,originalTransactionId:'2000000012345678'})}});
 assert.equal(A.fromNotification(renew,{roots:ROOTS,now:NOW,bundle:'nl.fitmetzorge.app',environments:['production']}).record.auto_renew,false);
 assert.throws(()=>A.fromNotification(jws({notificationType:'REFUND'},{leaf:'nep-leaf',inter:'nep-inter',root:'nep-root'}),{roots:ROOTS,now:NOW,bundle:'nl.fitmetzorge.app',environments:['production']}),/apple_chain/);
});
