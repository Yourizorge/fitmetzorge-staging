'use strict';
// Instroom-teller (r10 meting): counts anonymously how many people arrive via a link and how many open the app
// from their home screen, so Youri sees where people drop off. It sends only {stap, bron} from a fixed list to
// our own server (appfmz.nl/api/teller): no cookies, no ids, no user agent, no address of the page.
// Stored on the phone: only "fmz_teller_beginscherm" = "1" after the first home-screen open (so it counts once).
// A reload is never a new visit. 'beginscherm' is asked only when the member is signed in; it goes with the session so the
// server can check that the trial/account is recent (else it says counted:false). The server keeps nothing about who.
// Counted:  bezoek      - a visit that starts on the website or on the app's sign-in screen in the browser
//           knop        - "Open in Safari / Chrome" tapped (event 'fmz-openbrowser' from openbrowser.js)
//           beginscherm - the first time the app opens from the home screen on this device
// The same file runs on www.fitmetzorge.com (teller.js there, with data-plek="website"): keep both copies identical.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 else{root.FMZTeller=api;const s=root.document&&root.document.currentScript,opt={document:root.document,window:root};
  if(s&&s.dataset){if(s.dataset.endpoint)opt.endpoint=s.dataset.endpoint;if(s.dataset.plek)opt.plek=s.dataset.plek;}
  try{api.mount(opt);}catch{}}})(globalThis,()=>{
 const FLAG='fmz_teller_beginscherm';
 const host=u=>{try{return new URL(String(u)).hostname.toLowerCase();}catch{return '';}};
 const ours=h=>h==='fitmetzorge.com'||h.endsWith('.fitmetzorge.com');
 const fromName=v=>{v=String(v||'').toLowerCase();return /insta|^ig$/.test(v)?'instagram':/facebook|^fb$|messenger/.test(v)?'facebook':'overig';};
 // Where the visitor came from: ?bron= / utm_source, else the in-app browser, else the previous site. Only the category leaves.
 function bron({search='',ua='',referrer=''}={}){
  let q=null;try{const p=new URLSearchParams(String(search||''));q=p.get('bron')||p.get('utm_source');}catch{}
  if(q)return fromName(q);
  ua=String(ua||'');
  if(/Instagram/.test(ua))return 'instagram';
  if(/FBAN|FBAV|FB_IAB|FBIOS|FB4A|Messenger|Orca-Android/.test(ua))return 'facebook';
  const r=host(referrer);
  if(r==='instagram.com'||r.endsWith('.instagram.com'))return 'instagram';
  if(['facebook.com','fb.com','messenger.com'].some(d=>r===d||r.endsWith('.'+d)))return 'facebook';
  return 'overig';
 }
 const knopBron=app=>app==='instagram'?'instagram':app==='facebook'||app==='messenger'?'facebook':'overig';
 // What to count on this page load.
 function plan({plek,href='',referrer='',standalone=false,counted=false,reload=false}){
  const r=host(referrer);
  if(!standalone&&reload)return [];
  if(plek==='website')return ours(r)?[]:['bezoek'];
  if(standalone)return counted?[]:['beginscherm'];
  let ob=false;try{ob=new URL(String(href)).searchParams.get('ob')==='1';}catch{}
  if(ob||ours(r)||(r&&r===host(href)))return [];
  return ['bezoek'];
 }
 function mount({document:doc,window:win,endpoint='/api/teller',plek='app'}={}){
  if(!doc||!win||typeof win.fetch!=='function')return null;
  const send=(body,credentials='omit')=>{try{return Promise.resolve(win.fetch(endpoint,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(body),
   credentials,keepalive:true,mode:'cors'})).catch(()=>null);}catch{return Promise.resolve(null);}};
  let reload=false;try{const n=win.performance&&win.performance.getEntriesByType&&win.performance.getEntriesByType('navigation')[0];reload=!!n&&n.type==='reload';}catch{}
  const nav=win.navigator||{};
  const standalone=plek==='app'&&(nav.standalone===true||!!(win.matchMedia&&win.matchMedia('(display-mode: standalone)').matches));
  let counted=false;try{counted=win.localStorage.getItem(FLAG)==='1';}catch{}
  const todo=plan({plek,href:win.location&&win.location.href,referrer:doc.referrer,standalone,counted,reload});
  const b=bron({search:win.location&&win.location.search,ua:nav.userAgent,referrer:doc.referrer});
  for(const stap of todo){
   if(stap==='beginscherm'){ // once signed in (the app shows #app); the flag only after the server answered
    let tries=0;const check=()=>{const app=doc.getElementById&&doc.getElementById('app');
     if(app&&app.hidden===false)return send({stap},'same-origin').then(r=>{if(r&&r.ok){try{win.localStorage.setItem(FLAG,'1');}catch{}}});
     if(++tries<200)win.setTimeout(check,3000);};
    win.setTimeout(check,1500);}
   else if(plek==='website')send({stap,bron:b});
   // App: only when the sign-in screen is still there after start-up (a signed-in member is not a new visit).
   else win.setTimeout(()=>{const app=doc.getElementById&&doc.getElementById('app');if(!app||app.hidden)send({stap,bron:b});},3500);
  }
  if(doc.addEventListener)doc.addEventListener('fmz-openbrowser',e=>{send({stap:'knop',bron:knopBron(e&&e.detail&&e.detail.app)});});
  return {todo,bron:b};
 }
 return Object.freeze({FLAG,bron,knopBron,plan,mount});
});
