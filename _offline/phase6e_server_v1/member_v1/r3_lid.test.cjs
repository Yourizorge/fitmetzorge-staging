'use strict';
// Testronde 3 (nepklanten, 2026-12-22): ledenschermen. One test per reported problem.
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

test('1 abonnement: new billing data (trial started elsewhere) makes the open panel read again',()=>{
 const made=[];globalThis.FMZBilling={takeReturn:()=>null,create:o=>{const ctl={reads:0,destroy(){},refresh(){ctl.reads++;}};made.push(ctl);return ctl;}};
 try{
  const {c}=ctx({d:{billing:{tier:'free'}}});
  S.abonnement(c);S.abonnement(c);assert.equal(made.length,1);assert.equal(made[0].reads,0,'same data: no extra read');
  c.d.billing={tier:'ai',source:'trial'};S.abonnement(c);
  assert.equal(made.length,1);assert.equal(made[0].reads,1,'trial started: the panel reads billing again');
 }finally{delete globalThis.FMZBilling;}
 const U2=require('../billing_v1/ui.js');assert.match(String(U2.create),/refresh/);
});

test('1 trial texts: "voor je hele proef (tot ...)" everywhere, never "deze maand" or "kalendermaand"',()=>{
 const ac={access:true,period:'trial',monthly:30,leftMonth:14,total:14,renewsAt:Date.UTC(2027,0,21,12)};
 for(const l of [0,1,2]){const c={lang:l};
  const a=S.creditLeftText(c,ac,14,30),b=S.creditSubText(c,ac);
  for(const x of [a,b]){assert.match(x,/proef|trial|Testphase/);assert.doesNotMatch(x,/deze maand|this month|diesen Monat|kalendermaand|calendar month/);assert.match(x,/21/);}}
});

test('2 Meldingen: the settings button opens the new reminders screen, never the old workspace screen',async()=>{
 const {c,went}=ctx({d:{achieve:{notifications:[]},notify:{messages:[]},meldingen:{prefs:{eten:true,training:false,afspraak:true,tijd:'08:00'},times:['08:00'],push:{on:false}}}});
 const out=S.meldingen(c);
 const btn=find(out,n=>/Meldingen instellen/.test(n.textContent)&&(n.tagName==='A'||n.tagName==='BUTTON'))[0];
 assert.ok(btn);assert.equal(btn.tagName,'A');assert.equal(btn.attrs.href,K.href('herinneringen'));
 assert.ok(!went.some(x=>String(x).startsWith('classic:')));
 assert.ok(K.route('#lid/herinneringen'),'route exists');
 globalThis.FMZMemberHerinneringen=H;
 try{const scr=S.herinneringen(c);assert.match(text(scr),/Herinneringen/);assert.match(text(scr),/21:30 en 8:00/);assert.doesNotMatch(text(scr),/22:00|07:00|read back|Pending/);}
 finally{delete globalThis.FMZMemberHerinneringen;}
 const src=fs.readFileSync(path.join(__dirname,'screens.js'),'utf8')+fs.readFileSync(path.join(__dirname,'cadeau.js'),'utf8');
 assert.doesNotMatch(src,/classic\??\.?\('settings'\)/,'no way back into the old settings screen');
});

test('3 "Gegeten" button: its own text key (no "sinds de eerste meting"); no text key twice in screens.js',()=>{
 assert.equal(S.t({lang:0},'changeEaten'),'Aanpassen');assert.equal(S.t({lang:0},'change'),'sinds de eerste meting');
 const src=fs.readFileSync(path.join(__dirname,'screens.js'),'utf8'),body=src.slice(src.indexOf(' const X={'),src.indexOf('\n };',src.indexOf(' const X={')));
 const keys=[...body.matchAll(/[{,\s]([A-Za-z_][A-Za-z0-9_]*):\[\s*'/g)].map(m=>m[1]),dup=keys.filter((k,i)=>keys.indexOf(k)!==i);
 assert.deepEqual(dup,[]);
});

test('5 dark theme: every reported spot has a light-on-dark rule (contrast >= 4.5:1)',()=>{
 const css=fs.readFileSync(path.join(__dirname,'ui.css'),'utf8');
 for(const sel of ['.rondleiding','.lm .record-pop h2','.lm .cardio-blok','.lm .sp-dagkop h3','.rc-macro b','.uitnodig-kaart :is(.fgr-h'])
  assert.ok(css.split('\n').some(l=>l.startsWith('body[data-theme=dark]')&&l.includes(sel)),sel);
 assert.doesNotMatch(css,/record-pop h2\{color:var\(--sneeuw/,'no dark text on the dark pop-up');
 const lum=hex=>{const v=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(x=>x<=.03928?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2];};
 const ratio=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05);};
 // dark tokens: inkt/nevel/grijs on wit/zacht/sneeuw
 for(const fg of ['#E8EEF0','#9DB8C4','#A9BAC2'])for(const bg of ['#1A272E','#22343C','#121C21','#23414F'])assert.ok(ratio(fg,bg)>=4.5,fg+' on '+bg+' '+ratio(fg,bg).toFixed(2));
});

test('6 layout: rest timer stays above the Youri AI button; food rows: name full width, grams and kcal on line two',()=>{
 const css=fs.readFileSync(path.join(__dirname,'ui.css'),'utf8');
 assert.match(css,/\.lm \.rust\{position:sticky;bottom:44px/);
 assert.match(css,/grid-template-areas:"naam naam naam" "gram kcal weg"/);
 assert.match(css,/\.lm-main\{[^}]*padding-bottom:72px/);
 assert.match(css,/\.lm \.melding\{position:absolute;bottom:/,'toast never over the screen title');
});

test('7 first training: start records are celebrated; few sets ask once; one finished set counts for the streak',async()=>{
 const pg={count:0,prs:[],lifts:{'goblet-squat':{first:{load:36,reps:8,day:TODAY},best:{load:36,reps:8,day:TODAY},top:{load:36,reps:8,day:TODAY}}}};
 const s=RC.session(pg,TODAY,'own:own-a:fri',new Set(),new Set(['goblet-squat']));
 assert.deepEqual(s.firsts,[{exercise:'goblet-squat',load:36,reps:8,day:TODAY}]);
 RC.trigger(s.list,s.before,pg,{sets:1,reps:8,volume:288,exercises:1},s.firsts);
 const {c}=ctx();const pop=RC.layer(c);
 assert.match(text(pop),/Je eerste record staat!/);assert.match(text(pop),/36 kg × 8/);assert.doesNotMatch(text(pop),/Geen nieuw record/);
 // Records tab: a start record has a positive label.
 assert.match(text(RC.tab(c,pg,{card:(cc,cls,...k)=>cc.h('section',null,...k),shortDate:K.shortDate})),/Startrecord/);
 // Finishing after 1 of 15 sets: a kind question first, then it finishes.
 const log={[TODAY]:{sets:{'own:own-a:fri:0:1':{load:36,reps:8,rpe:null,exercise:'goblet-squat'}},done:[],meals:{}}};
 const t=ctx({log});let out=S.bezig(t.c);
 const fin=find(out,n=>n.tagName==='BUTTON'&&/Training afronden/.test(n.textContent))[0];
 await fin.fire('click');assert.deepEqual(t.calls,[],'not finished yet');
 out=S.bezig(t.c);assert.match(text(out),/Je hebt 1 van 15 sets gedaan\. Toch afronden\?/);
 await find(out,n=>n.tagName==='BUTTON'&&/Ja, afronden/.test(n.textContent))[0].fire('click');
 assert.deepEqual(t.calls,[['finish','own:own-a:fri']]);
 const F=require('../durable_local_front.cjs');
 assert.ok(F.countedSets(1,true)>=3,'a finished training with 1 set counts');assert.equal(F.countedSets(1,false),1);assert.equal(F.countedSets(0,true),0);
});

test('8 English app: badge names, notices, numbers and prices in the member language',()=>{
 const a={streak:{current:0,best:0},achievements:[{id:'train-1',title:'Eerste training',at:Date.UTC(2026,11,18,9)}],next:[{id:'train-10',title:'10 trainingen'},{id:'streak-4',title:'4 weken op rij'},{id:'month-1',title:'Eerste trainingsmaand'},{id:'habit-7',title:'Gewoonte 7/7'}]};
 const en=K.badges(a,1);
 assert.deepEqual(en.map(b=>b.title),['First workout','10 workouts','4 weeks in a row','First training month','Habit 7/7']);
 assert.equal(en[0].first,'1st');assert.equal(K.badges(a,2)[0].title,'Erstes Training');
 const n=S.noticeText({lang:1},{key:'prestatie-2026-12-18-ach-train-1',category:'prestatie',title:'Nieuwe prestatie: Eerste training',body:'Mooi werk. Dit heb je zelf neergezet.'});
 assert.equal(n.title,'New achievement: First workout');assert.doesNotMatch(n.body,/Mooi werk/);
 assert.equal(K.thousands(2883,1),'2,883');assert.equal(K.thousands(1735,0),'1.735');
 assert.equal(K.W.streak[0],'Reeks');assert.equal(K.W.measures[1],'Measurements');
 const B=require('../billing_v1/ui.js');assert.match(String(B.create),/eur\(price,lang\)/);
 const src=fs.readFileSync(path.join(__dirname,'..','billing_v1','ui.js'),'utf8');assert.match(src,/replace\('\.',lang===1\?'\.':','\)/);
});

test('9 effort limit: Fleur after a birth stays at or below 7; never "7 tot 9"; the word RPE is never shown',()=>{
 const intake={health:{bp:false,heart:false,diabetes:false,meds:false,pregnant:true},postpartum:{state:'bevallen',weeks:10}};
 const log={[TODAY]:{sets:{'own:own-a:fri:0:1':{load:20,reps:8,rpe:null,exercise:'goblet-squat'}},done:[],meals:{}}};
 for(let i=2;i<=15;i++)log[TODAY].sets['own:own-a:fri:0:'+i]={load:20,reps:8,rpe:null,exercise:'goblet-squat'}; // asked after the last set
 const {c}=ctx({log});c.d.member.intake=intake;
 assert.equal(S.maxEffort(c),7);
 const out=S.bezig(c);
 const picks=find(out,n=>n.tagName==='BUTTON'&&/^Zwaarte \d+ van 10/.test(n.attrs['aria-label']||'')).map(n=>Number(/\d+/.exec(n.attrs['aria-label'])[0]));
 assert.deepEqual(picks,[6,7]);
 assert.match(text(out),/Blijf op of onder 7 van 10/);
 c.mem('uitleg').rpe=true;const u=U.link(c,'rpe',{max:7});
 assert.match(text(u),/blijf op of onder 7/);assert.doesNotMatch(text(u),/7 tot 9/);
 // The coach's own number wins (maxRpe in the member document).
 c.d.member.maxRpe=6;assert.equal(S.maxEffort(c),6);c.d.member.maxRpe=null;assert.equal(S.maxEffort(c),null,'member_read says: no limit');delete c.d.member.maxRpe;
 const none=ctx();assert.equal(S.maxEffort(none.c),null);
 // No "RPE" on member screens: the training screen, the explanation and every text in nl/en/de.
 assert.doesNotMatch(text(out),/RPE/);assert.doesNotMatch(text(U.list(c)),/RPE/);
 for(const l of [0,1,2]){assert.doesNotMatch(U.CARDS.rpe.title[l]+U.CARDS.rpe.text[l]+U.CARDS.rpe.textMax[l],/RPE/);
  assert.doesNotMatch(S.t({lang:l},'rpeOf',{r:8,e:'x'}),/RPE/);}
 for(const f of ['screens.js','uitleg.js','kit.js','records.js','wensen.js','oefening.js'])
  for(const m of fs.readFileSync(path.join(__dirname,f),'utf8').matchAll(/'[^'\n]*'/g))
   assert.doesNotMatch(m[0],/\bRPE\b/,f+': '+m[0]);
});

test('10 toegankelijkheid: the page behind the app is hidden for screen readers; fitting icons; login theme kept',()=>{
 const src=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8');
 assert.match(src,/setAttribute\('aria-hidden','true'\);n\.inert=true/);
 assert.ok(K.ICONS.lijst&&K.ICONS.liniaal);
 assert.match(fs.readFileSync(path.join(__dirname,'recepten.js'),'utf8'),/icon\('lijst'\),t\(c,'toList'\)/);
 const M=require('./ui.js'),store={},ls={setItem:(k,v)=>{store[k]=v;},getItem:k=>store[k]??null};
 const doc={body:{dataset:{theme:'dark'}},getElementById:id=>({theme:{value:'light'},lang:{value:'1'}})[id]};
 assert.deepEqual(M.headerChoice(doc,ls,{id:'theme',value:'light'}),{language:'en',theme:'light'});
 assert.deepEqual(M.loadPref(ls),{language:'en',theme:'light'});
 assert.equal(M.headerChoice(doc,ls,{id:'other',value:'x'}),null);
});

test('coach-agent: English says "plan" (not "schema"); no start plan before the Youri AI intake; no "Claude" in the weekupdate',()=>{
 for(const f of ['kit.js','screens.js','tour.js','cadeau.js','eerste90.js']){
  const src=fs.readFileSync(path.join(__dirname,f),'utf8');
  for(const m of src.matchAll(/\['(?:[^'\\\n]|\\.)*','((?:[^'\\\n]|\\.)*)','/g))assert.doesNotMatch(m[1],/\bschemas?\b/i,f+': '+m[1]);
  assert.doesNotMatch(src,/'[^'\n]*\b[Yy]our\b[^'\n]*\bschemas?\b[^'\n]*'/,f);}
 assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'weekupdate.js'),'utf8').replace(/\/\/.*$/gm,''),/'[^'\n]*Claude[^'\n]*'/);
 const {c}=ctx();const S0=S.training(c);
 globalThis.FMZMemberIntake={forAi:()=>true,done:()=>false,card:cc=>cc.h('div',null,'intake'),blocking:()=>false};
 try{assert.doesNotMatch(text(S.vandaag(c)),/Training A|goblet/i);}finally{delete globalThis.FMZMemberIntake;}
 assert.ok(S0);
});
// Testronde 4 (kleine UI): Meldingen is not a Vandaag page; "Toevoegen bij" has room on the left.
test('testronde 4: the bell pages light up no menu item; the meal-choice label is indented like the headings',()=>{
 const fs=require('node:fs');
 assert.match(fs.readFileSync(require.resolve('./ui.js'),'utf8'),/meldingen:null,herinneringen:null/);
 assert.match(fs.readFileSync(require.resolve('./ui.css'),'utf8'),/\.lm \.maaltijd-keuze > \.label\{display:block;margin:0 0 6px 4px\}/);
});
