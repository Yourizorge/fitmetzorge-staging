'use strict';
// Testronde 4: a new member without a schema does not see the sample "Training A · maandag" (helpers as r3_lid.test.cjs).
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
function fakeDoc(){
 class Node{
  constructor(tag){this.nodeType=1;this.tagName=String(tag).toUpperCase();this.attrs={};this.children=[];this.listeners={};this.className='';this._text='';this.style={};}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='value')this._value=String(v);}
  getAttribute(k){return this.attrs[k]??null;}
  addEventListener(e,f){(this.listeners[e]=this.listeners[e]||[]).push(f);}
  append(...kids){for(const k of kids)this.children.push(k);}
  set textContent(v){this._text=String(v);this.children=[];}
  get textContent(){return this._text+this.children.map(c=>c.textContent??'').join('');}
  set innerHTML(v){this._html=v;}
  get innerHTML(){return this._html||'';}
  get value(){return this._value??'';}
  set value(v){this._value=String(v);}
  closest(){return null;}
  all(pred,out=[]){if(pred(this))out.push(this);for(const c of this.children)if(c instanceof Node)c.all(pred,out);return out;}
  fire(e,extra={}){const ev={target:this,currentTarget:this,preventDefault(){},...extra};return Promise.all((this.listeners[e]||[]).map(f=>f(ev)));}
 }
 class Text{constructor(t){this.nodeType=3;this.textContent=String(t);}}
 return {createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t),createTextNode:t=>new Text(t),Node};
}
const K=require('./kit.js'),S=require('./screens.js'),RC=require('./records.js'),U=require('./uitleg.js'),H=require('./herinneringen.js');
const TODAY='2026-12-18'; // a Friday
const find=(n,pred)=>[].concat(n).filter(Boolean).flatMap(x=>x.all?x.all(pred):[]);
const text=n=>[].concat(n).filter(Boolean).map(x=>x.textContent||'').join(' ');
function ctx({lang=0,d={},sets=15,log={}}={}){
 const doc=fakeDoc(),{h,icon,svg}=K.dom(doc);
 const exercises=[{slug:'goblet-squat',sets,reps:{min:8,max:10},rest:90,load:30}];
 const plans={training:{id:'own-a',name:'Mijn schema',source:'zelf',days:[{day:'fri',exercises}]},nutrition:null};
 const base={version:3,state:{records:[],active:{training:{sessions:[]},nutrition:{meals:[]}},foodSummary:{totals:null,goal:{totals:{}}},preferences:{language:'nl',theme:'dark',units:'metric'}}};
 const state=K.overlay(base,log,TODAY,plans).state;
 const store={},calls=[],went=[];
 const c={h,icon,svg,K,lang,doc,view:{state},d:{member:{today:TODAY,goals:{},water:{},steps:{},sore:{},body:[],log,plans},...d},route:{a:'own:own-a:fri',b:'0'},input:{},
  img:{logo:'/l.png',ai:'/a.webp',youri:'/y.webp'},initial:'S',firstName:'Fleur',mem:k=>store[k]||(store[k]={}),go:x=>went.push(x),toast:()=>{},rerender:()=>{},
  startRest:()=>{},stopRest:()=>{},restNode:()=>h('div'),classic:x=>went.push('classic:'+x),load:()=>{},req:async()=>({ok:true}),
  record:async()=>true,finish:async id=>{calls.push(['finish',id]);return true;}};
 return {c,store,calls,went};
}

test('6: a new member without a schema sees no sample workout ("Training A · maandag"); a PT client still sees Youri\'s plan',()=>{
 const {c}=ctx();c.d.member.plans={training:null,nutrition:null};
 const s=text(S.vandaag(c));assert.doesNotMatch(s,/Training A|Benen & billen ·|goblet/i,s);
 const pt=ctx().c;pt.d.member.plans={training:null,nutrition:null};pt.d.member.client=true;
 assert.match(text(S.vandaag(pt)),/Benen & billen|Training A/);
});
