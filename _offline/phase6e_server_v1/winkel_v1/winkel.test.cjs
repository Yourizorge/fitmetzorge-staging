'use strict';
// Browserdeel: herkent de iPhone-app (Capacitor-plugin) en de Android-app (Digital Goods API), en stuurt de aankoop naar de server.
const test=require('node:test'),assert=require('node:assert/strict');
const W=require('./winkel.js');
const koppel='4f1b2c3d-1111-4222-8333-444455556666';
function server(){const calls=[];const request=async(op,input)=>{calls.push([op,input]);return op==='winkel_info'?{ok:true,koppelId:koppel}:{ok:true,abonnement:{store:'x'}};};return {calls,request};}

test('gewone browser: geen winkel',()=>{
 assert.equal(W.detect({}),null);
 assert.equal(W.detect({Capacitor:{isNativePlatform:()=>false,getPlatform:()=>'web',Plugins:{}}}),null);
 assert.equal(W.productFor('ai','year'),'fmz_ai_jaar');assert.equal(W.productFor('pro','month'),'fmz_pro_maand');
});
test('iPhone-app: prijzen van Apple, kopen met het koppel-ID, JWS naar de server; annuleren is geen fout van de server',async()=>{
 const seen=[];let answer={jws:'h.p.s'};
 const plugin={products:async({ids})=>({products:ids.map(id=>({id,displayPrice:'€ 9,99'}))}),purchase:async a=>{seen.push(a);return answer;},current:async()=>({jws:['a','b']}),manage:async()=>{seen.push('manage');}};
 const s=W.detect({Capacitor:{isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{FmzWinkel:plugin}}});
 assert.equal(s.kind,'apple');assert.equal((await s.prices()).fmz_ai_maand,'€ 9,99');
 const srv=server();
 assert.equal((await s.buy({product:'fmz_ai_maand',request:srv.request})).ok,true);
 assert.deepEqual(seen[0],{productId:'fmz_ai_maand',appAccountToken:koppel});
 assert.deepEqual(srv.calls.at(-1),['winkel_apple',{jws:'h.p.s'}]);
 answer={cancelled:true};assert.equal((await s.buy({product:'fmz_ai_maand',request:srv.request})).code,'cancelled');
 await s.restore({request:srv.request});assert.deepEqual(srv.calls.at(-1),['winkel_herstel',{jws:['a','b']}]);
});
test('Android-app: Google Play via Payment Request; token naar de server, daarna pas afronden',async()=>{
 const order=[];
 const svc={getDetails:async ids=>ids.map(itemId=>({itemId,price:{currency:'EUR',value:'19.99'}})),listPurchases:async()=>[{itemId:'fmz_pro_maand',purchaseToken:'tok.1234567890'},{itemId:'iets_anders',purchaseToken:'x'}]};
 class PaymentRequest{constructor(m){this.m=m;}async show(){order.push(['show',this.m[0].data.sku,this.m[0].supportedMethods]);return {details:{purchaseToken:'tok.abcdefghijk'},complete:async s=>order.push(['complete',s])};}}
 const opened=[];
 const s=W.detect({getDigitalGoodsService:async url=>{order.push(['svc',url]);return svc;},PaymentRequest,open:u=>opened.push(u)});
 assert.equal(s.kind,'google');assert.match((await s.prices('nl-NL')).fmz_ai_maand,/19,99/);
 const srv={calls:[],request:async(op,input)=>{order.push(['server',op]);srv.calls.push([op,input]);return {ok:true};}};
 assert.equal((await s.buy({product:'fmz_ai_jaar',request:srv.request})).ok,true);
 assert.deepEqual(srv.calls[0],['winkel_google',{product:'fmz_ai_jaar',token:'tok.abcdefghijk'}]);
 assert.deepEqual(order.slice(-3),[['show','fmz_ai_jaar','https://play.google.com/billing'],['server','winkel_google'],['complete','success']]);
 const r=await s.restore({request:srv.request});assert.equal(r.hersteld,1);
 await s.manage('fmz_pro_maand');assert.match(opened[0],/play\.google\.com\/store\/account\/subscriptions\?package=nl\.fitmetzorge\.app&sku=fmz_pro_maand/);
});
test('iPhone-app zonder Plugins-lijst: plugin via registerPlugin',async()=>{
 const plugin={products:async()=>({products:[{id:'fmz_pro_maand',displayPrice:'€ 9,99'}]})};
 const s=W.detect({Capacitor:{isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{},isPluginAvailable:n=>n==='FmzWinkel',registerPlugin:n=>n==='FmzWinkel'?plugin:null}});
 assert.equal(s.kind,'apple');assert.equal((await s.prices()).fmz_pro_maand,'€ 9,99');
 assert.equal(W.detect({Capacitor:{isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{},isPluginAvailable:()=>false,registerPlugin:()=>({})}}),null);
});
test('Android-app: geweigerd door de server -> aankoop afronden als mislukt',async()=>{
 const done=[];
 class PaymentRequest{async show(){return {details:{purchaseToken:'tok.abcdefghijk'},complete:async s=>done.push(s)};}}
 const s=W.detect({getDigitalGoodsService:async()=>({}),PaymentRequest});
 const r=await s.buy({product:'fmz_ai_jaar',request:async()=>({ok:false,code:'google_account'})});
 assert.equal(r.code,'google_account');assert.deepEqual(done,['fail']);
});

test('iPhone-app: lukt de servercontrole na het betalen niet (netwerk), dan meteen herstellen; afgewezen aankoop niet',async()=>{
 const plugin={products:async()=>({products:[]}),purchase:async()=>({jws:'h.p.s'}),current:async()=>({jws:['h.p.s']}),manage:async()=>{}};
 const s=W.detect({Capacitor:{isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{FmzWinkel:plugin}}});
 const calls=[];let first=true;
 const request=async(op,input)=>{calls.push(op);if(op==='winkel_info')return {ok:true,koppelId:koppel};
  if(op==='winkel_apple'){if(first){first=false;throw Error('offline');}return {ok:true};}return {ok:true,abonnement:{store:'apple'}};};
 assert.equal((await s.buy({product:'fmz_pro_maand',request})).ok,true);
 assert.deepEqual(calls,['winkel_info','winkel_apple','winkel_herstel']);
 const calls2=[];
 const no=async(op)=>{calls2.push(op);return op==='winkel_info'?{ok:true,koppelId:koppel}:{ok:false,code:'apple_account'};};
 assert.equal((await s.buy({product:'fmz_pro_maand',request:no})).code,'apple_account');
 assert.deepEqual(calls2,['winkel_info','winkel_apple']);
});

test('iPhone-app: aankoop pas afronden (finish) nadat de server hem goedkeurt; bij afwijzing niet; herstellen rondt alles af',async()=>{
 const order=[];
 const plugin={products:async()=>({products:[]}),purchase:async()=>{order.push('purchase');return {jws:'h.p.s',id:'2000000123'};},
  current:async()=>({jws:['h.p.s']}),manage:async()=>{},finish:async({id})=>{order.push('finish:'+id);},finishAll:async()=>{order.push('finishAll');}};
 const s=W.detect({Capacitor:{isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{FmzWinkel:plugin}}});
 const ok=async op=>{order.push(op);return op==='winkel_info'?{ok:true,koppelId:koppel}:{ok:true};};
 assert.equal((await s.buy({product:'fmz_pro_maand',request:ok})).ok,true);
 assert.deepEqual(order,['winkel_info','purchase','winkel_apple','finish:2000000123']);
 order.length=0;
 const no=async op=>{order.push(op);return op==='winkel_info'?{ok:true,koppelId:koppel}:{ok:false,code:'apple_account'};};
 await s.buy({product:'fmz_pro_maand',request:no});
 assert.ok(!order.some(x=>x.startsWith('finish')),order.join());
 order.length=0;
 await s.restore({request:async op=>{order.push(op);return {ok:true,hersteld:1};}});
 assert.deepEqual(order,['winkel_herstel','finishAll']);
});
