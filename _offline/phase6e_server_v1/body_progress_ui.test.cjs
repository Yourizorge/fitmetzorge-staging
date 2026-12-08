'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const UI=require('./body_progress_ui.js');
const Adapter=require('./body_progress_v1/adapter.cjs');
const Fixture=require('./body_progress_v1/fixtures.cjs');
const fields=['waist_cm','chest_cm','hips_cm','upper_arm_left_cm','upper_arm_right_cm','thigh_left_cm','thigh_right_cm'];
const context=()=>({actor:'synthetic-member',workspace:'synthetic-workspace',session:7,version:4});
const locales=['nl-NL','en-GB','de-DE'];
const words=[
 {title:'Gewicht en lichaamsmetingen',metric:'kg en cm',imperial:'lb en in',missing:'Niet vastgelegd',empty:'Geen registraties in dit bronvenster.',failed:'Lezen is niet gelukt.',unavailable:'De bron ontbreekt',weight:'Gewicht',measure:['Taille','Borst','Heupen','Bovenarm links','Bovenarm rechts','Bovenbeen links','Bovenbeen rechts']},
 {title:'Weight and body measurements',metric:'kg and cm',imperial:'lb and in',missing:'Not recorded',empty:'No records in this source window.',failed:'Reading failed.',unavailable:'The source is unavailable',weight:'Weight',measure:['Waist','Chest','Hips','Left upper arm','Right upper arm','Left thigh','Right thigh']},
 {title:'Gewicht und Körpermaße',metric:'kg und cm',imperial:'lb und in',missing:'Nicht erfasst',empty:'Keine Einträge in diesem Quellzeitraum.',failed:'Lesen fehlgeschlagen.',unavailable:'Die Quelle ist nicht verfügbar',weight:'Gewicht',measure:['Taille','Brust','Hüfte','Linker Oberarm','Rechter Oberarm','Linker Oberschenkel','Rechter Oberschenkel']}
];
// Hand-authored projection for isolated renderer boundaries; not a new source schema.
function projection(unitSystem='metric',binding=context()){
 const row=(id,raw)=>({id,log_date:'2026-12-07',updated_at:'2026-12-07T12:00:00Z',source_version:5,raw,
  projected:Object.fromEntries(Object.entries(raw).map(([k,v])=>[k,{value:v===null?null:unitSystem==='metric'?v:v*(k==='weight_kg'?2.2046226218:1/2.54),unit:k==='weight_kg'?(unitSystem==='metric'?'kg':'lb'):(unitSystem==='metric'?'cm':'in')}]))});
 return {ok:true,reason:'ok',synthetic_only:true,read_only:true,active_rows_only:true,revision_history_available:false,
  binding:{actor:binding.actor,workspace:binding.workspace,viewVersion:binding.version,sourceVersion:5,sourceHash:'a'.repeat(64)},
  source:{id:'phase5-body-progress-v1',version:5,history_locked:false},unitSystem,
  weightRows:[row('b0000000-0000-4000-8000-000000000001',{weight_kg:75.5})],
  measurementRows:[row('c0000000-0000-4000-8000-000000000001',Object.fromEntries(fields.map((f,i)=>[f,[82,null,98,31,31.5,52,52.5][i]])))]};
}
function actual(unitSystem='metric',language=0,modify=()=>{}){
 const c=context(),view={...c,role:'member',hosted:false,durable:false,capabilities:{registration12:false},state:{synthetic_only:true,server_candidate:true,route:'A',revision:c.version,clock:Date.parse('2026-12-08T15:00:00Z'),preferences:{units:'metric'},consent:true,consentExpires:null}};
 const pair=Fixture.fromView(view,{session:'server-only-synthetic-session'});modify(pair);
 return Adapter.read(pair.source,pair.expected,{unitSystem,language:['nl','en','de'][language]});
}
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function noFacts(html){assert.doesNotMatch(html,/bp-record|<details>|<dl>|75[,.]5|166[,.]45/);}
function unavailable(p,c=context()){
 let html;assert.doesNotThrow(()=>{html=UI.render(p,c);});assert.match(html,/data-bp-state="unavailable"/);noFacts(html);
}

// Four native controls/content nodes; event dispatch intentionally also works
// on disabled controls to exercise controller guards beyond browser behavior.
function mount(){
 const nodes=new Map();let html='';
 function node(){const listeners=new Map();return {value:'',disabled:false,innerHTML:'',textContent:'',
  addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn);},
  removeEventListener(type,fn){listeners.get(type)?.delete(fn);},
  emit(type){for(const fn of listeners.get(type)||[])fn({target:this});},
  listenerCount(){return [...listeners.values()].reduce((n,s)=>n+s.size,0);}};}
 const host={classList:{add(){}},get innerHTML(){return html;},set innerHTML(value){html=value;nodes.clear();for(const m of value.matchAll(/\b(data-bp-(?:units|reload|status|result))\b/g))nodes.set('['+m[1]+']',node());},
  querySelector(selector){return nodes.get(selector)||null;},replaceChildren(){html='';nodes.clear();}};
 return {host,document:{}};
}
function harness({language=0,units='metric',current=context(),read,dom=mount()}={}){
 let active=current;const requests=[];
 const controller=UI.create({...dom,context:()=>active,language:()=>language,units:()=>units,read:options=>{
  const request={options:structuredClone(options),...deferred()};requests.push(request);return read?read(options):request.promise;
 }});
 return {...dom,controller,requests,context:value=>{active=value;},
  select:dom.host.querySelector('[data-bp-units]'),button:dom.host.querySelector('[data-bp-reload]'),status:dom.host.querySelector('[data-bp-status]'),result:dom.host.querySelector('[data-bp-result]')};
}

for(const language of [0,1,2])for(const units of ['metric','imperial'])test(`NL/EN/DE labels and actual adapter units ${language}/${units}`,async()=>{
 const p=actual(units,language);assert.equal(p.ok,true);const before=JSON.stringify(p),html=UI.render(p,context(),language);
 assert.match(html,/data-bp-state="ready"/);assert.ok(html.includes('<dt>'+words[language].weight+'</dt>'));
 for(const label of words[language].measure)assert.ok(html.includes('<dt>'+label+'</dt>'));
 assert.ok(html.includes(words[language].missing));
 for(const [key,row] of [['weight_kg',p.weightRows[0]],['waist_cm',p.measurementRows[0]]]){
  const cell=row.projected[key],shown=new Intl.NumberFormat(locales[language],{maximumFractionDigits:2}).format(cell.value)+' '+cell.unit;
  assert.ok(html.includes('<dd>'+shown+'</dd>'));
 }
 assert.ok(html.includes('<dd>75.5 kg</dd>'));assert.ok(html.includes('<dd>82 cm</dd>'));assert.equal(JSON.stringify(p),before);
 const h=harness({language,units});assert.ok(h.host.innerHTML.includes(words[language].title));
 assert.ok(h.host.innerHTML.includes(words[language].metric));assert.ok(h.host.innerHTML.includes(words[language].imperial));
 assert.deepEqual(h.requests[0].options,{unitSystem:units,language:['nl','en','de'][language]});
 h.requests[0].resolve(p);await tick();assert.equal(h.select.value,units);assert.match(h.result.innerHTML,/data-bp-state="ready"/);h.controller.destroy();
});

for(const language of [0,1,2])for(const units of ['metric','imperial'])test(`null stays missing and numerical zero stays zero ${language}/${units}`,()=>{
 // A defensive renderer-only fixture: zero is NOT admitted by the source adapter's measurement ranges.
 const p=projection(units),r=p.measurementRows[0];r.raw.waist_cm=0;r.projected.waist_cm.value=0;
 const html=UI.render(p,context(),language),unit=units==='metric'?'cm':'in';
 assert.ok(html.includes('<dt>'+words[language].measure[0]+'</dt><dd>0 '+unit+'</dd>'));
 assert.ok(html.includes('<dt>'+words[language].measure[1]+'</dt><dd>'+words[language].missing+'</dd>'));
 assert.doesNotMatch(html,/null|undefined|NaN/);
 const weight=p.weightRows[0],weightUnit=units==='metric'?'kg':'lb';
 weight.raw.weight_kg=0;weight.projected.weight_kg.value=0;
 assert.ok(UI.render(p,context(),language).includes('<dt>'+words[language].weight+'</dt><dd>0 '+weightUnit+'</dd>'));
 weight.raw.weight_kg=null;weight.projected.weight_kg.value=null;
 assert.ok(UI.render(p,context(),language).includes('<dt>'+words[language].weight+'</dt><dd>'+words[language].missing+'</dd>'));
});

test('metadata is escaped and unknown private fields/text never enter output',()=>{
 const p=projection(),injection='<img src=x onerror="INJECT">&\'"';
 for(const row of [...p.weightRows,...p.measurementRows]){row.updated_at=injection;row.notes='PRIVATE_NOTES';row.raw.privatechat='PRIVATE_CHAT';for(const cell of Object.values(row.projected))cell.text='<script>PRIVATE_TEXT</script>';}
 p.medical='PRIVATE_MEDICAL';p.media='PRIVATE_MEDIA';p.binding.email='PRIVATE_EMAIL';p.source.id='<script>PRIVATE_SOURCE</script>';
 const html=UI.render(p,context());assert.match(html,/data-bp-state="ready"/);
 assert.ok(html.includes('&lt;img src=x onerror=&quot;INJECT&quot;&gt;&amp;&#39;&quot;'));
 assert.doesNotMatch(html,/<img|<script|PRIVATE_|onerror="/);
});

for(const [name,mutate] of [
 ['not ok',p=>{p.ok=false;}],['missing synthetic marker',p=>{delete p.synthetic_only;}],['write enabled',p=>{p.read_only=false;}],
 ['history rows',p=>{p.active_rows_only=false;}],['revision history claim',p=>{p.revision_history_available=true;}],
 ['missing binding',p=>{delete p.binding;}],['wrong actor',p=>{p.binding.actor='another';}],['wrong workspace',p=>{p.binding.workspace='another';}],['stale view version',p=>{p.binding.viewVersion++;}],
 ['missing source',p=>{delete p.source;}],['zero source revision',p=>{p.source.version=0;}],['noninteger source revision',p=>{p.source.version=1.5;}],
 ['wrong units',p=>{p.unitSystem='stone';}],['missing weight array',p=>{delete p.weightRows;}],['nonarray measurements',p=>{p.measurementRows={};}],
 ['null row',p=>{p.weightRows=[null];}],['duplicate ID',p=>{p.weightRows.push(structuredClone(p.weightRows[0]));}],
 ['too many rows',p=>{p.weightRows=Array.from({length:367},(_,i)=>({...p.weightRows[0],id:String(i)}));}],
 ['stale row source',p=>{p.weightRows[0].source_version++;}],['injected date',p=>{p.weightRows[0].log_date='<img src=x>'; }],
 ['missing metadata',p=>{delete p.weightRows[0].updated_at;}],['oversized metadata',p=>{p.weightRows[0].updated_at='x'.repeat(161);}],
 ['missing raw',p=>{delete p.weightRows[0].raw;}],['missing cell',p=>{delete p.measurementRows[0].projected.chest_cm;}],
 ['missing raw measure',p=>{delete p.measurementRows[0].raw.chest_cm;}],['raw string zero',p=>{p.weightRows[0].raw.weight_kg='0';}],
 ['projected string zero',p=>{p.weightRows[0].projected.weight_kg.value='0';}],['nonfinite raw',p=>{p.weightRows[0].raw.weight_kg=NaN;}],
 ['nonfinite projected',p=>{p.weightRows[0].projected.weight_kg.value=Infinity;}],['null mismatch',p=>{p.weightRows[0].projected.weight_kg.value=null;}],
 ['missing changed to zero',p=>{p.measurementRows[0].projected.chest_cm.value=0;}],['unit injection',p=>{p.weightRows[0].projected.weight_kg.unit='<script>'; }]
])test('malformed/wrong projection fails closed: '+name,()=>{const p=projection();mutate(p);unavailable(p);});

for(const [name,c] of [['null',null],['empty',{}],['empty actor',{...context(),actor:''}],['null workspace',{...context(),workspace:null}],['negative version',{...context(),version:-1}],['missing session',(({session,...rest})=>rest)(context())],['null session',{...context(),session:null}]])test('invalid context blocks read and pure render: '+name,()=>{
 const p=projection('metric',c||{});unavailable(p,c);
 const h=harness({current:c});assert.equal(h.requests.length,0);noFacts(h.result.innerHTML);h.controller.destroy();
});

test('projection with missing binding and empty context returns unavailable rather than throwing',()=>{const p=projection();delete p.binding;unavailable(p,{});});

test('real empty adapter source remains explicit empty rather than missing numeric readings',()=>{
 const p=actual('metric',1,pair=>{pair.source.dashboard.weights=[];pair.source.dashboard.measurements=[];pair.expected.sourceHash=Adapter.sourceHash(pair.source);});
 assert.equal(p.ok,true);assert.equal(p.reason,'empty');const html=UI.render(p,context(),1);assert.match(html,/data-bp-state="ready"/);assert.ok(html.includes(words[1].empty));noFacts(html);
});

for(const reason of ['consent','actor','stale'])test('actual adapter '+reason+' refusal shows no facts',()=>{
 const p=actual('metric',0,pair=>{if(reason==='consent')pair.expected.consent=false;else if(reason==='actor')pair.expected.actor='other';else pair.expected.sourceVersion++;});
 assert.equal(p.ok,false);assert.equal(p.reason,reason);unavailable(p);
});

test('actual history-locked projection is unavailable, not an apparently empty accessible window',()=>{
 const p=actual('metric',0,pair=>{const d=pair.source.dashboard;d.history_locked=true;d.window_end=new Date(Date.parse(d.window_start)-86400000).toISOString().slice(0,10);d.weights=[];d.measurements=[];pair.expected.sourceHash=Adapter.sourceHash(pair.source);});
 assert.equal(p.ok,true);assert.equal(p.reason,'history_locked');unavailable(p);
});

test('contradictory source version in projection binding fails closed',()=>{const p=projection();p.binding.sourceVersion++;unavailable(p);});

for(const language of [0,1,2])test(`selected view units survive error and explicit retry ${language}`,async()=>{
 const h=harness({language});h.requests[0].resolve(projection());await tick();assert.match(h.result.innerHTML,/bp-record/);
 h.select.value='imperial';h.select.emit('change');assert.equal(h.requests.length,2);assert.equal(h.select.disabled,true);assert.equal(h.button.disabled,true);noFacts(h.result.innerHTML);
 h.button.emit('click');h.select.emit('change');assert.equal(h.requests.length,2);
 h.requests[1].reject(Error('private-error-details'));await tick();assert.equal(h.select.value,'imperial');assert.equal(h.select.disabled,false);assert.equal(h.button.disabled,false);
 assert.ok(h.status.textContent.includes(words[language].failed));assert.doesNotMatch(h.status.textContent,/private-error/);noFacts(h.result.innerHTML);
 h.button.emit('click');assert.deepEqual(h.requests[2].options,{unitSystem:'imperial',language:['nl','en','de'][language]});h.requests[2].resolve(projection('imperial'));await tick();assert.match(h.result.innerHTML,/bp-record/);h.controller.destroy();
});

test('wrong response units clear stale facts and retain selected view for retry',async()=>{
 const h=harness({units:'imperial'});h.requests[0].resolve(projection('metric'));await tick();assert.ok(h.status.textContent.includes(words[0].failed));noFacts(h.result.innerHTML);assert.equal(h.select.value,'imperial');h.controller.destroy();
});

test('invalid unit selection is restored without another read',async()=>{
 const h=harness();h.requests[0].resolve(projection());await tick();h.select.value='<script>';h.select.emit('change');assert.equal(h.select.value,'metric');assert.equal(h.requests.length,1);h.controller.destroy();
});

for(const key of ['actor','workspace','session','version'])test(`deferred response after ${key} change cannot show old facts`,async()=>{
 const h=harness();const next={...context(),[key]:typeof context()[key]==='number'?context()[key]+1:'other'};h.context(next);
 h.requests[0].resolve(projection());await tick();noFacts(h.result.innerHTML);assert.ok(h.status.textContent.includes(words[0].unavailable));h.controller.destroy();
});

for(const outcome of ['success','failure'])test('late logout '+outcome+' never restores body data',async()=>{
 const h=harness();h.requests[0].resolve(projection());await tick();assert.match(h.result.innerHTML,/bp-record/);
 h.button.emit('click');noFacts(h.result.innerHTML);h.context(null);
 if(outcome==='success')h.requests[1].resolve(projection());else h.requests[1].reject(Error('late read'));
 await tick();noFacts(h.result.innerHTML);h.button.emit('click');assert.equal(h.requests.length,2);assert.ok(h.status.textContent.includes(words[0].unavailable));h.controller.destroy();
});

test('capture is a snapshot even when the caller mutates its context object in place',async()=>{
 const current=context(),h=harness({current});current.version++;
 h.requests[0].resolve(projection());await tick();noFacts(h.result.innerHTML);assert.ok(h.status.textContent.includes(words[0].unavailable));h.controller.destroy();
});

test('destroy removes previously rendered facts and listeners without starting another read',async()=>{
 const h=harness();h.requests[0].resolve(projection());await tick();assert.match(h.result.innerHTML,/bp-record/);
 h.controller.destroy();assert.equal(h.host.innerHTML,'');assert.equal(h.select.listenerCount(),0);assert.equal(h.button.listenerCount(),0);
 h.button.emit('click');h.select.emit('change');assert.equal(h.requests.length,1);
});

for(const outcome of ['success','failure'])test('destroy and remount suppress old '+outcome+' completion',async()=>{
 const dom=mount(),old=harness({dom});old.controller.destroy();assert.equal(old.host.innerHTML,'');assert.equal(old.select.listenerCount(),0);assert.equal(old.button.listenerCount(),0);
 const fresh=harness({dom,current:{...context(),session:8},units:'imperial'});fresh.requests[0].resolve(projection('imperial'));await tick();const before=[fresh.result.innerHTML,fresh.status.textContent,fresh.select.value];
 if(outcome==='success')old.requests[0].resolve(projection());else old.requests[0].reject(Error('late failure'));await tick();
 assert.deepEqual([fresh.result.innerHTML,fresh.status.textContent,fresh.select.value],before);old.button.emit('click');assert.equal(old.requests.length,1);fresh.controller.destroy();
});

test('synchronous read failure uses the same retryable state without leaking the error',async()=>{
 const h=harness({units:'imperial',read(){throw Error('private-failure');}});await tick();noFacts(h.result.innerHTML);assert.ok(h.status.textContent.includes(words[0].failed));assert.equal(h.select.value,'imperial');assert.equal(h.select.disabled,false);h.controller.destroy();
});

test('browser UMD export loads without CommonJS and renders the same projection',()=>{
 const sandbox=vm.createContext({Intl});vm.runInContext(fs.readFileSync(path.join(__dirname,'body_progress_ui.js'),'utf8'),sandbox);
 assert.equal(typeof sandbox.FMZBodyProgressUI.create,'function');assert.equal(sandbox.FMZBodyProgressUI.render(projection(),context(),1),UI.render(projection(),context(),1));
});
