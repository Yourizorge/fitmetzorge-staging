'use strict';
// Bezig (sets loggen), testklanten 2026-12-22: lege set niet stil opslaan, RPE per set, "vorige keer" per set.

function fakeDoc(){
 class Node{
  constructor(tag){this.nodeType=1;this.tagName=String(tag).toUpperCase();this.attrs={};this.children=[];this.listeners={};this.className='';this._text='';}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='value')this._value=String(v);}
  getAttribute(k){return this.attrs[k]??null;}
  addEventListener(e,f){(this.listeners[e]=this.listeners[e]||[]).push(f);}
  append(...kids){for(const k of kids)this.children.push(k);}
  set textContent(v){this._text=String(v);this.children=[];}
  get textContent(){return this._text+this.children.map(c=>c.textContent??'').join('');}
  set innerHTML(v){this._html=v;}
  get name(){return this.attrs.name;}
  get value(){return this._value??'';}
  set value(v){this._value=String(v);}
  all(pred,out=[]){if(pred(this))out.push(this);for(const c of this.children)if(c instanceof Node)c.all(pred,out);return out;}
  fire(e,extra={}){const ev={target:this,currentTarget:this,preventDefault(){},...extra};return Promise.all((this.listeners[e]||[]).map(f=>f(ev)));}
 }
 class Text{constructor(t){this.nodeType=3;this.textContent=String(t);}}
 return {createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t),createTextNode:t=>new Text(t),Node};
}
const test=require('node:test'),assert=require('node:assert/strict');
const K=require('./kit.js'),S=require('./screens.js');
const TODAY='2026-12-18'; // a Friday
const ex=(slug,load=60)=>({slug,sets:2,reps:{min:8,max:10},rest:90,load});
function ctx({log={},exercises=[ex('barbell-bench-press')]}={}){
 const doc=fakeDoc(),{h,icon,svg}=K.dom(doc);
 const plans={training:{id:'own-a',name:'Mijn schema',source:'zelf',days:[{day:'fri',exercises}]},nutrition:null};
 const base={version:3,state:{records:[],active:{training:{sessions:[]},nutrition:{meals:[]}},foodSummary:{totals:null,goal:{totals:{}}}}};
 const state=K.overlay(base,log,TODAY,plans).state;
 const calls=[],toasts=[];
 const c={h,icon,svg,K,lang:0,view:{state},d:{member:{today:TODAY,goals:{},water:{},steps:{},sore:{},body:[],log,plans}},route:{a:'own:own-a:fri',b:'0'},input:{},
  img:{logo:'/l.png',ai:'/a.webp',youri:'/y.webp'},initial:'S',firstName:'Sam',store:{},
  mem(k){return this.store[k]||(this.store[k]={});},go:()=>{},toast:(m,err)=>toasts.push({m,err}),rerender:()=>{},startRest:()=>{},stopRest:()=>{},restNode:()=>h('div'),
  record:async(id,a)=>{calls.push({id,a});return true;}};
 return {c,calls,toasts};
}
const find=(nodes,pred)=>[].concat(nodes).flatMap(n=>n.all?n.all(pred):[]);
const text=nodes=>[].concat(nodes).map(n=>n.textContent||'').join(' ');
const inputs=out=>find(out,n=>n.tagName==='INPUT');
const tick=(out,i)=>find(out,n=>n.tagName==='BUTTON'&&String(n.attrs['aria-label']||'').startsWith(S.t({lang:0},'recordSet')))[i];

test('an empty set is not saved silently: the member is asked to fill it in',async()=>{
 const {c,calls,toasts}=ctx();
 const out=S.bezig(c);
 await tick(out,0).fire('click');
 assert.deepEqual(calls,[]);assert.equal(toasts.length,1);assert.equal(toasts[0].m,S.t(c,'fillSet'));
});
test('reps without weight while weight is planned: asked too; typed values are saved without a made-up RPE',async()=>{
 const {c,calls,toasts}=ctx();
 let out=S.bezig(c);
 const [load,reps]=inputs(out);
 reps.value='8';await reps.fire('input');
 await tick(out,0).fire('click');
 assert.deepEqual(calls,[]);assert.equal(toasts.at(-1).m,S.t(c,'fillSet'));
 load.value='62,5';await load.fire('input');
 await tick(out,0).fire('click');
 assert.deepEqual(calls,[{id:'own:own-a:fri:0:1',a:{load:62.5,reps:8,rir:null,rpe:null}}]);
});
test('a bodyweight exercise has no kg field and saves reps only',async()=>{
 const {c,calls}=ctx({exercises:[ex('pushups',null)]});
 const out=S.bezig(c);
 const ins=inputs(out);
 assert.equal(ins.length,2); // one reps field per set
 assert.ok(!/\bkg\b/.test(text(find(out,n=>n.className==='setkop'||n.attrs?.class==='setkop'))));
 ins[0].value='12';await ins[0].fire('input');
 await tick(out,0).fire('click');
 assert.deepEqual(calls,[{id:'own:own-a:fri:0:1',a:{load:null,reps:12,rir:null,rpe:null}}]);
});
test('core exercises and dips: a kg field that may stay empty (Youri 2026-12-27)',async()=>{
 for(const slug of ['crunches','dips-triceps-version','plank']){
  const {c,calls,toasts}=ctx({exercises:[ex(slug,null)]}),out=S.bezig(c),ins=inputs(out);
  assert.equal(ins.length,4,slug+': kg and reps per set');assert.ok(text(out).includes(S.t(c,'kgOptional')),slug);
  ins[1].value='12';await ins[1].fire('input');await tick(out,0).fire('click');
  ins[2].value='7,5';await ins[2].fire('input');ins[3].value='10';await ins[3].fire('input');await tick(out,1).fire('click');
  assert.deepEqual(calls.map(x=>[x.a.load,x.a.reps]),[[null,12],[7.5,10]],slug);assert.equal(toasts.length,0);
 }
 const {c,calls}=ctx({exercises:[ex('crunches',null)]}),out=S.bezig(c),ins=inputs(out);
 ins[0].value='0';await ins[0].fire('input');ins[1].value='12';await ins[1].fire('input');await tick(out,0).fire('click');
 assert.equal(calls[0].a.load,null,'0 kg is no weight');
});
test('effort is asked once per exercise, after the last set (Youri 2026-12-27)',async()=>{
 const set=(reps,rpe=null)=>({load:60,reps,rpe,exercise:'barbell-bench-press'}),k='own:own-a:fri:0:';
 const day=sets=>({[TODAY]:{sets,done:[],meals:{}}}),picks=o=>find(o,n=>n.tagName==='BUTTON'&&/^Zwaarte \d+ van 10/.test(n.attrs['aria-label']||''));
 assert.equal(picks(S.bezig(ctx({log:day({[k+1]:set(9)})}).c)).length,0,'not after the first set');
 const {c,calls}=ctx({log:day({[k+1]:set(9),[k+2]:set(8)})}),out=S.bezig(c);
 assert.equal(find(out,n=>n.attrs?.role==='group'&&n.attrs['aria-label']===S.t(c,'howHard')).length,1,'one question');
 const eight=picks(out).filter(n=>/^Zwaarte 8 /.test(n.attrs['aria-label']));assert.equal(eight.length,1);
 await eight[0].fire('click');
 assert.deepEqual(calls,[{id:k+2,a:{load:60,reps:8,rir:null,rpe:8}}],'kept with the last set, weight and reps unchanged');
 // Chosen: one line that can be changed. Older logs with a score per set also show one line: the last one.
 const old=ctx({log:day({[k+1]:set(9,7),[k+2]:set(8,9)})});let o=S.bezig(old.c);assert.equal(picks(o).length,0);
 const change=find(o,n=>n.tagName==='BUTTON'&&n.attrs['aria-label']===S.t(old.c,'rpeChange'));assert.equal(change.length,1);
 assert.match(text(change),/Zwaarte 9 van 10/);
 await change[0].fire('click');o=S.bezig(old.c);assert.equal(picks(o).filter(n=>n.attrs['aria-pressed']==='true').length,1);
});
test('"vorige" box on the left of each set: what you did last time, one tap copies it (Youri 2026-12-27)',async()=>{
 const old=(slug,...sets)=>({'2026-12-11':{sets:Object.fromEntries(sets.map(([load,reps],i)=>['own:old:fri:0:'+(i+1),{load,reps,rpe:null,exercise:slug}])),done:[],meals:{}}});
 const box=o=>find(o,n=>n.tagName==='BUTTON'&&/(^| )vorig( |$)/.test(n.className));
 const {c,calls}=ctx({log:old('barbell-bench-press',[57.5,10],[57.5,9])}),out=S.bezig(c),b=box(out);
 assert.equal(b.length,2);assert.match(b[0].textContent,/57,5 kg.*10/);assert.match(b[1].textContent,/57,5 kg.*9/);
 assert.match(b[0].attrs['aria-label'],/57,5 kg × 10/);assert.ok(text(out).includes(S.t(c,'prevHead')));
 await b[0].fire('click');assert.deepEqual(calls,[],'copying fills in, it does not tick off');
 assert.deepEqual(inputs(out).slice(0,2).map(n=>n.value),['57.5','10']);
 await tick(out,0).fire('click');assert.deepEqual(calls,[{id:'own:own-a:fri:0:1',a:{load:57.5,reps:10,rir:null,rpe:null}}]);
 // Without weight: only the reps. A set you did not do last time has no box. No earlier training: no column at all.
 const bw=ctx({exercises:[ex('pushups',null)],log:old('pushups',[null,12])}),o=S.bezig(bw.c);assert.equal(box(o).length,1);
 await box(o)[0].fire('click');assert.equal(inputs(o)[0].value,'12');assert.doesNotMatch(box(o)[0].textContent,/kg/);
 const none=S.bezig(ctx().c);assert.equal(box(none).length,0);assert.ok(!text(none).includes(S.t(c,'prevHead')));
 // A ticked set keeps what was saved: the box still shows last time but cannot overwrite it.
 const log={...old('barbell-bench-press',[57.5,10]),[TODAY]:{sets:{'own:own-a:fri:0:1':{load:60,reps:8,rpe:null,exercise:'barbell-bench-press'}},done:[],meals:{}}};
 assert.ok('disabled' in box(S.bezig(ctx({log}).c))[0].attrs);assert.ok(!('disabled' in b[0].attrs));
});
// Testronde 4 (screenshots 35-37): an exercise you hold logs seconds, not reps; the rest bar never hides the next set;
// the play/pause button sits under the animation, not over the figure.
test('plank: the log column says seconds (NL/EN/DE) and "vorige keer" is in seconds',()=>{
 const O=require('./oefening.js'),Y=require('../youri_coach_v1/rules.cjs');
 assert.ok(O.timed({exercise:'plank'}));assert.ok(O.timed('side-bridge'));assert.ok(!O.timed('barbell-bench-press'));
 assert.deepEqual([...O.TIMED].sort(),[...Y.TIMED].sort(),'same list as Youri AI (seconds for holds)');assert.deepEqual([...O.TIMED].sort(),[...require('./coach.js').TIMED].sort());
 const plank={slug:'plank',sets:2,reps:{min:20,max:30},rest:60,load:null};
 for(const [lang,word,unit] of [[0,'Seconden','sec'],[1,'Seconds','sec'],[2,'Sekunden','Sek.']]){
  const {c}=ctx({exercises:[plank],log:{'2026-12-11':{sets:{'own:own-a:fri:0:1':{load:null,reps:25,rpe:null,exercise:'plank'}},done:[],meals:{}}}});c.lang=lang;
  const out=S.bezig(c),head=find(out,n=>/^setkop( |$)/.test(n.className))[0];
  assert.ok(head,'header (kg may stay empty, 2026-12-27)');assert.match(head.textContent,new RegExp(word));assert.doesNotMatch(head.textContent,/Reps|Herhalingen|Wdh/);
  const sec=inputs(out)[1];assert.match(sec.attrs['aria-label'],new RegExp(word,'i'));
  assert.match(find(out,n=>n.className==='vorig')[0].attrs['aria-label'],new RegExp('25 '+unit.replace('.','\\.')));}
 const {c}=ctx();assert.match(find(S.bezig(c),n=>n.className==='setkop')[0].textContent,/Herhalingen/);
});
test('rest bar: the page keeps room under it and the next set scrolls above it; pause button under the figure',()=>{
 const fs=require('node:fs'),css=fs.readFileSync(require.resolve('./ui.css'),'utf8'),ui=fs.readFileSync(require.resolve('./ui.js'),'utf8');
 assert.match(css,/\.lm-main:has\(\.rust\)\{[^}]*scroll-padding-bottom:\d{3}px/);
 assert.match(ui,/function startRest\(sec\)\{[^\n]*nextSet\(\)/);
 assert.match(css,/\.lm \.oef-podium\{[^}]*display:flex;flex-direction:column/);
 assert.match(css,/\.lm \.oef-speel\{position:static;align-self:flex-end/);
});
