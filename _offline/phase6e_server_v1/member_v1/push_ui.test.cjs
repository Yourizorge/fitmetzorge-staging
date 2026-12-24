'use strict';
// R6 push (2026-12-23), member Herinneringen card: "Stuur testmelding" once push is really on, clear reasons when it
// cannot be turned on (iPhone in Safari: the home screen steps), and "aan" only after the server stored the device.
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('./herinneringen.js'),P=require('../pwa_v1/push_client.js');
const IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 Version/17.2 Mobile/15E148 Safari/604.1';
function h(tag,attrs,...kids){const a=typeof attrs==='string'?{class:attrs}:(attrs||{});return {tag,attrs:a,kids:kids.flat().filter(k=>k!==null&&k!==undefined&&k!==false)};}
const text=n=>typeof n==='string'?n:n?.kids?n.kids.map(text).join(' '):'';
const find=(n,f,out=[])=>{if(n&&typeof n==='object'){if(f(n))out.push(n);for(const k of n.kids||[])find(k,f,out);}return out;};
const button=(n,re)=>find(n,x=>x.tag==='button'&&re.test(text(x)))[0];
// 2026-12-23 Youri: push is a switch in the list (like the other reminders), not a loose button.
const pushSwitch=n=>find(n,x=>x.tag==='button'&&x.attrs.role==='switch'&&x.attrs['aria-labelledby']==='hr-push')[0];
function ctx({on=false,key='K'.repeat(87),win,answers={},enable=null}={}){
 const calls=[],toasts=[],mems={};let renders=0;
 const c={h,lang:0,win,...(enable?{pushClient:{...P,enable}}:{}),d:{meldingen:{prefs:{eten:true,training:false,afspraak:true,tijd:'08:30'},times:['08:30'],push:{on,key}}},
  mem:k=>mems[k]||(mems[k]={}),toast:(t,bad)=>toasts.push({t,bad:!!bad}),rerender:()=>{renders++;},load:()=>{},
  req:async(op,input)=>{calls.push([op,input]);const a=answers[op];return typeof a==='function'?a(input):a??{ok:true};}};
 return {c,calls,toasts,renders:()=>renders};
}
const androidWin=(o={})=>({navigator:{userAgent:'Android',serviceWorker:{}},PushManager:function(){},Notification:Object.assign(function(){},{permission:'default',requestPermission:async()=>'granted'}),matchMedia:()=>({matches:false}),...o});

test('push on: the "Stuur testmelding" button sends push_test and shows the result with statuses',async()=>{
 const s=ctx({on:true,win:androidWin(),answers:{push_test:{ok:true,devices:2,delivered:1,failed:[{status:403}],removed:0}}});
 const card=H.card(s.c);
 const b=button(card,/Stuur testmelding/);assert.ok(b,'test button visible when push is on');
 await b.attrs.on.click();
 assert.deepEqual(s.calls,[['push_test',{lang:'nl'}]]);
 const again=H.card(s.c);
 const msg=find(again,x=>x.attrs.role==='status'&&/Testmelding verstuurd/.test(text(x)))[0];
 assert.ok(msg);assert.match(text(msg),/2 apparaten/);assert.match(text(msg),/403/);assert.match(text(msg),/sleutel/);
});

test('push on: the daily limit gives its own text',async()=>{
 const s=ctx({on:true,win:androidWin(),answers:{push_test:{ok:false,code:'test_limit'}}});
 await button(H.card(s.c),/Stuur testmelding/).attrs.on.click();
 assert.match(text(H.card(s.c)),/al 5 testmeldingen/);
});

test('iPhone in a Safari tab: no button that cannot work, but the home screen steps',()=>{
 const win=androidWin({navigator:{userAgent:IPHONE,maxTouchPoints:5,standalone:false,serviceWorker:{}}});
 const card=H.card(ctx({win}).c);
 const sw=pushSwitch(card);assert.ok(sw,'the switch is there');assert.equal(sw.attrs.disabled,true,'but it cannot be flipped in a Safari tab');assert.equal(sw.attrs['aria-checked'],'false');
 assert.match(text(card),/Deel/);assert.match(text(card),/Zet op beginscherm/);
 assert.equal(button(card,/Stuur testmelding/),undefined);
});

test('turning on: errors are shown (not swallowed); "aan" (push setting) only after the server stored the device',async()=>{
 // Server refuses: no achieve_settings call, an error text on the card.
 const s=ctx({win:androidWin(),enable:()=>Promise.resolve({ok:false,code:'server'}),answers:{achieve_read:{settings:{push:false}}}});
 await pushSwitch(H.card(s.c)).attrs.on.click();
 assert.ok(!s.calls.some(([op])=>op==='achieve_settings'),'the setting stays off');
 const alert=find(H.card(s.c),x=>x.attrs.role==='alert')[0];assert.ok(alert);assert.match(text(alert),/Opslaan op de server lukte niet/);
 // Denied: its own text.
 const d=ctx({win:androidWin(),enable:()=>Promise.resolve({ok:false,code:'denied'})});await pushSwitch(H.card(d.c)).attrs.on.click();
 assert.match(text(H.card(d.c)),/Meldingen voor deze app staan uit/);
 // Works: then the setting goes on and a success toast.
 let saved=null;
 const ok=ctx({win:androidWin(),enable:({save})=>save({endpoint:'https://fcm.googleapis.com/fcm/send/x',keys:{p256dh:'B'.repeat(87),auth:'a'.repeat(22)}}).then(r=>{saved=r;return {ok:true};}),
  answers:{achieve_read:{settings:{push:false,weekupdate:true}},weekupdate_push:{ok:true,devices:1}}});
 await pushSwitch(H.card(ok.c)).attrs.on.click();
 assert.deepEqual(saved,{ok:true,devices:1});
 assert.deepEqual(ok.calls.map(x=>x[0]),['weekupdate_push','achieve_read','achieve_settings']);
 assert.deepEqual(ok.calls[2][1],{settings:{push:true,weekupdate:true}});
 assert.ok(ok.toasts.some(t=>!t.bad));
});

test('the enable call starts inside the tap (no await before it, for iOS)',()=>{
 let started=false;
 const s=ctx({win:androidWin(),enable:()=>{started=true;return new Promise(()=>{});}});pushSwitch(H.card(s.c)).attrs.on.click();
 assert.equal(started,true,'called synchronously in the click');
});

test('weekupdate "Ja, stuur een seintje": the same flow; a failure is a clear (bad) toast, never "Top"',async()=>{
 const W=require('./weekupdate.js');
 const mk=(enable,answers={})=>{const s=ctx({win:androidWin(),enable,answers});s.c.d.weekupdate={push:{key:'K'.repeat(87)}};return s;};
 let started=false;
 const bad=mk(()=>{started=true;return Promise.resolve({ok:false,code:'ios_home'});});
 const job=W.pushYes(bad.c);assert.equal(started,true,'enable starts inside the tap');await job;
 assert.equal(bad.toasts.length,1);assert.equal(bad.toasts[0].bad,true);assert.match(bad.toasts[0].t,/Zet op beginscherm/);
 const ok=mk(({save})=>save({endpoint:'https://fcm.googleapis.com/fcm/send/x',keys:{p256dh:'B'.repeat(87),auth:'a'.repeat(22)}}).then(()=>({ok:true})),
  {achieve_read:{settings:{push:false}},weekupdate_push:{ok:true,devices:1}});
 await W.pushYes(ok.c);
 assert.deepEqual(ok.calls.map(x=>x[0]),['weekupdate_push','achieve_read','achieve_settings']);
 assert.equal(ok.toasts[0].bad,false);assert.match(ok.toasts[0].t,/Top/);
});

test('push is a switch in the reminders list: off when not on, on when the server has this phone',()=>{
 const off=H.card(ctx({win:androidWin()}).c),on=H.card(ctx({on:true,win:androidWin()}).c);
 const lijst=c=>find(c,x=>x.attrs?.class==='lijst')[0];
 assert.ok(pushSwitch(lijst(off)),'inside the list, like Eten/Trainingsdag');
 assert.equal(pushSwitch(off).attrs['aria-checked'],'false');assert.equal(pushSwitch(on).attrs['aria-checked'],'true');
 assert.match(text(find(off,x=>x.attrs?.id==='hr-push')[0]),/Pushberichten/);
 assert.equal(button(off,/aanzetten/),undefined,'no loose button any more');
});

test('no push keys on the server: no switch, only the in-app line',()=>{
 const card=H.card(ctx({key:null,win:androidWin()}).c);
 assert.equal(pushSwitch(card),undefined);assert.match(text(card),/in je meldingen in de app/);
});

test('switching push off: removes this phone on the server and in the browser',async()=>{
 let unsub=0;const sub={endpoint:'https://fcm.googleapis.com/fcm/send/x',unsubscribe:async()=>{unsub++;return true;}};
 const win=androidWin({navigator:{userAgent:'Android',serviceWorker:{getRegistration:async()=>({pushManager:{getSubscription:async()=>sub}})}}});
 const s=ctx({on:true,win,answers:{weekupdate_push_off:{ok:true}}});
 await pushSwitch(H.card(s.c)).attrs.on.click();
 assert.deepEqual(s.calls,[['weekupdate_push_off',{endpoint:sub.endpoint}]]);assert.equal(unsub,1);
 assert.ok(s.toasts.some(t=>!t.bad&&/uit/.test(t.t)));
});

// R8 klein (2026-12-23): push on several phones. The switch is about THIS phone; "Uit op al mijn apparaten" is separate.
const settle=()=>new Promise(r=>setTimeout(r,0));
const phoneWin=sub=>androidWin({navigator:{userAgent:'Android',serviceWorker:{getRegistration:async()=>({pushManager:{getSubscription:async()=>sub}})}}});
test('push on at another phone, not at this one: the switch shows off here and turns it on for this phone',async()=>{
 const s=ctx({on:true,win:phoneWin(null),enable:()=>new Promise(()=>{})});s.c.d.meldingen.push.devices=1;
 H.card(s.c);await settle();
 const card=H.card(s.c),sw=pushSwitch(card);
 assert.equal(sw.attrs['aria-checked'],'false','not on for THIS phone');
 assert.match(text(card),/ander apparaat/);
 let enabled=false;s.c.pushClient={...P,enable:()=>{enabled=true;return new Promise(()=>{});}};
 pushSwitch(H.card(s.c)).attrs.on.click();
 assert.equal(enabled,true,'tapping turns push on for this phone (not off)');
 assert.ok(!s.calls.some(([op])=>op==='weekupdate_push_off'));
});
test('push on at this phone: the switch is on and says so',async()=>{
 const sub={endpoint:'https://fcm.googleapis.com/fcm/send/x',unsubscribe:async()=>true};
 const s=ctx({on:true,win:phoneWin(sub)});s.c.d.meldingen.push.devices=2;
 H.card(s.c);await settle();
 const card=H.card(s.c);assert.equal(pushSwitch(card).attrs['aria-checked'],'true');assert.match(text(card),/Staan aan op deze telefoon/);
});
test('"Uit op al mijn apparaten": removes every phone on the server and this one in the browser',async()=>{
 let unsub=0;const sub={endpoint:'https://fcm.googleapis.com/fcm/send/x',unsubscribe:async()=>{unsub++;return true;}};
 const s=ctx({on:true,win:phoneWin(sub),answers:{weekupdate_push_off_all:{ok:true,devices:0}}});s.c.d.meldingen.push.devices=3;
 const b=button(H.card(s.c),/Uit op al mijn apparaten/);assert.ok(b,'visible while a phone has push on');
 await b.attrs.on.click();
 assert.deepEqual(s.calls,[['weekupdate_push_off_all',{}]]);assert.equal(unsub,1);
 assert.ok(s.toasts.some(t=>!t.bad&&/al je apparaten/.test(t.t)));
 const f=ctx({on:true,win:phoneWin(null),answers:{weekupdate_push_off_all:{ok:false,code:'store_unavailable'}}});f.c.d.meldingen.push.devices=1;
 await button(H.card(f.c),/Uit op al mijn apparaten/).attrs.on.click();assert.ok(f.toasts.some(t=>t.bad));
 const en=ctx({on:true,win:phoneWin(null)});en.c.lang=1;en.c.d.meldingen.push.devices=1;assert.ok(button(H.card(en.c),/Off on all my devices/));
 const de=ctx({on:true,win:phoneWin(null)});de.c.lang=2;de.c.d.meldingen.push.devices=1;assert.ok(button(H.card(de.c),/Auf allen meinen Geräten aus/));
});
test('no phone with push: no "Uit op al mijn apparaten"',()=>{
 const s=ctx({win:androidWin()});s.c.d.meldingen.push.devices=0;
 assert.equal(button(H.card(s.c),/Uit op al mijn apparaten/),undefined);
});
