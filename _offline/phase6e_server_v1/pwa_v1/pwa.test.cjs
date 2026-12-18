'use strict';
// Fase 12: offline bar in the member/owner app and a page title that follows the screen.
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('./pwa.js');

function fake({online=true,lang='nl'}={}){
 const listeners={},timers=[];
 const mk=tag=>{const n={tag,attrs:{},hidden:false,textContent:'',children:[],props:{},className:'',
  classList:{set:new Set(),add(c){this.set.add(c);},remove(c){this.set.delete(c);},contains(c){return this.set.has(c);},toggle(c,on){on?this.set.add(c):this.set.delete(c);}},
  style:{setProperty(k,v){n.props[k]=v;},removeProperty(k){delete n.props[k];}},offsetHeight:52,
  setAttribute(k,v){this.attrs[k]=String(v);},getAttribute(k){return this.attrs[k]??null;},append(...c){this.children.push(...c);},remove(){this.removed=true;}};return n;};
 const heads={};
 const doc={title:'',documentElement:mk('html'),body:mk('body'),createElement:mk,
  querySelector:sel=>heads[sel]||null};
 doc.documentElement.lang=lang;
 const win={navigator:{onLine:online},location:{hash:''},
  addEventListener:(e,f)=>{(listeners[e]=listeners[e]||[]).push(f);},removeEventListener:(e,f)=>{listeners[e]=(listeners[e]||[]).filter(x=>x!==f);},
  setTimeout:(f,ms)=>{timers.push({f,ms});return timers.length;},clearTimeout:id=>{if(timers[id-1])timers[id-1].f=null;}};
 const fire=e=>(listeners[e]||[]).forEach(f=>f());
 const run=()=>{while(timers.length){const t=timers.shift();if(t.f)t.f();}};
 return {doc,win,fire,run,heads,listeners};
}
const bar=f=>f.doc.body.children.find(n=>n.attrs.class==='fmz-net');

test('no bar while online; going offline shows a plain status bar in the app language',()=>{
 const f=fake();P.create({document:f.doc,window:f.win});
 const b=bar(f);assert.ok(b);assert.equal(b.hidden,true);assert.equal(b.attrs.role,'status');assert.equal(b.attrs['aria-live'],'polite');
 f.win.navigator.onLine=false;f.fire('offline');
 assert.equal(b.hidden,false);
 assert.equal(b.textContent,'Je bent offline. Wat je invult blijft staan; opslaan lukt weer zodra je verbinding hebt.');
 assert.ok(f.doc.body.classList.contains('fmz-offline'));assert.ok(f.doc.body.classList.contains('fmz-net-on'));
 assert.equal(f.doc.body.props['--fmz-net-h'],'52px');
});

test('starting offline shows the bar at once, in English or German',()=>{
 for(const [lang,text] of [['en','You are offline. What you enter stays here; saving works again once you are connected.'],
  ['de','Du bist offline. Deine Eingaben bleiben erhalten; Speichern klappt wieder, sobald du verbunden bist.']]){
  const f=fake({online:false,lang});P.create({document:f.doc,window:f.win});
  assert.equal(bar(f).hidden,false);assert.equal(bar(f).textContent,text);
 }
});

test('coming back online says so briefly, then hides',()=>{
 const f=fake({online:false});P.create({document:f.doc,window:f.win});
 f.win.navigator.onLine=true;f.fire('online');
 const b=bar(f);
 assert.equal(b.hidden,false);assert.equal(b.textContent,'Je bent weer online. Je kunt opnieuw opslaan.');
 assert.ok(b.classList.contains('weer'));assert.ok(!f.doc.body.classList.contains('fmz-offline'));
 assert.ok(f.doc.body.classList.contains('fmz-net-on'),'the app stays pushed down while the bar shows');
 f.run();
 assert.equal(b.hidden,true);assert.ok(!f.doc.body.classList.contains('fmz-net-on'));
});

test('the title follows the visible screen heading',()=>{
 const f=fake();const p=P.create({document:f.doc,window:f.win});
 f.run();assert.equal(f.doc.title,'Fit Met Zorge');
 f.heads['.lm:not([hidden]) .lm-main h1']={textContent:'  Voeding '};
 f.win.location.hash='#lid/voeding';f.fire('hashchange');f.run();
 assert.equal(f.doc.title,'Voeding · Fit Met Zorge');
 delete f.heads['.lm:not([hidden]) .lm-main h1'];
 f.heads['.ow-shell:not([hidden]) .ow-page h1']={textContent:'Cijfers'};
 f.fire('hashchange');f.run();
 assert.equal(f.doc.title,'Cijfers · Fit Met Zorge');
 p.destroy();assert.equal(bar(f).removed,true);assert.equal((f.listeners.hashchange||[]).length,0);
});

test('the member home screen is titled by its menu name, not the greeting',()=>{
 const f=fake();P.create({document:f.doc,window:f.win});
 f.heads['.lm:not([hidden]) .lm-main h1']={textContent:'Goedenavond, Sam'};
 f.heads['.lm:not([hidden]) .lm-nav a[aria-current=page]']={textContent:'Vandaag'};
 f.win.location.hash='#lid/vandaag';f.fire('hashchange');f.run();
 assert.equal(f.doc.title,'Vandaag · Fit Met Zorge');
 f.win.location.hash='#lid/herstel';f.heads['.lm:not([hidden]) .lm-main h1']={textContent:'Herstel'};f.fire('hashchange');f.run();
 assert.equal(f.doc.title,'Herstel · Fit Met Zorge');
});

test('the bar height is measured again when the screen size changes',()=>{
 const f=fake({online:false});P.create({document:f.doc,window:f.win});
 bar(f).offsetHeight=72;f.fire('resize');
 assert.equal(f.doc.body.props['--fmz-net-h'],'72px');
});

test('on an owner page the owner heading wins, even with the member layer still in the DOM',()=>{
 const f=fake();P.create({document:f.doc,window:f.win});
 f.heads['.lm:not([hidden]) .lm-main h1']={textContent:'Goedenavond, Youri'};
 f.heads['.ow-shell:not([hidden]) .ow-page h1']={textContent:'Instellingen'};
 f.win.location.hash='#eigenaar/instellingen';f.fire('hashchange');f.run();
 assert.equal(f.doc.title,'Instellingen · Fit Met Zorge');
});

test('every bar text exists in three languages',()=>{
 for(const [k,v] of Object.entries(P.WORDS)){assert.equal(v.length,3,k);for(const s of v)assert.ok(s&&s.trim(),k);}
});
