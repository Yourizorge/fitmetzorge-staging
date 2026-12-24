'use strict';
// Fase 12: push to phones is a designed hook only. 'mock' records what WOULD be sent;
// 'real' always refuses (no provider, no keys). Payloads never carry personal content.
const test=require('node:test'),assert=require('node:assert/strict');
const Push=require('./push_hook.cjs');
const A='16000000-0000-4000-8000-000000000002',B='16000000-0000-4000-8000-000000000004';
const sub=(n=1)=>({endpoint:'https://fcm.googleapis.com/fcm/send/device-'+n,keys:{p256dh:'B'.repeat(87),auth:'a'.repeat(22)}});
const noon=Date.parse('2026-12-18T11:00:00Z'); // 12:00 in Amsterdam

test('subscribe accepts only https endpoints with plausible keys; one entry per device',()=>{
 const p=Push.create({now:()=>noon});
 assert.deepEqual(p.subscribe(A,{...sub(),endpoint:'http://push.example.invalid/x'}),{ok:false,code:'endpoint'});
 assert.deepEqual(p.subscribe(A,{...sub(),keys:{p256dh:'short',auth:'a'.repeat(22)}}),{ok:false,code:'keys'});
 assert.deepEqual(p.subscribe('not-a-uuid',sub()),{ok:false,code:'actor'});
 assert.deepEqual(p.subscribe(A,sub()),{ok:true,devices:1});
 assert.deepEqual(p.subscribe(A,sub()),{ok:true,devices:1});
 assert.deepEqual(p.subscribe(A,sub(2)),{ok:true,devices:2});
 for(let i=3;i<=5;i++)p.subscribe(A,sub(i));
 assert.deepEqual(p.subscribe(A,sub(6)),{ok:false,code:'too_many_devices'});
 assert.equal(p.devices(B),0);
});

test('mock delivery records a generic payload per device, never the notice text',()=>{
 const p=Push.create({now:()=>noon});p.subscribe(A,sub(1));p.subscribe(A,sub(2));
 const r=p.deliver(A,{lang:'en',title:'Bericht van Youri',body:'Je gewicht is 81 kg',category:'afspraak'});
 assert.deepEqual(r,{ok:true,sent:2,mode:'mock'});
 assert.equal(p.outbox().length,2);
 for(const m of p.outbox()){assert.deepEqual(m.payload,{lang:'en'});assert.doesNotMatch(JSON.stringify(m),/81|Youri|afspraak|gewicht/i);}
 assert.equal(p.deliver(A,{lang:'xx'}).ok,true);assert.deepEqual(p.outbox().at(-1).payload,{lang:'nl'});
});

test('no device, quiet hours (22:00-07:00 Amsterdam) and the daily cap stop delivery',()=>{
 const p=Push.create({now:()=>noon});
 assert.deepEqual(p.deliver(B,{}),{ok:false,code:'no_device'});
 let t=Date.parse('2026-12-18T21:30:00Z'); // 22:30 Amsterdam
 const q=Push.create({now:()=>t});q.subscribe(A,sub());
 assert.deepEqual(q.deliver(A,{}),{ok:false,code:'quiet_hours'});
 t=Date.parse('2026-12-19T05:59:00Z');assert.equal(q.deliver(A,{}).code,'quiet_hours'); // 06:59
 t=Date.parse('2026-12-19T06:00:00Z');assert.equal(q.deliver(A,{}).ok,true);         // 07:00
 q.deliver(A,{});q.deliver(A,{});
 assert.deepEqual(q.deliver(A,{}),{ok:false,code:'daily_cap'});
 t=Date.parse('2026-12-20T09:00:00Z');assert.equal(q.deliver(A,{}).ok,true);
});

test('unsubscribe removes the device; real mode always refuses without a provider',()=>{
 const p=Push.create({now:()=>noon});p.subscribe(A,sub());
 assert.deepEqual(p.unsubscribe(A,sub().endpoint),{ok:true,devices:0});
 assert.deepEqual(p.deliver(A,{}),{ok:false,code:'no_device'});
 const real=Push.create({mode:'real',now:()=>noon});
 assert.deepEqual(real.subscribe(A,sub()),{ok:true,devices:1});
 assert.deepEqual(real.deliver(A,{}),{ok:false,code:'provider_not_configured'});
 assert.equal(real.outbox().length,0);
 assert.throws(()=>Push.create({mode:'other'}),/push_mode/);
});
