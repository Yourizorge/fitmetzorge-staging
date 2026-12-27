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
const node=title=>{const s=new Set();return {classList:{add:x=>s.add(x)},querySelector:q=>q==='h2'?{textContent:title}:null,stil:()=>s.has('stil')};};
test('a pop-up that is already on screen does not move in again',()=>{
 const a=node('Welkom'),b=node('Welkom'),c=node('Stap');
 let key=UI.calmLayer(a,null);assert.equal(a.stil(),false);
 key=UI.calmLayer(b,key);assert.equal(b.stil(),true);
 key=UI.calmLayer(c,key);assert.equal(c.stil(),false,'another card moves in');
 assert.equal(UI.calmLayer(null,key),null);
 const again=node('Stap');UI.calmLayer(again,null);assert.equal(again.stil(),false,'after closing it moves in again');
});
test('the quiet style switches the movement off',()=>{
 const css=fs.readFileSync(path.join(__dirname,'ui.css'),'utf8');
 assert.match(css,/\.rondleiding\.stil,\.stil \.rondleiding\{animation:none\}/);
 assert.ok(css.indexOf('.rondleiding.stil')>css.indexOf('@keyframes rl-in'));
});
