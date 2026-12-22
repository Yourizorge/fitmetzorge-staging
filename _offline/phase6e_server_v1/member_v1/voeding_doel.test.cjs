'use strict';
// Voeding zonder dagdoel (testklanten 2026-12-22): geen "x van 0 kcal"; Vandaag en Voeding tonen hetzelfde eiwitdoel.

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
function ctx(goal){
 const doc=fakeDoc(),{h,icon,svg}=K.dom(doc);
 const state={records:[],active:{training:{sessions:[]},nutrition:{meals:[]}},foodSummary:{totals:{energy:450000,protein:30000,carb:0,fat:0},goal:{totals:goal}}};
 const c={h,icon,svg,K,lang:0,view:{state},d:{member:{today:'2026-12-18',goals:{water:2000,steps:8000},water:{},steps:{},sore:{},body:[],log:{}},billing:null},route:{},input:{},
  img:{logo:'/l.png',ai:'/a.webp',youri:'/y.webp'},initial:'S',firstName:'Sam',store:{},mem(k){return this.store[k]||(this.store[k]={});},go:()=>{},toast:()=>{},rerender:()=>{},mealBusy:()=>false};
 return c;
}
const text=nodes=>[].concat(nodes).map(n=>n.textContent||'').join(' ');
test('no nutrition goal: the ring shows what you ate, without "van 0 kcal", and how to set a goal',()=>{
 const c=ctx({});
 const t=text(S.voeding(c));
 assert.ok(!/van 0 kcal/.test(t),t.slice(0,300));
 assert.ok(t.includes('450'));assert.ok(t.includes(S.t(c,'noGoal')));
});
test('with a goal the ring shows it; Vandaag shows the same protein goal as Voeding',()=>{
 const c=ctx({energy:2000000,protein:110000,carb:0,fat:0});
 assert.ok(text(S.voeding(c)).includes('van 2.000 kcal'));
 assert.ok(text(S.voeding(c)).includes('30 / 110 g'));
 assert.ok(text(S.vandaag(c)).includes('/ 110 g'));
});
