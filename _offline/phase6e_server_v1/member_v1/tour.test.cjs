'use strict';
// Youri 2026-12-27: the welcome pop-up jumped on screen 2 to 4 times on opening the app (it was rebuilt and animated
// again with every answer that came in, and a new member saw it flash before the intake).
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const Tour=require('./tour.js'),UI=require('./ui.js');
const h=(tag,attrs,...kids)=>({tag,cls:typeof attrs==='string'?attrs:attrs?.class||'',kids});
const ctx=d=>{const store={};return {h,lang:0,d,mem:k=>store[k]||(store[k]={}),go(){},rerender(){}};};
test('the welcome card waits until the member and the plan are known',t=>{
 globalThis.localStorage={getItem:()=>null,setItem(){}};t.after(()=>{delete globalThis.localStorage;});
 assert.equal(Tour.layer(ctx({})),null);
 assert.equal(Tour.layer(ctx({member:{}})),null);
 assert.equal(Tour.layer(ctx({billing:{}})),null);
 assert.match(Tour.layer(ctx({member:{},billing:{}})).cls,/rondleiding-scherm/);
 assert.ok(Tour.layer(ctx({member:null,billing:null})),'a failed answer never keeps the tour away');
});
test('the tour that was started by hand never waits',()=>{
 const c=ctx({});c.mem('tour').step=0;assert.ok(Tour.layer(c));
});
const node=html=>({outerHTML:html,removed:0,remove(){this.removed++;}});
test('a pop-up that is already on screen stays there: the same element, never a new one',()=>{
 const host={kids:[],append(n){this.kids.push(n);}},keep=UI.layerHost(host);
 const a=node('<div>Welkom</div>'),b=node('<div>Welkom</div>'),c=node('<div>Stap 1</div>');
 assert.equal(keep(a),true);assert.deepEqual(host.kids,[a]);
 assert.equal(keep(b),false,'the same card again: nothing changes on screen');assert.deepEqual(host.kids,[a]);assert.equal(a.removed,0);
 assert.equal(keep(c),true);assert.equal(a.removed,1);assert.equal(host.kids.at(-1),c);
 assert.equal(keep(null),false);assert.equal(c.removed,1);
 assert.equal(keep(node('<div>Stap 1</div>')),true,'after closing it can come back');
});
test('a step goes to its screen once: no extra redraw on the old screen',()=>{
 const calls=[],c=ctx({member:{},billing:{}});c.go=s=>calls.push(s);c.rerender=()=>calls.push('rerender');
 c.h=(tag,attrs,...kids)=>({tag,attrs,kids});
 globalThis.localStorage={getItem:()=>null,setItem(){}};
 Tour.start(c);
 const btn=n=>{const o=[];const w=x=>{if(!x||typeof x!=='object')return;if(x.attrs?.on?.click)o.push(x);(x.kids||[]).forEach(w);};w(n);return o;};
 btn(Tour.layer(c)).find(x=>x.kids.includes('Volgende')).attrs.on.click();
 delete globalThis.localStorage;
 assert.deepEqual(calls,['vandaag','training']);
});
test('the card layer has its own place outside the screen that is redrawn',()=>{
 const css=fs.readFileSync(path.join(__dirname,'ui.css'),'utf8');
 assert.match(css,/\.lm-laag>\.rondleiding\{position:fixed/);
 assert.doesNotMatch(css,/\.rondleiding\.stil/);
});
