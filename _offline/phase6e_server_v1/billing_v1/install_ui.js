'use strict';
// "Zet de app op je beginscherm" — as easy as the platform allows:
// - Android / Chrome / Edge: one tap (the browser's own install prompt).
// - iPhone / iPad Safari: no prompt exists, so a 2-step picture guide.
// - In-app browsers (Instagram, Facebook, WhatsApp…): first open in Safari/Chrome.
// Never shown when the app already runs from the home screen. At most once a day
// unless the member asks for it.
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZInstall=api;})(globalThis,root=>{
 const W={
  title:['Zet de app op je beginscherm','Add the app to your home screen','App auf den Home-Bildschirm'],
  why:['Dan open je Fit Met Zorge met één tik, net als een gewone app.','Then you open Fit Met Zorge with one tap, like a normal app.','Dann öffnest du Fit Met Zorge mit einem Tipp wie eine normale App.'],
  install:['Op beginscherm zetten','Add to home screen','Zum Home-Bildschirm'],
  later:['Later','Later','Später'],close:['Sluiten','Close','Schließen'],
  done:['Gelukt! De app staat nu op je beginscherm.','Done! The app is now on your home screen.','Fertig! Die App ist jetzt auf deinem Home-Bildschirm.'],
  ios1:['Tik op Delen (het vierkantje met pijl; zit hij niet onderin, tik dan eerst op ···)','Tap Share (the square with an arrow; not at the bottom? tap ··· first)','Tippe auf Teilen (Quadrat mit Pfeil; nicht unten? tippe zuerst auf ···)'],
  ios2:['Kies "Zet op beginscherm"','Choose "Add to Home Screen"','Wähle „Zum Home-Bildschirm“'],
  iosNote:['Zie je het niet? Scroll in het menu een stukje naar beneden.','Don\'t see it? Scroll down a little in the menu.','Nicht zu sehen? Scrolle im Menü etwas nach unten.'],
  inapp:['Je opent de app nu in een andere app (bijv. Instagram of WhatsApp). Open hem eerst in Safari of Chrome; daarna kun je hem op je beginscherm zetten.','You are opening the app inside another app (e.g. Instagram or WhatsApp). Open it in Safari or Chrome first; then you can add it to your home screen.','Du öffnest die App in einer anderen App (z. B. Instagram oder WhatsApp). Öffne sie zuerst in Safari oder Chrome; dann kannst du sie zum Home-Bildschirm hinzufügen.'],
  copy:['Link kopiëren','Copy link','Link kopieren'],copied:['Link gekopieerd. Plak hem in Safari of Chrome.','Link copied. Paste it in Safari or Chrome.','Link kopiert. Füge ihn in Safari oder Chrome ein.'],
  other:['Open het menu van je browser en kies "Installeren" of "Toevoegen aan beginscherm".','Open your browser menu and choose "Install" or "Add to home screen".','Öffne das Browsermenü und wähle „Installieren“ oder „Zum Startbildschirm“.']
 };
 const L=x=>[0,1,2].includes(x)?x:0;
 let deferred=null,installed=false;
 if(root.addEventListener){
  root.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;});
  root.addEventListener('appinstalled',()=>{installed=true;deferred=null;});
 }
 function platform(nav=root.navigator,win=root){
  try{if(win?.Capacitor?.isNativePlatform?.())return 'installed';}catch{} // iPhone app from the store: nothing to install
  const ua=String(nav?.userAgent||'');
  const standalone=nav?.standalone===true||!!win?.matchMedia?.('(display-mode: standalone)').matches;
  if(standalone||installed)return 'installed';
  if(/FBAN|FBAV|Instagram|Line\/|WhatsApp|Snapchat|TikTok|LinkedInApp|Twitter/i.test(ua))return 'inapp';
  const ios=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&(nav?.maxTouchPoints||0)>1);
  if(ios)return 'ios';
  if(deferred)return 'prompt';
  return 'other';
 }
 const SHARE='<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
 const ADD='<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
 function offer({document,language=()=>0,reason='manual',force=false,storage=root.localStorage}){
  const kind=platform();if(kind==='installed')return null;
  const key='fmz_install_offer_day',today=new Date().toISOString().slice(0,10);
  if(!force){try{if(storage?.getItem(key)===today)return null;storage?.setItem(key,today);}catch{}}
  const lang=L(language()),t=k=>W[k][lang];
  const old=document.querySelector('[data-fmz-install]');if(old)old.remove();
  const back=document.createElement('div');back.className='fmz-install';back.dataset.fmzInstall=kind;back.dataset.reason=reason;
  const sheet=document.createElement('div');sheet.className='fmz-install-sheet';sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');sheet.setAttribute('aria-labelledby','fmz-install-title');
  back.append(sheet);
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;sheet.append(n);return n;};
  const icon=document.createElement('img');icon.src='/icons/icon-192.png';icon.alt='';icon.width=56;icon.height=56;icon.className='fmz-install-icon';sheet.append(icon);
  el('h2',t('title')).id='fmz-install-title';
  const close=()=>{back.remove();document.removeEventListener('keydown',esc);};
  const esc=e=>{if(e.key==='Escape')close();};document.addEventListener('keydown',esc);
  back.addEventListener('click',e=>{if(e.target===back)close();});
  const status=el('p','','fmz-install-status');status.setAttribute('role','status');
  if(kind==='prompt'){
   el('p',t('why'));
   const b=el('button',t('install'),'fmz-install-primary');b.type='button';b.dataset.fmzInstallGo='';
   b.onclick=async()=>{const e=deferred;deferred=null;if(!e){close();return;}b.disabled=true;
    try{await e.prompt();const r=await e.userChoice;if(r?.outcome==='accepted'){status.textContent=t('done');setTimeout(close,2500);}else close();}catch{close();}};
   const l=el('button',t('later'));l.type='button';l.onclick=close;
  }else if(kind==='ios'){
   el('p',t('why'));
   const ol=document.createElement('ol');ol.className='fmz-install-steps';sheet.append(ol);
   for(const [svg,text] of [[SHARE,t('ios1')],[ADD,t('ios2')]]){const li=document.createElement('li');const s=document.createElement('span');s.className='fmz-install-glyph';s.innerHTML=svg;li.append(s,document.createTextNode(text));ol.append(li);}
   el('p',t('iosNote'),'fmz-install-note');
   const c=el('button',t('close'),'fmz-install-primary');c.type='button';c.onclick=close;
  }else if(kind==='inapp'){
   el('p',t('inapp'));
   // pwa_v1/openbrowser.js: one tap to Safari (iPhone) or Chrome (Android) when the phone allows it.
   const ob=root.FMZOpenBrowser?.plan(root.navigator?.userAgent,root.location?.href);
   if(ob?.open){const a=el('a',ob.browser?root.FMZOpenBrowser.text('open',lang,ob):t('copy'),'fmz-install-primary');a.href=ob.open;}
   const b=el('button',t('copy'),ob?.open?'':'fmz-install-primary');b.type='button';
   b.onclick=async()=>{try{await root.navigator.clipboard.writeText(root.location.origin+'/');status.textContent=t('copied');}catch{status.textContent=root.location.origin+'/';}};
   const c=el('button',t('close'));c.type='button';c.onclick=close;
  }else{
   el('p',t('why'));el('p',t('other'),'fmz-install-note');
   const c=el('button',t('close'),'fmz-install-primary');c.type='button';c.onclick=close;
  }
  sheet.append(status);
  document.body.append(back);sheet.querySelector('button')?.focus();
  return {kind,close};
 }
 return {offer,platform,words:W};
});
