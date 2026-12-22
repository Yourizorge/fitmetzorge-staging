'use strict';
// Owner screens for the wens-meldingen (2026-12-22): verzetverzoeken, PT stoppen, melding bij nieuwe accounts.
// Small DOM fake: enough to render and click; no browser.
const test=require('node:test'),assert=require('node:assert/strict');
function fakeDoc(){
 class N{constructor(t){this.tagName=t.toUpperCase();this.children=[];this.attrs={};this.listeners={};this._text='';this.className='';this.hidden=false;this.disabled=false;this.dataset={};this.parent=null;this.value='';}
  append(...k){for(const c of k){if(typeof c==='string'){const t=new N('#text');t._text=c;c=t;}c.parent=this;this.children.push(c);}}
  prepend(c){c.parent=this;this.children.unshift(c);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}
  set textContent(v){this._text=String(v);this.children=[];}get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
  setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k]??null;}
  addEventListener(e,f){(this.listeners[e]||=[]).push(f);}
  async fire(e,ev={preventDefault(){}}){for(const f of this.listeners[e]||[])await f(ev);}
  focus(){}
  all(){return [this,...this.children.flatMap(c=>c.all?c.all():[])];}
  querySelector(sel){const cls=sel.replace(/^\./,'');return this.all().slice(1).find(n=>sel.startsWith('.')?n.className.split(' ').includes(cls):n.tagName===sel.toUpperCase())||null;}
  querySelectorAll(sel){return this.all().slice(1).filter(n=>n.tagName===sel.toUpperCase());}}
 return {createElement:t=>new N(t),defaultView:{},N};
}
const buttons=n=>n.all().filter(x=>x.tagName==='BUTTON');
const byText=(n,t)=>buttons(n).find(b=>b.textContent.startsWith(t));

test('verzetverzoeken: Accepteren moves to the chosen time; Afwijzen needs a reason; dashboard task',async()=>{
 const V=require('./verzet.js'),doc=fakeDoc(),calls=[];
 let open=[{member:'m1',id:'v1',name:'Sanne',type:'Personal training',date:'2026-12-23',time:'10:00',options:[{date:'2026-12-24',time:'09:00'},{date:'2026-12-27',time:'11:00'}],note:'Ik moet werken',changed:false}];
 const call=async(op,input)=>{calls.push([op,input]);if(op==='verzet_lijst')return {ok:true,open};if(op==='verzet_accepteer'){open=[];return {ok:true};}if(op==='verzet_afwijzen'){open=[];return {ok:true};}};
 assert.deepEqual(V.task({open}),{kind:'verzet',key:null,text:'1 verzetverzoek wacht op je'});assert.equal(V.task({open:[]}),null);
 const host=doc.createElement('main'),ui=V.create({doc,call,errText:e=>e.code});
 await ui.render(host);
 assert.match(host.textContent,/Verzetverzoeken \(1\)/);assert.match(host.textContent,/Ik moet werken/);
 await byText(host,'Accepteren: zo 27 dec 11:00').fire('click');
 assert.deepEqual(calls.find(c=>c[0]==='verzet_accepteer')[1],{member:'m1',id:'v1',keuze:1});
 assert.match(host.textContent,/Verzet naar zo 27 dec 11:00\. Sanne krijgt een melding\./);
 open=[{...open[0]||{member:'m1',id:'v2',name:'Sanne',type:'PT',date:'2026-12-23',time:'10:00',options:[{date:'2026-12-24',time:'09:00'}],note:'',changed:false}}];
 const h2=doc.createElement('main');await V.create({doc,call,errText:e=>e.code}).render(h2);
 await byText(h2,'Afwijzen').fire('click');
 const form=h2.querySelector('form');await form.fire('submit');
 assert.equal(calls.filter(c=>c[0]==='verzet_afwijzen').length,0,'no reason: nothing sent');
 form.all().find(x=>x.tagName==='TEXTAREA').value='Dan ben ik op vakantie';await form.fire('submit');
 assert.deepEqual(calls.find(c=>c[0]==='verzet_afwijzen')[1],{member:'m1',id:'v2',reden:'Dan ben ik op vakantie'});
});
test('PT stoppen: asks first with the Abonnementen text, then owner_revoke on the live Personal Coaching grant',async()=>{
 const V=require('./verzet.js'),doc=fakeDoc(),calls=[];let said=null;
 const call=async(op,input)=>{calls.push([op,input]);if(op==='owner_overview')return {members:[{actor:'m1',grants:[{id:'g7',kind:'personal_coaching'}]}]};return {ok:true};};
 const host=doc.createElement('div');V.ptStop({doc,call,errText:e=>e.code,host,member:'m1',name:'Sanne',done:s=>{said=s;}});
 await byText(host,'PT stoppen').fire('click');
 assert.match(host.textContent,/Personal Coaching van Sanne stoppen\? Sanne is dan meteen geen PT-klant meer/);
 assert.equal(calls.some(c=>c[0]==='owner_revoke'),false,'nothing changes before the yes');
 await byText(host,'Ja, PT stoppen').fire('click');
 assert.deepEqual(calls.find(c=>c[0]==='owner_revoke')[1],{actor:'m1',grantId:'g7'});assert.equal(said,'Sanne is geen PT-klant meer.');
});
test('melding bij nieuwe accounts: Uit / Meteen / Dagoverzicht, stats line, events without e-mail',async()=>{
 const M=require('./meldingen_ui.js'),doc=fakeDoc(),calls=[];
 let prefs={mode:'direct',tijd:'20:00',push:false};
 const read=()=>({ok:true,prefs,times:['19:00','20:00'],today:{day:'2026-12-22',account:2,proef:1,betaald:0},stats:{line:'3 leden met Youri AI · AI-kosten deze maand €3,40 van €150'},
  log:[{kind:'account',label:'Nieuw lid',name:'Sanne',at:Date.parse('2026-12-22T09:05:00Z')}],push:{key:null,devices:0}});
 const call=async(op,input)=>{calls.push([op,input]);if(op==='eigenaar_meldingen_set')prefs={...input};return read();};
 const host=doc.createElement('main');await M.create({doc,call,errText:()=>'x'}).render(host);
 assert.match(host.textContent,/Vandaag: 2 nieuwe accounts, 1 proef gestart, 0 betaald\./);
 assert.match(host.textContent,/3 leden met Youri AI · AI-kosten deze maand €3,40 van €150/);
 assert.match(host.textContent,/Nieuw lid: Sanne/);assert.match(host.textContent,/nog niet ingesteld op de server/);
 const sel=host.all().find(x=>x.tagName==='SELECT');sel.value='dag';await sel.fire('change');
 assert.deepEqual(calls.at(-2),['eigenaar_meldingen_set',{mode:'dag',tijd:'20:00',push:false}]);
 assert.ok(host.all().filter(x=>x.tagName==='SELECT').length===2,'dag: the time choice appears');
});
