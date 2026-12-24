'use strict';
// "Open in Safari / Open in Chrome" for people who tap the link in Instagram, Facebook, Messenger, TikTok or LinkedIn.
// Those apps open links in their own small browser: there is no "Zet op beginscherm" / "App installeren" there,
// and a login there is separate from Safari/Chrome. This banner sits on top of the page (not blocking) with one big
// button that opens the same address in the phone's real browser, plus "Kopieer link" and two short steps as fallback.
// After that, the normal install help (billing_v1/install_ui.js) takes over in Safari/Chrome.
// This file sends nothing itself; only "Hier verdergaan" is remembered for this visit (sessionStorage).
// The address it opens gets ?ob=1, so the counter (instroom_v1/teller.js) does not count the same person twice, and a tap on
// the Open button fires the page event 'fmz-openbrowser' (detail: {app}) that the counter turns into one anonymous count.
// The same file runs on www.fitmetzorge.com (openbrowser.js there): keep both copies identical.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 else{root.FMZOpenBrowser=api;const s=root.document&&root.document.currentScript,opt={document:root.document,window:root};
  if(s&&s.dataset){if(s.dataset.target)opt.target=s.dataset.target;if(s.dataset.rewrite)opt.rewrite=s.dataset.rewrite;}
  const go=()=>{try{api.mount(opt);}catch{}};
  if(root.document.body)go();else root.document.addEventListener('DOMContentLoaded',go,{once:true});}})(globalThis,()=>{
 const APPS={instagram:'Instagram',facebook:'Facebook',messenger:'Messenger',tiktok:'TikTok',linkedin:'LinkedIn'};
 const WORDS=Object.freeze({
  title:['Je zit nu in {app}','You are inside {app}','Du bist gerade in {app}'],
  other:['een andere app','another app','einer anderen App'],
  why:['Open de app in {browser}. Daar kun je hem op je beginscherm zetten.','Open the app in {browser}. There you can add it to your home screen.','Öffne die App in {browser}. Dort kannst du sie zum Home-Bildschirm hinzufügen.'],
  either:['Safari of Chrome','Safari or Chrome','Safari oder Chrome'],
  open:['Open in {browser}','Open in {browser}','In {browser} öffnen'],
  copy:['Kopieer link','Copy link','Link kopieren'],
  copied:['Gekopieerd! Plak de link in {browser}.','Copied! Paste the link in {browser}.','Kopiert! Füge den Link in {browser} ein.'],
  nocopy:['Kopiëren lukt hier niet. Dit is de link:','Copying does not work here. This is the link:','Kopieren klappt hier nicht. Das ist der Link:'],
  stay:['Hier verdergaan','Continue here','Hier weitermachen'],
  help:['Gebeurt er niets?','Nothing happens?','Passiert nichts?'],
  step1:['Tik rechtsboven op de drie puntjes (···)','Tap the three dots (···) at the top right','Tippe oben rechts auf die drei Punkte (···)'],
  step2:['Kies "Openen in browser"','Choose "Open in browser"','Wähle „Im Browser öffnen“']
 });
 const KEY='fmz_openbrowser_weg';
 function detect(ua){
  ua=String(ua||'');
  let app=null;
  if(/Instagram/.test(ua))app='instagram';
  else if(/MessengerForiOS|Orca-Android|MessengerLite|\bMessenger\b/.test(ua))app='messenger';
  else if(/FBAN|FBAV|FB_IAB|FBIOS|FB4A/.test(ua))app='facebook';
  else if(/musical_ly|BytedanceWebview|TikTok/i.test(ua))app='tiktok';
  else if(/LinkedInApp/.test(ua))app='linkedin';
  if(!app)return null;
  const os=/iPhone|iPad|iPod/.test(ua)?'ios':/Android/.test(ua)?'android':'other';
  return {app,os};
 }
 function web(href){try{const u=new URL(String(href));return u.protocol==='https:'||u.protocol==='http:'?u:null;}catch{return null;}}
 // Marks an address as opened from this banner (ob=1): already counted in the in-app browser.
 function marked(u){const m=new URL(u.href);m.searchParams.set('ob','1');return m;}
 // Android: Chrome's intent link. The fallback (no Chrome installed) is the same page in the current browser.
 function chromeIntent(href){
  const u=web(href);if(!u)return null;
  return 'intent://'+u.host+u.pathname+u.search+u.hash+'#Intent;scheme='+u.protocol.slice(0,-1)+';package=com.android.chrome;S.browser_fallback_url='+encodeURIComponent(u.href)+';end';
 }
 // iPhone: Safari's own scheme (iOS 17+). Some apps block it silently, hence the steps underneath.
 function safariUrl(href){const u=web(href);return u?'x-safari-'+u.href:null;}
 function plan(ua,href,target){
  const d=detect(ua);if(!d)return null;
  const raw=web(target||href);if(!raw)return null;const url=marked(raw);
  const browser=d.os==='ios'?'Safari':d.os==='android'?'Chrome':null;
  const open=d.os==='ios'?safariUrl(url.href):d.os==='android'?chromeIntent(url.href):null;
  return {app:d.app,os:d.os,browser,open,copy:url.href};
 }
 function text(key,lang,{app,browser,os}={}){
  const l=[0,1,2].includes(lang)?lang:0;
  const s=WORDS[key][l].replace('{app}',APPS[app]||WORDS.other[l]).replace('{browser}',browser||WORDS.either[l]);
  return os==='android'?s.replace('(···)','(⋮)'):s; // Android apps show the three dots standing up
 }
 const CSS='.fmz-ob{position:relative;z-index:95;box-sizing:border-box;margin:0;padding:max(14px,env(safe-area-inset-top)) 16px 14px;background:#23414F;color:#F7F8F6;'+
  'font-family:Figtree,system-ui,-apple-system,"Segoe UI",sans-serif;font-size:16px;line-height:1.4;box-shadow:0 2px 12px rgba(28,46,55,.3)}'+
  '.fmz-ob *{box-sizing:border-box}.fmz-ob-in{max-width:520px;margin:0 auto}'+
  '.fmz-ob p{margin:0 0 6px}.fmz-ob-title{font-size:1.1rem;font-weight:700}'+
  '.fmz-ob-open{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:52px;margin:10px 0 8px;padding:10px 16px;border-radius:12px;'+
  'background:#F7F8F6;color:#23414F;font-weight:700;font-size:1.08rem;text-decoration:none}'+
  '.fmz-ob-row{display:flex;gap:8px}.fmz-ob button{flex:1;min-height:44px;padding:8px 10px;border-radius:12px;border:1px solid #C9DAE1;background:transparent;color:#F7F8F6;font:inherit;font-size:.95rem;font-weight:600;cursor:pointer}'+
  '.fmz-ob button.fmz-ob-main{background:#F7F8F6;color:#23414F;border-color:#F7F8F6}'+
  '.fmz-ob a:focus-visible,.fmz-ob button:focus-visible{outline:3px solid #C9DAE1;outline-offset:2px}'+
  '.fmz-ob-status{margin-top:8px!important;font-weight:600;color:#C9DAE1;overflow-wrap:anywhere}.fmz-ob-status:empty{display:none}'+
  '.fmz-ob-help{margin-top:10px!important;font-weight:600;color:#C9DAE1}'+
  '.fmz-ob-steps{margin:4px 0 0;padding:0 0 0 1.4em}.fmz-ob-steps li{margin:2px 0}'+
  'body.fmz-ob-on .lm,body.fmz-ob-on .ow-shell{top:var(--fmz-ob-h,0px)}'+
  '@media (prefers-reduced-motion:no-preference){.fmz-ob{animation:fmz-ob-in .25s ease-out}}@keyframes fmz-ob-in{from{transform:translateY(-12px);opacity:0}to{transform:none;opacity:1}}';
 function mount({document:doc,window:win,target,rewrite}={}){
  if(!doc||!win)return null;
  const p=plan(win.navigator&&win.navigator.userAgent,win.location&&win.location.href,target);if(!p)return null;
  try{if(win.sessionStorage&&win.sessionStorage.getItem(KEY)==='1')return null;}catch{}
  // Website: the "Open de app" links open the app in Chrome straight away (Android only; iPhone keeps the normal link).
  if(rewrite&&p.os==='android'){const o=web(rewrite);
   if(o&&doc.querySelectorAll)for(const a of doc.querySelectorAll('a[href]')){const u=(()=>{try{return new URL(a.getAttribute('href'),win.location.href);}catch{return null;}})();
    if(u&&u.origin===o.origin){const i=chromeIntent(marked(u).href);if(i)a.setAttribute('href',i);}}}
  if(doc.head&&!doc.getElementById('fmz-ob-style')){const st=doc.createElement('style');st.id='fmz-ob-style';st.textContent=CSS;doc.head.append(st);}
  const lang=()=>{const l=['nl','en','de'].indexOf(String(doc.documentElement&&doc.documentElement.getAttribute&&doc.documentElement.getAttribute('lang')||'nl').slice(0,2));return l<0?0:l;};
  const t=k=>text(k,lang(),p);
  const el=(tag,cls,parent)=>{const n=doc.createElement(tag);if(cls)n.className=cls;parent.append(n);return n;};
  const box=doc.createElement('div');box.className='fmz-ob';box.setAttribute('role','region');box.dataset.fmzOpenbrowser=p.app;
  const inner=el('div','fmz-ob-in',box);
  const title=el('p','fmz-ob-title',inner),why=el('p','',inner);
  let open=null;
  if(p.open){open=el('a','fmz-ob-open',inner);open.setAttribute('href',p.open);
   open.addEventListener('click',()=>{try{doc.dispatchEvent(new win.CustomEvent('fmz-openbrowser',{detail:{app:p.app}}));}catch{}});}
  const row=el('div','fmz-ob-row',inner);
  const copy=el('button',p.open?'':'fmz-ob-main',row);copy.type='button';
  const stay=el('button','',row);stay.type='button';
  const status=el('p','fmz-ob-status',inner);status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const help=el('p','fmz-ob-help',inner);
  const ol=el('ol','fmz-ob-steps',inner),s1=el('li','',ol),s2=el('li','',ol);
  let said=null;
  function words(){
   box.setAttribute('aria-label',p.browser?t('open'):t('copy'));
   title.textContent=t('title');why.textContent=t('why');if(open)open.textContent=t('open');
   copy.textContent=t('copy');stay.textContent=t('stay');help.textContent=t('help');s1.textContent=t('step1');s2.textContent=t('step2');
   if(said)status.textContent=said==='copied'?t('copied'):t('nocopy')+' '+p.copy;
  }
  const measure=()=>{if(doc.body&&doc.body.style)doc.body.style.setProperty('--fmz-ob-h',(box.offsetHeight||0)+'px');};
  copy.addEventListener('click',async()=>{
   try{await win.navigator.clipboard.writeText(p.copy);said='copied';}catch{said='nocopy';}
   words();measure();
  });
  let watch=null;
  function close(){
   box.remove();if(doc.body){doc.body.classList.remove('fmz-ob-on');if(doc.body.style)doc.body.style.removeProperty('--fmz-ob-h');}
   if(watch)watch.disconnect();if(win.removeEventListener)win.removeEventListener('resize',measure);
  }
  stay.addEventListener('click',()=>{try{win.sessionStorage.setItem(KEY,'1');}catch{}close();});
  words();
  doc.body.prepend(box);doc.body.classList.add('fmz-ob-on');measure();
  if(win.addEventListener)win.addEventListener('resize',measure);
  // The app switches language on the login screen (html lang): follow it.
  if(win.MutationObserver&&doc.documentElement){watch=new win.MutationObserver(()=>{words();measure();});watch.observe(doc.documentElement,{attributes:true,attributeFilter:['lang']});}
  return {plan:p,close};
 }
 return Object.freeze({detect,chromeIntent,safariUrl,plan,text,mount,WORDS});
});
