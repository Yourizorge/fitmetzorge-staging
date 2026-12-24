'use strict';
// "Open in Safari / Chrome" helper for people who tap the link in Instagram/Facebook (in-app browsers).
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const O=require('./openbrowser.js');

const UA={
 igIos:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 312.0.0.32.112 (iPhone14,5; iOS 17_4; nl_NL; nl; scale=3.00; 1170x2532; 548339486)',
 igAndroid:'Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Mobile Safari/537.36 Instagram 312.1.0.34.111 Android (34/14; 480dpi; 1080x2340; samsung; SM-S911B; dm1q; qcom; nl_NL; 548323757)',
 fbIos:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBDV/iPhone13,2;FBMD/iPhone;FBSN/iOS;FBSV/17.3;FBSS/3;FBID/phone;FBLC/nl_NL;FBOP/5;FBRV/0]',
 fbAndroid:'Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A.230901.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/119.0.6045.163 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/442.0.0.0.74;]',
 msgrIos:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/437.0.0.33.110;FBBV/542000000;FBDV/iPhone14,7;FBMD/iPhone;FBSN/iOS;FBSV/17.1;FBSS/3;FBCR/;FBID/phone;FBLC/nl_NL;FBOP/5]',
 msgrAndroid:'Mozilla/5.0 (Linux; Android 12; SM-A525F Build/SP1A.210812.016; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/118.0.5993.111 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/430.0.0.23.113;]',
 tiktok:'Mozilla/5.0 (Linux; Android 13; SM-G991B Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/116.0.0.0 Mobile Safari/537.36 trill_310205 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/31.2.5 ByteLocale/nl ByteFullLocale/nl Region/NL BytedanceWebview/d8a21c6',
 linkedin:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [LinkedInApp]/9.29.5822',
 safari:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
 chrome:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
 chromeIos:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
 desktop:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'
};

test('detects the in-app browsers of Instagram, Facebook, Messenger, TikTok and LinkedIn with the phone type',()=>{
 assert.deepEqual(O.detect(UA.igIos),{app:'instagram',os:'ios'});
 assert.deepEqual(O.detect(UA.igAndroid),{app:'instagram',os:'android'});
 assert.deepEqual(O.detect(UA.fbIos),{app:'facebook',os:'ios'});
 assert.deepEqual(O.detect(UA.fbAndroid),{app:'facebook',os:'android'});
 assert.deepEqual(O.detect(UA.msgrIos),{app:'messenger',os:'ios'});
 assert.deepEqual(O.detect(UA.msgrAndroid),{app:'messenger',os:'android'});
 assert.deepEqual(O.detect(UA.tiktok),{app:'tiktok',os:'android'});
 assert.deepEqual(O.detect(UA.linkedin),{app:'linkedin',os:'ios'});
 assert.deepEqual(O.detect('Mozilla/5.0 (iPhone) [FBAN/FBIOS;FBAV/1]'),{app:'facebook',os:'ios'});
 assert.deepEqual(O.detect('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Instagram 300.0'),{app:'instagram',os:'ios'});
});

test('normal Safari, Chrome (also Chrome on iPhone) and desktop browsers are left alone',()=>{
 for(const k of ['safari','chrome','chromeIos','desktop'])assert.equal(O.detect(UA[k]),null,k);
 assert.equal(O.detect(''),null);assert.equal(O.detect(undefined),null);
});

test('Chrome intent link keeps host, path, query and hash and falls back to the same page',()=>{
 const u='https://appfmz.nl/?bron=instagram#lid/vandaag';
 assert.equal(O.chromeIntent(u),
  'intent://appfmz.nl/?bron=instagram#lid/vandaag#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url='+encodeURIComponent(u)+';end');
 assert.equal(O.chromeIntent('https://appfmz.nl'),'intent://appfmz.nl/#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url='+encodeURIComponent('https://appfmz.nl/')+';end');
 assert.match(O.chromeIntent('http://127.0.0.1:8080/x'),/^intent:\/\/127\.0\.0\.1:8080\/x#Intent;scheme=http;/);
});

test('Safari link uses the x-safari scheme and keeps the whole address',()=>{
 assert.equal(O.safariUrl('https://appfmz.nl/?a=1#lid/training'),'x-safari-https://appfmz.nl/?a=1#lid/training');
 assert.equal(O.safariUrl('http://localhost:8080/'),'x-safari-http://localhost:8080/');
});

test('only http(s) addresses are turned into links (no javascript: or other schemes)',()=>{
 for(const bad of ['javascript:alert(1)','data:text/html,x','file:///c:/x','not a url'])
  {assert.equal(O.chromeIntent(bad),null,bad);assert.equal(O.safariUrl(bad),null,bad);}
});

test('plan: what the banner shows per phone (the address gets ob=1 so the counter does not count twice)',()=>{
 const ios=O.plan(UA.igIos,'https://appfmz.nl/#lid/vandaag');
 assert.deepEqual(ios,{app:'instagram',os:'ios',browser:'Safari',open:'x-safari-https://appfmz.nl/?ob=1#lid/vandaag',copy:'https://appfmz.nl/?ob=1#lid/vandaag'});
 assert.equal(O.plan(UA.igIos,'https://appfmz.nl/?bron=instagram&ob=1').copy,'https://appfmz.nl/?bron=instagram&ob=1');
 const and=O.plan(UA.fbAndroid,'https://appfmz.nl/');
 assert.equal(and.browser,'Chrome');assert.equal(and.open,O.chromeIntent('https://appfmz.nl/?ob=1'));assert.equal(and.app,'facebook');
 assert.equal(O.plan(UA.safari,'https://appfmz.nl/'),null);
 // Website: the button opens the app, not the website page.
 assert.equal(O.plan(UA.igIos,'https://www.fitmetzorge.com/app.html','https://appfmz.nl/').open,'x-safari-https://appfmz.nl/?ob=1');
 // An in-app browser on something else than iPhone/Android: only copy link and steps.
 const other=O.plan('Mozilla/5.0 (Windows NT 10.0) Instagram 300','https://appfmz.nl/');
 assert.equal(other.open,null);assert.equal(other.browser,null);
});

test('texts exist in Dutch, English and German and the Dutch steps match the video script',()=>{
 for(const [k,v] of Object.entries(O.WORDS)){assert.equal(v.length,3,k);for(const s of v)assert.ok(typeof s==='string'&&s.length>0,k);}
 assert.equal(O.text('title',0,{app:'instagram'}),'Je zit nu in Instagram');
 assert.equal(O.text('title',0,{app:null}),'Je zit nu in een andere app');
 assert.equal(O.text('open',0,{browser:'Safari'}),'Open in Safari');
 assert.equal(O.text('step1',0,{}),'Tik rechtsboven op de drie puntjes (···)');
 assert.equal(O.text('step2',0,{}),'Kies "Openen in browser"');
 assert.equal(O.text('step1',0,{os:'android'}),'Tik rechtsboven op de drie puntjes (⋮)');
 assert.equal(O.text('copied',0,{browser:'Chrome'}),'Gekopieerd! Plak de link in Chrome.');
});

test('no tracking: the helper never sends anything and stores at most a dismissed flag for this visit',()=>{
 const src=fs.readFileSync(path.join(__dirname,'openbrowser.js'),'utf8');
 assert.doesNotMatch(src,/fetch\(|XMLHttpRequest|sendBeacon|localStorage|document\.cookie|innerHTML/);
 assert.match(src,/sessionStorage/);
});

// A very small DOM, enough for mount(): elements with children, attributes, classes and listeners.
function fakeDom(){
 const mk=tag=>{const n={tagName:tag.toUpperCase(),children:[],attrs:{},dataset:{},style:{setProperty(k,v){this[k]=v;},removeProperty(k){delete this[k];}},listeners:{},hidden:false,textContent:'',className:'',
  classList:{set:new Set(),add(c){this.set.add(c);},remove(c){this.set.delete(c);},contains(c){return this.set.has(c);}},
  setAttribute(k,v){this.attrs[k]=String(v);},getAttribute(k){return this.attrs[k]??null;},
  append(...c){for(const x of c){if(typeof x==='string')continue;x.parent=this;this.children.push(x);}},prepend(x){x.parent=this;this.children.unshift(x);},
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;},
  addEventListener(t,f){(this.listeners[t]||=[]).push(f);},offsetHeight:180};return n;};
 const body=mk('body'),head=mk('head'),html=mk('html');html.attrs.lang='nl';
 const all=n=>[n,...n.children.flatMap(all)];
 const doc={body,head,documentElement:html,createElement:mk,createTextNode:t=>t,getElementById:id=>[...all(head),...all(body)].find(n=>n.id===id)||null,
  querySelectorAll:sel=>all(body).filter(n=>sel==='a[href]'?n.tagName==='A'&&n.attrs.href:false)};
 return {doc,all};
}
const fakeWin=(ua,href='https://appfmz.nl/#lid/vandaag')=>{const store={};return {navigator:{userAgent:ua,clipboard:{writeText:async t=>{fakeWin.copied=t;}}},location:{href},
 sessionStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);}},matchMedia:()=>({matches:false}),addEventListener(){},setTimeout:f=>f(),store};};

test('mount shows a banner with a real button and link in Instagram on iPhone, nothing in Safari',async()=>{
 const {doc,all}=fakeDom();
 assert.equal(O.mount({document:doc,window:fakeWin(UA.safari)}),null);
 assert.equal(doc.body.children.length,0);
 const win=fakeWin(UA.igIos);
 const m=O.mount({document:doc,window:win});
 assert.ok(m);const banner=doc.body.children[0];
 assert.equal(banner.getAttribute('role'),'region');assert.equal(banner.getAttribute('aria-label'),'Open in Safari');
 const nodes=all(banner),open=nodes.find(n=>n.tagName==='A');
 assert.equal(open.attrs.href,'x-safari-https://appfmz.nl/?ob=1#lid/vandaag');assert.equal(open.textContent,'Open in Safari');
 // a tap on Open fires one page event for the anonymous counter (instroom_v1/teller.js); the helper itself sends nothing
 const fired=[];doc.dispatchEvent=e=>fired.push(e);win.CustomEvent=class{constructor(type,init){this.type=type;this.detail=init.detail;}};
 open.listeners.click[0]();assert.deepEqual(fired.map(e=>[e.type,e.detail]),[['fmz-openbrowser',{app:'instagram'}]]);
 const buttons=nodes.filter(n=>n.tagName==='BUTTON');
 assert.deepEqual(buttons.map(b=>b.textContent),['Kopieer link','Hier verdergaan']);
 for(const b of buttons)assert.equal(b.type,'button');
 assert.ok(nodes.some(n=>n.textContent==='Tik rechtsboven op de drie puntjes (···)'));
 // copy link: clipboard + visible confirmation
 await buttons[0].listeners.click[0]();
 assert.equal(fakeWin.copied,'https://appfmz.nl/?ob=1#lid/vandaag');
 assert.ok(nodes.some(n=>n.getAttribute('role')==='status'&&n.textContent==='Gekopieerd! Plak de link in Safari.'));
 // continue here: banner gone, remembered for this visit only
 buttons[1].listeners.click[0]();
 assert.equal(doc.body.children.includes(banner),false);
 assert.equal(win.store.fmz_openbrowser_weg,'1');
 assert.equal(O.mount({document:doc,window:win}),null);
});

test('mount on Android uses the Chrome intent and can rewrite links to the app (website)',()=>{
 const {doc,all}=fakeDom();
 const a=doc.createElement('a');a.attrs.href='https://appfmz.nl';doc.body.append(a);
 const b=doc.createElement('a');b.attrs.href='coaching.html';doc.body.append(b);
 O.mount({document:doc,window:fakeWin(UA.igAndroid,'https://www.fitmetzorge.com/app.html'),target:'https://appfmz.nl/',rewrite:'https://appfmz.nl'});
 const open=all(doc.body.children[0]).find(n=>n.tagName==='A');
 assert.equal(open.attrs.href,O.chromeIntent('https://appfmz.nl/?ob=1'));
 assert.equal(a.attrs.href,O.chromeIntent('https://appfmz.nl/?ob=1'));
 assert.equal(b.attrs.href,'coaching.html');
});

test('the app page loads the helper and the server serves it',async t=>{
 const http=require('node:http'),{start}=require('./preview.cjs');
 const get=(port,url)=>new Promise((resolve,reject)=>{http.get({host:'127.0.0.1',port,path:url,headers:{Host:'127.0.0.1:'+port}},res=>{const c=[];res.on('data',x=>c.push(x));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(c).toString()}));}).on('error',reject);});
 const p=await start(0);t.after(()=>p.close());const port=p.front.address().port;
 const html=(await get(port,'/')).body;
 assert.match(html,/<script src="\/pwa_v1\/openbrowser\.js(\?v=[0-9a-f]{12})?"><\/script>/);
 const js=await get(port,'/pwa_v1/openbrowser.js');
 assert.equal(js.status,200);assert.equal(js.headers['content-type'],'text/javascript');
 assert.equal(js.body,fs.readFileSync(path.join(__dirname,'openbrowser.js'),'utf8'));
});
