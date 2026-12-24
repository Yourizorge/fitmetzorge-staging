'use strict';
// R6 push (2026-12-23): turning push on, the same way for members (Herinneringen, weekupdate) and the owner (Meldingen).
// The cause of "aangezet maar niets ontvangen": online no service worker was registered (offline_shell.js only does that
// on 127.0.0.1), so serviceWorker.ready never resolved and the subscription never reached the server, while the errors
// were swallowed. Now: permission asked FIRST in the tap (iOS refuses otherwise), the worker registered on scope '/',
// a clear reason when it does not work, and "aan" only after the server stored the subscription.
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('./push_client.js');
const KEY='BDM8_jhFAq6pI2KLDp4IsLpZcdJpOXn2Qzsp9qjILGy0P0Kp9zIOR99yRiXCozQPnV8y3GZLPBQ-fGy8wtAI6ew';
const IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
const ANDROID='Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36';

function fakeWin({ua=ANDROID,standalone=false,permission='default',answer='granted',push=true,sw=true,registered=false,readyNever=false,oldSub=null,subscribeFails=false}={}){
 const log=[];let reg=null;
 const sub=(key)=>({endpoint:'https://fcm.googleapis.com/fcm/send/x',options:{applicationServerKey:key},toJSON:()=>({endpoint:'https://fcm.googleapis.com/fcm/send/x',keys:{p256dh:'B'.repeat(87),auth:'a'.repeat(22)}}),
  unsubscribe:async()=>{log.push('unsubscribe');current=null;return true;}});
 let current=oldSub?sub(oldSub):null;
 const pushManager={getSubscription:async()=>current,subscribe:async o=>{log.push('subscribe:'+o.userVisibleOnly);if(subscribeFails)throw Error('AbortError');current=sub(o.applicationServerKey.buffer);return current;}};
 const makeReg=()=>({scope:'https://app.example.invalid/',pushManager});
 if(registered)reg=makeReg();
 let readyResolve;const ready=new Promise(r=>{readyResolve=r;});if(registered&&!readyNever)readyResolve(reg);
 const nav={userAgent:ua,maxTouchPoints:ua===IPHONE?5:0,standalone:ua===IPHONE?standalone:undefined,
  ...(sw?{serviceWorker:{ready,getRegistration:async scope=>{log.push('getRegistration:'+scope);return reg;},
   register:async(url,o)=>{log.push('register:'+url+':'+o.scope);reg=makeReg();if(!readyNever)readyResolve(reg);return reg;}}}:{})};
 const win={navigator:nav,matchMedia:q=>({matches:/standalone/.test(q)&&standalone}),setTimeout,clearTimeout,atob:s=>Buffer.from(s,'base64').toString('latin1'),
  ...(push?{PushManager:function(){}}:{}),
  Notification:Object.assign(function(){},{permission,requestPermission:()=>{log.push('requestPermission');return Promise.resolve(answer);}})};
 return {win,log};
}
const saved=[];const save=async s=>{saved.push(s);return {ok:true,devices:1};};

test('check(): iPhone in a Safari tab needs the home screen; old iOS, no support and blocked are told apart',()=>{
 assert.equal(P.check(fakeWin({ua:IPHONE,standalone:false}).win),'ios_home');
 assert.equal(P.check(fakeWin({ua:IPHONE,standalone:false,push:false}).win),'ios_home');
 assert.equal(P.check(fakeWin({ua:IPHONE,standalone:true,push:false}).win),'ios_old');
 assert.equal(P.check(fakeWin({ua:IPHONE,standalone:true}).win),null);
 assert.equal(P.check(fakeWin({push:false}).win),'unsupported');
 assert.equal(P.check(fakeWin({sw:false}).win),'unsupported');
 assert.equal(P.check(fakeWin({permission:'denied'}).win),'denied');
 assert.equal(P.check(fakeWin().win),null);
});

test('enable(): permission is asked synchronously in the tap, before anything else (iOS)',async()=>{
 const {win,log}=fakeWin();
 const job=P.enable({win,key:KEY,save});
 assert.deepEqual(log,['requestPermission'],'nothing awaited before requestPermission');
 assert.deepEqual(await job,{ok:true});
});

test('enable(): registers /offline_sw.js on scope / when there is no worker yet, then subscribes visibly and saves',async()=>{
 saved.length=0;const {win,log}=fakeWin();
 assert.deepEqual(await P.enable({win,key:KEY,save}),{ok:true});
 assert.ok(log.includes('register:/offline_sw.js:/'));assert.ok(log.includes('subscribe:true'),'userVisibleOnly');
 assert.deepEqual(saved,[{endpoint:'https://fcm.googleapis.com/fcm/send/x',keys:{p256dh:'B'.repeat(87),auth:'a'.repeat(22)}}]);
 const again=fakeWin({registered:true});assert.deepEqual(await P.enable({win:again.win,key:KEY,save}),{ok:true});
 assert.ok(!again.log.some(x=>x.startsWith('register:')),'an existing worker is reused');
});

test('enable(): an old subscription for another server key is replaced (else the push service answers 403)',async()=>{
 const {win,log}=fakeWin({registered:true,oldSub:new Uint8Array(65).fill(7).buffer});
 assert.deepEqual(await P.enable({win,key:KEY,save}),{ok:true});
 assert.deepEqual(log.filter(x=>x==='unsubscribe'||x.startsWith('subscribe')),['unsubscribe','subscribe:true']);
 const same=fakeWin({registered:true,oldSub:Uint8Array.from(Buffer.from(KEY,'base64url')).buffer});
 assert.deepEqual(await P.enable({win:same.win,key:KEY,save}),{ok:true});
 assert.ok(!same.log.includes('unsubscribe')&&!same.log.some(x=>x.startsWith('subscribe')),'same key: kept');
});

test('enable(): every failure gives a code, never "aan"',async()=>{
 const t=async(o,extra={})=>{const {win}=fakeWin(o);return (await P.enable({win,key:KEY,save,timeout:30,...extra})).code;};
 assert.equal(await t({ua:IPHONE,standalone:false}),'ios_home');
 assert.equal(await t({answer:'denied'}),'denied');
 assert.equal(await t({answer:'default'}),'denied');
 assert.equal(await t({},{key:null}),'no_key');
 assert.equal(await t({readyNever:true}),'sw','a worker that never gets ready: stop after the timeout');
 assert.equal(await t({subscribeFails:true}),'subscribe');
 assert.equal(await t({},{save:async()=>({ok:false,code:'too_many_devices'})}),'too_many_devices');
 assert.equal(await t({},{save:async()=>{throw Error('500');}}),'server');
 assert.equal(await t({},{save:async()=>null}),'server');
});

test('texts: NL/EN/DE for every code, the iPhone steps, and the test result with statuses',()=>{
 for(const code of ['ios_home','ios_old','unsupported','denied','no_key','sw','subscribe','server','too_many_devices','test_limit','no_device','provider_not_configured'])
  for(const l of [0,1,2])assert.ok(P.errorText(code,l).length>10,code+' '+l);
 assert.match(P.errorText('ios_home',0),/Deel/);assert.match(P.errorText('ios_home',0),/Zet op beginscherm/);assert.match(P.errorText('ios_home',0),/icoon/);
 assert.match(P.errorText('ios_home',1),/Share/);assert.match(P.errorText('ios_home',2),/Teilen/);
 assert.match(P.errorText('ios_old',0),/16\.4/);
 assert.equal(P.errorText('iets_anders',0),P.errorText('server',0));
 assert.match(P.testText({ok:true,devices:1,delivered:1,failed:[],removed:0},0),/1 apparaat/);
 const r={ok:true,devices:3,delivered:1,failed:[{status:403},{status:410},{status:0}],removed:1};
 const nl=P.testText(r,0);assert.match(nl,/3 apparaten/);assert.match(nl,/1 gelukt/);assert.match(nl,/403/);assert.match(nl,/sleutel/);assert.match(nl,/410/);assert.match(nl,/verlopen/);assert.match(nl,/0/);
 assert.match(P.testText(r,1),/key/);assert.match(P.testText(r,2),/Schlüssel/);
 assert.equal(P.testOk(r),false);assert.equal(P.testOk({ok:true,devices:1,delivered:1,failed:[]}),true);
});

test('sync(): on app start only re-sends an existing subscription, never asks, never hangs without a worker',async()=>{
 saved.length=0;
 assert.equal(await P.sync({win:fakeWin().win,key:KEY,save}),false,'no worker: nothing');
 const {win,log}=fakeWin({registered:true,permission:'granted',oldSub:Uint8Array.from(Buffer.from(KEY,'base64url')).buffer});
 assert.equal(await P.sync({win,key:KEY,save}),true);assert.equal(saved.length,1);assert.ok(!log.includes('requestPermission'));
});

test('the app page loads push_client.js before the member and owner screens that use it',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','durable_local_front.cjs'),'utf8');
 const at=n=>src.indexOf("'"+n+"'");
 assert.ok(at('pwa_v1/push_client.js')>0,'served and loaded');
 for(const n of ['owner_v1/meldingen_ui.js','member_v1/herinneringen.js','member_v1/weekupdate.js'])assert.ok(at('pwa_v1/push_client.js')<at(n),n);
});
