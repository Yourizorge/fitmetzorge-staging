'use strict';
// instroom_v1/teller.js: the small counter on the website and in the app. Sends only {stap, bron}.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const C=require('./teller.js');
const IG='Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 312.0.0.32.112';
const FB='Mozilla/5.0 (Linux; Android 13; Pixel 7; wv) AppleWebKit/537.36 Chrome/119 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/442.0.0.0.74;]';
const MSGR='Mozilla/5.0 (iPhone) [FBAN/MessengerForiOS;FBAV/437.0]';
const SAFARI='Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Version/17.4 Mobile/15E148 Safari/604.1';

test('source: ?bron= or utm_source first, then the in-app browser, then where the visitor came from',()=>{
 assert.equal(C.bron({search:'?bron=instagram',ua:SAFARI}),'instagram');
 assert.equal(C.bron({search:'?utm_source=ig&x=1',ua:SAFARI}),'instagram');
 assert.equal(C.bron({search:'?utm_source=Facebook',ua:IG}),'facebook');
 assert.equal(C.bron({search:'?bron=fb'}),'facebook');
 assert.equal(C.bron({search:'?bron=nieuwsbrief',ua:IG}),'overig');
 assert.equal(C.bron({search:'',ua:IG}),'instagram');
 assert.equal(C.bron({search:'',ua:FB}),'facebook');
 assert.equal(C.bron({search:'',ua:MSGR}),'facebook');
 assert.equal(C.bron({search:'',ua:SAFARI,referrer:'https://l.instagram.com/'}),'instagram');
 assert.equal(C.bron({search:'',ua:SAFARI,referrer:'https://m.facebook.com/'}),'facebook');
 assert.equal(C.bron({search:'',ua:SAFARI,referrer:'https://www.google.com/'}),'overig');
 assert.equal(C.bron({}),'overig');
 assert.equal(C.knopBron('instagram'),'instagram');assert.equal(C.knopBron('messenger'),'facebook');assert.equal(C.knopBron('facebook'),'facebook');assert.equal(C.knopBron('tiktok'),'overig');
});

test('what is counted where',()=>{
 // Website: a visit that starts here (not a click between our own pages).
 assert.deepEqual(C.plan({plek:'website',href:'https://www.fitmetzorge.com/',referrer:''}),['bezoek']);
 assert.deepEqual(C.plan({plek:'website',href:'https://www.fitmetzorge.com/app.html',referrer:'https://www.fitmetzorge.com/'}),[]);
 assert.deepEqual(C.plan({plek:'website',href:'https://fitmetzorge.com/',referrer:'https://www.fitmetzorge.com/x'}),[]);
 assert.deepEqual(C.plan({plek:'website',href:'https://www.fitmetzorge.com/',referrer:'https://l.instagram.com/'}),['bezoek']);
 // App in the browser: a visit, unless the visitor came from our website (already counted there) or from the Open button.
 assert.deepEqual(C.plan({plek:'app',href:'https://appfmz.nl/',referrer:''}),['bezoek']);
 assert.deepEqual(C.plan({plek:'app',href:'https://appfmz.nl/',referrer:'https://www.fitmetzorge.com/app.html'}),[]);
 assert.deepEqual(C.plan({plek:'app',href:'https://appfmz.nl/?ob=1',referrer:''}),[]);
 assert.deepEqual(C.plan({plek:'app',href:'https://appfmz.nl/#lid',referrer:'https://appfmz.nl/'}),[]);
 // App from the home screen: once per device, never a visit.
 assert.deepEqual(C.plan({plek:'app',href:'https://appfmz.nl/',standalone:true,counted:false}),['beginscherm']);
 assert.deepEqual(C.plan({plek:'app',href:'https://appfmz.nl/',standalone:true,counted:true}),[]);
});

function fakeEnv({ua=SAFARI,href='https://appfmz.nl/',referrer='',standalone=false,store={},appHidden=true,lang='nl',nav='navigate'}={}){
 const sent=[],listeners={},timers=[];
 const appEl={hidden:appHidden};
 const doc={referrer,documentElement:{getAttribute:()=>lang},getElementById:id=>id==='app'?appEl:null,
  addEventListener:(t,f)=>{(listeners[t]||=[]).push(f);},dispatch:(t,detail)=>(listeners[t]||[]).forEach(f=>f({detail}))};
 const win={navigator:{userAgent:ua,standalone:false},location:{href,search:new URL(href).search},
  matchMedia:q=>({matches:standalone&&q==='(display-mode: standalone)'}),
  performance:{getEntriesByType:t=>t==='navigation'?[{type:nav}]:[]},
  localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);}},
  setTimeout:(f,ms)=>{timers.push({f,ms});},
  fetch:async(url,opt)=>{sent.push({url,opt,body:JSON.parse(opt.body)});return {ok:true};}};
 return {doc,win,sent,timers,store,appEl,run:()=>timers.splice(0).forEach(t=>t.f())};
}

test('website: one visit with its source, and the Open button counts a tap; cross-origin without cookies',async()=>{
 const e=fakeEnv({ua:IG,href:'https://www.fitmetzorge.com/',referrer:''});
 C.mount({document:e.doc,window:e.win,endpoint:'https://appfmz.nl/api/teller',plek:'website'});
 await Promise.resolve();
 assert.deepEqual(e.sent.map(s=>s.body),[{stap:'bezoek',bron:'instagram'}]);
 const o=e.sent[0].opt;
 assert.equal(e.sent[0].url,'https://appfmz.nl/api/teller');assert.equal(o.method,'POST');assert.equal(o.credentials,'omit');assert.equal(o.keepalive,true);
 assert.equal(o.headers['Content-Type'],'text/plain');
 e.doc.dispatch('fmz-openbrowser',{app:'instagram'});await Promise.resolve();
 assert.deepEqual(e.sent.at(-1).body,{stap:'knop',bron:'instagram'});
 assert.deepEqual(e.store,{}); // nothing stored on the website
});

test('app in the browser: a visit only when the sign-in screen shows (not for a signed-in member)',async()=>{
 const a=fakeEnv({appHidden:true});C.mount({document:a.doc,window:a.win,plek:'app'});
 assert.equal(a.sent.length,0);a.run();await Promise.resolve();
 assert.deepEqual(a.sent.map(s=>s.body),[{stap:'bezoek',bron:'overig'}]);assert.equal(a.sent[0].url,'/api/teller');
 const b=fakeEnv({appHidden:false});C.mount({document:b.doc,window:b.win,plek:'app'});b.run();await Promise.resolve();
 assert.equal(b.sent.length,0);
});

test('a reload is not a new visit',async()=>{
 assert.deepEqual(C.plan({plek:'website',href:'https://www.fitmetzorge.com/',referrer:'https://l.instagram.com/',reload:true}),[]);
 assert.deepEqual(C.plan({plek:'app',href:'https://appfmz.nl/',referrer:'',reload:true}),[]);
 const w=fakeEnv({ua:IG,href:'https://www.fitmetzorge.com/',nav:'reload'});C.mount({document:w.doc,window:w.win,endpoint:'https://appfmz.nl/api/teller',plek:'website'});
 const a=fakeEnv({nav:'reload'});C.mount({document:a.doc,window:a.win,plek:'app'});a.run();await Promise.resolve();
 assert.equal(w.sent.length+a.sent.length,0);
 const ok=fakeEnv({ua:IG,href:'https://www.fitmetzorge.com/',nav:'navigate'});C.mount({document:ok.doc,window:ok.win,endpoint:'https://appfmz.nl/api/teller',plek:'website'});
 assert.equal(ok.sent.length,1);
});

test('app from the home screen: asked once the member is signed in (with the session), flag only after the answer',async()=>{
 const store={};
 const a=fakeEnv({standalone:true,store,appHidden:true});C.mount({document:a.doc,window:a.win,plek:'app'});
 a.run();await Promise.resolve();assert.equal(a.sent.length,0); // still on the sign-in screen: wait
 assert.deepEqual(store,{});
 a.appEl.hidden=false;a.run();await new Promise(r=>setImmediate(r));
 assert.deepEqual(a.sent.map(s=>s.body),[{stap:'beginscherm'}]);assert.equal(a.sent[0].opt.credentials,'same-origin');
 assert.deepEqual(Object.keys(store),['fmz_teller_beginscherm']);assert.equal(store.fmz_teller_beginscherm,'1');
 const b=fakeEnv({standalone:true,store});C.mount({document:b.doc,window:b.win,plek:'app'});b.run();await Promise.resolve();
 assert.equal(b.sent.length,0);
});

test('a failed answer keeps the home-screen flag off, so the next open asks again',async()=>{
 const store={};const a=fakeEnv({standalone:true,store,appHidden:false});a.win.fetch=async()=>{throw Error('offline');};
 C.mount({document:a.doc,window:a.win,plek:'app'});a.run();await new Promise(r=>setImmediate(r));
 assert.deepEqual(store,{});
});

test('the file sends nothing but the step and source: no cookies, no ids, no user agent',()=>{
 const src=fs.readFileSync(path.join(__dirname,'teller.js'),'utf8');
 assert.doesNotMatch(src,/document\.cookie|sendBeacon|XMLHttpRequest|innerHTML|sessionStorage|crypto|Math\.random/);
 assert.equal((src.match(/localStorage/g)||[]).length>0,true);
 assert.doesNotMatch(src,/userAgent[^;]*JSON\.stringify|JSON\.stringify\([^)]*userAgent/);
});
