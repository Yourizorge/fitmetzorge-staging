'use strict';
// Het hele pad: lid koopt in de app -> server controleert -> abonnementsdocument -> toegang. Plus meldingen van de winkels.
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const W=require('./service.cjs'),S=require('../billing_v1/store.cjs'),R=require('../billing_v1/rules.cjs'),G=require('./google.cjs');
const D=n=>fs.readFileSync(path.join(__dirname,'testdata',n));
const cert=n=>new crypto.X509Certificate(D(n+'.pem'));
const b64u=b=>Buffer.from(b).toString('base64url');
function jws(payload,{leaf='leaf',inter='inter',root='root'}={}){
 const h=b64u(JSON.stringify({alg:'ES256',x5c:[leaf,inter,root].map(n=>cert(n).raw.toString('base64'))})),p=b64u(JSON.stringify(payload));
 return h+'.'+p+'.'+b64u(crypto.sign('sha256',Buffer.from(h+'.'+p),{key:crypto.createPrivateKey(D(leaf+'.key')),dsaEncoding:'ieee-p1363'}));
}
const NOW=Date.UTC(2027,1,10),DAY=86400000,SECRET='test-geheim-0123456789abcdef';
const koppel=W.koppelFor(SECRET);
const tx=(actor,x={})=>({originalTransactionId:'2000000000000001',bundleId:'nl.fitmetzorge.app',productId:'fmz_ai_maand',purchaseDate:NOW-DAY,originalPurchaseDate:NOW-DAY,
 expiresDate:NOW+29*DAY,appAccountToken:koppel(actor),environment:'Production',...x});
function fakeGoogle(answers){
 const acks=[];
 return {acks,environments:['production'],async check(token,{account=null}={}){const s=answers[token];if(!s)throw Error('google_purchase');
  return G.toRecord(s,{token,account,now:NOW,environments:['production']});},async acknowledge(p,t){acks.push([p,t]);}};
}
const gsub=(actor,x={})=>({startTime:new Date(NOW-DAY).toISOString(),subscriptionState:'SUBSCRIPTION_STATE_ACTIVE',acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',
 externalAccountIdentifiers:{obfuscatedExternalAccountId:koppel(actor)},lineItems:[{productId:'fmz_pro_maand',expiryTime:new Date(NOW+30*DAY).toISOString()}],...x});
function setup(googleAnswers={},leden=[]){
 const store=S.memory(),google=fakeGoogle(googleAnswers);
 const w=W.create({store,secret:SECRET,now:()=>NOW,ownerActor:'eigenaar',actors:async()=>leden,apple:{roots:[cert('root')],environments:['production']},google,googleKey:'meldsleutel-123'});
 const tier=async a=>R.summary(await store.load(a),NOW).tier;
 return {store,google,w,tier};
}
const post=(url,body)=>({req:{method:'POST',url},raw:JSON.stringify(body)});

test('koppel-ID is een vaste UUID per lid en verschilt per lid',()=>{
 assert.match(koppel('lid-1'),/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
 assert.equal(koppel('lid-1'),koppel('lid-1'));assert.notEqual(koppel('lid-1'),koppel('lid-2'));
});
test('Apple: lid koopt Youri AI en krijgt direct toegang; dezelfde aankoop van een ander lid telt niet',async()=>{
 const {w,tier}=setup();
 const r=await w.handle('lid-1',{operation:'winkel_apple',jws:jws(tx('lid-1'))});
 assert.equal(r.ok,true);assert.equal(r.abonnement.store,'apple');assert.equal(await tier('lid-1'),'ai');
 // Lid 2 stuurt de JWS van lid 1 in: verkeerd koppel-ID.
 assert.deepEqual(await w.handle('lid-2',{operation:'winkel_apple',jws:jws(tx('lid-1'))}),{ok:false,code:'apple_account'});
 assert.equal(await tier('lid-2'),'free');
 // Nep-keten: geweigerd.
 assert.equal((await w.handle('lid-2',{operation:'winkel_apple',jws:jws(tx('lid-2'),{leaf:'nep-leaf',inter:'nep-inter',root:'nep-root'})})).code,'apple_chain');
 // Eigenaar koopt niets.
 assert.equal((await w.handle('eigenaar',{operation:'winkel_apple',jws:jws(tx('eigenaar'))})).code,'store_owner');
});
test('Apple-melding: verlenging verlengt, terugbetaling trekt in, oude melding draait niets terug, nep geeft 400',async()=>{
 const {w,store,tier}=setup();
 await w.handle('lid-1',{operation:'winkel_apple',jws:jws(tx('lid-1'))});
 const melding=(type,t)=>post('/api/winkel/apple',{signedPayload:jws({notificationType:type,notificationUUID:crypto.randomUUID(),data:{signedTransactionInfo:jws(t)}})});
 let m=melding('DID_RENEW',tx('lid-1',{expiresDate:NOW+59*DAY}));
 assert.equal((await w.route(m.req,m.raw)).status,200);
 assert.equal((await store.load('lid-1')).store_subs[0].period_end,NOW+59*DAY);
 m=melding('DID_RENEW',tx('lid-1',{expiresDate:NOW+29*DAY}));await w.route(m.req,m.raw); // oud, te laat binnen
 assert.equal((await store.load('lid-1')).store_subs[0].period_end,NOW+59*DAY);
 m=melding('REFUND',tx('lid-1',{expiresDate:NOW+59*DAY,revocationDate:NOW}));await w.route(m.req,m.raw);
 assert.equal(await tier('lid-1'),'free');
 const nep=post('/api/winkel/apple',{signedPayload:jws({notificationType:'DID_RENEW',data:{signedTransactionInfo:jws(tx('lid-1'))}},{leaf:'nep-leaf',inter:'nep-inter',root:'nep-root'})});
 assert.equal((await w.route(nep.req,nep.raw)).status,400);
 const onbekend=melding('SUBSCRIBED',tx('niemand',{originalTransactionId:'2000000000000999'}));
 assert.deepEqual((await w.route(onbekend.req,onbekend.raw)).json,{ok:true,ignored:true});
});
test('review: na een terugbetaling opnieuw betalen geeft weer toegang; terugbetaling van een oudere periode raakt de huidige niet; REFUND_REVERSED herstelt',async()=>{
 const {w,store,tier}=setup();
 const melding=(type,t)=>post('/api/winkel/apple',{signedPayload:jws({notificationType:type,notificationUUID:crypto.randomUUID(),data:{signedTransactionInfo:jws(t)}})});
 const run=async m=>w.route(m.req,m.raw);
 await w.handle('lid-1',{operation:'winkel_apple',jws:jws(tx('lid-1',{expiresDate:NOW+29*DAY}))});
 await run(melding('DID_RENEW',tx('lid-1',{expiresDate:NOW+59*DAY})));
 await run(melding('REFUND',tx('lid-1',{expiresDate:NOW+29*DAY,revocationDate:NOW}))); // oudere periode terugbetaald
 assert.equal(await tier('lid-1'),'ai','huidige periode blijft');
 await run(melding('REFUND',tx('lid-1',{expiresDate:NOW+59*DAY,revocationDate:NOW})));
 assert.equal(await tier('lid-1'),'free');
 await run(melding('REFUND_REVERSED',tx('lid-1',{expiresDate:NOW+59*DAY})));
 assert.equal(await tier('lid-1'),'ai','terugbetaling teruggedraaid');
 await run(melding('REFUND',tx('lid-1',{expiresDate:NOW+59*DAY,revocationDate:NOW})));
 assert.equal(await tier('lid-1'),'free');
 await run(melding('SUBSCRIBED',tx('lid-1',{expiresDate:NOW+89*DAY}))); // opnieuw abonnement, zelfde originalTransactionId
 assert.equal(await tier('lid-1'),'ai','opnieuw betaald = weer toegang');
 assert.equal((await store.load('lid-1')).store_subs.length,1);
});
test('review: gedeeld Apple-account: de nieuwe koper (eigen koppel-ID) krijgt het abonnement, het oude lid niet meer',async()=>{
 const {w,tier}=setup();
 await w.handle('lid-1',{operation:'winkel_apple',jws:jws(tx('lid-1',{expiresDate:NOW-DAY}))}); // verlopen bij lid 1
 const r=await w.handle('lid-2',{operation:'winkel_apple',jws:jws(tx('lid-2',{expiresDate:NOW+29*DAY}))});
 assert.equal(r.ok,true);assert.equal(await tier('lid-2'),'ai');assert.equal(await tier('lid-1'),'free');
 const m=post('/api/winkel/apple',{signedPayload:jws({notificationType:'DID_RENEW',notificationUUID:'r',data:{signedTransactionInfo:jws(tx('lid-2',{expiresDate:NOW+59*DAY}))}})});
 await w.route(m.req,m.raw);assert.equal(await tier('lid-2'),'ai');assert.equal(await tier('lid-1'),'free');
});
test('review: Apple-melding met een ander pakket of product: 200 genegeerd (geen eindeloze herhaling); nep blijft 400',async()=>{
 const {w}=setup();
 const m=post('/api/winkel/apple',{signedPayload:jws({notificationType:'DID_RENEW',notificationUUID:'x',data:{signedTransactionInfo:jws(tx('lid-1',{bundleId:'com.ander'}))}})});
 assert.deepEqual(await w.route(m.req,m.raw),{status:200,json:{ok:true,ignored:true}});
});
test('review: Google bevestigen mislukt na opslaan: lid krijgt toch "gelukt" (melding probeert later opnieuw)',async()=>{
 const T='tok.ackfout-1234567';
 const {w,google,tier}=setup({[T]:gsub('lid-9')});
 google.acknowledge=async()=>{throw Error('google_unavailable');};
 assert.equal((await w.handle('lid-9',{operation:'winkel_google',product:'fmz_pro_maand',token:T})).ok,true);
 assert.equal(await tier('lid-9'),'pro');
});
test('Apple herstellen: alleen aankopen met het eigen koppel-ID',async()=>{
 const {w,tier}=setup();
 const r=await w.handle('lid-3',{operation:'winkel_herstel',jws:[jws(tx('lid-3',{originalTransactionId:'2000000000000003'})),jws(tx('lid-4',{originalTransactionId:'2000000000000004'})),'onzin']});
 assert.equal(r.hersteld,1);assert.equal(await tier('lid-3'),'ai');
});
test('Google: aankoop controleren, bevestigen, en melding van terugbetaling',async()=>{
 const T='tok.lid1-abcdefghij';
 const {w,google,tier}=setup({[T]:gsub('lid-1')});
 const r=await w.handle('lid-1',{operation:'winkel_google',product:'fmz_pro_maand',token:T});
 assert.equal(r.ok,true);assert.equal(await tier('lid-1'),'pro');assert.deepEqual(google.acks,[['fmz_pro_maand',T]]);
 assert.equal((await w.handle('lid-2',{operation:'winkel_google',product:'fmz_pro_maand',token:T})).code,'google_account');
 assert.equal((await w.handle('lid-1',{operation:'winkel_google',product:'fmz_ai_maand',token:T})).code,'request_invalid');
 const data=Buffer.from(JSON.stringify({packageName:'nl.fitmetzorge.app',subscriptionNotification:{notificationType:12,purchaseToken:T}})).toString('base64');
 const fout=post('/api/winkel/google?k=fout',{message:{data}});assert.equal((await w.route(fout.req,fout.raw)).status,403);
 const goed=post('/api/winkel/google?k=meldsleutel-123',{message:{data}});assert.equal((await w.route(goed.req,goed.raw)).status,200);
 assert.equal(await tier('lid-1'),'free');
});
test('Google zonder koppel-ID: het eerste lid dat het token instuurt krijgt het, een tweede niet',async()=>{
 const T='tok.zonder-koppel-123';
 const {w,tier}=setup({[T]:gsub('x',{externalAccountIdentifiers:undefined})});
 assert.equal((await w.handle('lid-7',{operation:'winkel_google',product:'fmz_pro_maand',token:T})).ok,true);
 assert.equal((await w.handle('lid-8',{operation:'winkel_google',product:'fmz_pro_maand',token:T})).code,'store_owned');
 assert.equal(await tier('lid-7'),'pro');assert.equal(await tier('lid-8'),'free');
});
test('Google-melding van een nieuwe aankoop die de app nog niet meldde: lid via koppel-ID',async()=>{
 const T='tok.lid5-abcdefghij';
 const {w,tier,google}=setup({[T]:gsub('lid-5',{lineItems:[{productId:'fmz_ai_jaar',expiryTime:new Date(NOW+365*DAY).toISOString()}]})},['lid-4','lid-5']);
 const data=Buffer.from(JSON.stringify({subscriptionNotification:{notificationType:4,purchaseToken:T}})).toString('base64');
 const m=post('/api/winkel/google?k=meldsleutel-123',{message:{data}});
 assert.equal((await w.route(m.req,m.raw)).status,200);assert.equal(await tier('lid-5'),'ai');assert.equal(google.acks.length,1);
});
test('winkel_info geeft het koppel-ID en de producten',async()=>{
 const {w}=setup();const r=await w.handle('lid-1',{operation:'winkel_info'});
 assert.equal(r.koppelId,koppel('lid-1'));assert.deepEqual(r.products.map(p=>p.id),['fmz_pro_maand','fmz_pro_jaar','fmz_ai_maand','fmz_ai_jaar']);
});

test('controle 26-12: overstap bij Apple van Pro per jaar naar Youri AI per maand telt meteen (eerdere einddatum, nieuwere aankoop)',async()=>{
 const {w,store,tier}=setup();
 await w.handle('lid-1',{operation:'winkel_apple',jws:jws(tx('lid-1',{productId:'fmz_pro_jaar',purchaseDate:NOW-10*DAY,expiresDate:NOW+355*DAY}))});assert.equal(await tier('lid-1'),'pro');
 const nieuw=tx('lid-1',{purchaseDate:NOW-1000,originalPurchaseDate:NOW-10*DAY,expiresDate:NOW+30*DAY});
 const r=await w.handle('lid-1',{operation:'winkel_apple',jws:jws(nieuw)});assert.equal(r.abonnement.plan,'ai');assert.equal(await tier('lid-1'),'ai');
 // De oude aankoop komt nog eens langs (terugbetaling van het restant): verandert niets.
 const m=post('/api/winkel/apple',{signedPayload:jws({notificationType:'REFUND',notificationUUID:crypto.randomUUID(),data:{signedTransactionInfo:jws(tx('lid-1',{productId:'fmz_pro_jaar',purchaseDate:NOW-10*DAY,expiresDate:NOW+355*DAY,revocationDate:NOW}))}})});
 await w.route(m.req,m.raw);assert.equal(await tier('lid-1'),'ai');
 assert.deepEqual((await store.load('lid-1')).store_subs[0].paid,[[NOW-10*DAY,NOW+30*DAY]],'betaalde tijd loopt door, niet het oude jaar');
});
test('controle 26-12: overstap bij Google sluit het oude abonnement; een vroegere einddatum van Google telt',async()=>{
 const A='tok-pro-jaar-0123456789',B='tok-ai-maand-0123456789';
 const pro=gsub('lid-1',{lineItems:[{productId:'fmz_pro_jaar',expiryTime:new Date(NOW+300*DAY).toISOString()}]});
 const ai=gsub('lid-1',{linkedPurchaseToken:A,lineItems:[{productId:'fmz_ai_maand',expiryTime:new Date(NOW+30*DAY).toISOString()}]});
 const {w,store,tier}=setup({[A]:pro,[B]:ai});
 assert.equal((await w.handle('lid-1',{operation:'winkel_google',product:'fmz_pro_jaar',token:A})).ok,true);
 const r=await w.handle('lid-1',{operation:'winkel_google',product:'fmz_ai_maand',token:B});assert.equal(r.abonnement.plan,'ai');
 const st=await store.load('lid-1');assert.equal(st.store_subs.filter(x=>x.status==='active').length,1);
 assert.equal(R.summary(st,NOW).subscription.plan,'ai');assert.equal(R.summary(st,NOW+31*DAY).tier,'free');assert.equal(await tier('lid-1'),'ai');
});
test('controle 26-12: betaalde tijd bij Apple slaat een pauze over en telt een terugbetaalde periode niet',async()=>{
 const {w,store}=setup({},['lid-1']);const run=async(type,t)=>{const m=post('/api/winkel/apple',{signedPayload:jws({notificationType:type,notificationUUID:crypto.randomUUID(),data:{signedTransactionInfo:jws(t)}})});return w.route(m.req,m.raw);};
 const p=(van,tot,x={})=>tx('lid-1',{originalPurchaseDate:NOW-400*DAY,purchaseDate:NOW+van*DAY,expiresDate:NOW+tot*DAY,...x});
 await run('SUBSCRIBED',p(-400,-370));await run('DID_RENEW',p(-370,-340));await run('SUBSCRIBED',p(-10,20));
 const paid=async()=>(await store.load('lid-1')).store_subs[0].paid.map(x=>x.map(y=>(y-NOW)/DAY));
 assert.deepEqual(await paid(),[[-400,-340],[-10,20]]);
 await run('REFUND',p(-10,20,{revocationDate:NOW}));assert.deepEqual(await paid(),[[-400,-340]]);
});
