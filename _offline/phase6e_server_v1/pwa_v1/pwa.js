'use strict';
// Fase 12 (pwa_v1): app-wide PWA polish for the member app and owner menu.
// - A plain offline bar (role=status) while the phone has no connection. Nothing is sent
//   automatically: what the member typed stays on screen and they save it again themselves.
// - The page title follows the visible screen ("Voeding · Fit Met Zorge").
// No storage, no requests, no account data. Spec: docs/superpowers/specs/2026-12-18-fase12-pwa-design.md
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 else{root.FMZPwa=api;const go=()=>{root.FMZPwaApp=api.create({document:root.document,window:root});};
  if(root.document.body)go();else root.document.addEventListener('DOMContentLoaded',go,{once:true});}})(globalThis,()=>{
 const APP='Fit Met Zorge';
 const WORDS=Object.freeze({
  offline:['Je bent offline. Wat je invult blijft staan; opslaan lukt weer zodra je verbinding hebt.',
   'You are offline. What you enter stays here; saving works again once you are connected.',
   'Du bist offline. Deine Eingaben bleiben erhalten; Speichern klappt wieder, sobald du verbunden bist.'],
  back:['Je bent weer online. Je kunt opnieuw opslaan.','You are back online. You can save again.','Du bist wieder online. Du kannst wieder speichern.']
 });
 const HEADINGS=['.lm:not([hidden]) .lm-main h1','.ow-shell:not([hidden]) .ow-page h1'];
 function create({document:doc,window:win}){
  const lang=()=>Math.max(0,['nl','en','de'].indexOf(String(doc.documentElement.lang||'nl').slice(0,2)));
  const bar=doc.createElement('div');
  bar.setAttribute('class','fmz-net');bar.setAttribute('role','status');bar.setAttribute('aria-live','polite');bar.hidden=true;
  doc.body.append(bar);
  let hideTimer=null,titleTimer=null,wasOffline=false;
  // body.fmz-net-on: the bar is visible and the full-screen apps sit below it (pwa.css).
  function show(key){
   bar.textContent=WORDS[key][lang()];bar.hidden=false;bar.classList.toggle('weer',key==='back');
   doc.body.classList.add('fmz-net-on');doc.body.style.setProperty('--fmz-net-h',(bar.offsetHeight||0)+'px');
  }
  function hideBar(){bar.hidden=true;bar.classList.remove('weer');doc.body.classList.remove('fmz-net-on');doc.body.style.removeProperty('--fmz-net-h');}
  function net(){
   win.clearTimeout(hideTimer);
   if(win.navigator.onLine===false){wasOffline=true;doc.body.classList.add('fmz-offline');show('offline');return;}
   doc.body.classList.remove('fmz-offline');
   if(!wasOffline){hideBar();return;}
   wasOffline=false;show('back');
   hideTimer=win.setTimeout(hideBar,4000);
  }
  function title(){
   win.clearTimeout(titleTimer);
   // After the app has painted the new screen.
   titleTimer=win.setTimeout(()=>{
    // Member home: the heading is a greeting with the member's name; use the menu name instead.
    const home=/^#lid\/vandaag$/.test(win.location.hash||'')?doc.querySelector('.lm:not([hidden]) .lm-nav a[aria-current=page]'):null;
    const order=/^#eigenaar/.test(win.location.hash||'')?[HEADINGS[1],HEADINGS[0]]:HEADINGS;
    const h=home||order.map(s=>doc.querySelector(s)).find(Boolean);
    const text=h?String(h.textContent||'').replace(/\s+/g,' ').trim():'';
    doc.title=text&&text!==APP?text+' · '+APP:APP;
   },120);
  }
  const measure=()=>{if(!bar.hidden&&doc.body.classList.contains('fmz-net-on'))doc.body.style.setProperty('--fmz-net-h',(bar.offsetHeight||0)+'px');};
  win.addEventListener('online',net);win.addEventListener('offline',net);win.addEventListener('hashchange',title);win.addEventListener('resize',measure);
  if(win.navigator.onLine===false)net();
  title();
  // The apps repaint without a hashchange (sign-in, language, inner tabs): follow the DOM, debounced.
  const Obs=win.MutationObserver,watch=Obs?new Obs(()=>{title();if(bar.hidden)return;
   const text=WORDS[bar.classList.contains('weer')?'back':'offline'][lang()];if(bar.textContent!==text){bar.textContent=text;measure();}}):null;
  if(watch){watch.observe(doc.body,{childList:true,subtree:true});watch.observe(doc.documentElement,{attributes:true,attributeFilter:['lang']});}
  function destroy(){
   win.removeEventListener('online',net);win.removeEventListener('offline',net);win.removeEventListener('hashchange',title);win.removeEventListener('resize',measure);
   if(watch)watch.disconnect();
   win.clearTimeout(hideTimer);win.clearTimeout(titleTimer);doc.body.classList.remove('fmz-offline');hideBar();bar.remove();
  }
  return Object.freeze({destroy,title,refresh:net});
 }
 return Object.freeze({create,WORDS});
});
