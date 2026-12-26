'use strict';
// winkel_v1/service.cjs: abonnementen uit de App Store en Play Store koppelen aan een lid (billing_v1 store_sub).
// - Leden: winkel_info (koppel-ID + producten), winkel_apple {jws}, winkel_google {product,token}, winkel_herstel {jws:[]}.
// - Winkels (zonder inlog): POST /api/winkel/apple {signedPayload}, POST /api/winkel/google?k=<geheim> (Pub/Sub push).
// Toegang komt alleen uit een aankoop die wij zelf bij Apple (handtekening) of Google (API) hebben gecontroleerd.
const crypto=require('node:crypto');
const A=require('./apple.cjs'),G=require('./google.cjs');
const R=require('../billing_v1/rules.cjs'),DAY=86400000;
const fail=code=>{throw Object.assign(Error(code),{code});};
const PRODUCT_LIST=Object.entries(A.PRODUCTS).map(([id,[plan,interval]])=>({id,plan,interval}));
const OPS=Object.freeze(['winkel_info','winkel_apple','winkel_google','winkel_herstel']);
const KNOWN=new Set(['request_invalid','store_owned','store_unavailable','store_owner','apple_jws','apple_chain','apple_signature','apple_bundle','apple_environment',
 'apple_product','apple_account','apple_transaction','google_purchase','google_product','google_account','google_environment','google_unavailable','google_auth','store_conflict']);

// Koppel-ID: een vaste UUID per lid (HMAC, niet terug te rekenen naar het lid). Apple: appAccountToken; Google: obfuscatedExternalAccountId.
function koppelFor(secret){
 return actor=>{const h=crypto.createHmac('sha256',secret).update('fmz-winkel:'+actor).digest();
  h[6]=(h[6]&0x0f)|0x40;h[8]=(h[8]&0x3f)|0x80;const x=h.subarray(0,16).toString('hex');
  return `${x.slice(0,8)}-${x.slice(8,12)}-${x.slice(12,16)}-${x.slice(16,20)}-${x.slice(20,32)}`;};
}

// Nieuwere informatie wint; een oudere melding (kortere periode) overschrijft niets.
// Intrekking (terugbetaling) telt alleen voor de huidige of een nieuwere periode; daarna opnieuw betalen
// (langere periode) geeft weer toegang, en REFUND_REVERSED (reversal) herstelt dezelfde periode.
// Google: elk antwoord komt vers uit hun API en is dus altijd de laatste stand (ook een eerdere einddatum na een overstap).
// Apple: een latere aankoopdatum wint, ook met een eerdere einddatum (Pro per jaar -> Youri AI per maand).
const plain=r=>JSON.stringify(Object.entries(r).filter(([k])=>k!=='paid').sort(([a],[b])=>a<b?-1:1));
function newer(old,rec,reversal=false){
 if(!old)return true;
 if(plain(old)===plain(rec))return false;
 if(rec.store==='google')return !(old.status==='revoked'&&rec.status==='expired');
 if(old.bought_at&&rec.bought_at&&old.bought_at!==rec.bought_at)return rec.bought_at>old.bought_at;
 if(rec.status==='revoked')return rec.period_end>=old.period_end&&!(old.status==='revoked'&&old.period_end===rec.period_end);
 if(old.status==='revoked')return rec.period_end>old.period_end||(reversal&&rec.period_end===old.period_end);
 if(rec.period_end<old.period_end)return false;
 return true;
}
// Echt betaalde periodes (Apple) voor de loyaliteit: een pauze of een terugbetaalde periode telt niet mee.
function paidOf(old,rec){
 const at=rec.bought_at;if(!at)return old?.paid;
 const out=(old?.paid||[]).map(([a,b])=>[a,Math.min(b,at)]).filter(([a,b])=>b>a);
 if(rec.status!=='revoked'&&rec.period_end>at){const l=out.at(-1);if(l&&at-l[1]<=DAY)l[1]=rec.period_end;else out.push([at,rec.period_end]);}
 return out.slice(-60);
}
const withPaid=(old,{paid:_p,...rec})=>{const p=paidOf(old,rec);return p?{...rec,paid:p}:rec;};

function create({store,now=()=>Date.now(),secret,ownerActor=null,apple={},google=null,googleKey=null,onChange=()=>{},actors=async()=>[]}){
 if(!store||typeof secret!=='string'||secret.length<16)throw Error('winkel_config');
 const koppel=koppelFor(secret);
 const appleOpts={bundle:apple.bundle||'nl.fitmetzorge.app',environments:apple.environments||['production'],roots:apple.roots};
 const googleEnv=google?.environments||['production'];

 // Schrijf records in het abonnementsdocument van het lid (met herhaling bij een gelijktijdige wijziging).
 async function save(actor,records,{reversal=false,force=false}={}){
  for(let i=0;i<5;i++){
   const st=await store.load(actor),subs=st.store_subs||[];
   const muts=records.filter(r=>force||newer(subs.find(x=>x.id===r.id),r,reversal)).map(r=>({op:'store_sub_put',record:withPaid(subs.find(x=>x.id===r.id),r)}));
   if(!muts.length)return st;
   try{await store.apply(actor,st.revision,muts);onChange(actor);return await store.load(actor);}
   catch(e){if(e.message!=='store_conflict')throw e;}
  }
  fail('store_conflict');
 }
 // Wie heeft dit winkelabonnement al (op id), of wie hoort bij dit koppel-ID?
 async function findActor({id=null,token=null}){
  const all=await store.list();
  if(id){const hit=all.find(m=>(m.state.store_subs||[]).some(s=>s.id===id));if(hit)return hit.actor;}
  // Ook leden zonder abonnementsdocument (nog nooit iets gekocht): de ledenlijst van de app.
  if(token){const t=String(token).toLowerCase(),ids=new Set([...all.map(m=>m.actor),...(await actors().catch(()=>[]))]);
   for(const a of ids)if(a!==ownerActor&&koppel(a)===t)return a;}
  return null;
 }
 const view=st=>{const s=(st.store_subs||[]).find(x=>x.id===R.storeCurrent(st,now())?.id)||[...(st.store_subs||[])].sort((a,b)=>b.period_end-a.period_end)[0]||null;
  return s?{store:s.store,product:s.product,plan:s.plan,interval:s.interval,status:s.status,periodEnd:s.period_end,autoRenew:s.auto_renew}:null;};
 // Een aankoop hoort bij precies één lid: al bij een ander lid bekend = niet nog eens geven.
 async function guardOwner(actor,id){const other=await findActor({id});if(other&&other!==actor)fail('store_owned');}
 // Apple: het (door Apple ondertekende) koppel-ID bepaalt van wie het abonnement is. Kocht iemand anders op hetzelfde
 // Apple-account opnieuw, dan gaat het abonnement over: bij het vorige lid stopt het.
 async function handOver(actor,id){
  const other=await findActor({id});if(!other||other===actor)return;
  const old=((await store.load(other)).store_subs||[]).find(x=>x.id===id);
  if(old&&(old.status==='active'||old.status==='grace'))await save(other,[{...old,status:'expired',period_end:Math.max(old.first_at,Math.min(old.period_end,now()))}],{force:true});
 }

 const member={
  async winkel_info(actor){
   return {ok:true,koppelId:koppel(actor),products:PRODUCT_LIST,google:!!google,abonnement:view(await store.load(actor))};
  },
  async winkel_apple(actor,b){
   if(typeof b.jws!=='string')fail('request_invalid');
   const rec=A.fromTransaction(A.verifyJws(b.jws,{roots:appleOpts.roots,now:now()}),{...appleOpts,token:koppel(actor),now:now()});
   await handOver(actor,rec.id);
   return {ok:true,abonnement:view(await save(actor,[rec]))};
  },
  async winkel_herstel(actor,b){
   if(!Array.isArray(b.jws)||b.jws.length>20||!b.jws.every(x=>typeof x==='string'))fail('request_invalid');
   const recs=[];
   for(const j of b.jws){
    try{const r=A.fromTransaction(A.verifyJws(j,{roots:appleOpts.roots,now:now()}),{...appleOpts,token:koppel(actor),now:now()});
     await handOver(actor,r.id);recs.push(r);}catch{} // koppel-ID van een ander lid of ongeldig: overslaan
   }
   const st=recs.length?await save(actor,recs):await store.load(actor);
   return {ok:true,hersteld:recs.length,abonnement:view(st)};
  },
  async winkel_google(actor,b){
   if(!google)fail('store_unavailable');
   if(!A.PRODUCTS[b.product]||typeof b.token!=='string')fail('request_invalid');
   const r=await google.check(b.token,{account:koppel(actor),environments:googleEnv});
   if(r.record.product!==b.product)fail('request_invalid');
   await guardOwner(actor,r.record.id);
   const recs=[r.record];
   // Overstap (bijv. Pro -> Youri AI): Google beëindigt het oude abonnement; wij ook.
   if(r.linked){const old=(await store.load(actor)).store_subs?.find(x=>x.id===r.linked);if(old&&old.status!=='expired'&&old.status!=='revoked')recs.push({...old,status:'expired',period_end:Math.min(old.period_end,now())});}
   const st=await save(actor,recs);
   // Bevestigen mislukt? Toegang staat al; de volgende melding van Google probeert het opnieuw.
   if(!r.acknowledged&&['active','grace'].includes(r.record.status))await google.acknowledge(b.product,b.token).catch(()=>{});
   return {ok:true,abonnement:view(st)};
  }
 };

 async function handle(actor,body){
  try{
   if(!OPS.includes(body?.operation))fail('request_invalid');
   // App-envelop {operation,input}: de velden staan in input (zoals bij billing_v1).
   if(body.input&&typeof body.input==='object'&&!Array.isArray(body.input))body={...body.input,operation:body.operation};
   if(actor===ownerActor&&body.operation!=='winkel_info')fail('store_owner');
   return await member[body.operation](actor,body||{});
  }catch(e){return {ok:false,code:KNOWN.has(e.message)?e.message:'store_unavailable'};}
 }

 const safeEq=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y);};
 // Meldingen van de winkels. Antwoord 200 als we hem hebben verwerkt of bewust negeren (onbekend lid), anders 4xx/5xx
 // zodat de winkel het later opnieuw probeert.
 async function route(req,raw){
  const url=new URL(req.url,'http://local');
  if(req.method!=='POST')return null;
  if(url.pathname==='/api/winkel/apple'){
   let body;try{body=JSON.parse(raw);}catch{return {status:400,json:{ok:false}};}
   let n;try{n=A.fromNotification(body?.signedPayload,{roots:appleOpts.roots,now:now(),bundle:appleOpts.bundle,environments:appleOpts.environments});}
   catch(e){ // echt maar niet voor ons (ander pakket/product/omgeving): 200, anders blijft Apple het dagenlang opnieuw sturen
    return ['apple_bundle','apple_product','apple_environment','apple_transaction'].includes(e.message)?{status:200,json:{ok:true,ignored:true}}:{status:400,json:{ok:false}};}
   if(!n.record)return {status:200,json:{ok:true}};
   // Het koppel-ID in de (ondertekende) transactie gaat voor; anders het lid dat dit abonnement al heeft.
   const actor=(n.token?await findActor({token:n.token}):null)||await findActor({id:n.record.id});
   if(!actor||actor===ownerActor)return {status:200,json:{ok:true,ignored:true}};
   await handOver(actor,n.record.id);
   await save(actor,[n.record],{reversal:n.type==='REFUND_REVERSED'});
   return {status:200,json:{ok:true}};
  }
  if(url.pathname==='/api/winkel/google'){
   if(!google||!googleKey||!safeEq(url.searchParams.get('k')||'',googleKey))return {status:403,json:{ok:false}};
   let body;try{body=JSON.parse(raw);}catch{return {status:400,json:{ok:false}};}
   const p=G.fromPush(body);
   if(!p)return {status:200,json:{ok:true,ignored:true}}; // testmelding of iets anders dan een abonnement
   try{
    const r=await google.check(p.token,{environments:googleEnv});
    if(p.type===G.REVOKED)r.record.status='revoked';
    const actor=await findActor({id:r.record.id,token:r.account});
    if(!actor||actor===ownerActor)return {status:200,json:{ok:true,ignored:true}};
    await save(actor,[r.record]);
    if(!r.acknowledged&&['active','grace'].includes(r.record.status))await google.acknowledge(r.record.product,p.token);
    return {status:200,json:{ok:true}};
   }catch(e){return e.message==='google_purchase'||e.message==='google_product'?{status:200,json:{ok:true,ignored:true}}:{status:500,json:{ok:false}};}
  }
  return null;
 }

 return Object.freeze({OPS,handle,route,koppelId:koppel});
}

module.exports=Object.freeze({OPS,PRODUCT_LIST,create,koppelFor});
