'use strict';
// mini(): the SVG is only rewritten when the animation step changes (not on every animation frame).
const test=require('node:test'),assert=require('node:assert/strict');
const O=require('./oefening.js');
const node=(tag,props,kids)=>({tag,props:typeof props==='string'?{class:props}:(props||{}),kids:kids.flat().filter(k=>k!==null&&k!==undefined&&k!==false)});
function harness(){
 let sets=0,pic=null;const uniq=new Set();const queue=[];
 const c={lang:0,h:(t,p,...k)=>node(t,p,k),svg:(markup,attrs)=>{let m=markup;pic={tag:'svg',props:attrs||{},kids:[],isConnected:true,
  get innerHTML(){return m;},set innerHTML(v){sets++;uniq.add(v);m=v;}};return pic;},icon:()=>null};
 const win={requestAnimationFrame:f=>{queue.push(f);return queue.length;},cancelAnimationFrame:()=>{}};
 const run=(n,dt)=>{for(let i=0;i<n&&queue.length;i++)queue.shift()(i*dt);};
 return {c,win,run,sets:()=>sets,uniq:()=>uniq.size,pic:()=>pic};
}
// One repetition goes down and back up (phase 0 -> 1 -> 0): at most 2 x 60 DOM writes, at most 60 different drawings.
test('mini: hooguit 60 tekeningen en 2x60 SVG-wissels per herhaling, ook bij 240 beelden per seconde',()=>{
 const H=harness();const b=O.mini(H.c,{exercise:'barbell-bench-press'},{win:H.win,reduced:false});assert.ok(b);
 H.run(Math.ceil(3.4*240),1000/240); // one full repetition
 assert.ok(H.sets()>5,'beweegt: '+H.sets());assert.ok(H.sets()<=120,'wissels: '+H.sets());assert.ok(H.uniq()<=60,'tekeningen: '+H.uniq());
 assert.ok(H.sets()<Math.ceil(3.4*240)/4,'veel minder wissels dan beelden');
});
test('mini: reduced motion blijft stil (geen wissels)',()=>{
 const H=harness();O.mini(H.c,{exercise:'barbell-bench-press'},{win:H.win,reduced:true});H.run(100,16);assert.equal(H.sets(),0);
});
test('card: afspelen wisselt de SVG ook alleen bij een nieuwe stap',()=>{
 const H=harness();O.card(H.c,{exercise:'barbell-bench-press'},{win:H.win,reduced:false});
 H.run(Math.ceil(3.4*240),1000/240);assert.ok(H.sets()>5);assert.ok(H.sets()<=120,'wissels: '+H.sets());assert.ok(H.uniq()<=60);
});
