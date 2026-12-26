'use strict';
// Testronde 3 (2026-12-22), eigenaarsschermen: oefening zoeken in het Nederlands, schema-waarschuwing,
// berichten, weeklabel, eenduidige cijfers, PT-code-tekst zonder rare tekens.
const test=require('node:test'),assert=require('node:assert/strict');
const W=require('./work.js');

test('schema-editor: zoeken op Nederlandse woorden en spiergroepen vindt oefeningen',()=>{
 for(const q of ['roeien','hurk','borst','bankdrukken','buik','opdrukken','squat','bench press']){
  const hits=W.zoek(q);assert.ok(hits.length>0,'niets gevonden voor '+q);
  for(const h of hits){assert.equal(typeof h.nl,'string');assert.equal(typeof h.en,'string');}
 }
 assert.ok(W.zoek('bankdrukken').some(h=>/bankdrukken/i.test(h.nl)));
 assert.ok(W.zoek('hurk').some(h=>/squat/i.test(h.en)));
 assert.ok(W.zoek('borst').some(h=>h.groep==='chest'));
 assert.ok(W.zoek('buik').some(h=>h.groep==='core'));
 // The name shown first starts with what was typed.
 assert.match(W.zoek('bankdrukken')[0].nl,/^bankdrukken/i);
 assert.deepEqual(W.zoek('a'),[]);
});

test('schema-editor: Nederlandse naam tonen, Engelse bibliotheeknaam opslaan',()=>{
 assert.equal(W.toonNaam('Barbell Squat'),'Squat met stang');
 assert.equal(W.toonNaam('Mijn eigen oefening'),'Mijn eigen oefening');
 assert.equal(W.bibNaam('Squat met stang'),'Barbell Squat');
 assert.equal(W.bibNaam('squat met stang'),'Barbell Squat');
 assert.equal(W.bibNaam('Barbell Squat'),'Barbell Squat');
 assert.equal(W.bibNaam('Mijn eigen oefening'),null);
});

function fakeDoc(){
 class N{constructor(t){this.tagName=t.toUpperCase();this.children=[];this.attrs={};this.listeners={};this._text='';this.className='';this.hidden=false;this.disabled=false;this.dataset={};this.parent=null;this.value='';this.style={setProperty(){}};}
  append(...k){for(let c of k){if(typeof c==='string'){const t=new N('#text');t._text=c;c=t;}c.parent=this;this.children.push(c);}}
  prepend(c){c.parent=this;this.children.unshift(c);}
  replaceChildren(...k){this.children=[];this._text='';this.append(...k);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}
  set textContent(v){this._text=String(v);this.children=[];}get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
  setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k]??null;}
  addEventListener(e,f){(this.listeners[e]||=[]).push(f);}
  async fire(e,ev={}){for(const f of this.listeners[e]||[])await f({preventDefault(){},stopPropagation(){},target:this,...ev});}
  get parentNode(){return this.parent;}
  focus(){}scrollIntoView(){}
  all(){return [this,...this.children.flatMap(c=>c.all?c.all():[])];}
  querySelector(sel){return this.querySelectorAll(sel)[0]||null;}
  querySelectorAll(sel){const cls=sel.startsWith('.')?sel.slice(1):null;return this.all().slice(1).filter(n=>cls?String(n.className).split(' ').includes(cls):n.tagName===sel.toUpperCase());}}
 return {createElement:t=>new N(t),createTextNode:t=>{const n=new N('#text');n._text=t;return n;},defaultView:{},body:new N('body'),N};
}
const buttons=n=>n.all().filter(x=>x.tagName==='BUTTON');
const byText=(n,t)=>buttons(n).find(b=>b.textContent.startsWith(t));

test('schema-editor: dag toevoegen en weer verwijderen is geen onopgeslagen wijziging',async()=>{
 const doc=fakeDoc(),host=doc.createElement('section');
 const call=async op=>op==='coach_plan_read'?{ok:true,draft:null,published:null}:{ok:true};
 const w=W.create({doc,call,errText:()=>'x',longDay:d=>String(d),member:'m1',name:'Sanne',rerender(){},go(){}});
 await w.schema(host);
 assert.equal(w.dirty(),false);
 await byText(host,'+ Dag toevoegen').fire('click');
 assert.equal(w.dirty(),true);
 await byText(host,'Dag verwijderen').fire('click');
 assert.equal(w.dirty(),false);
});

test('schema-editor: veld Oefening toont Nederlandse suggesties en bewaart de Engelse naam',async()=>{
 const doc=fakeDoc(),host=doc.createElement('section');let saved=null;
 const call=async(op,input)=>{if(op==='coach_plan_read')return {ok:true,draft:null,published:null};if(op==='coach_plan_save')saved=input.plan;return {ok:true};};
 const w=W.create({doc,call,errText:()=>'x',longDay:d=>String(d),member:'m1',name:'Sanne',rerender(){},go(){}});
 await w.schema(host);
 await byText(host,'+ Dag toevoegen').fire('click');
 const input=host.all().find(n=>n.tagName==='INPUT'&&n.className!=='ow-num'&&n.attrs['aria-controls']);
 input.value='bankdrukken';await input.fire('input');
 const first=host.all().find(n=>String(n.className).includes('ow-sugg-item'));
 assert.ok(first,'geen suggesties');assert.match(first.textContent,/^Bankdrukken/);
 await first.fire('click');
 assert.match(input.value,/^Bankdrukken/);
 await byText(host,'Concept opslaan').fire('click');
 assert.match(saved.training.days[0].exercises[0].name,/^Barbell Bench Press/);
});

test('leden deze week: ISO-week klopt en de kop noemt de echte 7 dagen',()=>{
 const O=require('./ledenoverzicht.cjs'),L=require('./ledenweek.js');
 assert.equal(O.isoWeek('2026-12-22'),'2026-W52');assert.equal(O.isoWeek('2027-01-03'),'2026-W53');assert.equal(O.isoWeek('2027-01-04'),'2027-W01');
 assert.equal(L.periode('2026-12-22'),'15 t/m 21 dec');assert.equal(L.periode('2027-01-03'),'27 dec t/m 2 jan');
 assert.doesNotMatch(L.T.lead('2026-12-22'),/week 5\d/);
});

test('berichten: zonder gesprekken staat de lege melding er maar één keer',async()=>{
 const B=require('./berichten.js'),doc=fakeDoc(),host=doc.createElement('main');
 const b=B.create({doc,call:async op=>op==='member_chat_list'?{ok:true,threads:[]}:{ok:true},errText:()=>'x',head:(h,t)=>{const x=doc.createElement('h1');x.textContent=t;h.append(x);}});
 await b.page(host);await new Promise(r=>setTimeout(r,0));
 const visible=n=>!n.hidden&&(!n.parent||visible(n.parent));
 const shown=host.all().filter(n=>n.tagName==='P'&&/Nog geen berichten/.test(n.textContent)&&visible(n));
 assert.equal(shown.length,1);
});

test('eigenaar: geen Engels woord "Streak" in de Nederlandse eigenaarsteksten',()=>{
 const U=require('./ui.js');
 assert.ok(!JSON.stringify(U.T||{}).includes('Streak'));
 assert.ok(!require('../achieve_v1/ui.js').ownerTitle?.includes?.('Streak'));
});

test('PT-code-tekst: dubbel en driedubbel verminkte UTF-8 wordt hersteld, gewone tekst blijft gelijk',()=>{
 const H=require('../billing_v1/herstel_tekst.cjs');
 const goed='Sanne – PT online proef';
 const cp=s=>{const map={0x80:'€',0x82:'‚',0x83:'ƒ',0x84:'„',0x85:'…',0x86:'†',0x87:'‡',0x88:'ˆ',0x89:'‰',0x8a:'Š',0x8b:'‹',0x8c:'Œ',0x8e:'Ž',0x91:'‘',0x92:'’',0x93:'“',0x94:'”',0x95:'•',0x96:'–',0x97:'—',0x98:'˜',0x99:'™',0x9a:'š',0x9b:'›',0x9c:'œ',0x9e:'ž',0x9f:'Ÿ'};
  return [...Buffer.from(s,'utf8')].map(b=>map[b]||String.fromCharCode(b)).join('');}; // UTF-8 bytes read as Windows-1252
 assert.equal(cp(goed),'Sanne â€“ PT online proef');
 assert.equal(H.herstel(cp(goed)),goed);
 assert.equal(H.herstel(cp(cp(goed))),goed);
 assert.equal(H.herstel('Sanne Ã¢â‚¬â€œ PT online proef'),goed);
 assert.equal(H.herstel('Sanne \xc3\xa2\xe2‚\xac\xe2€œ PT online proef'),goed);
 for(const s of ['Café Zoë','José Ã la carte?','Ñandú','Ãrpád','€ 19,99','Sanne – PT','Größe'])assert.equal(H.herstel(s),s,s);
 // A whole billing document: every string, nested.
 const doc={pt_codes:[{label:cp(goed)}],grants:[{reason:'PT-code: '+cp(cp(goed))}],n:3,x:null};
 assert.deepEqual(H.herstelDoc(doc),{pt_codes:[{label:goed}],grants:[{reason:'PT-code: '+goed}],n:3,x:null});
});

test('billing-opslag (PostgreSQL): verminkte tekst komt hersteld terug en wordt bij de volgende wijziging goed bewaard',async()=>{
 const S=require('../billing_v1/store.cjs');let saved=null;
 const bad='Sanne Ã¢â‚¬â€œ PT online proef';
 const doc={...S.empty(),revision:1,grants:[{id:'g1',kind:'personal_coaching',tier:'ai',start:1,end:null,revoked:false,reason:'PT-code: '+bad}]};
 const st=S.remote(async r=>r.op==='load'?{ok:true,state:saved||doc}:r.op==='list'?{ok:true,members:[{actor:'a',state:doc}]}:r.op==='put'?(saved=r.doc,{ok:true}):{ok:true});
 assert.equal((await st.load('a')).grants[0].reason,'PT-code: Sanne – PT online proef');
 assert.equal((await st.list())[0].state.grants[0].reason,'PT-code: Sanne – PT online proef');
});

// ---------- Eén definitie van "Youri AI" en één bron voor de AI-kosten ----------
const OWNER='17000000-0000-4000-8000-0000000000ff';
const MB=n=>`17000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const leeg=()=>({revision:1,customer:null,trial:null,subscriptions:[],grants:[],consents:[],requests:[],mails:[],ai_usage:[]});
const NOW=Date.parse('2026-12-22T12:00:00+01:00'),DAG=864e5;
function proefDocs(){
 return [
  {actor:OWNER,state:{...leeg(),ai_usage:[{month:'2026-12',used:0,actions:0,cents:0,youri:2000000}]}},          // Youri zelf: telt niet als lid, wel als kosten
  {actor:MB(1),state:{...leeg(),trial:{start:NOW-2*3600e3},ai_usage:[{month:'2026-12',used:10,actions:10,cents:10,real:1000000}]}}, // proef, vandaag gestart
  {actor:MB(2),state:{...leeg(),trial:{start:NOW-3*DAG}}},                                                          // proef
  {actor:MB(3),state:{...leeg(),grants:[{id:'p',kind:'personal_coaching',tier:'ai',start:NOW-9*DAG,end:null,revoked:false,reason:'PT'}]}}, // PT: apart
  {actor:MB(4),state:{...leeg()}}];                                                                                  // gratis
}
test('Youri AI telt overal hetzelfde: zonder PT-klanten en zonder Youri, met "waarvan in proef"',async()=>{
 const CR=require('../cijfers_v1/rules.cjs'),EM=require('./eigenaar_meldingen.cjs'),S=require('../member_v1/store.cjs');
 const docs=proefDocs();
 assert.deepEqual(CR.aiLeden(docs.filter(d=>d.actor!==OWNER).map(d=>d.state),NOW),{n:2,trial:2});
 const m=CR.memberStats(docs.filter(d=>d.actor!==OWNER),NOW,['2026-12'],[]);
 assert.equal(m.counts.ai,2);assert.equal(m.counts.trial,2);assert.equal(m.counts.pt,1);assert.equal(m.counts.free,1);
 const svc=EM.create({store:S.memory(),ownerActor:OWNER,now:()=>NOW,knownActors:()=>docs.map(d=>d.actor),nameFor:()=>null,
  billing:{store:{list:async()=>docs},aiTotal:async()=>({micro:3000000,capMicro:150e6})}});
 const r=await svc.handle(OWNER,{operation:'eigenaar_meldingen_read',input:{}});
 assert.equal(r.stats.line,'2 leden met Youri AI (waarvan 2 in proef) · AI-kosten deze maand €3,00 van €150');
 // Today's trials come from the data, also when no tick saw them start.
 assert.equal(r.today.proef,1);
});
test('Cijfers: AI-kosten = gemeten kosten van iedereen (ook Youri), plafond van de app bekend',async()=>{
 const Svc=require('../cijfers_v1/service.cjs'),St=require('../cijfers_v1/store.cjs');
 const docs=proefDocs(),total={micro:3000000,capMicro:150e6};
 const svc=Svc.create({store:St.memory(),billing:{store:{list:async()=>docs}},geld:{store:{load:async()=>({entries:[],clients:[]})}},now:()=>NOW,ownerActor:OWNER,
  members:()=>docs.map(d=>d.actor),aiTotal:async()=>total});
 const r=await svc.handle(OWNER,{operation:'cijfers_read'});
 assert.equal(r.ok,true);
 assert.equal(r.ai.months.at(-1).real,Math.round(total.micro/10000),'zelfde bedrag als Instellingen');
 assert.equal(r.ai.cap,15000);assert.equal(r.ai.limitSource,'cap');assert.equal(r.ai.limit.limit,15000);
 assert.equal(r.members.counts.ai,2);assert.equal(r.members.counts.trial,2);
});
test('Cijfers: "Afspraken" telt alleen wat een lid doet, niet het openen van de app',()=>{
 const CR=require('../cijfers_v1/rules.cjs');
 assert.equal(CR.featureOf('agenda_mine'),null);
 assert.equal(CR.featureOf('verzet_vraag'),'agenda');
});
test('Abonnementen: proefleden "van 30 voor de hele proef"; prijzen staan er echt; Instellingen verwijst kloppend',async()=>{
 const O=require('../billing_v1/owner_ui.js'),doc=fakeDoc(),host=doc.createElement('section');
 const member=(name,period)=>({actor:name,name,tier:'ai',source:period==='trial'?'trial':'subscription',flags:[],grants:[],subscription:null,
  aiCredit:{monthly:period==='trial'?30:300,usedMonth:10,leftMonth:20,packLeft:0,limit:null,period}});
 const request=async op=>op==='owner_pt_codes'?{ok:true,codes:[]}:{ok:true,members:[member('Proef','trial'),member('Betaald','month')],payments:{mode:'sandbox',testTools:false},
  aiTotal:null,prices:{pro:{month:999,year:9999},ai:{month:1999,year:19999},trialDays:30},ptRequests:[],coupons:[],outbox:[]};
 O.create({document:doc,host,request});await new Promise(r=>setTimeout(r,5));
 const text=host.textContent;
 assert.match(text,/AI: 10 van 30 voor de hele proef/);assert.match(text,/AI: 10 van 300 deze maand/);
 assert.match(text,/Youri AI: €19,99 per maand of €199,99 per jaar/);assert.match(text,/Pro: €9,99 per maand/);
 assert.match(text,/alleen aan in de nagebootste testmodus/);
 const U=require('./ui.js');assert.doesNotMatch(U.T.settingsLead,/testen/i);
});

test('schema-editor: zoeken op een spiergroep zet de basisoefeningen bovenaan, stretches en worpen onderaan',()=>{
 const en=q=>W.zoek(q).map(h=>h.en);
 const borst=en('borst');
 assert.equal(borst[0],'Barbell Bench Press','eerst bankdrukken: '+borst.join(', '));
 for(const x of ['Dumbbell Bench Press','Barbell Incline Bench Press','Push Up'])assert.ok(borst.slice(0,6).includes(x),x+' hoort bij de eerste 6: '+borst.join(', '));
 const bijzaak=/stretch|throw|pass|isometric|release|squeeze/i,i=borst.findIndex(x=>bijzaak.test(x));
 assert.ok(i===-1||borst.slice(i).every(x=>bijzaak.test(x)),'stretches/worpen/statisch staan onderaan: '+borst.join(', '));
 // exacte of begin-match op de Nederlandse naam gaat voor
 assert.equal(W.zoek('opdrukken')[0].en,'Push Up');
 assert.equal(W.zoek('bankdrukken')[0].en,'Barbell Bench Press');
 assert.equal(W.zoek('plank')[0].en,'Plank');
 assert.match(W.zoek('benen')[0].en,/Squat|Leg Press|Lunge|Deadlift|Leg Curl|Leg Extension/);
 assert.match(W.zoek('rug')[0].en,/Row|Pulldown|Pull Up|Deadlift/);
 assert.match(W.zoek('schouders')[0].en,/Shoulder Press/);
});
