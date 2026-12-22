'use strict';
// #eigenaar/week with the PT-assistent: "N concepten wachten", per client the concepts with Versturen / Aanpassen /
// Weggooien and Accepteren / Weggooien for an adjustment. A tiny fake DOM: enough for clicks and text.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const LW=require('./ledenweek.js');
function fakeDoc(){
 const node=tag=>{const n={tag,children:[],attrs:{},listeners:{},textContent:'',className:'',hidden:false,disabled:false,value:'',parent:null,
  append(...c){for(const x of c){x.parent=n;n.children.push(x);}},
  replaceChildren(...c){n.children=[];n.append(...c);},
  remove(){if(n.parent)n.parent.children=n.parent.children.filter(x=>x!==n);n.parent=null;},
  setAttribute(k,v){n.attrs[k]=String(v);},getAttribute(k){return n.attrs[k];},
  addEventListener(e,f){(n.listeners[e]||=[]).push(f);},
  focus(){},querySelector(sel){return all(n).find(x=>x!==n&&x.tag===sel)||null;}};return n;};
 return {createElement:node};
}
const all=n=>[n,...n.children.flatMap(all)];
const text=n=>(n.textContent||'')+n.children.map(text).join('');
const byText=(root,t,tag='button')=>all(root).find(x=>x.tag===tag&&x.textContent===t&&!x.hidden);
const fire=async(n,e='click')=>{for(const f of n.listeners[e]||[])await f({preventDefault(){}});await new Promise(r=>setImmediate(r));};
const A='1f000000-0000-4000-8000-000000000001',B='1f000000-0000-4000-8000-000000000002';
const OVERVIEW={ok:true,today:'2026-12-22',week:'2026-W51',monday:false,attention:[],
 members:[{member:A,name:'Anna',consent:true,color:'groen',reasons:[],line:'',lastActive:'2026-12-21',trained:3,planned:3,checkin:null},
  {member:B,name:'Bram',consent:true,color:'groen',reasons:[],line:'',lastActive:'2026-12-21',trained:3,planned:3,checkin:null}]};
const DRAFT={id:'pa1',kind:'checkin',week:'2026-W51',at:1,lang:'nl',summary:'Zware week, energie laag.',message:'Hoi! Rustig aan deze week.',msg:'open',
 adjust:[{index:0,soort:'licht',kind:'adjust_training',text:'Tijd voor een lichtere week.',plan:'Drie dagen',state:'open'}]};
function rig(assist){
 const calls=[];let state=structuredClone(assist);
 const call=async(op,input={})=>{calls.push([op,input]);
  if(op==='owner_week_overview')return OVERVIEW;
  if(op==='assistent_read')return state;
  if(op==='assistent_oefen'){state={...state,waiting:state.waiting+1};return state;}
  return {ok:true};};
 const doc=fakeDoc(),host=doc.createElement('div');
 const ui=LW.create({doc,call,errText:()=>'fout',head:(h,t)=>{const x=doc.createElement('h1');x.textContent=t;h.append(x);}});
 return {ui,host,calls,doc};
}

test('top: "N concepten wachten"; per client summary + draft; no consent: "Assistent staat uit: geen toestemming"',async()=>{
 const {ui,host}=rig({ok:true,on:true,waiting:1,practice:false,members:[{member:A,name:'Anna',state:'aan',drafts:[DRAFT]},{member:B,name:'Bram',state:'geen_toestemming',drafts:[]}]});
 await ui.page(host);
 const t=text(host);
 assert.match(t,/1 concept wacht/);assert.match(t,/Zware week, energie laag\./);assert.match(t,/Hoi! Rustig aan deze week\./);
 assert.match(t,/Tijd voor een lichtere week\./);assert.match(t,/Assistent staat uit: geen toestemming/);
 assert.equal(byText(host,'Oefen: maak concept voor Sanne Proef'),undefined,'no practice button outside practice mode');
 assert.equal(LW.T.waiting(3),'3 concepten wachten');assert.equal(LW.T.waiting(0),'Geen concepten die wachten');
});

test('Versturen sends the draft as is; Aanpassen opens the text to edit, then sends the edited text; Weggooien',async()=>{
 const one={ok:true,on:true,waiting:1,practice:false,members:[{member:A,name:'Anna',state:'aan',drafts:[DRAFT]}]};
 let r=rig(one);await r.ui.page(r.host);
 await fire(byText(r.host,'Versturen'));
 assert.deepEqual(r.calls.find(c=>c[0]==='assistent_send'),['assistent_send',{member:A,id:'pa1',text:'Hoi! Rustig aan deze week.'}]);
 r=rig(one);await r.ui.page(r.host);
 await fire(byText(r.host,'Aanpassen'));
 const ta=all(r.host).find(x=>x.tag==='textarea');assert.equal(ta.value,'Hoi! Rustig aan deze week.');
 ta.value='Hoi Anna, neem rust.';await fire(ta,'input');
 await fire(all(r.host).find(x=>x.tag==='form'),'submit');
 assert.deepEqual(r.calls.find(c=>c[0]==='assistent_send')[1],{member:A,id:'pa1',text:'Hoi Anna, neem rust.'});
 r=rig(one);await r.ui.page(r.host);
 const gooi=all(r.host).filter(x=>x.tag==='button'&&x.textContent==='Weggooien');
 await fire(gooi[0]);
 assert.deepEqual(r.calls.find(c=>c[0]==='assistent_discard')[1],{member:A,id:'pa1',part:'msg',index:null});
 await fire(gooi[1]);
 assert.deepEqual(r.calls.filter(c=>c[0]==='assistent_discard')[1][1],{member:A,id:'pa1',part:'adjust',index:0});
 await fire(byText(r.host,'Accepteren'));
 assert.deepEqual(r.calls.find(c=>c[0]==='assistent_accept')[1],{member:A,id:'pa1',index:0});
});

test('practice mode: the Oefen button makes a concept for Sanne Proef',async()=>{
 const {ui,host,calls}=rig({ok:true,on:true,waiting:0,practice:true,members:[]});
 await ui.page(host);
 await fire(byText(host,'Oefen: maak concept voor Sanne Proef'));
 assert.ok(calls.some(c=>c[0]==='assistent_oefen'));
 assert.match(text(host),/1 concept wacht/);
});

test('the assistant read failing (older server) does not break the week page; concepts never in localStorage',async()=>{
 const doc=fakeDoc(),host=doc.createElement('div');
 const ui=LW.create({doc,call:async op=>{if(op==='assistent_read')throw Object.assign(Error('x'),{code:'request_invalid'});return OVERVIEW;},errText:()=>'',head:()=>{}});
 await ui.page(host);assert.match(text(host),/Anna/);
 assert.doesNotMatch(fs.readFileSync(require.resolve('./ledenweek.js'),'utf8'),/localStorage|sessionStorage/);
});
