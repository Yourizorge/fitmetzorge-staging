'use strict';
// Privacyverzoek (AVG, R7 wissen) on Eigenaar → App-leden: owner download/delete with extra confirmation, log without names.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const OP=require('./privacy.js');
// A tiny DOM: enough for createElement/append/textContent/listeners.
function fakeDoc(){
 const make=tag=>{const n={tag,children:[],attrs:{},listeners:{},className:'',hidden:false,_t:'',value:'',checked:false,disabled:false,isConnected:true,
  set textContent(v){this._t=String(v);this.children=[];},get textContent(){return this._t+this.children.map(c=>c.textContent).join(' ');},
  append(...k){this.children.push(...k);},remove(){this.removed=true;},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},
  addEventListener(e,f){(this.listeners[e]||=[]).push(f);},click(){},focus(){},classList:{add(){},remove(){}}};return n;};
 return {createElement:make,body:make('body')};
}
const all=(n,f,out=[])=>{if(f(n))out.push(n);for(const c of n.children||[])all(c,f,out);return out;};
const btn=(n,re)=>all(n,x=>x.tag==='button'&&re.test(x._t))[0];
const fire=async(n,e='click')=>{for(const f of n.listeners[e]||[])await f();};
const OWN='18000000-0000-4000-8000-0000000000a1';
function rig(answers={}){
 const doc=fakeDoc(),calls=[],saved=[];
 const win={Blob:function(p,o){this.p=p;this.type=o.type;},URL:{createObjectURL:b=>{saved.push(b);return 'blob:x';},revokeObjectURL(){}},setTimeout:f=>f(),document:doc};
 const call=async(op,input={})=>{calls.push([op,input]);const a=answers[op]??{ok:true};const r=typeof a==='function'?a(input):a;if(!r||r.ok===false)throw Object.assign(Error(r?.code),{code:r?.code});return r;};
 const host=doc.createElement('div');
 const p=OP.create({doc,call,win,members:[{member:OWN,name:'Anna Test',plan:'Free'}]});
 return {doc,calls,saved,host,p};
}
// R11 security (scan F3): downloading also needs the tick that the member asked for it himself (request:true);
// the file never holds the fotocheck photos, and the text says so.
test('download: needs the tick; then owner_privacy_export with request:true, saved as a file',async()=>{
 const s=rig({owner_privacy_log:{ok:true,rows:[]},owner_privacy_export:{ok:true,file:'f.json',data:{format:'fitmetzorge-gegevens-v1'}}});
 const sec=await s.p.render(s.host);const sel=all(sec,x=>x.tag==='select')[0];
 assert.equal(btn(sec,/Gegevens downloaden/).disabled,true,'nothing chosen yet');
 sel.value=OWN;await fire(sel,'change');
 const tick=all(sec,x=>x.tag==='input'&&x.type==='checkbox'&&x.className==='op-dl-vink')[0];assert.ok(tick,'a tick for the download');
 assert.match(all(sec,x=>x.className==='op-vink op-dl')[0].textContent,/Dit lid heeft hier zelf om gevraagd/);
 await fire(btn(sec,/Gegevens downloaden/));
 assert.ok(!s.calls.some(c=>c[0]==='owner_privacy_export'),'no tick: nothing sent');assert.equal(s.saved.length,0);
 assert.match(sec.textContent,/Vink eerst aan/);
 tick.checked=true;await fire(btn(sec,/Gegevens downloaden/));
 assert.deepEqual(s.calls.at(-1),['owner_privacy_export',{member:OWN,request:true}]);assert.equal(s.saved.length,1);
 assert.match(sec.textContent,/staat in je downloads/);assert.match(sec.textContent,/fotocheck/);assert.match(sec.textContent,/Nog geen verwijderingen/);
 tick.checked=true;sel.value='';await fire(sel,'change');assert.equal(tick.checked,false,'another choice clears the tick');
});
test('delete: needs the tick and the word; then owner_privacy_delete with request:true',async()=>{
 const s=rig({owner_privacy_log:{ok:true,rows:[]},owner_privacy_delete:{ok:true,complete:true,missing:[]}});
 const sec=await s.p.render(s.host);const sel=all(sec,x=>x.tag==='select')[0];sel.value=OWN;await fire(sel,'change');
 await fire(btn(sec,/^Account verwijderen$/));
 const box=all(sec,x=>x.className==='op-bevestig')[0];assert.equal(box.hidden,false);assert.match(box.textContent,/7 jaar/);
 await fire(btn(sec,/Definitief verwijderen/));assert.ok(!s.calls.some(c=>c[0]==='owner_privacy_delete'),'no tick, no word: nothing sent');
 all(box,x=>x.tag==='input'&&x.type==='checkbox')[0].checked=true;all(box,x=>x.tag==='input'&&x.type==='text')[0].value='verwijder';
 await fire(btn(sec,/Definitief verwijderen/));
 assert.deepEqual(s.calls.find(c=>c[0]==='owner_privacy_delete'),['owner_privacy_delete',{member:OWN,confirm:'verwijder',request:true}]);
 const again=s.host.children.at(-1);assert.match(again.textContent,/Het account van Anna Test is verwijderd/);
 assert.ok(!all(again,x=>x.tag==='option').some(o=>o.value===OWN),'deleted member gone from the list');
});
test('log lines name no one and say what is still open',()=>{
 const line=OP.logLine({at:Date.parse('2026-12-23T10:00:00Z'),actor:OWN,by:'automatisch',missing:['login']});
 assert.match(line,/…000000a1/);assert.match(line,/automatisch/);assert.match(line,/Supabase/);
 assert.match(OP.logLine({at:1798000000000,actor:OWN,by:'lid',missing:[]}),/helemaal klaar/);
 assert.match(fs.readFileSync(path.join(__dirname,'ui.js'),'utf8'),/FMZOwnerPrivacy\.create/);
});
test('delete: an open payment or an unfinished delete is said plainly',async()=>{
 const go=async answer=>{const s=rig({owner_privacy_log:{ok:true,rows:[]},owner_privacy_delete:answer});
  const sec=await s.p.render(s.host);const sel=all(sec,x=>x.tag==='select')[0];sel.value=OWN;await fire(sel,'change');await fire(btn(sec,/^Account verwijderen$/));
  const box=all(sec,x=>x.className==='op-bevestig')[0];all(box,x=>x.tag==='input'&&x.type==='checkbox')[0].checked=true;all(box,x=>x.tag==='input'&&x.type==='text')[0].value='VERWIJDER';
  await fire(btn(sec,/Definitief verwijderen/));return s.host.children.at(-1).textContent;};
 assert.match(await go({ok:false,code:'payment_open'}),/betaling open.*niets verwijderd/);
 const t=await go({ok:true,complete:false,missing:['database','login']});
 assert.match(t,/nog niet helemaal verwijderd/);assert.match(t,/Supabase/);assert.doesNotMatch(t,/Anna Test is verwijderd/);
});
