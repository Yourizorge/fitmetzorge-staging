'use strict';
// contact_v1: the website's contact and sign-up forms through our own app server (no FormSubmit).
// Every test injects send: never a real mail, never Brevo.
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('./service.cjs');
const SITE='https://www.fitmetzorge.com';

const intake=(extra={})=>({type:'intake',naam:'Jan Jansen',email:'jan.jansen@example.nl',telefoon:'06 12345678',doel:'Sterker worden',
 opmerkingen:'Liefst op dinsdag.\nKnie is soms gevoelig.',website:'',...extra});
const aanmelding=(extra={})=>({type:'aanmelding',naam:'Eva de Vries',email:'eva@example.nl',telefoon:'+31 6 1234 5678',doel:'Fitter worden',
 voorkeur:'Maandagavond',pakket:'Personal training 1x per week',duur:'Iedere vier weken',website:'',...extra});

function rig({send='ok',now=()=>Date.UTC(2026,11,23,12),limits}={}){
 const sent=[],logs=[];
 const sender=send==='off'?null:async mail=>{if(send==='fail')throw Error('brevo_500');sent.push(mail);return {ok:true};};
 const svc=C.create({send:sender,now,log:l=>logs.push(l),...(limits?{limits}:{})});
 const post=(body,{origin=SITE,ip='1.2.3.4',type='application/json'}={})=>
  svc.respond({method:'POST',origin,contentType:type,raw:typeof body==='string'?body:JSON.stringify(body),ip});
 return {svc,sent,logs,post};
}

test('preflight: only the website origins get CORS headers',async()=>{
 const {svc}=rig();
 for(const origin of ['https://www.fitmetzorge.com','https://fitmetzorge.com']){
  const r=await svc.respond({method:'OPTIONS',origin,ip:'1.1.1.1'});
  assert.equal(r.status,204);assert.equal(r.headers['Access-Control-Allow-Origin'],origin);
  assert.equal(r.headers['Access-Control-Allow-Methods'],'POST');assert.equal(r.headers['Access-Control-Allow-Headers'],'Content-Type');
  assert.equal(r.headers.Vary,'Origin');
 }
 for(const origin of ['https://evil.example','http://www.fitmetzorge.com','https://www.fitmetzorge.com.evil.nl',undefined,'null']){
  const r=await svc.respond({method:'OPTIONS',origin,ip:'1.1.1.1'});
  assert.equal(r.status,403,String(origin));assert.equal(r.headers['Access-Control-Allow-Origin'],undefined);
 }
});

test('intake: one mail to info@ with reply-to the sender, and CORS on the answer',async()=>{
 const {sent,logs,post}=rig();
 const r=await post(intake());
 assert.equal(r.status,200);assert.deepEqual(r.json,{ok:true});assert.equal(r.headers['Access-Control-Allow-Origin'],SITE);
 assert.equal(sent.length,1);const m=sent[0];
 assert.equal(m.to,'info@fitmetzorge.com');assert.deepEqual(m.replyTo,{email:'jan.jansen@example.nl',name:'Jan Jansen'});
 assert.match(m.subject,/intake/i);
 for(const s of ['Jan Jansen','jan.jansen@example.nl','06 12345678','Sterker worden','Knie is soms gevoelig.'])assert.ok(m.text.includes(s),s);
 assert.ok(m.html.includes('Liefst op dinsdag.'));
 // The log never holds the message or the full address.
 const all=logs.join('\n');assert.ok(!all.includes('jan.jansen@example.nl'));assert.ok(!all.includes('Knie'));assert.ok(!all.includes('Jan Jansen'));
 assert.match(all,/websitecontact: verstuurd \(intake, ja\*\*\*@ex\*\*\*\)/);
});

test('aanmelding: package and period in the mail; HTML is escaped',async()=>{
 const {sent,post}=rig();
 const r=await post(aanmelding({doel:'<b>sterk</b> & fit'}));
 assert.equal(r.status,200);const m=sent[0];
 assert.match(m.subject,/aanmelding/i);
 for(const s of ['Personal training 1x per week','Iedere vier weken','Maandagavond','+31 6 1234 5678'])assert.ok(m.text.includes(s),s);
 assert.ok(m.html.includes('&lt;b&gt;sterk&lt;/b&gt; &amp; fit'));assert.ok(!m.html.includes('<b>sterk'));
});

test('origin and content type are checked on the POST too',async()=>{
 const {sent,post}=rig();
 assert.equal((await post(intake(),{origin:'https://evil.example'})).status,403);
 assert.equal((await post(intake(),{origin:''})).status,403);
 assert.equal((await post(intake(),{type:'text/plain'})).status,415);
 assert.equal((await post(new URLSearchParams(intake()).toString(),{type:'application/x-www-form-urlencoded'})).status,415);
 assert.equal((await post(intake(),{type:'application/json; charset=utf-8'})).status,200);
 assert.equal(sent.length,1);
});

test('other methods are refused',async()=>{
 const {svc}=rig();
 assert.equal((await svc.respond({method:'GET',origin:SITE,ip:'1.1.1.1'})).status,405);
});

test('strict validation: required fields, lengths, unknown fields, bad JSON',async()=>{
 const {sent,post}=rig({limits:{perIp:1000,windowMs:600000,total:1000,totalMs:3600000}});
 const bad=async(body,code='invalid')=>{const r=await post(body);assert.equal(r.status,400,JSON.stringify(body).slice(0,80));assert.equal(r.json.code,code);};
 await bad('{niet json','invalid');
 await bad('[]');await bad('null');
 await bad(intake({type:'iets'}));
 await bad(intake({naam:''}));await bad(intake({naam:'x'.repeat(101)}));await bad(intake({naam:'Jan\nBcc: x@y.nl'}));
 await bad(intake({email:'geen-adres'}));await bad(intake({email:'a@b.nl\nx'}));await bad(intake({email:'a'.repeat(250)+'@b.nl'}));
 await bad(intake({telefoon:'bel mij'}));await bad(intake({telefoon:'1'.repeat(31)}));
 await bad(intake({doel:''}));await bad(intake({doel:'x'.repeat(1001)}));
 await bad(intake({opmerkingen:'x'.repeat(2001)}));
 await bad(intake({extra:'veld'}));
 await bad(intake({naam:42}));
 await bad(intake({pakket:'PT'})); // package only on the sign-up form
 await bad(aanmelding({pakket:''}));await bad(aanmelding({duur:''}));await bad(aanmelding({opmerkingen:'x'}));
 assert.equal(sent.length,0);
 // phone is optional
 assert.equal((await post(intake({telefoon:''}))).status,200);
 const {telefoon,opmerkingen,website,...min}=intake();
 assert.equal((await post(min)).status,200);
 assert.equal(sent.length,2);
});

test('body limit: more than 8 KB is refused before parsing',async()=>{
 const {sent,post}=rig();
 const r=await post(JSON.stringify(intake())+' '.repeat(C.BODY_LIMIT));
 assert.equal(r.status,413);assert.equal(sent.length,0);
});

test('honeypot filled: looks fine to the bot, but no mail',async()=>{
 const {sent,logs,post}=rig();
 const r=await post(intake({website:'http://spam.example'}));
 assert.equal(r.status,200);assert.deepEqual(r.json,{ok:true});assert.equal(sent.length,0);
 assert.match(logs.join('\n'),/websitecontact: honeypot/);
});

test('rate limit per address and in total',async()=>{
 let t=Date.UTC(2026,11,23,12);
 const {sent,post}=rig({now:()=>t,limits:{perIp:3,windowMs:600000,total:5,totalMs:3600000}});
 for(let i=0;i<3;i++)assert.equal((await post(intake(),{ip:'9.9.9.9'})).status,200);
 const r=await post(intake(),{ip:'9.9.9.9'});assert.equal(r.status,429);assert.equal(r.json.code,'rate_limited');
 assert.equal(r.headers['Access-Control-Allow-Origin'],SITE); // the site can read the answer and show the mail address
 assert.equal((await post(intake(),{ip:'8.8.8.8'})).status,200);
 assert.equal((await post(intake(),{ip:'7.7.7.7'})).status,200);
 assert.equal((await post(intake(),{ip:'6.6.6.6'})).status,429); // total cap (protects the Brevo quota)
 t+=3600001;
 assert.equal((await post(intake(),{ip:'9.9.9.9'})).status,200);
 assert.equal(sent.length,6);
 // invalid requests also count (no free guessing)
 const x=rig({limits:{perIp:2,windowMs:600000,total:100,totalMs:3600000}});
 await x.post('{');await x.post('{');
 assert.equal((await x.post(intake())).status,429);
});

test('mail off: a clear code so the site can show the mail address',async()=>{
 const {post}=rig({send:'off'});
 const r=await post(intake());
 assert.equal(r.status,503);assert.equal(r.json.code,'mail_off');assert.equal(r.headers['Access-Control-Allow-Origin'],SITE);
});

test('Brevo fails: 502, logged without personal data',async()=>{
 const {logs,post}=rig({send:'fail'});
 const r=await post(intake());
 assert.equal(r.status,502);assert.equal(r.json.code,'mail_failed');
 const all=logs.join('\n');assert.match(all,/websitecontact: versturen mislukt \(intake, ja\*\*\*@ex\*\*\*\): brevo_500/);
 assert.ok(!all.includes('jan.jansen@example.nl'));
});

test('readSmall: reads up to the limit, null past it',async()=>{
 const {PassThrough}=require('node:stream');
 const a=new PassThrough();const pa=C.readSmall(a,10);a.end('kort');assert.equal(await pa,'kort');
 const b=new PassThrough();const pb=C.readSmall(b,10);b.write('0123456789');b.end('x');assert.equal(await pb,null);
});

test('senderFromEnv (mailer.rawSenderFromEnv): needs key and sender, not the company footer',async()=>{
 const M=require('../billing_v1/mailer.cjs');
 assert.equal(M.rawSenderFromEnv({}),null);
 assert.equal(M.rawSenderFromEnv({FMZ_BREVO_API_KEY:'xkeysib-test'}),null);
 const calls=[];
 const send=M.rawSenderFromEnv({FMZ_BREVO_API_KEY:'xkeysib-test',FMZ_MAIL_FROM:'noreply@fitmetzorge.com'},async(url,init)=>{calls.push({url,init});return {status:201};});
 await send({to:'info@fitmetzorge.com',subject:'S',text:'T',html:'<p>T</p>',replyTo:{email:'jan@example.nl',name:'Jan'},tag:'website'});
 assert.equal(calls.length,1);assert.equal(calls[0].url,M.BREVO_URL);
 const body=JSON.parse(calls[0].init.body);
 assert.deepEqual(body.to,[{email:'info@fitmetzorge.com'}]);assert.deepEqual(body.replyTo,{email:'jan@example.nl',name:'Jan'});
 assert.deepEqual(body.sender,{email:'noreply@fitmetzorge.com',name:'FitMetZorge'});assert.deepEqual(body.tags,['website']);
 assert.equal(calls[0].init.headers['api-key'],'xkeysib-test');
 const bad=M.rawSenderFromEnv({FMZ_BREVO_API_KEY:'k',FMZ_MAIL_FROM:'noreply@fitmetzorge.com'},async()=>({status:400,text:async()=>'jan@example.nl'}));
 await assert.rejects(bad({to:'info@fitmetzorge.com',subject:'S',text:'T',html:'T'}),e=>e.message==='brevo_400');
});

test('phone numbers written with a slash are accepted (010/1234567)',async()=>{
 const {sent,post}=rig();
 assert.equal((await post(intake({telefoon:'010/1234567'}))).status,200);assert.equal(sent.length,1);
});
