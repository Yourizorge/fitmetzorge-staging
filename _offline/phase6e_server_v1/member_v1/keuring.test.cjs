'use strict';
// Schermen voor de keuring van Apple en Google (2026-12-26): meldknop, bronnen, historie, afspraken, tegoedmelding, bestand bewaren.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const K=require('./kit.js'),M=require('./melden.js'),B=require('./bronnen.js'),H=require('./historie.js'),P=require('./privacy.js');
class N{constructor(t){this.nodeType=1;this.tagName=t.toUpperCase();this.children=[];this.a={};this.l={};this.dataset={};this.style={};this._t='';}
 append(...k){for(const c of k){const n=c instanceof N?c:c&&c.nodeType?c:Object.assign(new N('#text'),{_t:String(c)});this.children.push(n);}}
 setAttribute(k,v){this.a[k]=String(v);}getAttribute(k){return this.a[k]??null;}addEventListener(e,f){this.l[e]=f;}removeAttribute(k){delete this.a[k];}
 set textContent(v){this._t=String(v);this.children=[];}get textContent(){return this._t+this.children.map(c=>c.textContent).join(' ');}
 set className(v){this.a.class=v;}get className(){return this.a.class||'';}set innerHTML(v){}
 all(){return [this,...this.children.flatMap(c=>c.all())];}}
const doc={createElement:t=>new N(t),createElementNS:(_,t)=>new N(t),createTextNode:t=>Object.assign(new N('#text'),{_t:String(t)})};
function ctx(over={}){const store={},calls=[],{h,icon,svg}=K.dom(doc);
 const c={K,h,icon:icon||(()=>new N('svg')),svg,lang:0,d:{},mem:k=>store[k]||(store[k]={}),rerender(){},toast:(...a)=>calls.push(['toast',...a]),req:async(op,i)=>{calls.push([op,i]);return {ok:true};},...over};return {c,calls,store};}
const kop=(c,o)=>c.h('header',null,c.h('h1',null,o.title));
const txt=out=>[].concat(out).map(n=>n.textContent).join(' ');
const btn=(n,re)=>n.all().find(x=>x.tagName==='BUTTON'&&re.test(x.textContent));
test('Meld dit antwoord: eerst een reden, dan versturen met de tekst; daarna bedankt',async()=>{
 const {c,calls}=ctx(),part=()=>M.part(c,{bron:'chat',key:'m1',tekst:'Doe 200 kg'});
 btn(part(),/./)?.l.click?.();part().l.click?.();
 const s=c.mem('melden').m1;assert.equal(s.open,true);
 await btn(part(),/Versturen/).l.click();assert.equal(calls[0][0],'toast');
 btn(part(),/Gevaarlijk advies/).l.click();await btn(part(),/Versturen/).l.click();
 assert.deepEqual(calls.find(x=>x[0]==='ai_meld')[1],{bron:'chat',reden:'gevaarlijk',tekst:'Doe 200 kg',note:''});assert.match(part().textContent,/Bedankt/);
 assert.equal(M.part(c,{bron:'chat',key:'x',tekst:' '}),null);
});
test('de meldknop staat bij elk soort AI-tekst, en de server kent dezelfde soorten',()=>{
 const src=f=>fs.readFileSync(path.join(__dirname,f),'utf8'),S=require('../youri_coach_v1/melden.cjs');
 for(const [f,b] of [['coach.js','chat'],['coach.js','voorstel'],['ai.js','voorstel'],['weekupdate.js','weekupdate'],['fotocheck.js','fotocheck'],['maaltijd.js','maaltijd']]){assert.ok(src(f).includes("bron:'"+b+"'"),b);assert.ok(S.BRONNEN.includes(b));}
 assert.deepEqual(M.T.redenen.map(r=>r[0]),[...S.REDENEN]);
});
test('Bronnen: elke bron heeft een https-link en er staat dat het geen medisch advies is, in drie talen',()=>{
 for(const lang of [0,1,2]){const {c}=ctx({lang}),out=B.screen(c,{kop}),links=out.flatMap(n=>n.all()).filter(x=>x.tagName==='A');
  assert.equal(links.length,B.GROEPEN.reduce((n,g)=>n+g.items.length,0));assert.ok(links.every(a=>/^https:\/\//.test(a.getAttribute('href'))&&a.getAttribute('rel')==='noopener'));
  assert.match(txt(out),[/geen medisch advies/,/not give medical advice/,/keinen medizinischen Rat/][lang]);}
});
test('Historie: laden, mislukt met opnieuw, leeg en dagen met sets; geen eindeloos laden na een fout',async()=>{
 let n=0,res={ok:false};const {c}=ctx({req:async()=>{n++;return res;}});
 assert.match(txt(H.historie(c,{kop})),/Laden/);await 0;await 0;assert.match(txt(H.historie(c,{kop})),/lukte niet/);H.historie(c,{kop});assert.equal(n,1);
 res={ok:true,days:[{day:'2026-12-16',done:true,sets:2,exercises:[{exercise:'bench-press',sets:[{load:60,reps:8},{load:null,reps:12}]}]}]};
 btn(H.historie(c,{kop})[1],/Opnieuw/).l.click();await 0;await 0;assert.match(txt(H.historie(c,{kop})),/Training afgerond · 2 sets.*60 kg × 8, 12 herhalingen/s);
});
test('Afspraken: alleen komende geplande afspraken',()=>{
 const {c}=ctx();c.d.agenda={today:'2026-12-26',rows:[{status:'planned',date:'2026-12-28',time:'10:00',end:'11:00',type:'PT',location:'Gym'},{status:'planned',date:'2026-12-20',time:'09:00',end:'10:00',type:'Oud',location:''},{status:'cancelled',date:'2026-12-29',time:'09:00',end:'10:00',type:'Weg',location:''}]};
 const s=txt(H.afspraken(c,{kop}));assert.match(s,/10:00–11:00/);assert.doesNotMatch(s,/Oud|Weg/);c.d.agenda={};assert.match(txt(H.afspraken(c,{kop})),/geen afspraken/);
});
test('Privacy in de iPhone-app: geen Google Play in beeld, en het bestand gaat via het deelvenster van iOS',async()=>{
 const shared=[];class F{constructor(b,n,o){this.name=n;this.type=o.type;}}
 const win={FMZWinkel:{inApp:()=>'apple',names:s=>s.replace(/App Store (en|of) Google Play/g,'App Store').replace(/Google Play/g,'App Store')},File:F,navigator:{canShare:()=>true,share:async x=>{shared.push(x);}}};
 const {c}=ctx({win,req:async()=>({ok:true,file:'mijn-gegevens.json',data:{a:1}})});c.d.billing={};
 const draw=()=>P.screen(c,{kop});assert.doesNotMatch(txt(draw()),/Google Play/);
 const dl=[].concat(draw()).flatMap(n=>n.all()).find(x=>x.tagName==='BUTTON'&&/Download|gegevens/i.test(x.textContent));await dl.l.click();await 0;await 0;
 const b=[].concat(draw()).flatMap(n=>n.all()).find(x=>x.tagName==='BUTTON'&&/Bestand bewaren/.test(x.textContent));assert.ok(b);await b.l.click();
 assert.equal(shared[0].files[0].name,'mijn-gegevens.json');
});
