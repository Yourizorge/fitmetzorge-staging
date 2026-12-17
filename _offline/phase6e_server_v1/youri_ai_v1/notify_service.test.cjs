'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const M=require('../meal_moment_preview.cjs'),X=require('../product_extensions.cjs');
const Svc=require('./notify_service.cjs'),S=require('./notify_store.cjs'),F=require('./fixtures.cjs'),SW=require('./push_sw.js');

const at=iso=>Date.parse(iso);
// wallDay: the member's app day equals the wall-clock day (production, where the
// domain clock IS the server clock). The synthetic fixture clock stays on 2026-10-01.
const wallDay=(v,zone,now)=>require('./notify_planner.cjs').local(now,zone).date;
function setup(now=at('2026-12-16T07:00:00+01:00'),zone='Europe/Amsterdam',{memberDay,extraCount}={}){
 const m=M.createModel('cohesion');let clock=now;
 // The time zone is the EXISTING reminder preference; set it through the domain.
 for(const name of ['member','member2','routea']){const v=m.view(name);
  m.execute(name,{workspace:v.workspace,version:v.version,request_id:require('node:crypto').randomUUID(),request:{action:'reminder_preferences',data:{zone,enabled:{training:false,nutrition:false,checkin:false}}}});}
 const store=S.memory();
 const svc=Svc.create({model:m,entitlementFor:F.entitlementFor,store,clock:()=>clock,...(memberDay?{memberDay}:{}),...(extraCount?{extraCount}:{})});
 const call=(name,operation,input={})=>{const v=m.view(name);return svc.handle(name,{workspace:v.workspace,version:v.version,operation,input});};
 return {m,svc,store,call,set:t=>{clock=t;}};
}
const ALL={training:true,checkin:true,mijlpaal:true,motivatie:true};

test('AI member: settings are off by default, enabling plans today under the cap; version conflicts are refused',()=>{
 const {call}=setup(undefined,undefined,{memberDay:wallDay}); // Wednesday training day
 let r=call('member2','youri_notify_read');
 assert.equal(r.gate.status,'available');assert.equal(r.zone,'Europe/Amsterdam');assert.equal(r.settings.version,0);
 assert.deepEqual(r.today.items,[]);assert.equal(r.cap,3);assert.deepEqual(r.quiet,{start:'22:00',end:'07:00'});assert.equal(r.email,false);
 r=call('member2','youri_notify_settings',{enabled:ALL,push:false,expectedVersion:0});
 assert.equal(r.settings.version,1);
 assert.equal(r.today.items.filter(i=>['planned','delivered','seen'].includes(i.status)).length,3);
 assert.throws(()=>call('member2','youri_notify_settings',{enabled:ALL,push:false,expectedVersion:0}),/version_conflict/);
 assert.throws(()=>call('member2','youri_notify_settings',{enabled:{...ALL,extra:true},push:false,expectedVersion:1}),/settings_invalid/);
});

test('unknown entitlement: no personal notifications, cannot opt in, gets only the non-personal free tip',()=>{
 const {call}=setup();
 const r=call('member','youri_notify_read');
 assert.equal(r.gate.reason,'entitlement_unknown');assert.deepEqual(r.messages,[]);assert.deepEqual(r.today.items,[]);assert.equal(r.offer,null);
 assert.equal(r.tip.visible,true);assert.equal(r.tip.push,false);assert.equal(r.tip.trial.grants_access,false);assert.equal(r.push.vapid_public_key,null);
 assert.throws(()=>call('member','youri_notify_settings',{enabled:ALL,push:false,expectedVersion:0}),/youri_locked/);
 // Switching everything off is always allowed.
 assert.equal(call('member','youri_notify_settings',{enabled:{training:false,checkin:false,mijlpaal:false,motivatie:false},push:false,expectedVersion:0}).gate.status,'locked');
 assert.throws(()=>call('member','youri_push_subscribe',{kind:'local_simulated',subscription:null}),/youri_locked/);
 assert.throws(()=>call('member','youri_notify_seen',{key:'0'.repeat(64)}),/youri_locked/);
 // AI members never see the free tip; a PT client (Route A, personal coaching) gets personal messages.
 assert.equal(call('member2','youri_notify_read').tip,null);
 assert.equal(call('routea','youri_notify_read').gate.status,'available');
 assert.throws(()=>call('trainer','youri_notify_read'),/fixture_scope/);
});

test('free tip dismissal via the service: once per day, rest week after 3, stale ids refused',()=>{
 const {call,set}=setup();
 const day=d=>set(at(d+'T09:00:00+01:00'));
 for(const d of ['2026-12-16','2026-12-17','2026-12-18']){day(d);const t=call('member','youri_notify_read').tip;assert.equal(t.visible,true);
  assert.equal(call('member','youri_tip_dismiss',{id:t.id}).tip.reason,d==='2026-12-18'?'resting':'dismissed_today');
  assert.equal(call('member','youri_tip_dismiss',{id:t.id}).tip.visible,false);} // idempotent
 day('2026-12-19');assert.equal(call('member','youri_notify_read').tip.reason,'resting');
 assert.throws(()=>call('member','youri_tip_dismiss',{id:'tip:2026-12-19'}),/tip_unavailable/);
 day('2026-12-26');assert.equal(call('member','youri_notify_read').tip.visible,true);
});

test('delivery, seen, help offer "Niet nu" and local push simulation through the outbox',()=>{
 const {call,set}=setup(undefined,undefined,{memberDay:wallDay}); // Wednesday training day
 call('member2','youri_notify_settings',{enabled:{training:false,checkin:true,mijlpaal:false,motivatie:false},push:true,expectedVersion:0});
 let r=call('member2','youri_push_subscribe',{kind:'local_simulated',subscription:null});
 assert.equal(r.push.subscriptions.length,1);
 assert.throws(()=>call('member2','youri_push_subscribe',{kind:'web_push',subscription:{endpoint:'x',keys:{p256dh:'a'.repeat(20),auth:'b'.repeat(20)}}}),/push_not_configured/);
 set(at('2026-12-16T20:03:00+01:00'));
 r=call('member2','youri_notify_read');
 assert.equal(r.messages.length,1);assert.equal(r.messages[0].status,'delivered');assert.deepEqual(r.messages[0].channels,['in_app','push']);assert.equal(r.push.queued,1);
 r=call('member2','youri_push_simulate',{test:true});
 assert.equal(r.simulation.sent_externally,false);assert.equal(r.simulation.payloads.length,2);assert.equal(r.push.queued,0);
 for(const p of r.simulation.payloads)assert.ok(SW.payloadOf(p),'payload accepted by the service worker');
 assert.equal(call('member2','youri_push_simulate',{test:false}).simulation.payloads.length,0); // never twice
 r=call('member2','youri_notify_seen',{key:r.messages[0].key});assert.equal(r.messages[0].status,'seen');
 // Offer: training open in the afternoon (Wednesday, Route B) -> one offer, dismissable.
 assert.equal(r.offer.type,'training');
 r=call('member2','youri_offer_dismiss',{id:r.offer.id});assert.equal(r.offer,null);
 assert.throws(()=>call('member2','youri_offer_dismiss',{id:'offer:2026-12-16:checkin'}),/offer_unavailable/);
 // Unregistering the device cancels nothing already sent, and no new push is queued.
 r=call('member2','youri_push_unsubscribe',{id:r.push.subscriptions[0].id});assert.equal(r.push.subscriptions.length,0);
});

test('memory and remote drivers share one mutation contract (conflicts and validation)',async()=>{
 const mem=S.memory();
 assert.throws(()=>mem.apply('a',1,[]),/store_conflict/);
 assert.throws(()=>S.check({op:'settings',settings:{version:1}}),/settings_invalid|mutation_invalid/);
 assert.throws(()=>S.check({op:'drop_table'}),/mutation_invalid/);
 const calls=[];
 const remote=S.remote(async r=>{calls.push(r);return r.op==='load'?{ok:true,state:S.empty()}:{ok:false,code:'store_conflict'};});
 assert.deepEqual(await remote.load('a'),S.empty());
 await assert.rejects(remote.apply('a',0,[{op:'subscription_delete',id:'f'.repeat(64)}]),/store_conflict/);
 // An async store makes handle() return a promise; conflicts are retried, then surfaced.
 const m=M.createModel('cohesion'),svc=Svc.create({model:m,entitlementFor:F.entitlementFor,store:remote,clock:()=>at('2026-12-16T09:00:00+01:00')});
 const v=m.view('member');
 const r=await svc.handle('member',{workspace:v.workspace,version:v.version,operation:'youri_notify_read',input:{}});
 assert.equal(r.storage,'postgresql');assert.equal(r.tip.visible,true);
 await assert.rejects(svc.handle('member',{workspace:v.workspace,version:v.version,operation:'youri_tip_dismiss',input:{id:r.tip.id}}),/store_conflict/);
 assert.equal(calls.filter(c=>c.op==='apply').length,1+3);
});

test('test VAPID key: generated in memory only when explicitly enabled; nothing secret is kept',()=>{
 assert.deepEqual(Svc.pushConfig({}),{mode:'local_simulation',vapidPublicKey:null});
 const c=Svc.pushConfig({FMZ_YOURI_TEST_VAPID:'1'});
 assert.equal(c.mode,'local_test_vapid_no_sender');assert.equal(Buffer.from(c.vapidPublicKey,'base64url').length,65);
 assert.deepEqual(Object.keys(c).sort(),['mode','vapidPublicKey']);
 assert.notEqual(Svc.pushConfig({FMZ_YOURI_TEST_VAPID:'1'}).vapidPublicKey,c.vapidPublicKey);
});

test('service worker shows push and local messages only for valid payloads, opens same-origin',async()=>{
 const shown=[],listeners={},opened=[];
 const self={addEventListener:(t,f)=>{listeners[t]=f;},skipWaiting(){},location:{origin:'http://127.0.0.1:1'},
  registration:{showNotification:(title,o)=>{shown.push({title,...o});return Promise.resolve();}},
  clients:{claim:()=>Promise.resolve(),matchAll:()=>Promise.resolve([]),openWindow:u=>{opened.push(u);return Promise.resolve();}}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'push_sw.js'),'utf8'),{self,URL});
 const wait=[];const ev=x=>({...x,waitUntil:p=>wait.push(p)});
 listeners.push(ev({data:{json:()=>({title:'Youri AI',body:'Hoi',tag:'youri-checkin',url:'/',lang:'en'})}}));
 listeners.push(ev({data:{json:()=>{throw Error('bad');}}}));
 listeners.message(ev({origin:'http://127.0.0.1:1',data:{type:'fmz_youri_local_push',payload:{title:'Youri AI',body:'Lokaal',tag:'youri-test',url:'//evil'}}}));
 listeners.message(ev({origin:'http://evil.invalid',data:{type:'fmz_youri_local_push',payload:{title:'X',body:'Y',tag:'youri-test'}}}));
 listeners.message(ev({origin:'http://127.0.0.1:1',data:{type:'fmz_youri_local_push',payload:{title:'X',body:'Y',tag:'other'}}}));
 await Promise.all(wait);
 assert.deepEqual(shown.map(s=>s.body),['Hoi',SW.FALLBACK.body,'Lokaal']);
 assert.equal(shown[2].data.url,'/');assert.equal(shown[0].lang,'en');
 let closed=false;listeners.notificationclick(ev({notification:{close:()=>{closed=true;},data:{url:'/'}}}));await Promise.all(wait);
 assert.ok(closed);assert.deepEqual(opened,['/']);
 assert.ok(!listeners.fetch,'no fetch handler');
});

test('member day: same app day as day coaching; a Youri registration closes the training offer',()=>{
 const {m,call}=setup(at('2026-12-16T13:00:00+01:00'));
 const P=X,body=(name,operation,input)=>{const v=m.view(name);return {workspace:v.workspace,version:v.version,operation,input};};
 const coaching=P.read(m,'member2',body('member2','youri_day_read',{}));
 let r=call('member2','youri_notify_read');
 assert.equal(r.today.date,'2026-12-16','schedule date: server wall clock');
 assert.equal(r.today.day,coaching.today.date,'member day: the same app day as day coaching');
 assert.equal(r.today.weekday,coaching.today.weekday);
 // Give member2 a plan session on the app day so the afternoon offer appears, then register the day.
 const crypto=require('node:crypto');
 const p=P.read(m,'member2',body('member2','youri_day_propose',{kind:'short',session:'demo',language:'nl',minutes:20,equipment:null,supersets:true,substitutions:true})).proposal;
 P.read(m,'member2',body('member2','youri_day_decide',{proposal:p.id,decision:'confirm',requestId:crypto.randomUUID(),choice:null}));
 const sets=p.result.exercises.flatMap(x=>Array.from({length:x.sets},(_,i)=>({exercise:x.id,index:i+1,reps:x.reps,load:x.load?x.load.value:null,rir:x.rir,rpe:x.rpe,completed:true})));
 P.read(m,'member2',body('member2','youri_day_register',{proposal:p.id,requestId:crypto.randomUUID(),sets}));
 const F2=require('./notify_planner.cjs');
 const v=m.view('member2'),workouts=m.views('member2').filter(x=>x.capabilities?.journey12===true);
 const f=F2.facts({view:{...v,state:{...v.state,active:{...v.state.active,training:{...v.state.active.training,sessions:[{day:coaching.today.weekday}]}}}},workouts,zone:'Europe/Amsterdam',now:at('2026-12-16T13:00:00+01:00'),day:r.today.day});
 assert.equal(f.completed,true,'the registered Youri day counts as trained on the app day');
 r=call('member2','youri_notify_read');
 assert.ok(!r.offer||r.offer.type!=='training','no "training still open" offer after registering');
});

// Minimal DOM for notify_ui.js (only what it uses).
const camel=s=>s.replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
class FakeNode{
 constructor(tag,doc){Object.assign(this,{tagName:tag.toUpperCase(),ownerDocument:doc,children:[],parentNode:null,attrs:{},dataset:{},_text:'',className:'',id:'',type:'',name:'',checked:false,disabled:false});}
 append(...ns){for(const n of ns){n.remove();n.parentNode=this;this.children.push(n);}}
 after(n){const p=this.parentNode;n.remove();n.parentNode=p;p.children.splice(p.children.indexOf(this)+1,0,n);}
 remove(){if(this.parentNode){const c=this.parentNode.children;c.splice(c.indexOf(this),1);this.parentNode=null;}}
 replaceChildren(...ns){for(const c of [...this.children])c.remove();this._text='';this.append(...ns);}
 set textContent(t){this.replaceChildren();this._text=String(t);}get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
 setAttribute(k,v){this.attrs[k]=String(v);}
 get options(){return this.children.filter(c=>c.tagName==='OPTION');}
 get value(){return this._value??(this.options[0]?.value||'');}set value(v){this._value=String(v);}
 querySelectorAll(sel){return walkDom(this).slice(1).filter(n=>domMatches(n,sel));}
 querySelector(sel){return this.querySelectorAll(sel)[0]||null;}
}
const walkDom=n=>[n,...n.children.flatMap(walkDom)];
function domMatches(n,sel){
 if(/^[a-z]+$/.test(sel))return n.tagName===sel.toUpperCase();
 const m=sel.match(/^\[([\w-]+)(?:="([^"]*)")?\]$/);if(!m)throw Error('selector '+sel);
 const v=n.dataset[camel(m[1].slice(5))];return v!==undefined&&(m[2]===undefined||v===m[2]);
}
const tick=()=>new Promise(r=>setImmediate(r));
function accountCard(call,name){
 const U=require('./notify_ui.js'),doc={createElement:t=>new FakeNode(t,doc)},host=doc.createElement('section');
 U.create({document:doc,host,place:'account',language:()=>0,request:async(op,input)=>call(name,op,input)});
 const q=sel=>host.querySelector(sel),all=sel=>host.querySelectorAll(sel);
 return {host,q,all};
}

test('Account device block: note before the simulated content, which sits directly under its heading',async()=>{
 const {call}=setup(at('2026-12-16T20:03:00+01:00'));
 call('member2','youri_notify_settings',{enabled:{training:false,checkin:true,mijlpaal:false,motivatie:false},push:true,expectedVersion:0});
 call('member2','youri_push_subscribe',{kind:'local_simulated',subscription:null});
 const c=accountCard(call,'member2');await tick();
 c.q('[data-yn-test]').onclick();await tick();await tick();
 const device=c.host.querySelector('[data-yn-simulation]').parentNode,kids=device.children;
 const note=kids.findIndex(n=>n.textContent.startsWith('Lokale simulatie')),out=kids.findIndex(n=>n.dataset.ynSimulation!==undefined),list=kids.findIndex(n=>n.dataset.ynSimulated!==undefined);
 assert.match(kids[out].textContent,/Gesimuleerde inhoud:/);
 assert.ok(note>=0&&note<out,'the "Lokale simulatie" note comes before the simulated content');
 assert.equal(list,out+1,'the simulated messages follow their heading directly');
 assert.ok(kids[list].children.length>=1);
});

test('Account device block: a registered device shows "Aangemeld" instead of an active register button',async()=>{
 const {call}=setup();
 let c=accountCard(call,'member2');await tick();
 assert.equal(c.q('[data-yn-register]').textContent,'Dit apparaat aanmelden');assert.equal(c.q('[data-yn-register]').disabled,false);
 call('member2','youri_push_subscribe',{kind:'local_simulated',subscription:null});
 c=accountCard(call,'member2');await tick();
 const b=c.q('[data-yn-register]');
 assert.equal(b.textContent,'Aangemeld');assert.equal(b.disabled,true);assert.equal(b.dataset.ynRegistered,'');
 assert.match(c.q('[data-yn-subscription]').textContent,/Aangemeld: lokaal gesimuleerd apparaat/);
});

test('shown-count wording uses singular and plural',()=>{
 const U=require('./notify_ui.js');
 assert.equal(U.shownText(1,0),'1 melding lokaal aan de service worker gegeven; niets extern verstuurd.');
 assert.equal(U.shownText(2,1),'2 notifications handed to the local service worker; nothing sent externally.');
 assert.equal(U.shownText(1,2),'1 Mitteilung lokal an den Service Worker übergeben; nichts extern gesendet.');
 for(const l of [0,1,2])assert.doesNotMatch(U.shownText(3,l),/\(en\)|\(s\)/);
});

test('preview HTTP: notify ops through /api/extensions, service worker served on its own scope',async()=>{
 const server=M.createServer('cohesion',{extensions:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  const sw=await fetch(origin+'/youri-push/sw.js');assert.equal(sw.status,200);assert.match(sw.headers.get('content-type'),/javascript/);
  assert.equal((await fetch(origin+'/youri_ai_v1/notify_ui.js')).status,200);
  assert.equal((await fetch(origin+'/youri_ai_v1/notify_service.cjs')).status,404);
  const html=await(await fetch(origin+'/')).text();assert.match(html,/notify_ui\.js/);
  const login=await fetch(origin+'/api/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:'member@example.invalid',password:'fixture-only'})});
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const state=await(await fetch(origin+'/api/today',{headers:{cookie}})).json(),v=state.views[0];
  const r=await fetch(origin+'/api/extensions',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-CSRF':state.csrf,cookie},body:JSON.stringify({workspace:v.workspace,version:v.version,operation:'youri_notify_read',input:{}})});
  const data=await r.json();assert.equal(r.status,200);assert.equal(data.gate.reason,'entitlement_unknown');assert.equal(data.tip.visible,true);assert.equal(data.storage,'process_memory');
 }finally{server.closeAllConnections();server.close();}
});

test('shared cap with achieve_v1: extraCount lowers the room, countFor reports today',async()=>{
 const asked=[];
 const {call,svc,m}=setup(undefined,undefined,{memberDay:wallDay,extraCount:(actor,day)=>{asked.push([actor,day]);return 2;}});
 const r=call('member2','youri_notify_settings',{enabled:ALL,push:false,expectedVersion:0});
 assert.equal(r.today.items.filter(i=>['planned','delivered','seen'].includes(i.status)).length,1);
 const actor=m.view('member2').actor;
 assert.deepEqual(asked.at(-1),[actor,'2026-12-16']);
 assert.equal(await svc.countFor(actor,'2026-12-16'),1);assert.equal(await svc.countFor(actor,'2026-12-17'),0);
});
