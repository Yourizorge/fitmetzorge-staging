'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const UI=require('./reward_cabinet_ui.js'),L=require('./rewards_ledger.cjs');
const source=fs.readFileSync(__dirname+'/reward_cabinet_ui.js','utf8'),css=fs.readFileSync(__dirname+'/reward_cabinet_ui.css','utf8');
const NOW=Date.UTC(2026,11,8,12),DAY=86400000,actor='synthetic-rewards-member';
const clone=structuredClone,tick=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
class Element{
  constructor(tag,doc){this.tagName=tag.toUpperCase();this.ownerDocument=doc;this.children=[];this.attrs={};this.events=new Map();this.hidden=false;this.disabled=false;this.value='';this.open=false;this._text='';}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='value')this.value=String(v);}
  getAttribute(k){return this.attrs[k]??null;}
  appendChild(n){n.remove();this.children.push(n);n.parentNode=this;return n;}
  replaceChildren(...nodes){for(const c of this.children)c.parentNode=null;this.children=[];this._text='';nodes.forEach(n=>this.appendChild(n));}
  remove(){if(this.parentNode){this.parentNode.children=this.parentNode.children.filter(c=>c!==this);this.parentNode=null;}}
  set textContent(t){this.replaceChildren();this._text=String(t);}
  get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
  set innerHTML(_){throw Error('HTML prohibited');}
  addEventListener(t,f){if(!this.events.has(t))this.events.set(t,new Set());this.events.get(t).add(f);}
  removeEventListener(t,f){this.events.get(t)?.delete(f);}
  focus(){this.ownerDocument.activeElement=this;}
  async fire(type){if(this.disabled)return;const event={target:this,preventDefault(){this.prevented=true;}};for(const f of this.events.get(type)||[])await f(event);await tick();return event;}
}
const walk=n=>[n,...n.children.flatMap(walk)];
function initial(zone=null){return L.initial({actor,zone});}
function projection(s=initial(),now=NOW){return L.view(s,now);}
function context(){return {actor,workspace:'synthetic-workspace',session:'synthetic-session',version:0};}
function harness(overrides={}){
  const doc={createElement(tag){return new Element(tag,this);},activeElement:{outside:true}},host=doc.createElement('main');
  const state={context:context(),projection:projection(),language:0,reads:0,configures:[],...overrides};
  const options={document:doc,host,context:()=>state.context,language:()=>state.language,expanded:state.expanded,
    read:()=>{state.reads++;return state.read?state.read():state.projection;},
    configure:zone=>{state.configures.push(zone);return state.configure?state.configure(zone):projection(L.chooseZone(initial(),{actor,zone},NOW));}};
  const api=UI.create(options),all=()=>walk(host),one=pred=>all().find(pred),cls=c=>one(n=>(n.attrs.class||'').split(' ').includes(c));
  return {doc,host,state,options,api,all,cls,
    details:()=>one(n=>n.tagName==='DETAILS'),summary:()=>one(n=>n.tagName==='SUMMARY'),
    select:()=>one(n=>n.tagName==='SELECT'),form:()=>cls('rc-zone-form'),save:()=>cls('rc-zone-form').children.at(-1),reload:()=>cls('rc-reload'),
    badges:()=>all().filter(n=>(n.attrs.class||'')==='rc-badge'),progress:()=>all().filter(n=>n.tagName==='PROGRESS'),
    async choose(zone){this.select().value=zone;await this.select().fire('change');},async configure(){await this.form().fire('submit');}};
}
function record(s,category,id,revision=1,valid=true,at=NOW){return L.record(s,{actor,category,id,revision,valid,at},at);}
for(const language of [0,1,2])test('language '+language+': actual empty ledger displays 11 locked badges, source counts and blank timezone',async()=>{
  const h=harness({language});await tick();
  assert.equal(h.badges().length,11);assert.ok(h.badges().every(n=>n.attrs['data-state']==='locked'));
  assert.equal(h.progress().length,4);assert.deepEqual(h.progress().map(n=>n.attrs.max),['50','5','25','30']);
  assert.equal(h.select().value,'');assert.equal(h.form().hidden,false);assert.equal(h.save().disabled,true);
  assert.equal(h.state.configures.length,0);assert.equal(h.state.reads,1);assert.equal(h.details().open,false);
  assert.ok(h.summary().textContent.includes('0/11'));assert.equal(h.cls('rc-status').attrs['aria-live'],'polite');
});
test('all eleven approved thresholds render earned from existing ledger, not clicks',async()=>{
  let ledger=initial();
  for(const [category,n]of Object.entries({meals:50,own_workouts:5,workouts:25,checkins:30}))for(let i=1;i<=n;i++)ledger=record(ledger,category,category+'-'+i);
  const data=projection(ledger),before=clone(data),h=harness({projection:data});await tick();
  assert.equal(h.badges().length,11);assert.ok(h.badges().every(n=>n.attrs['data-state']==='earned'));assert.ok(h.summary().textContent.includes('11/11'));
  assert.deepEqual(data,before);await h.reload().fire('click');assert.equal(h.state.configures.length,0);
});
test('corrected source retains earned badge with changed status and lower current progress',async()=>{
  let s=record(initial(),'workouts','workout-private-id');s=record(s,'workouts','workout-private-id',2,false,NOW+1);
  const h=harness({projection:projection(s,NOW+1)});await tick();
  assert.equal(h.badges().filter(b=>b.attrs['data-state']==='earned_source_changed').length,1);
  assert.ok(h.host.textContent.includes('bron gewijzigd'));assert.ok(h.summary().textContent.includes('1/11'));
  assert.equal(h.progress()[2].attrs.value,'0');assert.equal(h.host.textContent.includes('workout-private-id'),false);
});
test('availability false omits unconnected progress rather than turning missing source into zero',async()=>{
  const data={...projection(),availability:{meals:false,own_workouts:false,workouts:true,checkins:true},storage:'process_memory'};
  const h=harness({projection:data});await tick();assert.equal(h.badges().length,11);assert.equal(h.progress().length,2);
  assert.equal((h.host.textContent.match(/Registratie nog niet gekoppeld/g)||[]).length,2);assert.ok(h.host.textContent.includes('serverrun'));
});
test('compact rendering includes server current/best, explicit zone and last server day, no private history',()=>{
  let s=initial('Europe/Amsterdam');s=L.open(s,{actor,requestId:'private-open-1'},NOW-DAY);s=L.open(s,{actor,requestId:'private-open-2'},NOW);
  const data={...projection(s),privateEmail:'never-render@example.invalid',futureExtension:{name:'PRIVATE'}};
  for(const language of [0,1,2]){
    const html=UI.renderCompact(data,language);assert.ok(html.includes('Europe/Amsterdam'));assert.ok(html.includes('2026-12-08'));assert.ok(html.includes('2'));
    assert.doesNotMatch(html,/synthetic-rewards-member|private-open|never-render|PRIVATE/);
  }
});
test('no opening yet is not rendered as a fabricated date or browser today',async()=>{
  const h=harness({projection:projection(initial('UTC'))});await tick();assert.ok(h.host.textContent.includes('Nog geen openingsdag geregistreerd'));
  assert.equal(h.host.textContent.includes('2026-12-08'),false);assert.equal(h.form().hidden,true);
});
test('broken server streak keeps best visible with neutral language',async()=>{
  let s=initial('UTC');s=L.open(s,{actor,requestId:'day-1'},NOW-3*DAY);s=L.open(s,{actor,requestId:'day-2'},NOW-2*DAY);
  const p=projection(s),h=harness({projection:p});assert.equal(p.streak.status,'broken');await tick();
  assert.ok(h.summary().textContent.includes('Huidige reeks: 0'));assert.ok(h.summary().textContent.includes('Langste reeks: 2'));
  assert.ok(h.summary().textContent.includes('2026-12-06'));assert.doesNotMatch(h.host.textContent,/straf|verloren|boete|broken|penalty|subscription|entitlement/i);
});
for(const zone of ['Europe/Amsterdam','Europe/Berlin','Europe/London','UTC'])test('explicit '+zone+' configuration is confirmed only by returned ledger source',async()=>{
  const h=harness();await tick();assert.deepEqual(h.select().children.map(n=>n.value),['','Europe/Amsterdam','Europe/Berlin','Europe/London','UTC']);
  await h.choose(zone);assert.equal(h.state.configures.length,0);await h.configure();
  assert.deepEqual(h.state.configures,[zone]);assert.equal(h.form().hidden,true);assert.ok(h.summary().textContent.includes(zone));
  await h.configure();assert.equal(h.state.configures.length,1);
});
for(const zone of ['', 'Mars/Base','<script>'])test('empty or unsupported timezone '+zone+' never reaches Main',async()=>{
  const h=harness();await tick();await h.choose(zone);assert.equal(h.save().disabled,true);await h.configure();assert.equal(h.state.configures.length,0);
});
test('pending config is not an optimistic zone claim and duplicate submit is suppressed',async()=>{
  const d=deferred(),h=harness({configure:()=>d.promise});await tick();await h.choose('UTC');await h.configure();
  assert.equal(h.save().disabled,true);assert.equal(h.state.configures.length,1);assert.equal(h.summary().textContent.includes('Tijdzone: UTC'),false);
  await h.configure();assert.equal(h.state.configures.length,1);d.resolve(projection(initial('UTC')));await tick();assert.equal(h.form().hidden,true);
});
test('unknown configuration outcome preserves selection and requires readback before another explicit attempt',async()=>{
  const h=harness({configure:()=>Promise.reject(Error('private backend detail'))});await tick();await h.choose('UTC');await h.configure();
  assert.equal(h.select().value,'UTC');assert.ok(h.host.textContent.includes('nog niet bevestigd'));assert.equal(h.state.configures.length,1);
  await h.configure();assert.equal(h.state.configures.length,1);assert.equal(h.host.textContent.includes('private backend detail'),false);
  await h.reload().fire('click');assert.equal(h.form().hidden,false);assert.equal(h.select().value,'UTC');
  h.state.configure=null;await h.configure();assert.equal(h.state.configures.length,2);assert.equal(h.form().hidden,true);
});
test('server readback of committed zone after a lost response locks configuration without a second write',async()=>{
  const h=harness({configure:()=>Promise.reject(Error('lost'))});await tick();await h.choose('Europe/London');await h.configure();
  h.state.projection=projection(initial('Europe/London'));await h.reload().fire('click');
  assert.equal(h.form().hidden,true);assert.equal(h.state.configures.length,1);assert.ok(h.summary().textContent.includes('Europe/London'));
});
test('mismatched configured zone is never accepted as selected zone',async()=>{
  const h=harness({configure:()=>projection(initial('Europe/Berlin'))});await tick();await h.choose('UTC');await h.configure();
  assert.equal(h.summary().textContent.includes('Europe/Berlin'),false);assert.ok(h.host.textContent.includes('nog niet bevestigd'));
});
test('configured zone cannot change or disappear on later read in this component',async()=>{
  const h=harness({projection:projection(initial('UTC'))});await tick();h.state.projection=projection(initial('Europe/Berlin'));await h.reload().fire('click');
  assert.ok(h.host.textContent.includes('sessie of bron'));assert.equal(h.form().hidden,true);
  h.state.projection=projection();await h.reload().fire('click');assert.equal(h.form().hidden,true);
});
for(const field of ['actor','workspace','session','version'])test('late read after context '+field+' change is suppressed',async()=>{
  const d=deferred(),h=harness({read:()=>d.promise});h.state.context={...h.state.context,[field]:field==='version'?1:'other'};
  d.resolve(projection());await tick();assert.equal(h.badges().length,0);assert.ok(h.host.textContent.includes('sessie of bron'));assert.equal(h.state.configures.length,0);
});
for(const field of ['actor','workspace','session','version'])test('late configure after context '+field+' change is suppressed',async()=>{
  const d=deferred(),h=harness({configure:()=>d.promise});await tick();await h.choose('UTC');await h.configure();h.state.context={...h.state.context,[field]:field==='version'?1:'other'};
  d.resolve(projection(initial('UTC')));await tick();assert.equal(h.badges().length,0);assert.equal(h.summary().textContent.includes('Tijdzone: UTC'),false);
});
test('wrong-actor projection is never exposed',async()=>{
  const h=harness({projection:projection(L.initial({actor:'other-actor',zone:'UTC'}))});await tick();assert.equal(h.badges().length,0);assert.equal(h.host.textContent.includes('other-actor'),false);
});
for(const [name,mutate]of [
  ['missing badge',p=>p.badges.pop()],['duplicate badge',p=>p.badges[1]=clone(p.badges[0])],['invented threshold',p=>p.badges[0].threshold=2],
  ['inconsistent earned',p=>p.badges[0].earned=true],['source changed mismatch',p=>p.badges[0].sourceChanged=true],
  ['missing count',p=>delete p.counts.meals],['negative count',p=>p.counts.meals=-1],['missing synthetic marker',p=>delete p.synthetic_only],
  ['external actions',p=>p.external_actions_allowed=true],['unknown zone',p=>p.zone='Mars/Base'],['fake local day',p=>p.streak.days.push({date:'2026-02-31'})]
])test('malformed '+name+' produces unavailable, never fabricated progress',async()=>{
  const p=clone(projection());mutate(p);const h=harness({projection:p});await tick();assert.equal(h.badges().length,0);assert.equal(h.progress().length,0);assert.ok(h.host.textContent.includes('niet beschikbaar'));
});
test('pending result and thrown read show different safe states with retry',async()=>{
  const h=harness({projection:{ok:false,reason:'pending',private:'secret'}});await tick();assert.ok(h.host.textContent.includes('nog niet bevestigd'));assert.equal(h.host.textContent.includes('secret'),false);
  h.state.read=()=>{throw Error('secret');};await h.reload().fire('click');assert.ok(h.host.textContent.includes('niet worden geladen'));
  h.state.read=null;h.state.projection=projection();await h.reload().fire('click');assert.equal(h.badges().length,11);
});
test('read-only caller without configure never gains a configuration action',async()=>{
  const h=harness();h.api.destroy();delete h.options.configure;const next=UI.create(h.options);await tick();assert.equal(h.form().hidden,true);next.destroy();
});
test('destroy and remount remove only owned nodes and block late callbacks',async()=>{
  const d=deferred(),h=harness({read:()=>d.promise}),sibling=h.doc.createElement('p');sibling.textContent='existing Today';h.host.appendChild(sibling);
  h.api.destroy();h.api.destroy();d.reject(Error('late'));await tick();assert.equal(h.host.textContent,'existing Today');
  h.state.read=null;const mounted=UI.create(h.options);await tick();const again=UI.create(h.options);await tick();assert.equal(h.host.children.length,2);mounted.destroy();assert.equal(h.host.children.length,2);again.destroy();assert.equal(h.host.textContent,'existing Today');
});
test('destroy during configuration prevents any view adoption',async()=>{
  const d=deferred(),h=harness({configure:()=>d.promise});await tick();await h.choose('UTC');await h.configure();h.api.destroy();d.resolve(projection(initial('UTC')));await tick();assert.equal(h.host.children.length,0);
});
test('full and compact rendering avoid private fields and HTML execution',async()=>{
  const p={...projection(),privateName:'<img src=x onerror=alert(1)>',earnedHistory:[{id:'private-source-id',email:'secret@example.invalid'}]};
  const h=harness({projection:p});await tick();assert.doesNotMatch(h.host.textContent,/private-source|secret@|<img/);assert.doesNotMatch(UI.renderCompact(p),/private-source|secret@|<img/);
  const invalid={...p,zone:'<script>'};assert.doesNotMatch(UI.renderCompact(invalid),/<script>/);
});
test('details/summary use native keyboard semantics; focus stays outside during automatic read',async()=>{
  const h=harness({expanded:true}),focus=h.doc.activeElement;await tick();assert.equal(h.details().open,true);assert.equal(h.summary().tagName,'SUMMARY');assert.equal(h.doc.activeElement,focus);
  assert.equal(h.cls('rc-status').attrs['aria-live'],'polite');assert.equal(h.cls('rc-status').attrs['aria-atomic'],'true');
  assert.equal(h.reload().attrs.type,'button');assert.equal(h.save().attrs.type,'submit');assert.ok(h.select().attrs['aria-label']);
});
test('CommonJS, browser and AMD export compatible APIs without auto-mount',()=>{
  const browser={};vm.runInNewContext(source,browser);assert.equal(typeof browser.FMZRewardCabinetUI.create,'function');assert.equal(typeof browser.FMZRewardCabinetUI.renderCompact,'function');
  let exported;const define=(_,factory)=>{exported=factory();};define.amd=true;vm.runInNewContext(source,{define});assert.equal(typeof exported.create,'function');
});
test('layout wraps without horizontal card strip; theme and keyboard CSS have no remote resources',()=>{
  assert.match(css,/grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);assert.match(css,/@media\(max-width:380px\)/);assert.match(css,/grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css,/flex-wrap:wrap/);assert.match(css,/min-height:44px/);assert.match(css,/focus-visible/);assert.match(css,/forced-colors/);
  for(const name of ['surface','fg','line','green','muted'])assert.ok(css.includes('var(--'+name));
  assert.doesNotMatch(css,/overflow-x\s*:\s*(scroll|auto)|@import|url\(/);
  assert.doesNotMatch(source,/innerHTML|Date\.now|new Date|fetch\(|localStorage|sessionStorage/);
});
test('older evaluated_at cannot replace a newer accepted source',async()=>{
  const h=harness();await tick();h.state.projection=projection(initial(),NOW-1);await h.reload().fire('click');
  assert.equal(h.badges().length,0);assert.ok(h.host.textContent.includes('sessie of bron'));
});
test('explicit configuration returns focus to summary when configuration controls disappear',async()=>{
  const h=harness();await tick();await h.choose('UTC');h.save().focus();await h.configure();
  assert.equal(h.doc.activeElement,h.summary());assert.equal(h.form().hidden,true);
});
for(const language of [0,1,2])for(const amount of [0,1,2])test('day grammar: language '+language+', numeric '+amount+' in compact and full current/best',async()=>{
  let ledger=initial('UTC');
  for(let i=0;i<amount;i++)ledger=L.open(ledger,{actor,requestId:'grammar-day-'+i},NOW-(amount-1-i)*DAY);
  const data=projection(ledger),before=clone(data),h=harness({projection:data,language});await tick();
  const unit=(amount===1?['dag','day','Tag']:['dagen','days','Tage'])[language],expected=amount+' '+unit;
  const current=['Huidige reeks','Current streak','Aktuelle Serie'][language]+': '+expected;
  const best=['Langste reeks','Best streak','Längste Serie'][language]+': '+expected;
  assert.ok(h.cls('rc-compact').children.some(n=>n.textContent===current));
  assert.ok(h.cls('rc-compact').children.some(n=>n.textContent===best));
  assert.deepEqual(h.all().filter(n=>n.tagName==='DD').map(n=>n.textContent),[expected,expected]);
  const compact=UI.renderCompact(data,language);
  assert.ok(compact.includes('>'+current+'</span>'));assert.ok(compact.includes('>'+best+'</span>'));
  assert.deepEqual(data,before);h.api.destroy();
});
