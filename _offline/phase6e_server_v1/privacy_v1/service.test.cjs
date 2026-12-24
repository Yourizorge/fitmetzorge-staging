'use strict';
// privacy_v1 (R7 wissen): export, account deletion (member + owner) and the daily clean-up. Memory stores only;
// Stripe is a fake billing.handle, the database/login step a fake privacy pipe. No real Stripe or Claude calls.
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('./service.cjs');
const MS=require('../member_v1/store.cjs'),AS=require('../achieve_v1/store.cjs'),GS=require('../growth_v1/store.cjs'),CS=require('../coach_v1/store.cjs'),BS=require('../billing_v1/store.cjs');
const FS=require('../fotocheck_v1/store.cjs'),FC=require('../fotocheck_v1/crypto.cjs'),Push=require('../pwa_v1/push_hook.cjs');
const OWNER='18000000-0000-4000-8000-0000000000ff',A='18000000-0000-4000-8000-0000000000a1',B='18000000-0000-4000-8000-0000000000b2';
const at=(day,hhmm='12:00')=>Date.parse(day+'T'+hhmm+':00+01:00');
const KEYF=Buffer.alloc(32,7);
const sub={endpoint:'https://fcm.googleapis.com/fcm/send/a1-secret-endpoint',keys:{p256dh:'B'+'A'.repeat(86),auth:'A'.repeat(22)}};

async function rig({t=at('2026-12-23'),paid=null,sqlOk=true,stripeFails=false,read=null,sqlAnswer=null,extra={}}={}){
 const clock={t};
 const stores={member:MS.memory(),achieve:AS.memory(),growth:GS.memory(),coach:CS.memory(),billing:BS.memory()};
 const fstore=FS.memory(),calls=[],sqlCalls=[],notices=[],wiped=[];
 const push=Push.create({now:()=>clock.t});push.subscribe(A,sub);
 // Member A: own data in every store; B: someone else, must never show up.
 await stores.member.apply(A,0,[{op:'water',day:'2026-12-22',ml:1500},{op:'ai_msg',record:{id:'m1',from:'lid',text:'Hoi Youri AI',at:at('2026-12-22')}},
  {op:'intake_put',record:{goal:'fitter',level:'beginner',days:3,place:'thuis_niets',minutes:30,food:'alles',meals:3,wish:'Rug sparen',at:at('2026-12-20'),
   health:{bp:true,heart:false,diabetes:false,meds:false,pregnant:false}}}]);
 await stores.member.apply(B,0,[{op:'water',day:'2026-12-22',ml:999}]);
 await stores.achieve.apply(A,0,[{op:'start'}]);
 await stores.growth.apply(A,0,[{op:'day_add',day:'2026-12-21'},{op:'invite_put',by:B,at:at('2026-12-01')}]);
 await stores.coach.apply(OWNER,0,[{op:'relation_sync',member:A,active:true,at:at('2026-12-01')},{op:'consent',member:A,on:true,at:at('2026-12-02')},
  {op:'note_put',member:A,note:{id:'n1',at:at('2026-12-03'),edited_at:null,text:'Knie links voorzichtig'}},
  {op:'relation_sync',member:B,active:true,at:at('2026-12-01')},{op:'note_put',member:B,note:{id:'n2',at:at('2026-12-03'),edited_at:null,text:'Notitie over B'}}]);
 await stores.billing.apply(A,0,[{op:'customer_put',customer:'cus_SECRET123'},
  {op:'consent_put',record:{id:'c1',kind:'immediate_start',text_version:'v1',at:at('2026-12-01'),session:'cs_SECRET'}},
  {op:'mail_put',record:{id:'ml1',kind:'welcome',to:'member',subject:'Welkom',body:'Hoi',at:at('2026-12-01')}}]);
 await fstore.call({op:'consent_set',member:A,version:'f1',at:at('2026-12-01')});
 const jpeg=Buffer.concat([Buffer.from([0xff,0xd8,0xff]),Buffer.alloc(40,1)]);
 await fstore.call({op:'set_put',member:A,set:'fs-000001',at:at('2026-12-05'),photos:['front','side','back'].map(pose=>({pose,mime:'image/jpeg',blob:FC.seal(KEYF,A,jpeg).toString('base64')}))});
 const billing={handle:async(actor,body)=>{calls.push([actor,body.operation]);
  if(body.operation==='billing_read'&&read)return read();
  if(body.operation==='billing_read')return {ok:true,subscription:paid?{plan:'ai',interval:'month',cancelAtPeriodEnd:false}:null,canWithdraw:paid==='fresh'};
  if(stripeFails)return {ok:false,code:'request_invalid'};
  return {ok:true};}};
 const sql=async r=>{sqlCalls.push(r);if(!sqlOk)return {ok:false,code:'store_unavailable'};
  if(r.op==='export')return {ok:true,workspaces:[{state:{intake:{age:33}},csrf:'nope'}],appointments:[{date:'2026-12-30',time:'10:00',note:'Benen'}],coach_photos:[],notifications:[]};
  return sqlAnswer?sqlAnswer(r):{ok:true,login:true};};
 const svc=P.create({ownerActor:OWNER,now:()=>clock.t,stores,billing,fotocheck:r=>fstore.call(r),sql,push,
  unseal:(m,b)=>FC.open(KEYF,m,Buffer.from(b,'base64')).toString('base64'),
  profile:async a=>a===A?{name:'Anna Test',email:'anna@example.invalid',username:'anna'}:{},
  notice:async(a,n)=>{notices.push([a,n]);},knownActors:()=>[A,B,OWNER],activeFor:async a=>a===B,afterWipe:async a=>{wiped.push(a);},...extra});
 return {svc,clock,stores,fstore,calls,sqlCalls,notices,wiped,push};
}
const exp=(svc,actor)=>svc.handle(actor,{operation:'privacy_export',input:{}});
const del=(svc,actor,confirm='VERWIJDER')=>svc.handle(actor,{operation:'privacy_delete',input:{confirm}});

test('export holds the member\'s own data and nothing secret or from others',async()=>{
 const {svc}=await rig();
 const r=await exp(svc,A);assert.equal(r.ok,true);assert.match(r.file,/^fitmetzorge-gegevens-2026-12-23-00a1\.json$/);
 const d=r.data,text=JSON.stringify(d);
 assert.equal(d.account.email,'anna@example.invalid');assert.equal(d.app.water['2026-12-22'],1500);
 assert.equal(d.app.intake.health.bp,true);assert.equal(d.app.ai.chat[0].text,'Hoi Youri AI');
 assert.equal(d.personal_coaching.notes[0].text,'Knie links voorzichtig');assert.equal(d.consents.data_sharing_with_youri.on,true);
 assert.equal(d.photo_check.sets[0].photos.length,3);assert.ok(d.photo_check.sets[0].photos[0].data_base64.length>20);
 assert.equal(d.classic_app[0].state.intake.age,33);assert.equal(d.appointments[0].note,'Benen');
 assert.equal(d.subscription.consents[0].text_version,'v1');assert.equal(d.subscription.mails[0].subject,'Welkom');
 assert.ok(d.notification_settings.settings);
 for(const bad of ['cus_SECRET123','cs_SECRET','secret-endpoint','p256dh','csrf','Notitie over B',B,'"blob"'])assert.ok(!text.includes(bad),'leaks '+bad);
 assert.ok(!text.includes('999'),'no water of member B');
});
test('export is rate-limited per member',async()=>{
 const {svc}=await rig();
 for(let i=0;i<3;i++)assert.equal((await exp(svc,A)).ok,true);
 assert.deepEqual(await exp(svc,A),{ok:false,code:'rate_limited'});
 assert.equal((await exp(svc,B)).ok,true);
});
test('delete needs the typed word; a wrong word deletes nothing',async()=>{
 const {svc,stores,calls}=await rig();
 assert.deepEqual(await del(svc,A,'ja'),{ok:false,code:'confirm_needed'});
 assert.deepEqual(await del(svc,A,''),{ok:false,code:'confirm_needed'});
 assert.equal((await stores.member.load(A)).water['2026-12-22'],1500);assert.equal(calls.length,0);
 assert.equal(P.confirmed(' verwijder '),true);assert.equal(P.confirmed('Löschen'),true);assert.equal(P.confirmed('DELETE'),true);
});
test('delete wipes every store, keeps payments anonymous, logs it and signs out',async()=>{
 const {svc,stores,fstore,sqlCalls,wiped,push}=await rig();
 const r=await del(svc,A);
 assert.deepEqual(r,{ok:true,paid:'none',complete:true,missing:[],loggedOut:true});
 const m=await stores.member.load(A);assert.deepEqual(Object.keys(m.water),[]);assert.equal(m.intake,undefined);assert.equal(m.ai.chat.length,0);assert.equal(m.push,undefined);
 assert.equal((await stores.achieve.load(A)).started,false);
 const g=await stores.growth.load(A);assert.deepEqual(g.days,[]);assert.equal(g.invited_by,null);
 const c=await stores.coach.load(OWNER);assert.equal(c.relations[A],undefined);assert.ok(c.relations[B],'other member stays');
 const b=await stores.billing.load(A);assert.equal(b.customer,'cus_SECRET123');assert.equal(b.consents.length,1);assert.equal(b.mails.length,0);
 assert.equal((await fstore.call({op:'set_list',member:A})).sets.length,0);assert.equal((await fstore.call({op:'consent_get',member:A})).consent,null);
 assert.deepEqual(sqlCalls.map(x=>x.op),['wipe']);assert.equal(sqlCalls[0].actor,A);
 assert.equal(push.devices(A),0);assert.deepEqual(wiped,[A]);
 assert.equal((await stores.member.load(B)).water['2026-12-22'],999,'B untouched');
 const log=await svc.handle(OWNER,{operation:'owner_privacy_log',input:{}});
 assert.equal(log.rows.length,1);assert.equal(log.rows[0].actor,A);assert.equal(log.rows[0].by,'lid');assert.deepEqual(log.rows[0].missing,[]);
});
test('a running subscription is stopped first: withdrawal inside the period, else cancel',async()=>{
 let x=await rig({paid:'fresh'});assert.equal((await del(x.svc,A)).paid,'withdrawn');
 assert.deepEqual(x.calls.map(c=>c[1]),['billing_read','billing_withdraw']);
 x=await rig({paid:'old'});assert.equal((await del(x.svc,A)).paid,'cancelled');
 assert.deepEqual(x.calls.map(c=>c[1]),['billing_read','billing_cancel']);
});
test('when Stripe fails nothing is deleted',async()=>{
 const {svc,stores,sqlCalls}=await rig({paid:'old',stripeFails:true});
 assert.deepEqual(await del(svc,A),{ok:false,code:'stripe_failed'});
 assert.equal((await stores.member.load(A)).water['2026-12-22'],1500);assert.equal(sqlCalls.length,0);
});
test('a failed database step is reported and logged as still to do',async()=>{
 const {svc}=await rig({sqlOk:false});
 const r=await del(svc,A);assert.equal(r.ok,true);assert.equal(r.complete,false);assert.deepEqual(r.missing,['database','login']);
 const log=await svc.handle(OWNER,{operation:'owner_privacy_log',input:{}});assert.deepEqual(log.rows[0].missing,['database','login']);
});
test('the owner account is never exported or deleted this way',async()=>{
 const {svc}=await rig();
 assert.deepEqual(await del(svc,OWNER),{ok:false,code:'owner_protected'});
 assert.deepEqual(await svc.handle(OWNER,{operation:'owner_privacy_delete',input:{member:OWNER,confirm:'VERWIJDER',request:true}}),{ok:false,code:'owner_protected'});
 await assert.rejects(svc.wipe(OWNER,'automatisch'),/owner_protected/);
});
test('owner tools: owner only, export of a member, delete with extra confirmation',async()=>{
 const {svc,stores}=await rig();
 assert.deepEqual(await svc.handle(A,{operation:'owner_privacy_export',input:{member:B}}),{ok:false,code:'owner_only'});
 assert.deepEqual(await svc.handle(A,{operation:'owner_privacy_log',input:{}}),{ok:false,code:'owner_only'});
 const e=await svc.handle(OWNER,{operation:'owner_privacy_export',input:{member:A,request:true}});assert.equal(e.ok,true);assert.equal(e.data.account.id,A);
 assert.deepEqual(await svc.handle(OWNER,{operation:'owner_privacy_delete',input:{member:A,confirm:'VERWIJDER'}}),{ok:false,code:'confirm_needed'});
 assert.deepEqual(await svc.handle(OWNER,{operation:'owner_privacy_delete',input:{member:A,confirm:'nee',request:true}}),{ok:false,code:'confirm_needed'});
 assert.deepEqual(await svc.handle(OWNER,{operation:'owner_privacy_delete',input:{member:'x',confirm:'VERWIJDER',request:true}}),{ok:false,code:'request_invalid'});
 const r=await svc.handle(OWNER,{operation:'owner_privacy_delete',input:{member:A,confirm:'VERWIJDER',request:true}});
 assert.equal(r.ok,true);assert.equal(r.loggedOut,undefined);
 assert.deepEqual(Object.keys((await stores.member.load(A)).water),[]);
 assert.equal((await svc.handle(OWNER,{operation:'owner_privacy_log',input:{}})).rows[0].by,'eigenaar');
});
test('seen() keeps the last app day, once per day',async()=>{
 const {svc,stores,clock}=await rig();
 await svc.seen(A);const r1=(await stores.member.load(A)).revision;assert.equal((await stores.member.load(A)).privacy.seen,'2026-12-23');
 await svc.seen(A);assert.equal((await stores.member.load(A)).revision,r1);
 await svc.seen(OWNER);assert.equal((await stores.member.load(OWNER)).privacy,undefined);
 clock.t=at('2026-12-24');await svc.seen(A);assert.equal((await stores.member.load(A)).privacy.seen,'2026-12-24');
});
test('daily clean-up: clock starts, notice 14 days ahead, then the account goes; active accounts and the owner stay',async()=>{
 const {svc,stores,clock,notices,wiped}=await rig();
 let r=await svc.tick();assert.equal(r.started,2,'A and B get a start day; never the owner');
 assert.deepEqual(await svc.tick(),{skipped:true},'once a day');
 clock.t=at('2027-03-09');r=await svc.tick(); // 76 days later
 assert.deepEqual(r.warned,[A]);assert.equal(notices[0][0],A);assert.match(notices[0][1].title,/14 dagen/);assert.equal(notices[0][1].category,'abonnement');
 clock.t=at('2027-03-22');r=await svc.tick();assert.deepEqual(r.wiped,[],'13 days after the notice: not yet');
 clock.t=at('2027-03-23');r=await svc.tick();assert.deepEqual(r.wiped,[A]);assert.deepEqual(wiped,[A]);
 assert.equal((await stores.member.load(B)).water['2026-12-22'],999,'B has access: stays');
 const log=(await svc.handle(OWNER,{operation:'owner_privacy_log',input:{}})).rows;assert.equal(log[0].by,'automatisch');
});
test('opening the app after the notice cancels the clean-up',async()=>{
 const {svc,stores,clock}=await rig();
 await svc.tick();clock.t=at('2027-03-09');await svc.tick();
 assert.equal((await stores.member.load(A)).privacy.warned,'2027-03-09');
 clock.t=at('2027-03-10');await svc.seen(A);
 assert.deepEqual((await stores.member.load(A)).privacy,{seen:'2027-03-10',warned:null});
 clock.t=at('2027-03-24');assert.deepEqual((await svc.tick()).wiped,[]);
});
test('scrub drops secrets at any depth',()=>{
 assert.deepEqual(P.scrub({a:1,keys:{x:1},list:[{endpoint:'e',ok:2}],deep:{csrf:'c',token:'t',stripe_id:'s',fine:'y'}}),{a:1,list:[{ok:2}],deep:{fine:'y'}});
});
test('when billing cannot be read nothing is deleted (a subscription could keep charging)',async()=>{
 for(const read of [()=>({ok:false,code:'store_unavailable'}),()=>{throw Error('down');},()=>null]){
  const {svc,stores,sqlCalls,calls,wiped}=await rig({read});
  assert.deepEqual(await del(svc,A),{ok:false,code:'stripe_failed'});
  assert.equal((await stores.member.load(A)).water['2026-12-22'],1500);assert.equal(sqlCalls.length,0);assert.deepEqual(wiped,[]);
  assert.deepEqual(calls.map(c=>c[1]),['billing_read']);
  assert.equal((await svc.handle(OWNER,{operation:'owner_privacy_log',input:{}})).rows.length,0,'nothing logged as deleted');
 }
});
test('a payment still open (iDEAL being confirmed, or a payment page) stops the delete: nothing is wiped',async()=>{
 for(const extra of [{pendingPayment:true},{openCheckout:true}]){
  const {svc,stores,sqlCalls,calls,fstore}=await rig({read:()=>({ok:true,subscription:null,canWithdraw:false,...extra})});
  assert.deepEqual(await del(svc,A),{ok:false,code:'payment_open'});
  assert.equal((await stores.member.load(A)).water['2026-12-22'],1500);assert.equal(sqlCalls.length,0);
  assert.equal((await fstore.call({op:'set_list',member:A})).sets.length,1);assert.deepEqual(calls.map(c=>c[1]),['billing_read']);
  const o=await svc.handle(OWNER,{operation:'owner_privacy_delete',input:{member:A,confirm:'VERWIJDER',request:true}});assert.deepEqual(o,{ok:false,code:'payment_open'});
 }
 // A running subscription next to an open payment: still stop before anything is cancelled or wiped.
 const {svc,calls}=await rig({read:()=>({ok:true,subscription:{plan:'ai',cancelAtPeriodEnd:false},canWithdraw:false,pendingPayment:true})});
 assert.deepEqual(await del(svc,A),{ok:false,code:'payment_open'});assert.deepEqual(calls.map(c=>c[1]),['billing_read']);
});
test('the daily clean-up skips an account whose billing cannot be read',async()=>{
 const {svc,clock,wiped}=await rig({read:()=>({ok:false,code:'store_unavailable'})});
 await svc.tick();clock.t=at('2027-03-09');await svc.tick();clock.t=at('2027-03-23');
 assert.deepEqual((await svc.tick()).wiped,[]);assert.deepEqual(wiped,[]);
});
test('a failed login step: the member is not told he is signed out',async()=>{
 const {svc}=await rig({sqlOk:false});
 const r=await del(svc,A);assert.equal(r.ok,true);assert.equal(r.complete,false);assert.equal(r.loggedOut,false);
 const x=await rig({sqlAnswer:()=>({ok:true,login:false})});
 const r2=await del(x.svc,A);assert.deepEqual(r2.missing,['login']);assert.equal(r2.loggedOut,false);
});

// R8 klein (2026-12-23): push on several phones; deleting the account removes every phone, also from the durable copy.
test('account delete removes the push subscriptions of ALL the member\'s phones (also the saved copy), never another member\'s',async()=>{
 const saved=new Map();
 const keep={load:async()=>[],save:async(actor,list)=>{saved.set(actor,list);}};
 const push=Push.create({keep});await push.ready;
 const phone=n=>({endpoint:'https://fcm.googleapis.com/fcm/send/a1-phone-'+n,keys:{p256dh:'B'+'A'.repeat(86),auth:'A'.repeat(22)}});
 for(const n of [1,2,3])push.subscribe(A,phone(n));push.subscribe(B,{...phone(9),endpoint:'https://fcm.googleapis.com/fcm/send/b2'});await push.settled();
 const {svc}=await rig({extra:{push}});
 assert.equal(push.devices(A),3);
 const r=await del(svc,A);assert.equal(r.ok,true);
 assert.equal(push.devices(A),0);assert.deepEqual(saved.get(A),[]);assert.equal(push.devices(B),1);
});

// R8 klein (2026-12-23): the clean-up warning also by e-mail (billing_v1 outbox + Brevo mailer), once per cycle.
const C=require('../billing_v1/copy.cjs'),Mailer=require('../billing_v1/mailer.cjs');
async function mailRig({lang='en',send=true}={}){
 const sent=[],kicks=[];let mailer=null;
 const x=await rig({extra:{langFor:async()=>lang,mailer:{kick:a=>{kicks.push(a);return mailer?mailer.kick(a):Promise.resolve();}}}});
 mailer=Mailer.createDelivery({store:x.stores.billing,now:()=>x.clock.t,emailFor:async a=>a===A?'anna@example.invalid':null,log:()=>{},
  send:send?async m=>{sent.push(m);return {ok:true};}:null});
 return {...x,sent,kicks,mailer};
}
const cleanupMails=async(stores,actor)=>(await stores.billing.load(actor)).mails.filter(m=>m.kind==='privacy_cleanup');
test('clean-up warning by e-mail: one mail with the deletion date, "log in" and the link, in the member\'s language',async()=>{
 const s=await mailRig({lang:'en'});
 await s.svc.tick();s.clock.t=at('2027-03-09');const r=await s.svc.tick();assert.deepEqual(r.warned,[A]);
 await s.mailer.idle();
 const box=await cleanupMails(s.stores,A);assert.equal(box.length,1);
 assert.equal(box[0].lang,'en');assert.equal(box[0].to,'member');assert.equal(box[0].id,'m-privacy-2026-12-23');
 assert.equal(s.sent.length,1);const m=s.sent[0];assert.equal(m.to,'anna@example.invalid');assert.equal(m.tag,'privacy_cleanup');
 assert.ok(m.text.includes(C.date(Date.parse('2027-03-23T12:00:00Z'),'en')),'the deletion date');
 assert.match(m.text,/Log in to keep your account/);assert.match(m.text,/https:\/\/appfmz\.nl/);
 assert.deepEqual(await cleanupMails(s.stores,B),[],'B has access: no mail');
 assert.deepEqual(await cleanupMails(s.stores,OWNER),[],'never the owner');
 // Next days in the same cycle: no second mail.
 for(const d of ['2027-03-10','2027-03-15','2027-03-22']){s.clock.t=at(d);await s.svc.tick();}
 await s.mailer.idle();assert.equal((await cleanupMails(s.stores,A)).length,1);assert.equal(s.sent.length,1);
});
test('clean-up mail texts: Dutch has "log in om je account te bewaren", German its own line',()=>{
 const at=Date.parse('2027-03-23T12:00:00Z');
 const nl=C.mail('privacy_cleanup',{at},'nl'),de=C.mail('privacy_cleanup',{at},'de');
 assert.match(nl.body,/[Ll]og in om je account te bewaren/);assert.match(nl.body,/https:\/\/appfmz\.nl/);assert.ok(nl.body.includes(C.date(at,'nl')));
 assert.match(de.body,/https:\/\/appfmz\.nl/);assert.ok(de.body.includes(C.date(at,'de')));assert.notEqual(de.subject,nl.subject);
});
test('clean-up mail: the language saved on the last app day is used when the app language is not known any more',async()=>{
 let lang='de';const x=await rig({extra:{langFor:async()=>lang,mailer:{kick:async()=>{}}}});
 await x.svc.seen(A);assert.equal((await x.stores.member.load(A)).privacy.lang,'de');
 lang=null;await x.svc.tick();x.clock.t=at('2027-03-09');await x.svc.tick();
 assert.equal((await cleanupMails(x.stores,A))[0].lang,'de');
});
test('clean-up mail stays off when the mailer is off (only in the outbox), and opening the app starts a new cycle',async()=>{
 const s=await mailRig({send:false});
 await s.svc.tick();s.clock.t=at('2027-03-09');await s.svc.tick();await s.mailer.idle();
 assert.equal(s.sent.length,0);assert.equal((await cleanupMails(s.stores,A)).length,1);
 // Opening the app: new cycle; a later warning is a new (second) mail.
 s.clock.t=at('2027-03-10');await s.svc.seen(A);s.clock.t=at('2027-05-25');await s.svc.tick();
 assert.deepEqual((await cleanupMails(s.stores,A)).map(m=>m.id),['m-privacy-2026-12-23','m-privacy-2027-03-10']);
});
test('clean-up mail: never for an account that is already wiped',async()=>{
 const s=await mailRig();
 await s.svc.tick();s.clock.t=at('2027-03-09');await s.svc.tick();s.clock.t=at('2027-03-23');assert.deepEqual((await s.svc.tick()).wiped,[A]);
 await s.mailer.idle();const before=s.kicks.length;
 assert.deepEqual(await cleanupMails(s.stores,A),[],'the outbox of a wiped account is empty');
 // The account id may still be listed (memory mode): the clock starts again, but no new warning mail ever goes out.
 s.clock.t=at('2027-03-24');await s.svc.tick();s.clock.t=at('2027-06-10');await s.svc.tick();await s.mailer.idle();
 assert.deepEqual(await cleanupMails(s.stores,A),[]);assert.equal(s.kicks.length,before);assert.equal(s.sent.length,1,'only the first, before the wipe');
});
test('clean-up mail: owner log unreadable on the warning day -> no warning yet, the next day the mail still goes out',async()=>{
 const s=await mailRig();
 await s.svc.tick();
 const orig=s.stores.member,load=orig.load.bind(orig);let broken=true;
 s.stores.member=Object.create(orig,{load:{value:async a=>{if(broken&&a===OWNER)throw Error('db hiccup');return load(a);}}});
 s.clock.t=at('2027-03-09');assert.deepEqual((await s.svc.tick()).warned,[],'not marked warned while the log cannot be read');
 broken=false;s.clock.t=at('2027-03-10');assert.deepEqual((await s.svc.tick()).warned,[A]);
 await s.mailer.idle();assert.equal((await cleanupMails(s.stores,A)).length,1);assert.equal(s.sent.length,1);
});

// R11 security (2026-12-24, scan F2+F3): the owner's export never holds the member's fotocheck photos (they are promised
// "Alleen jij ziet ze. Youri en andere mensen niet"): only counts and dates. The photos themselves only in the member's
// own export. And, like delete, the owner export needs the tick that the member asked for it (request:true); 10 an hour.
test('owner export: only with request:true (the member asked for it himself)',async()=>{
 const {svc}=await rig();
 assert.deepEqual(await svc.handle(OWNER,{operation:'owner_privacy_export',input:{member:A}}),{ok:false,code:'confirm_needed'});
 assert.deepEqual(await svc.handle(OWNER,{operation:'owner_privacy_export',input:{member:A,request:'true'}}),{ok:false,code:'confirm_needed'});
 assert.deepEqual(await svc.handle(OWNER,{operation:'owner_privacy_export',input:{member:A,request:1}}),{ok:false,code:'confirm_needed'});
 assert.equal((await svc.handle(OWNER,{operation:'owner_privacy_export',input:{member:A,request:true}})).ok,true);
});
test('owner export: no fotocheck photos, never decrypted; only counts and dates',async()=>{
 const {stores,fstore}=await rig();
 const ops=[],opened=[];
 const svc=P.create({ownerActor:OWNER,now:()=>at('2026-12-23'),stores,billing:{handle:async()=>({ok:true})},
  fotocheck:r=>{ops.push(r.op);return fstore.call(r);},unseal:(m,b)=>{opened.push(m);return FC.open(KEYF,m,Buffer.from(b,'base64')).toString('base64');}});
 const e=await svc.handle(OWNER,{operation:'owner_privacy_export',input:{member:A,request:true}});
 assert.equal(e.ok,true);
 assert.deepEqual(opened,[],'the owner path never decrypts a photo');
 assert.ok(!ops.includes('photo_get'),'the owner path never even reads a photo');
 const fc=e.data.photo_check,text=JSON.stringify(e.data);
 assert.equal(fc.sets,1);assert.equal(fc.photos,3);assert.deepEqual(fc.dates,[at('2026-12-05')]);assert.equal(fc.consent.version,'f1');
 assert.match(fc.note,/alleen het lid zelf/);
 assert.ok(!text.includes('data_base64'),'no photo data');
 const sealed=(await fstore.call({op:'photo_get',member:A,set:'fs-000001',pose:'front'})).blob;
 assert.ok(!text.includes(sealed.slice(0,40)),'no sealed blob either');
 // The member's own export still has the photos.
 const own=await svc.handle(A,{operation:'privacy_export',input:{}});
 assert.equal(own.data.photo_check.sets[0].photos.length,3);assert.ok(own.data.photo_check.sets[0].photos[0].data_base64.length>20);
 assert.deepEqual(opened,[A,A,A]);
});
test('owner export: at most 10 an hour',async()=>{
 const {svc,clock}=await rig();
 const go=()=>svc.handle(OWNER,{operation:'owner_privacy_export',input:{member:A,request:true}});
 for(let i=0;i<10;i++)assert.equal((await go()).ok,true,'export '+(i+1));
 assert.deepEqual(await go(),{ok:false,code:'rate_limited'});
 clock.t+=3600001;assert.equal((await go()).ok,true);
});

// Winkelbetalingen (2026-12-24): een abonnement via Apple/Google kunnen wij niet stoppen; Stripe niet aanroepen en eerlijk melden.
test('account verwijderen met een winkelabonnement: geen Stripe-opzegging, resultaat paid=store',async()=>{
 const x=await rig({read:()=>({ok:true,subscription:{store:'apple',product:'fmz_pro_maand',plan:'pro',interval:'month',status:'active'},canWithdraw:false})});
 const r=await del(x.svc,A);
 assert.equal(r.ok,true);assert.equal(r.paid,'store');
 assert.deepEqual(x.calls.map(c=>c[1]),['billing_read']);
});
