'use strict';
// Loyaliteit + vriend uitnodigen (FMZGrowth.member) staat nu in Profiel van de ledenapp (wensen 2026-12-22):
// Engelse en Duitse leden zien geen Nederlandse tekst. Zonder taal blijft alles Nederlands (klassieke schermen).
const test=require('node:test'),assert=require('node:assert/strict');
const U=require('./ui.js');

function fakeDoc(){
 class Node{
  constructor(tag){this.tagName=String(tag).toUpperCase();this.children=[];this.attrs={};this.dataset={};this.style={};this.className='';this._text='';this.parent=null;}
  append(...k){for(const n of k){if(n&&typeof n==='object')n.parent=this;this.children.push(n);}}
  replaceChildren(...k){this.children=[];this.append(...k);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
  setAttribute(k,v){this.attrs[k]=String(v);}
  set textContent(v){this._text=String(v??'');this.children=[];}
  get textContent(){return this._text+this.children.map(c=>typeof c==='string'?c:c.textContent).join('');}
  all(out=[]){out.push(this);for(const c of this.children)if(typeof c==='object')c.all(out);return out;}
  querySelector(sel){const k=/^\[data-([a-z-]+)\]$/.exec(sel);if(!k)return null;const key=k[1].replace(/-([a-z])/g,(_,x)=>x.toUpperCase());return this.all().slice(1).find(n=>Object.hasOwn(n.dataset,key))||null;}
 }
 return {createElement:t=>new Node(t)};
}
const DATA={ok:true,code:'ABC123',news:[{form:'credit',percent:50},{form:'grant',days:14}],
 loyalty:{paying:true,counted:3,current:{weeksTrained:2},next:{step:6,percent:50,left:3}},referral:{canEnter:true,status:null}};
const settle=()=>new Promise(r=>setImmediate(r));
async function render(language,data=DATA){
 const doc=fakeDoc(),host=doc.createElement('div');
 U.member({document:doc,host,request:async op=>op==='growth_read'?data:{ok:false,code:'code_unknown'},...(language===undefined?{}:{language})});
 await settle();await settle();
 return {host,text:host.textContent,buttons:host.all().filter(n=>n.tagName==='BUTTON')};
}
// Typically Dutch words that must not show for an English or German member.
const DUTCH=/\b(van|nog|tot|korting|Gefeliciteerd|maand|weken|getraind|Nodig|vriend|Jouw|kopiëren|Delen|Heb je|gebruiken|Jullie|krijgen|allebei|dagen)\b/;

test('English member: the loyalty and invite card shows no Dutch',async()=>{
 const r=await render(()=>1);
 assert.doesNotMatch(r.text,DUTCH,r.text);
 assert.match(r.text,/Loyalty discount/);assert.match(r.text,/Invite a friend/);assert.match(r.text,/ABC123/);
 assert.match(r.text,/3 of 6 training months/);
});
test('German member: the loyalty and invite card shows no Dutch',async()=>{
 const r=await render(()=>2);
 assert.doesNotMatch(r.text,DUTCH,r.text);
 assert.match(r.text,/Treuerabatt/);assert.match(r.text,/Freund einladen/);
});
test('the language may also be a number; an error after "use code" is in that language too',async()=>{
 const r=await render(1);
 const use=r.buttons.find(b=>b.textContent==='Use code');assert.ok(use,'button in English');
 await use.onclick();await settle();
 assert.match(r.host.textContent,/This code does not exist\./);
});
test('without a language everything stays Dutch (classic screens, owner)',async()=>{
 const r=await render(undefined);
 assert.match(r.text,/Loyaliteitskorting/);assert.match(r.text,/Nodig een vriend uit/);
 assert.equal(U.progressLine({counted:3,next:{step:6,percent:50,left:3}},1),'3 of 6 training months · 3 to go until 50% discount');
 assert.equal(U.newsLine({form:'credit',percent:100},2),'Glückwunsch! Du hast einen Gratismonat verdient.');
 assert.equal(U.errorText('code_own',2),'Deinen eigenen Code kannst du nicht verwenden.');
});
test('every member text exists in nl, en and de',()=>{
 for(const [k,v] of Object.entries(U.W)){
  if(k==='errors'){for(const [e,x] of Object.entries(v))assert.ok(Array.isArray(x)&&x.length===3&&x.every(s=>typeof s==='string'&&s),e);continue;}
  assert.ok(Array.isArray(v)&&v.length===3&&v.every(s=>typeof s==='string'&&s),k);
 }
});
