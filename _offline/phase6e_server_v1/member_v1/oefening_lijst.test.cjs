'use strict';
// Youri 2026-12-27: the training list shows the exercise animation instead of a number, with a light tick over it when done.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const O=require('./oefening.js');
const el=(tag,a,...kids)=>({tag,cls:typeof a==='string'?a:a?.class||'',attrs:typeof a==='object'?a||{}:{},kids:kids.flat().filter(Boolean)});
const text=n=>typeof n==='string'?n:(n?.kids||[]).map(text).join('');
function world(reduced=false){
 let raf=[],io=null;const pics=[];
 const win={matchMedia:()=>({matches:reduced}),requestAnimationFrame:f=>raf.push(f),
  IntersectionObserver:class{constructor(cb){this.cb=cb;io=this;this.seen=[];}observe(x){this.seen.push(x);}unobserve(x){this.seen=this.seen.filter(y=>y!==x);}}};
 const c={lang:0,h:el,icon:n=>({icon:n}),svg:(markup,attrs)=>{let html=markup,n=0;const p={attrs,isConnected:true,writes:()=>n,get innerHTML(){return html;},set innerHTML(v){html=v;n++;}};pics.push(p);return p;}};
 return {c,win,pics,frame(t){const r=raf;raf=[];r.forEach(f=>f(t));return r.length;},show(p,on=true){io.cb([{target:p,isIntersecting:on}]);},get waiting(){return raf.length;}};
}
test('an exercise with an animation gets a picture, one without gives null (the number stays)',()=>{
 const w=world();assert.match(O.thumb(w.c,'plank',{win:w.win}).cls,/oef-beeld/);
 assert.equal(O.thumb(w.c,{exercise:'eigen-ding-zonder-animatie',label:'Eigen ding'},{win:w.win}),null);
});
test('done: a tick over the animation, also said in words; not done: no tick',()=>{
 const w=world(),a=O.thumb(w.c,'plank',{win:w.win,done:'klaar'}),b=O.thumb(w.c,'plank',{win:w.win});
 assert.match(a.cls,/klaar/);assert.ok(JSON.stringify(a.kids.map(k=>k.kids)).includes('vink'));assert.match(text(a),/klaar/);
 assert.doesNotMatch(b.cls,/klaar/);assert.equal(text(b),'');
});
test('only animations on screen move, with one shared timer',()=>{
 const w=world();for(let i=0;i<30;i++)O.thumb(w.c,'dip',{win:w.win});O.thumb(w.c,'squat',{win:w.win});
 assert.equal(w.waiting,0,'nothing on screen yet: no timer');
 w.show(w.pics[0]);assert.equal(w.waiting,1);w.show(w.pics[1]);assert.equal(w.waiting,1);
 for(let t=0;t<2000;t+=100)assert.equal(w.frame(t),1);
 assert.ok(w.pics[0].writes()>0);assert.equal(w.pics[5].writes(),0);
 w.show(w.pics[0],false);w.show(w.pics[1],false);w.frame(2100);assert.equal(w.waiting,0,'all out of sight: the timer stops');
});
test('a redraw goes on where the movement was, and old pictures are let go',()=>{
 const w=world();O.thumb(w.c,'dip',{win:w.win});w.show(w.pics[0]);w.frame(1700);
 w.pics[0].isConnected=false;O.thumb(w.c,'dip',{win:w.win});w.show(w.pics[1]);w.frame(1701);w.frame(1702);
 assert.equal(w.pics[1].innerHTML,w.pics[0].innerHTML);const n=w.pics[0].writes();w.frame(3000);assert.equal(w.pics[0].writes(),n);
});
test('reduced motion: a still picture without a timer',()=>{
 const w=world(true);O.thumb(w.c,'dip',{win:w.win});assert.equal(w.waiting,0);
});
test('the training list uses it and keeps the number as a fallback',()=>{
 const js=fs.readFileSync(path.join(__dirname,'screens.js'),'utf8'),css=fs.readFileSync(path.join(__dirname,'ui.css'),'utf8');
 assert.match(js,/O\?\.thumb\?\.\(c,e,\{done:all\?t\(c,'done'\):null\}\)\|\|h\('span',all\?'nr ja':'nr'/);
 assert.match(css,/\.lm \.oef-beeld\{/);
});
