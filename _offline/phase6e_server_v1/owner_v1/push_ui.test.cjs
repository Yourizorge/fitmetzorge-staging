'use strict';
// R6 push (2026-12-23): owner Meldingen card: "Stuur testmelding" and clear reasons when push cannot be turned on.
// Small DOM fake: enough to render and click; no browser.
const test=require('node:test'),assert=require('node:assert/strict');
function fakeDoc(){
 class N{constructor(t){this.tagName=t.toUpperCase();this.children=[];this.attrs={};this.listeners={};this._text='';this.className='';this.hidden=false;this.disabled=false;this.dataset={};this.parent=null;this.value='';}
  append(...k){for(const c of k){if(typeof c==='string'){const t=new N('#text');t._text=c;c=t;}c.parent=this;this.children.push(c);}}
  prepend(c){c.parent=this;this.children.unshift(c);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}
  set textContent(v){this._text=String(v);this.children=[];}get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
  setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k]??null;}
  addEventListener(e,f){(this.listeners[e]||=[]).push(f);}
  async fire(e,ev={preventDefault(){}}){for(const f of this.listeners[e]||[])await f(ev);}
  focus(){}
  all(){return [this,...this.children.flatMap(c=>c.all?c.all():[])];}
  querySelector(sel){const cls=sel.replace(/^\./,'');return this.all().slice(1).find(n=>sel.startsWith('.')?n.className.split(' ').includes(cls):n.tagName===sel.toUpperCase())||null;}
  querySelectorAll(sel){return this.all().slice(1).filter(n=>n.tagName===sel.toUpperCase());}}
 return {createElement:t=>new N(t),defaultView:{},N};
}
const buttons=n=>n.all().filter(x=>x.tagName==='BUTTON');
// 2026-12-23 Youri: push on this phone is a switch, not a loose button.
const sw=n=>buttons(n).find(x=>x.attrs.role==='switch');
const byText=(n,t)=>buttons(n).find(b=>b.textContent.startsWith(t));
const P=require('../pwa_v1/push_client.js');
const IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 Version/17.2 Mobile/15E148 Safari/604.1';
const androidWin=(o={})=>({navigator:{userAgent:'Android',serviceWorker:{}},PushManager:function(){},Notification:Object.assign(function(){},{permission:'default',requestPermission:async()=>'granted'}),matchMedia:()=>({matches:false}),...o});
function setup({push=false,devices=0,win=androidWin(),enable=null,answers={}}={}){
 const M=require('./meldingen_ui.js'),doc=fakeDoc(),calls=[];
 let prefs={mode:'direct',tijd:'20:00',push};
 const read=()=>({ok:true,prefs,times:['20:00'],today:{day:'2026-12-23',account:0,proef:0,betaald:0},stats:{line:'0 leden met Youri AI'},log:[],push:{key:'K'.repeat(87),devices}});
 const call=async(op,input)=>{calls.push([op,input]);const a=answers[op];if(typeof a==='function')return a(input);if(a)return a;if(op==='eigenaar_meldingen_set')prefs={...input};return read();};
 const host=doc.createElement('main');
 const ui=M.create({doc,call,errText:e=>e?.code||'x',win,...(enable?{pushClient:{...P,enable}}:{})});
 return {ui,host,calls};
}
test('push on: "Stuur testmelding" sends push_test and shows counts and statuses',async()=>{
 const s=setup({push:true,devices:2,answers:{push_test:{ok:true,devices:2,delivered:2,failed:[],removed:0}}});
 await s.ui.render(s.host);
 const b=buttons(s.host).find(x=>/Stuur testmelding/.test(x.textContent));assert.ok(b);
 await b.fire('click');
 assert.deepEqual(s.calls.at(-1),['push_test',{lang:'nl'}]);
 assert.match(s.host.textContent,/Testmelding verstuurd naar 2 apparaten: 2 gelukt/);
});
test('push on: a refused test (limit) gives the Dutch reason',async()=>{
 const s=setup({push:true,devices:1,answers:{push_test:()=>{const e=Error('test_limit');e.code='test_limit';throw e;}}});
 await s.ui.render(s.host);await buttons(s.host).find(x=>/Stuur testmelding/.test(x.textContent)).fire('click');
 assert.match(s.host.textContent,/al 5 testmeldingen/);
});
test('setting on but no device on the server: not "aan", the turn-on button is back',async()=>{
 const s=setup({push:true,devices:0});await s.ui.render(s.host);
 assert.ok(sw(s.host),'the switch is there');assert.equal(sw(s.host).attrs['aria-checked'],'false');assert.doesNotMatch(s.host.textContent,/staan aan/);
});
test('iPhone in a Safari tab: the home screen steps instead of a button',async()=>{
 const s=setup({win:androidWin({navigator:{userAgent:IPHONE,maxTouchPoints:5,standalone:false,serviceWorker:{}}})});await s.ui.render(s.host);
 assert.equal(sw(s.host).disabled,true,'the switch cannot be flipped in a Safari tab');assert.match(s.host.textContent,/Zet op beginscherm/);
});
test('turning on: enable inside the tap; failure shown and prefs.push stays off; success sets prefs.push',async()=>{
 let started=false;
 const bad=setup({enable:()=>{started=true;return Promise.resolve({ok:false,code:'denied'});}});await bad.ui.render(bad.host);
 const b=sw(bad.host);const p=b.fire('click');assert.equal(started,true);await p;await new Promise(r=>setImmediate(r));
 assert.match(bad.host.textContent,/Meldingen voor deze app staan uit/);assert.ok(!bad.calls.some(([op])=>op==='eigenaar_meldingen_set'));
 const ok=setup({enable:({save})=>save({endpoint:'https://fcm.googleapis.com/fcm/send/x',keys:{p256dh:'B'.repeat(87),auth:'a'.repeat(22)}}).then(r=>r.ok?{ok:true}:{ok:false,code:'server'}),answers:{weekupdate_push:{ok:true,devices:1}}});
 await ok.ui.render(ok.host);await sw(ok.host).fire('click');await new Promise(r=>setImmediate(r));
 assert.deepEqual(ok.calls.filter(([op])=>op!=='eigenaar_meldingen_read').map(x=>x[0]),['weekupdate_push','eigenaar_meldingen_set']);
 assert.equal(ok.calls.find(([op])=>op==='eigenaar_meldingen_set')[1].push,true);
});

test('push on: the switch is on, and flipping it off saves push:false',async()=>{
 const s=setup({push:true,devices:1});await s.ui.render(s.host);
 const k=sw(s.host);assert.equal(k.attrs['aria-checked'],'true');assert.match(s.host.textContent,/Pushberichten op deze telefoon/);
 assert.ok(!buttons(s.host).some(x=>/aanzetten|uitzetten/.test(x.textContent)),'no loose buttons any more');
 await k.fire('click');
 assert.equal(s.calls.find(([op])=>op==='eigenaar_meldingen_set')[1].push,false);
});
