'use strict';
// Wens-meldingen 2026-12-22: three new fixed push topics (eten, training, afspraak). The phone shows only a fixed line,
// never what was (not) eaten or with whom; an appointment reminder is a service message outside the daily cap.
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const Push=require('./push_hook.cjs');
const A='16000000-0000-4000-8000-000000000002';
const noon=Date.parse('2026-12-20T11:00:00Z');
const sub={endpoint:'https://fcm.googleapis.com/fcm/send/abc',keys:{p256dh:'B'+'A'.repeat(86),auth:'A'.repeat(22)}};

function worker(){
 const handlers={},shown=[];
 const context=vm.createContext({URL,Map,Response,self:{location:{origin:'http://127.0.0.1:1'},navigator:{onLine:true},addEventListener:(n,f)=>{handlers[n]=f;},
  registration:{showNotification:async(title,options)=>{shown.push({title,options});}},clients:{matchAll:async()=>[],openWindow:async()=>{}}},fetch:async()=>null,caches:{open:async()=>({match:async()=>null})}});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..','offline_sw.js'),'utf8'),context);
 return {handlers,shown};
}
async function shownFor(json){const w=worker();let wait;w.handlers.push({data:{json:()=>json},waitUntil:p=>{wait=p;}});await wait;return w.shown[0].options.body;}

test('the phone shows a fixed, friendly line per new topic in nl/en/de',async()=>{
 assert.equal(await shownFor({lang:'nl',topic:'eten'}),'Even je eten van vandaag bijhouden?');
 assert.equal(await shownFor({lang:'en',topic:'training'}),'Today is a training day. You\'ve got this.');
 assert.equal(await shownFor({lang:'de',topic:'afspraak'}),'Du hast bald einen Termin mit Youri.');
 assert.equal(await shownFor({lang:'nl',topic:'afspraak'}),'Je hebt binnenkort een afspraak met Youri.');
});
test('the payload carries the new topics, nothing else',()=>{
 const p=Push.create({now:()=>noon});p.subscribe(A,sub);
 p.deliver(A,{lang:'nl',topic:'eten',title:'Nog niets gegeten',body:'0 kcal'});p.deliver(A,{lang:'nl',topic:'training'});
 assert.deepEqual(p.outbox().map(m=>m.payload),[{lang:'nl',topic:'eten'},{lang:'nl',topic:'training'}]);
});
test('appointment reminders are outside the daily cap of 3; the others are not',()=>{
 const p=Push.create({now:()=>noon});p.subscribe(A,sub);
 for(let i=0;i<3;i++)assert.equal(p.deliver(A,{lang:'nl',topic:'training'}).ok,true);
 assert.equal(p.deliver(A,{lang:'nl',topic:'eten'}).code,'daily_cap');
 assert.equal(p.deliver(A,{lang:'nl',topic:'afspraak'}).ok,true);
});
test('without VAPID keys (as online now) nothing is sent over the network: mock mode, only an outbox in memory',()=>{
 assert.deepEqual(Push.fromEnv({}),{mode:'mock',vapid:null});
 const p=Push.create({...Push.fromEnv({}),now:()=>noon,send:()=>{throw Error('no network expected');}});p.subscribe(A,sub);
 assert.equal(p.publicKey,null);assert.equal(p.deliver(A,{lang:'nl',topic:'afspraak'}).mode,'mock');
});
