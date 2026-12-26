'use strict';
// iPhone-app (2026-12-26): de schakelaar voor pushberichten in de app uit de App Store / TestFlight (Capacitor-plugin
// PushNotifications). Daar bestaat geen Web Push; het toestel krijgt een Apple-token.
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('./push_client.js'),H=require('../member_v1/herinneringen.js'),W=require('../member_v1/weekupdate.js'),O=require('../owner_v1/meldingen_ui.js');
const TOKEN='AB'.repeat(32),END='apns:'+'ab'.repeat(32);
function app({answer='granted',status='granted',error=false,silent=false,plugin=true,stored=null,platform='ios'}={}){
 const log=[],ls=new Map(stored?[['fmz-push-app',stored]]:[]),on={};
 const PN={checkPermissions:async()=>({receive:status}),requestPermissions:()=>{log.push('ask');return Promise.resolve({receive:answer});},
  addListener:(n,f)=>{(on[n]||=new Set()).add(f);return {remove:async()=>on[n].delete(f)};},
  register:async()=>{log.push('register');if(!silent)setTimeout(()=>{for(const f of on[error?'registrationError':'registration']||[])f(error?{error:'x'}:{value:TOKEN});},1);},
  unregister:async()=>{log.push('unregister');}};
 const win={navigator:{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',maxTouchPoints:5},matchMedia:()=>({matches:false}),setTimeout,clearTimeout,location:{hash:'#lid'},
  localStorage:{getItem:k=>ls.get(k)??null,setItem:(k,v)=>ls.set(k,String(v)),removeItem:k=>ls.delete(k)},
  Capacitor:{isNativePlatform:()=>true,getPlatform:()=>platform,Plugins:plugin?{PushNotifications:PN}:{}}};
 return {win,log,ls,on};
}
const KEY='K'.repeat(87);

test('in de iPhone-app geen beginscherm-uitleg; een oude app-versie krijgt "werk bij"',()=>{
 assert.equal(P.check(app().win),null);
 assert.equal(P.check(app({plugin:false}).win),'app_old');assert.match(P.errorText('app_old',0),/nieuwste versie/);
 for(const l of [0,1,2])assert.ok(P.E.app_old[l]);
});
test('aanzetten: vraagt meteen toestemming en bewaart het Apple-token pas als de server ja zei',async()=>{
 const a=app(),saved=[];const job=P.enable({win:a.win,key:KEY,save:async s=>{saved.push(s);return {ok:true};}});
 assert.deepEqual(a.log,['ask']);assert.deepEqual(await job,{ok:true});
 assert.deepEqual(saved,[{endpoint:END,keys:{p256dh:'',auth:''}}]);assert.equal(P.appSub(a.win).endpoint,END);
 assert.equal(a.on.registration.size+a.on.registrationError.size,0,'luisteraars opgeruimd');
});
test('aanzetten: geweigerd, Apple-fout, geen antwoord en serverfout geven elk hun reden en zetten niets aan',async()=>{
 const go=async(o,save=async()=>({ok:true}))=>{const a=app(o);const r=await P.enable({win:a.win,key:KEY,save,timeout:40});assert.equal(P.appSub(a.win),null);return r.code;};
 assert.equal(await go({answer:'denied'}),'denied');assert.equal(await go({error:true}),'subscribe');assert.equal(await go({silent:true}),'subscribe');
 assert.equal(await go({},async()=>({ok:false,code:'provider_not_configured'})),'provider_not_configured');
 assert.equal(await go({},async()=>{throw Error('x');}),'server');assert.equal(await go({},async()=>({ok:false,code:'too_many_devices'})),'too_many_devices');
});
test('bij het openen: alleen een toestel dat aan stond wordt opnieuw gemeld, zonder iets te vragen',async()=>{
 const saved=[],save=async s=>{saved.push(s.endpoint);return {ok:true};};
 const off=app();assert.equal(await P.sync({win:off.win,key:KEY,save}),false);assert.deepEqual(off.log,[]);
 const on=app({stored:'apns:'+'cd'.repeat(32)});assert.equal(await P.sync({win:on.win,key:KEY,save}),true);assert.deepEqual(on.log,['register']);assert.deepEqual(saved,[END]);assert.equal(P.appSub(on.win).endpoint,END,'nieuw token onthouden');
 const no=app({stored:END,status:'denied'});assert.equal(await P.sync({win:no.win,key:KEY,save}),false);assert.deepEqual(no.log,[]);assert.equal(P.appSub(no.win),null,'meldingen uit in iOS: de schakelaar staat uit');
 const full=app({stored:END});assert.equal(await P.sync({win:full.win,key:KEY,save:async()=>({ok:false,code:'too_many_devices'})}),false);assert.equal(P.appSub(full.win),null,'server weigert: uit');
 const net=app({stored:END});await P.sync({win:net.win,key:KEY,save:async()=>{throw Error('x');}});assert.equal(P.appSub(net.win).endpoint,END,'alleen geen internet: blijft aan');
});
test('buiten de iPhone-app verandert er niets',()=>{assert.equal(P.appSub({navigator:{}}),undefined);assert.equal(P.appSub(app({platform:'android'}).win),undefined);assert.equal(P.appSub(undefined),undefined);});
test('tik op een melding: alleen onze eigen twee schermen',()=>{
 const a=app();P.listen(a.win);const tap=route=>{for(const f of a.on.pushNotificationActionPerformed)f({notification:{data:{route}}});return a.win.location.hash;};
 assert.equal(tap('#lid/meldingen'),'#lid/meldingen');assert.equal(tap('https://kwaad.example'),'#lid/meldingen');assert.equal(tap('#eigenaar/instellingen'),'#eigenaar/instellingen');
 P.listen({navigator:{}});
});
const h=(tag,attrs,...kids)=>({tag,attrs:typeof attrs==='string'?{class:attrs}:(attrs||{}),kids:kids.flat().filter(k=>k!==null&&k!==undefined&&k!==false)});
const find=(n,f)=>{if(!n||typeof n!=='object')return null;if(f(n))return n;for(const k of n.kids||[]){const r=find(k,f);if(r)return r;}return null;};
function member(win,on){const calls=[],mems={};const c={h,lang:0,win,d:{meldingen:{prefs:{eten:true,training:false,afspraak:true,tijd:'08:30'},times:['08:30'],push:{on,key:KEY,devices:on?1:0}}},mem:k=>mems[k]||={},toast:()=>{},rerender:()=>{},load:()=>{},req:async(op,i)=>{calls.push([op,i]);return op==='achieve_read'?{settings:{push:true}}:{ok:true};}};
 return {c,calls,sw:()=>find(H.card(c),x=>x.attrs.role==='switch'&&x.attrs['aria-labelledby']==='hr-push')};}
test('Herinneringen: aan op een ander toestel telt hier als uit; aan en weer uit werkt met het Apple-token',async()=>{
 const a=app(),m=member(a.win,true);m.sw();await new Promise(r=>setTimeout(r,5));
 assert.equal(m.sw().attrs['aria-checked'],'false');await m.sw().attrs.on.click();
 assert.deepEqual(m.calls[0],['weekupdate_push',{subscription:{endpoint:END,keys:{p256dh:'',auth:''}}}]);assert.equal(m.sw().attrs['aria-checked'],'true');
 m.calls.length=0;await m.sw().attrs.on.click();
 assert.deepEqual(m.calls,[['weekupdate_push_off',{endpoint:END}]]);assert.equal(P.appSub(a.win),null);assert.ok(a.log.includes('unregister'));
});
test('uitloggen haalt het toestel weg op de server en bij Apple, ook als de server niet antwoordt',async()=>{
 for(const req of [async()=>({ok:true}),async()=>{throw Error('x');}]){const a=app({stored:END}),calls=[];
  assert.equal(await W.pushOff(async(o,i)=>{calls.push([o,i]);return req();},{},a.win),true);
  assert.deepEqual(calls,[['weekupdate_push_off',{endpoint:END}]]);assert.equal(P.appSub(a.win),null);assert.ok(a.log.includes('unregister'));}
 assert.equal(await W.pushOff(async()=>({ok:true}),{},app().win),false);
});
test('weekupdate vraagt in de iPhone-app gewoon om meldingen, zonder beginscherm-tip',()=>{
 assert.deepEqual(W.env(app().win),{ios:true,standalone:true,permission:'default'});
 assert.equal(W.env(app({stored:END}).win).permission,'granted');assert.equal(W.env(app({plugin:false}).win).permission,'unsupported');
});
test('eigenaar: push aan op een ander toestel is in de iPhone-app nog aan te zetten',async()=>{
 const node=tag=>({tag,kids:[],attrs:{},on:{},classList:{add(){},remove(){}},append(...k){this.kids.push(...k);},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},addEventListener(e,f){this.on[e]=f;},remove(){}});
 const read={ok:true,prefs:{mode:'uit',tijd:'08:00',push:true},times:['08:00'],push:{key:KEY,devices:1},today:{account:0,proef:0,betaald:0},stats:{line:''},log:[]},calls=[];
 const show=async win=>{const host=node('div');await O.create({doc:{createElement:node},win,errText:()=>'',call:async(op,i)=>{calls.push([op,i]);return op==='eigenaar_meldingen_read'?read:{ok:true};}}).render(host);return find(host,x=>x.attrs.role==='switch');};
 const a=app(),k=await show(a.win);assert.equal(k.attrs['aria-checked'],'false');await k.on.click();
 assert.ok(calls.some(([o,i])=>o==='weekupdate_push'&&i.subscription.endpoint===END));
 assert.equal((await show(a.win)).attrs['aria-checked'],'true');
});
