'use strict';
// Wensen testklanten 2026-12-22 op de schermen: Profiel (tekstgrootte, vriend uitnodigen), Vandaag/Training (thuis, inhalen),
// Voortgang (gewicht per week), Bezig (sterker worden).
function fakeDoc(){
 class Node{
  constructor(tag){this.nodeType=1;this.tagName=String(tag).toUpperCase();this.attrs={};this.children=[];this.listeners={};this.className='';this._text='';}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='value')this._value=String(v);}
  getAttribute(k){return this.attrs[k]??null;}
  addEventListener(e,f){(this.listeners[e]=this.listeners[e]||[]).push(f);}
  append(...kids){for(const k of kids)this.children.push(k);}
  replaceChildren(...kids){this.children=[...kids];}
  set textContent(v){this._text=String(v);this.children=[];}
  get textContent(){return this._text+this.children.map(c=>c.textContent??'').join('');}
  set innerHTML(v){this._html=v;}
  get innerHTML(){return this._html||'';}
  get value(){return this._value??'';}
  set value(v){this._value=String(v);}
  all(pred,out=[]){if(pred(this))out.push(this);for(const c of this.children)if(c instanceof Node)c.all(pred,out);return out;}
  fire(e,extra={}){const ev={target:this,currentTarget:this,preventDefault(){},...extra};return Promise.all((this.listeners[e]||[]).map(f=>f(ev)));}
 }
 class Text{constructor(t){this.nodeType=3;this.textContent=String(t);}}
 return {createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t),createTextNode:t=>new Text(t),Node};
}
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const K=require('./kit.js'),S=require('./screens.js'),W=require('./wensen.js');
globalThis.FMZMemberWensen=W;
const TODAY='2026-12-17'; // Thursday
const ex=(slug,load=60)=>({slug,sets:2,reps:{min:8,max:10},rest:90,load});
function ctx({member={},log={},days=[{day:'wed',exercises:[ex('barbell-bench-press')]},{day:'fri',exercises:[ex('squat',80)]}],route={},extra={}}={}){
 const doc=fakeDoc(),{h,icon,svg}=K.dom(doc),calls=[],toasts=[];
 const plans={training:{id:'own-a',name:'Mijn schema',source:'zelf',since:Date.UTC(2026,11,10,9),days},nutrition:null};
 const base={version:3,state:{records:[],active:{training:{sessions:[]},nutrition:{meals:[]}},foodSummary:{totals:null,goal:{totals:{}}},recovery:{rows:[]},preferences:{language:'nl',theme:'light',units:'metric'}}};
 const state=K.overlay(base,log,TODAY,plans).state;
 const c={h,icon,svg,K,doc,lang:0,view:{state},d:{member:{today:TODAY,goals:{water:2000,steps:8000},water:{},steps:{},sore:{},body:[],log,plans,...member},billing:null},route,input:{},
  img:{logo:'/l.png',ai:'/a.webp',youri:'/y.webp'},initial:'S',firstName:'Sam',store:{},mem(k){return this.store[k]||(this.store[k]={});},
  go:(...a)=>calls.push({go:a}),toast:(m,err)=>toasts.push({m,err}),rerender:()=>{},load:()=>{},startRest:()=>{},stopRest:()=>{},restNode:()=>h('div'),
  member:async(op,data)=>{calls.push({op,data});return true;},req:async(op)=>({ok:false,op}),prefs:async()=>{},consent:()=>{},classic:()=>{},logout:()=>{},
  record:async()=>true,textSize:'normaal',setTextSize:s=>calls.push({size:s}),...extra};
 return {c,calls,toasts};
}
const find=(nodes,pred)=>[].concat(nodes).flatMap(n=>n.all?n.all(pred):[]);
const text=nodes=>[].concat(nodes).map(n=>n.textContent||'').join(' ');
const button=(out,label)=>find(out,n=>n.tagName==='BUTTON'&&n.textContent===label)[0];

test('Profiel: text size Normaal / Groot / Extra groot; a tap sets it',async()=>{
 const {c,calls}=ctx({extra:{textSize:'groot'}});
 const out=S.profiel(c);
 const btns=find(out,n=>n.tagName==='BUTTON'&&n.attrs['data-size']);
 assert.deepEqual(btns.map(b=>[b.textContent,b.attrs['aria-pressed']]),[['Normaal','false'],['Groot','true'],['Extra groot','false']]);
 await btns[2].fire('click');
 assert.deepEqual(calls.filter(x=>x.size),[{size:'xgroot'}]);
});
test('Profiel: the existing invite block (growth_v1) is shown and built once',()=>{
 let made=0;globalThis.FMZGrowth={member:({host})=>{made++;host.append({nodeType:3,textContent:'Nodig een vriend uit'});return {destroy(){}};}};
 try{
  const {c}=ctx();
  assert.ok(text(S.profiel(c)).includes('Nodig een vriend uit'));
  S.profiel(c);assert.equal(made,1,'kept between repaints');
  let lang=null;globalThis.FMZGrowth.member=({host,language})=>{made++;lang=typeof language==='function'?language():language;host.append({nodeType:3,textContent:'Invite a friend'});return {destroy(){}};};
  c.lang=1;assert.ok(text(S.profiel(c)).includes('Invite a friend'));assert.equal(made,2,'built again in the new language');assert.equal(lang,1);
 }finally{delete globalThis.FMZGrowth;}
});
test('Vandaag and Training: the "15 minuten thuis, nu" button',()=>{
 const {c}=ctx();
 for(const out of [S.vandaag(c),S.training(c)]){
  const a=find(out,n=>n.tagName==='A'&&n.attrs.href===K.href('thuis'));
  assert.equal(a.length,1);assert.ok(text(a).includes('15 minuten thuis, nu'));}
 assert.equal(K.route('#lid/thuis').screen,'thuis');
});
test('Thuis: no jumps with a knee complaint; "Klaar" saves it as a workout of today',async()=>{
 const {c,calls}=ctx({member:{lowImpact:true}});
 const out=W.homeScreen(c,{kop:S.kop,card:(cc,cls,...k)=>cc.h('section','kaart '+cls,...k)});
 const t=text(out);
 assert.ok(t.includes(W.T.gentle[0]));assert.ok(!/star jump|stersprong/i.test(t)&&!/mountain|bergbeklimmer/i.test(t),t);
 await button(out,W.T.homeDone[0]).fire('click');
 assert.deepEqual(calls.find(x=>x.op),{op:'member_workout_done',data:{day:TODAY,workout:W.HOME_ID}});
 const {c:c2}=ctx({member:{}});assert.ok(/stersprong/i.test(text(W.homeScreen(c2,{kop:S.kop,card:(cc,cls,...k)=>cc.h('section',null,...k)}))));
});
test('Vandaag: yesterday missed -> Inhalen / Overslaan; Inhalen puts that workout first, marked as caught up',async()=>{
 const {c,calls}=ctx();
 let out=S.vandaag(c);
 assert.ok(text(out).includes('Gisteren gemist — vandaag inhalen?'));
 await button(out,'Inhalen').fire('click');
 assert.deepEqual(calls.find(x=>x.op),{op:'member_catchup',data:{workout:'own:own-a:wed',choice:'inhalen'}});
 const {c:c2}=ctx({member:{catchup:{workout:'own:own-a:wed',choice:'inhalen'}}});
 out=S.vandaag(c2);
 assert.ok(!text(out).includes('Gisteren gemist'));
 assert.ok(text(out).includes(W.T.caught[0]));
 const tr=S.training(c2);assert.ok(text(tr).includes(W.T.caught[0]));
 const {c:c3}=ctx({member:{catchup:{workout:'own:own-a:wed',choice:'overslaan'}}});
 assert.ok(!text(S.vandaag(c3)).includes('Gisteren gemist'));
});
test('Voortgang: weight per week with the note and a text alternative',()=>{
 const body=[{day:'2026-12-07',weight:80.2,waist:null,chest:null,hips:null},{day:'2026-12-09',weight:79.6,waist:null,chest:null,hips:null},{day:'2026-12-15',weight:79.1,waist:null,chest:null,hips:null}];
 const {c}=ctx({member:{body}});
 const out=S.voortgang(c);
 assert.ok(text(out).includes('Dagwaarden schommelen, het weekgemiddelde telt.'));
 const svgs=find(out,n=>n.attrs.role==='img'&&/Weekgemiddelde/.test(n.attrs['aria-label']||''));
 assert.equal(svgs.length,1);assert.match(svgs[0].attrs['aria-label'],/79,9 kg/);
});
const gew=(day,weight)=>({day,weight,waist:null,chest:null,hips:null});
const tabel=(out,k)=>{const n=find(out,x=>x.tagName==='TABLE'&&x.attrs['data-tabel']===k)[0];return n&&n.all(x=>x.tagName==='TR').slice(1).map(r=>r.children.map(x=>x.textContent.trim()));};
test('Voortgang (Youri 2026-12-30): a table with every day of this week and a separate table per week',()=>{
 const body=[gew('2026-12-07',80.2),gew('2026-12-09',79.6),gew('2026-12-14',79.4),gew('2026-12-16',79.1),{...gew('2026-12-17',null),waist:80}];
 const out=S.voortgang(ctx({member:{body}}).c),d=tabel(out,'dag'),w=tabel(out,'week');
 assert.deepEqual(d.map(r=>r[0]),['maandag 14 dec','dinsdag 15 dec','woensdag 16 dec','donderdag 17 dec','vrijdag 18 dec','zaterdag 19 dec','zondag 20 dec']);
 assert.deepEqual(d.map(r=>r[1]),['79,4 kg','—','79,1 kg','—','—','—','—']);
 assert.deepEqual(d.map(r=>r[2]),['−0,2 kg','','−0,3 kg','','','',''],'against the weighing before it, also from last week');
 assert.deepEqual(w,[['14 dec t/m 20 dec','79,3 kg','−0,6 kg'],['7 dec t/m 13 dec','79,9 kg','']],'newest first');
});
test('the day table starts empty on Monday; last week stays in the week table and nothing is removed',()=>{
 const body=[gew('2026-12-14',79.4),gew('2026-12-20',79)],m=ctx({member:{body,today:'2026-12-21'}}).c,out=S.voortgang(m);
 const d=tabel(out,'dag');assert.equal(d[0][0],'maandag 21 dec');assert.ok(d.every(r=>r[1]==='—'));
 assert.deepEqual(tabel(out,'week').map(r=>r[1]),['79,2 kg']);assert.equal(m.d.member.body.length,2);
});
test('weight tables: no weighing yet = the week with an invitation, no week table; more than 8 weeks behind a button',async()=>{
 const o0=S.voortgang(ctx().c);assert.equal(tabel(o0,'dag').length,7);assert.equal(tabel(o0,'week'),undefined);
 assert.equal(find(o0,n=>n.tagName==='A'&&n.attrs.href===K.href('metingen')).length>0,true);
 const body=Array.from({length:12},(_,i)=>gew(K.addDays('2026-09-28',i*7),85-i*0.5)),{c}=ctx({member:{body}});
 let out=S.voortgang(c);assert.equal(tabel(out,'week').length,8);
 await button(out,'Alle 12 weken bekijken').fire('click');out=S.voortgang(c);assert.equal(tabel(out,'week').length,12);
 await button(out,'Minder weken').fire('click');assert.equal(tabel(S.voortgang(c),'week').length,8);
});
test('Bezig: estimated max per week and the tip for next time (not with pain this week)',()=>{
 const log={'2026-12-10':{sets:{'own:old:wed:0:1':{load:60,reps:10,rpe:null,exercise:'barbell-bench-press'},'own:old:wed:0:2':{load:60,reps:10,rpe:null,exercise:'barbell-bench-press'}},done:[],meals:{}}};
 const {c}=ctx({log,route:{a:'own:own-a:wed',b:'0'}});
 let t=text(S.bezig(c));
 assert.ok(t.includes('Sterker worden'),t);assert.ok(t.includes('Volgende keer +2,5 kg'));
 const {c:c2}=ctx({log,route:{a:'own:own-a:wed',b:'0'},member:{sore:{'2026-12-15':9}}});
 t=text(S.bezig(c2));assert.ok(!t.includes('Volgende keer'),'no tip with pain this week');
});
test('the app serves wensen.js and ui.js applies the text size',()=>{
 const front=fs.readFileSync(path.join(__dirname,'..','durable_local_front.cjs'),'utf8');
 assert.ok(front.includes("'member_v1/wensen.js'"));
 assert.ok(front.indexOf("'member_v1/wensen.js'")<front.indexOf("'member_v1/ui.js'"),'before ui.js');
 const ui=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8');
 assert.match(ui,/dataset\.tekst/);
});
test('Vandaag (testklanten 2026-12-22): no catch-up card for a new account, a sample plan or a schema made yesterday; no made-up sleep',()=>{
 const none=member=>!text(S.vandaag(ctx({member}).c)).includes('Gisteren gemist');
 assert.ok(none({plans:null}),'no own schema: the sample plan never counts');
 assert.ok(none({plans:{training:{id:'own-a',name:'Mijn schema',source:'zelf',days:[{day:'wed',exercises:[ex('squat')]}]},nutrition:null}}),'unknown start date');
 assert.ok(none({plans:{training:{id:'own-a',name:'Mijn schema',source:'zelf',since:Date.UTC(2026,11,16,9),days:[{day:'wed',exercises:[ex('squat')]}]},nutrition:null}}),'made yesterday');
 const {c}=ctx();c.view.state.recovery={rows:[{metric:'sleep',day:1,value:360}]};
 const t=text(S.vandaag(c));assert.ok(!t.includes('6u 00'),t);assert.ok(t.includes('nog niet ingevuld'));
});
test('Numbers follow the language (testklanten 2026-12-22): one helper',()=>{
 assert.deepEqual([K.thousands(4500,0),K.thousands(4500,1),K.litres(500,0),K.litres(500,1),K.decimal(8.5,1,0),K.decimal(8.5,1,1),K.num(1234.5,1,2)],
  ['4.500','4,500','0,5','0.5','8,5','8.5','1.234,5']);
 const {c}=ctx({member:{steps:{[TODAY]:4500},water:{[TODAY]:500}}});c.lang=1;
 const t=text(S.vandaag(c));assert.ok(t.includes('4,500')&&t.includes('0.5'),t);assert.ok(!t.includes('4.500'));
});
test('Bezig (testklanten 2026-12-22): the exercise is fixed once open, no automatic jump; all sets done -> Training afronden',()=>{
 const days=[{day:'thu',exercises:[ex('barbell-bench-press'),ex('dips',null),ex('squat',80)]}];
 const set=(k,load,reps)=>({[k]:{load,reps,rpe:7,exercise:k.includes(':0:')?'barbell-bench-press':k.includes(':1:')?'dips':'squat'}});
 const w='own:own-a:thu';
 // opened without a number: the first unfinished exercise, and the route is pinned to it
 let log={[TODAY]:{sets:{...set(w+':0:1',60,8)},done:[],meals:{}}};
 let {c}=ctx({days,log,route:{screen:'bezig',a:w,b:null}});
 S.bezig(c);assert.equal(c.route.b,'0');
 // exercise 1 now done: the screen stays on exercise 1 (route pinned), "Volgende oefening" goes to 2, not 3
 log={[TODAY]:{sets:{...set(w+':0:1',60,8),...set(w+':0:2',60,8)},done:[],meals:{}}};
 ({c}=ctx({days,log,route:c.route}));let calls=[];c.go=(...a)=>calls.push(a);
 let out=S.bezig(c);assert.equal(c.route.b,'0');
 button(out,'Volgende oefening').fire('click');assert.deepEqual(calls,[['bezig',w,1]]);
 // everything ticked on exercise 3: no jump back to 1; the note and "Training afronden" as main button
 const all={};for(const i of [0,1,2])for(const s of [1,2])Object.assign(all,set(w+':'+i+':'+s,i===1?null:60,8));
 ({c}=ctx({days,log:{[TODAY]:{sets:all,done:[],meals:{}}},route:{screen:'bezig',a:w,b:'2'}}));
 out=S.bezig(c);assert.equal(c.route.b,'2');assert.ok(text(out).includes('Alle sets afgevinkt'));
 const fin=find(out,n=>n.tagName==='BUTTON'&&n.textContent.includes('Training afronden'))[0];assert.match(fin.className,/vol/);
});
test('Bezig: the estimated max says plainly it is no weight to train with (Youri 2026-12-23)',()=>{
 const log={'2026-12-10':{sets:{'own:old:wed:0:1':{load:60,reps:10,rpe:null,exercise:'barbell-bench-press'}},done:[],meals:{}}};
 const {c}=ctx({log,route:{a:'own:own-a:wed',b:'0'}});
 const t=text(S.bezig(c));
 assert.ok(!t.includes('Geschat max per week'),t);
 assert.ok(t.includes('Geschat: zoveel kun je 1 keer tillen'),t);
 assert.ok(t.includes('Dit is geen gewicht om mee te trainen'),t);
});
test('Training: each exercise shows its animation, with a tick over it when all its sets are done (Youri 2026-12-27)',()=>{
 const find=(out,cls)=>[].concat(out).flat().filter(n=>n?.all).flatMap(n=>n.all(x=>String(x.attrs.class||x.className||'').split(' ').includes(cls)));
 const {c}=ctx();const out=S.training(c);
 assert.equal(find(out,'oef-beeld').length,2);assert.equal(find(out,'nr').length,0);assert.equal(find(out,'oef-klaar').length,0);
 const own=ctx({days:[{day:'wed',exercises:[ex('eigen-ding')]}]}).c;assert.equal(find(S.training(own),'nr').length,1,'no animation: the number stays');
});
// Tip van een klant 2026-12-27: tap a day to see that day, and train another day first.
const dayBtns=out=>find(out,n=>n.tagName==='BUTTON'&&n.attrs['data-dag']);
const startLinks=out=>find(out,n=>n.tagName==='A'&&/#lid\/bezig/.test(n.attrs.href||'')&&/knop/.test(n.className||n.attrs.class||''));
test('Training: the seven days are buttons; a tap shows only that day, with its own start button',async()=>{
 const {c}=ctx();let out=S.training(c),b=dayBtns(out);
 assert.equal(b.length,7);assert.deepEqual(b.map(x=>x.attrs['aria-pressed']),Array(7).fill('false'));
 assert.equal(startLinks(out).length,2,'no day chosen: the whole week, as before');
 await b[4].fire('click');out=S.training(c); // Friday, tomorrow
 assert.equal(dayBtns(out)[4].attrs['aria-pressed'],'true');
 assert.equal(startLinks(out).length,1);assert.ok(decodeURIComponent(startLinks(out)[0].attrs.href).includes('own-a:fri'));
 assert.ok(text(out).includes('Je kunt deze training ook vandaag doen.'));
});
test('Training: a day without a workout says rest day; "Hele week" and a second tap show everything again',async()=>{
 const {c}=ctx();await dayBtns(S.training(c))[0].fire('click');let out=S.training(c);
 assert.equal(startLinks(out).length,0);assert.ok(text(out).includes('Rustdag'));
 await button(out,'Hele week').fire('click');assert.equal(startLinks(S.training(c)).length,2);
 await dayBtns(S.training(c))[2].fire('click');await dayBtns(S.training(c))[2].fire('click');assert.equal(startLinks(S.training(c)).length,2);
});
test('Training: without a schema it says so instead of "rest day"; a choice from last week is forgotten',()=>{
 const {c}=ctx({member:{plans:{training:null,nutrition:null}}});assert.ok(text(S.training(c)).includes('Je hebt nog geen schema.'));
 const old=ctx().c;old.mem('training').dag='2026-12-09';assert.equal(startLinks(S.training(old)).length,2);
});
test('Vandaag: a workout started today comes first, also when an earlier day is still open',()=>{
 const id='own:own-a:fri';const log={[TODAY]:{sets:{[id+':0:1']:{load:80,reps:8,rpe:null,exercise:'squat'}},done:[],meals:{},extra:[]}};
 const {c}=ctx({log});assert.ok(startLinks(S.vandaag(c)).some(a=>decodeURIComponent(a.attrs.href).includes('own-a:fri')));
 assert.ok(startLinks(S.vandaag(ctx().c)).some(a=>decodeURIComponent(a.attrs.href).includes('own-a:wed')));
});
test('Training: a chosen day keeps the page as tall as the screen, so the days stay under your finger',async()=>{
 const {c}=ctx();assert.equal(find(S.training(c),n=>/gekozen/.test(n.className||n.attrs.class||'')).length,0);
 await dayBtns(S.training(c))[0].fire('click');assert.equal(find(S.training(c),n=>/dagdeel gekozen/.test(n.className||n.attrs.class||'')).length,1);
 assert.match(fs.readFileSync(path.join(__dirname,'ui.css'),'utf8'),/\.dagdeel\.gekozen\{min-height:/);
});
test('Abonnement: after a yes to Youri\'s invitation the member and the sharing are read again, so the switch shows at once (2026-12-27)',()=>{
 let opts=null;const was=globalThis.FMZBilling;globalThis.FMZBilling={takeReturn:()=>null,create:o=>{opts=o;return {destroy(){},refresh(){},reload(){}};}};
 try{const loads=[];const {c}=ctx({extra:{load:k=>{loads.push(k);return Promise.resolve();}}});S.abonnement(c);loads.length=0;opts.onChanged({});
  assert.deepEqual([...loads[0]].sort(),['billing','consent','member']);}finally{globalThis.FMZBilling=was;}
 assert.match(fs.readFileSync(path.join(__dirname,'ui.js'),'utf8'),/profiel:\['member','billing','consent','agenda','coach'\]/);
 const label=client=>text(S.profiel(ctx({member:{client}}).c)).includes('Je deelt nu niets met Youri');assert.equal(label(true),true);assert.equal(label(false),false);
});
