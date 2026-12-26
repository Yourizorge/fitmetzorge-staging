// winkel_v1/winkel.js: kopen in de app via de App Store (iPhone-app, Capacitor-plugin FmzWinkel) of Google Play
// (Android-app, Trusted Web Activity met de Digital Goods API). In een gewone browser: geen winkel (null).
// De server controleert elke aankoop (winkel_apple / winkel_google); deze module haalt hem alleen op.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZWinkel=api;})(typeof self!=='undefined'?self:this,function(){
 'use strict';
 const PAKKET='nl.fitmetzorge.app',PLAY='https://play.google.com/billing';
 const IDS=['fmz_pro_maand','fmz_pro_jaar','fmz_ai_maand','fmz_ai_jaar'];
 const productFor=(plan,interval)=>'fmz_'+plan+'_'+(interval==='year'?'jaar':'maand');
 const money=(value,currency,locale)=>{try{return new Intl.NumberFormat(locale||'nl-NL',{style:'currency',currency}).format(Number(value));}catch{return currency+' '+value;}};

 // iPhone-app: de native plugin (zie _winkel/ios/ios/App/App/CapacitorView.swift).
 const done=async f=>{try{await f();}catch{}}; // afronden mag nooit een geslaagde aankoop laten mislukken
 function apple(win,P){
  return {kind:'apple',
   async prices(locale){const r=await P.products({ids:IDS});const out={};for(const p of r?.products||[])out[p.id]=p.displayPrice;return out;},
   async buy({product,request}){
    const info=await request('winkel_info',{});if(!info||info.ok===false)return info||{ok:false};
    const r=await P.purchase({productId:product,appAccountToken:info.koppelId});
    if(r?.cancelled)return {ok:false,code:'cancelled'};
    if(r?.pending)return {ok:false,code:'pending'}; // bijv. "Vraag om te kopen": Apple meldt het later (server-melding)
    if(typeof r?.jws!=='string')return {ok:false,code:'store_unavailable'};
    // Betaald bij Apple, maar de server niet bereikt (netwerk)? Meteen herstellen: Apple geeft de aankoop opnieuw.
    // De aankoop wordt pas afgerond (finish) als de server hem heeft goedgekeurd; anders geeft Apple hem later opnieuw.
    let res;try{res=await request('winkel_apple',{jws:r.jws});}
    catch{const c=await P.current();res=await request('winkel_herstel',{jws:Array.isArray(c?.jws)?c.jws:[r.jws]});if(res?.ok)await done(()=>P.finishAll?.());return res;}
    if(res?.ok&&typeof r.id==='string')await done(()=>P.finish?.({id:r.id}));
    return res;
   },
   async restore({request}){const r=await P.current();const res=await request('winkel_herstel',{jws:Array.isArray(r?.jws)?r.jws:[]});if(res?.ok)await done(()=>P.finishAll?.());return res;},
   async manage(){await P.manage();}};
 }
 // Android-app (TWA): Digital Goods API + Payment Request met Google Play als betaalmethode.
 function google(win){
  let svc=null;const service=async()=>svc||(svc=await win.getDigitalGoodsService(PLAY));
  return {kind:'google',
   async prices(locale){const out={};for(const d of await (await service()).getDetails(IDS))out[d.itemId]=money(d.price.value,d.price.currency,locale);return out;},
   async buy({product,request}){
    await service();
    const pr=new win.PaymentRequest([{supportedMethods:PLAY,data:{sku:product}}],{total:{label:'FitMetZorge',amount:{currency:'EUR',value:'0'}}});
    let resp;try{resp=await pr.show();}catch(e){return {ok:false,code:e?.name==='AbortError'?'cancelled':'store_unavailable'};}
    const token=resp?.details?.purchaseToken;
    if(typeof token!=='string'){try{await resp.complete('fail');}catch{}return {ok:false,code:'store_unavailable'};}
    let r;try{r=await request('winkel_google',{product,token});}catch{r={ok:false};}
    try{await resp.complete(r&&r.ok!==false?'success':'fail');}catch{}
    return r;
   },
   async restore({request}){
    const list=await (await service()).listPurchases();let n=0,last=null;
    for(const p of list||[]){if(!IDS.includes(p.itemId))continue;last=await request('winkel_google',{product:p.itemId,token:p.purchaseToken});if(last?.ok)n++;}
    return {ok:true,hersteld:n,abonnement:last?.abonnement||null};
   },
   async manage(product){win.open('https://play.google.com/store/account/subscriptions?package='+PAKKET+(product?'&sku='+encodeURIComponent(product):''),'_blank');}};
 }
 function detect(win){
  try{
   const C=win&&win.Capacitor;
   // Eigen plugin in de iPhone-app (CapacitorView.swift): via Capacitor.Plugins of registerPlugin (pagina van appfmz.nl zonder @capacitor/core).
   if(C&&typeof C.isNativePlatform==='function'&&C.isNativePlatform()&&C.getPlatform?.()==='ios'){
    const P=C.Plugins?.FmzWinkel||(C.isPluginAvailable?.('FmzWinkel')&&typeof C.registerPlugin==='function'?C.registerPlugin('FmzWinkel'):null);
    if(P)return apple(win,P);
   }
   if(win&&typeof win.getDigitalGoodsService==='function'&&typeof win.PaymentRequest==='function')return google(win);
  }catch{}
  return null;
 }
 return {detect,productFor,IDS};
});
