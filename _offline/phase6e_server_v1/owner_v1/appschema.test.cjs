'use strict';
// 2026-12-27: when Youri changed a client's schema, the cardio part and the explanation fell out on saving.
const test=require('node:test'),assert=require('node:assert/strict');
class Node{
 constructor(tag,doc){this.tagName=tag.toUpperCase();this.ownerDocument=doc;this.kids=[];this.l={};this.attrs={};this.value='';this.disabled=false;this.className='';this._t='';this.type='';this.rows=0;this.maxLength=0;}
 append(...k){this.kids.push(...k);}
 replaceChildren(...k){this.kids=[...k];}
 setAttribute(k,v){this.attrs[k]=String(v);}
 addEventListener(e,f){this.l[e]=f;}
 get textContent(){return this._t+this.kids.map(k=>k.textContent||'').join('');}
 set textContent(v){this._t=v;this.kids=[];}
 all(p,o=[]){if(p(this))o.push(this);for(const k of this.kids)if(k.all)k.all(p,o);return o;}
}
const doc={createElement:t=>new Node(t,doc),createTextNode:t=>({textContent:t})};
const A=require('./appschema.js'),tick=()=>new Promise(r=>setImmediate(r));
const plan=()=>({id:'p1',name:'Schema',source:'trainer',since:1,about:'Uitleg',cardio:'Zondag 3000 m hardlopen',days:[{day:'tue',exercises:[{slug:'plank',sets:2,reps:{min:60,max:60},rest:90,load:null}]}]});
async function open(training){
 const saved=[],panel=new Node('div',doc);
 A.mount(panel,{member:'m',name:'Sam',call:async(op,data)=>{if(op==='owner_coach_plan_save')saved.push(data.plan);return {plans:{training,nutrition:null},consent:true};}});
 await tick();
 const btn=t=>panel.all(n=>n.tagName==='BUTTON'&&n.textContent===t)[0];
 btn(training?A.T.edit:A.T.make).l.click();
 const area=()=>panel.all(n=>n.tagName==='LABEL'&&n.textContent.startsWith(A.T.cardio))[0]?.kids[1];
 const kg=()=>panel.all(n=>n.tagName==='LABEL'&&n.textContent.startsWith(A.T.kg))[0]?.kids[1];
 return {saved,area,kg,save:async()=>{await btn(A.T.save('Sam')).l.click();await tick();}};
}
test('changing a schema keeps the cardio and the explanation',async()=>{
 const o=await open(plan());await o.save();
 assert.equal(o.saved[0].cardio,'Zondag 3000 m hardlopen');assert.equal(o.saved[0].about,'Uitleg');
 assert.deepEqual(Object.keys(o.saved[0]).sort(),['about','cardio','days','name']);
});
test('Youri can change the cardio, and an empty field takes it away',async()=>{
 const o=await open(plan());assert.equal(o.area().value,'Zondag 3000 m hardlopen');
 o.area().l.input({target:{value:' 2 x fietsen '}});await o.save();assert.equal(o.saved[0].cardio,'2 x fietsen');
 const e=await open(plan());e.area().l.input({target:{value:'  '}});await e.save();assert.equal('cardio' in e.saved[0],false);
});
test('Youri can set, change and take away a weight; the list shows it',async()=>{
 const o=await open(plan()),kg=()=>o.kg();assert.equal(kg().value,'');
 kg().l.input({target:{value:'7,5'}});await o.save();assert.equal(o.saved[0].days[0].exercises[0].load,7.5);
 const p=plan();p.days[0].exercises[0].load=12.5;const e=await open(p);assert.equal(e.kg().value,'12,5');assert.match(A.lines(p).join(),/12,5 kg/);
 e.kg().l.input({target:{value:''}});await e.save();assert.equal(e.saved[0].days[0].exercises[0].load,null);
});
test('the cardio shows in the list Youri reads',()=>assert.match(A.lines(plan()).join('\n'),/Cardio.*3000 m/));
