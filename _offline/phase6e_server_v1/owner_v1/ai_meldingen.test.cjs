'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const M=require('./ai_meldingen.js');
class N{constructor(t){this.tagName=t.toUpperCase();this.children=[];this.attrs={};this.l={};this._t='';this.parent=null;}
 append(...k){for(const c of k){c.parent=this;this.children.push(c);}}remove(){this.parent.children=this.parent.children.filter(x=>x!==this);}
 set textContent(v){this._t=String(v);this.children=[];}get textContent(){return this._t+this.children.map(c=>c.textContent).join(' ');}
 setAttribute(k,v){this.attrs[k]=v;}addEventListener(e,f){this.l[e]=f;}all(){return [this,...this.children.flatMap(c=>c.all())];}}
const doc={createElement:t=>new N(t)};
test('Youri ziet de gemelde tekst met reden en vinkt hem af',async()=>{
 let items=[{member:'m1',id:'a1',name:'Sanne',at:Date.UTC(2026,11,26),bron:'chat',reden:'gevaarlijk',tekst:'Doe 200 kg.',note:'Te zwaar',status:'open'}];const calls=[];
 const call=async(op,i)=>{calls.push([op,i]);if(op==='owner_ai_melding_klaar')items=[];return {ok:true,open:items.length,items};};
 const host=new N('main');await M.create({doc,call}).render(host);
 for(const w of [/Sanne: Gevaarlijk advies/,/Doe 200 kg\./,/Te zwaar/])assert.match(host.textContent,w);
 await host.all().find(x=>x.tagName==='BUTTON').l.click();
 assert.deepEqual(calls.find(c=>c[0]==='owner_ai_melding_klaar')[1],{member:'m1',id:'a1'});assert.doesNotMatch(host.textContent,/200 kg/);
});
test('niets gemeld: geen blok en geen taak; het dashboard en de Youri AI-pagina gebruiken deze module',async()=>{
 const host=new N('main');await M.create({doc,call:async()=>({ok:true,open:0,items:[]})}).render(host);assert.equal(host.children.length,0);
 assert.equal(M.task({open:0}),null);assert.equal(M.task({open:2}).text,'2 antwoorden van Youri AI gemeld door leden');
 const src=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8');assert.match(src,/FMZOwnerAiMeldingen\.task\(await call\('owner_ai_meldingen'\)\)/);assert.match(src,/FMZOwnerAiMeldingen\.create/);
});
