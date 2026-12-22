'use strict';
// Wensen testklanten 2026-12-22 op de schermen: Profiel (tekstgrootte, vriend uitnodigen), Vandaag/Training (thuis, inhalen),
// Voortgang (gewicht per week), Bezig (sterker worden).
function fakeDoc(){
 class Node{
  constructor(tag){this.nodeType=1;this.tagName=String(tag).toUpperCase();this.attrs={};this.children=[];this.listeners={};this.className='';this._text='';}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='value')this._value=String(v);}
  getAttribute(k){return this.attrs[k]??null;}
  addEventListener(e,f){(this.listeners[e]=this.listeners[e]||[]).push(f);}
  append(...kids){for(const k of kids)this.children.push(k);}
  replaceChildren(...kids){this.children=[...kids];}
  set textContent(v){this._text=String(v);this.children=[];}
  get textContent(){return this._text+this.children.map(c=>c.textContent??'').join('');}
  set innerHTML(v){this._html=v;}
  get innerHTML(){return this._html||'';}
  get value(){return this._value??'';}
  set value(v){this._value=String(v);}
  all(pred,out=[]){if(pred(this))out.push(this);for(const c of this.children)if(c instanceof Node)c.all(pred,out);return out;}
  fire(e,extra={}){const ev={target:this,currentTarget:this,preventDefault(){},...extra};return Promise.all((this.listeners[e]||[]).map(f=>f(ev)));}
 }
 class Text{constructor(t){this.nodeType=3;this.textContent=String(t);}}
 return {createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t),createTextNode:t=>new Text(t),Node};
}
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const K=require('./kit.js'),S=require('./screens.js'),W=require('./wensen.js');
globalThis.FMZMemberWensen=W;
const TODAY='2026-12-17'; // Thursday
const ex=(slug,load=60)=>({slug,sets:2,reps:{min:8,max:10},rest:90,load});
function ctx({member={},log={},days=[{day:'wed',exercises:[ex('barbell-bench-press')]},{day:'fri',exercises:[ex('squat',80)]}],route={},extra={}}={}){
 const doc=fakeDoc(),{h,icon,svg}=K.dom(doc),calls=[],toasts=[];
 const plans={training:{id:'own-a',name:'Mijn schema',source:'zelf',days},nutrition:null};
 const base={version:3,state:{records:[],active:{training:{sessions:[]},nutrition:{meals:[]}},foodSummary:{totals:null,goal:{totals:{}}},recovery:{rows:[]},preferences:{language:'nl',theme:'light',units:'metric'}}};
 const state=K.overlay(base,log,TODAY,plans).state;
 const c={h,icon,svg,K,doc,lang:0,view:{state},d:{member:{today:TODAY,goals:{water:2000,steps:8000},water:{},steps:{},sore:{},body:[],log,plans,...member},billing:null},route,input:{},
  img:{logo:'/l.png',ai:'/a.webp',youri:'/y.webp'},initial:'S',firstName:'Sam',store:{},mem(k){return this.store[k]||(this.store[k]={});},
  go:(...a)=>calls.push({go:a}),toast:(m,err)=>toasts.push({m,err}),rerender:()=>{},load:()=>{},startRest:()=>{},stopRest:()=>{},restNode:()=>h('div'),
  member:async(op,data)=>{calls.push({op,data});return true;},req:async(op)=>({ok:false,op}),prefs:async()=>{},consent:()=>{},classic:()=>{},logout:()=>{},
  record:async()=>true,textSize:'normaal',setTextSize:s=>calls.push({size:s}),...extra};
 return {c,calls,toasts};
}
const find=(nodes,pred)=>[].concat(nodes).flatMap(n=>n.all?n.all(pred):[]);
const text=nodes=>[].concat(nodes).map(n=>n.textContent||'').join(' ');
const button=(out,label)=>find(out,n=>n.tagName==='BUTTON'&&n.textContent===label)[0];

test('Profiel: text size Normaal / Groot / Extra groot; a tap sets it',async()=>{
 const {c,calls}=ctx({extra:{textSize:'groot'}});
 const out=S.profiel(c);
 const btns=find(out,n=>n.tagName==='BUTTON'&&n.attrs['data-size']);
 assert.deepEqual(btns.map(b=>[b.textContent,b.attrs['aria-pressed']]),[['Normaal','false'],['Groot','true'],['Extra groot','false']]);
 await btns[2].fire('click');
 assert.deepEqual(calls.filter(x=>x.size),[{size:'xgroot'}]);
});
test('Profiel: the existing invite block (growth_v1) is shown and built once',()=>{
 let made=0;globalThis.FMZGrowth={member:({host})=>{made++;host.append({nodeType:3,textContent:'Nodig een vriend uit'});return {destroy(){}};}};
 try{
  const {c}=ctx();
  assert.ok(text(S.profiel(c)).includes('Nodig een vriend uit'));
  S.profiel(c);assert.equal(made,1,'kept between repaints');
  let lang=null;globalThis.FMZGrowth.member=({host,language})=>{made++;lang=typeof language==='function'?language():language;host.append({nodeType:3,textContent:'Invite a friend'});return {destroy(){}};};
  c.lang=1;assert.ok(text(S.profiel(c)).includes('Invite a friend'));assert.equal(made,2,'built again in the new language');assert.equal(lang,1);
 }finally{delete globalThis.FMZGrowth;}
});
test('Vandaag and Training: the "15 minuten thuis, nu" button',()=>{
 const {c}=ctx();
 for(const out of [S.vandaag(c),S.training(c)]){
  const a=find(out,n=>n.tagName==='A'&&n.attrs.href===K.href('thuis'));
  assert.equal(a.length,1);assert.ok(text(a).includes('15 minuten thuis, nu'));}
 assert.equal(K.route('#lid/thuis').screen,'thuis');
});
test('Thuis: no jumps with a knee complaint; "Klaar" saves it as a workout of today',async()=>{
 const {c,calls}=ctx({member:{lowImpact:true}});
 const out=W.homeScreen(c,{kop:S.kop,card:(cc,cls,...k)=>cc.h('section','kaart '+cls,...k)});
 const t=text(out);
 assert.ok(t.includes(W.T.gentle[0]));assert.ok(!/star jump|stersprong/i.test(t)&&!/mountain|bergbeklimmer/i.test(t),t);
 await button(out,W.T.homeDone[0]).fire('click');
 assert.deepEqual(calls.find(x=>x.op),{op:'member_workout_done',data:{day:TODAY,workout:W.HOME_ID}});
 const {c:c2}=ctx({member:{}});assert.ok(/stersprong/i.test(text(W.homeScreen(c2,{kop:S.kop,card:(cc,cls,...k)=>cc.h('section',null,...k)}))));
});
test('Vandaag: yesterday missed -> Inhalen / Overslaan; Inhalen puts that workout first, marked as caught up',async()=>{
 const {c,calls}=ctx();
 let out=S.vandaag(c);
 assert.ok(text(out).includes('Gisteren gemist — vandaag inhalen?'));
 await button(out,'Inhalen').fire('click');
 assert.deepEqual(calls.find(x=>x.op),{op:'member_catchup',data:{workout:'own:own-a:wed',choice:'inhalen'}});
 const {c:c2}=ctx({member:{catchup:{workout:'own:own-a:wed',choice:'inhalen'}}});
 out=S.vandaag(c2);
 assert.ok(!text(out).includes('Gisteren gemist'));
 assert.ok(text(out).includes(W.T.caught[0]));
 const tr=S.training(c2);assert.ok(text(tr).includes(W.T.caught[0]));
 const {c:c3}=ctx({member:{catchup:{workout:'own:own-a:wed',choice:'overslaan'}}});
 assert.ok(!text(S.vandaag(c3)).includes('Gisteren gemist'));
});
test('Voortgang: weight per week with the note and a text alternative',()=>{
 const body=[{day:'2026-12-07',weight:80.2,waist:null,chest:null,hips:null},{day:'2026-12-09',weight:79.6,waist:null,chest:null,hips:null},{day:'2026-12-15',weight:79.1,waist:null,chest:null,hips:null}];
 const {c}=ctx({member:{body}});
 const out=S.voortgang(c);
 assert.ok(text(out).includes('Dagwaarden schommelen, het weekgemiddelde telt.'));
 const svgs=find(out,n=>n.attrs.role==='img'&&/Weekgemiddelde/.test(n.attrs['aria-label']||''));
 assert.equal(svgs.length,1);assert.match(svgs[0].attrs['aria-label'],/79,9 kg/);
});
test('Bezig: estimated max per week and the tip for next time (not with pain this week)',()=>{
 const log={'2026-12-10':{sets:{'own:old:wed:0:1':{load:60,reps:10,rpe:null,exercise:'barbell-bench-press'},'own:old:wed:0:2':{load:60,reps:10,rpe:null,exercise:'barbell-bench-press'}},done:[],meals:{}}};
 const {c}=ctx({log,route:{a:'own:own-a:wed',b:'0'}});
 let t=text(S.bezig(c));
 assert.ok(t.includes('Sterker worden'),t);assert.ok(t.includes('Volgende keer +2,5 kg'));
 const {c:c2}=ctx({log,route:{a:'own:own-a:wed',b:'0'},member:{sore:{'2026-12-15':9}}});
 t=text(S.bezig(c2));assert.ok(!t.includes('Volgende keer'),'no tip with pain this week');
});
test('the app serves wensen.js and ui.js applies the text size',()=>{
 const front=fs.readFileSync(path.join(__dirname,'..','durable_local_front.cjs'),'utf8');
 assert.ok(front.includes("'member_v1/wensen.js'"));
 assert.ok(front.indexOf("'member_v1/wensen.js'")<front.indexOf("'member_v1/ui.js'"),'before ui.js');
 const ui=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8');
 assert.match(ui,/dataset\.tekst/);
});
