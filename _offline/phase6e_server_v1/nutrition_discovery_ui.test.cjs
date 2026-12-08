'use strict';
// Interactive DOM doubles + real existing adapter/model. No browser/server/network.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const UI=require('./nutrition_discovery_ui.js'),A=require('./parallel_nutrition_v1/adapter.cjs'),F=require('./parallel_nutrition_v1/fixtures.cjs');
const source=fs.readFileSync(__dirname+'/nutrition_discovery_ui.js','utf8');
const css=fs.readFileSync(__dirname+'/nutrition_discovery_ui.css','utf8');
const clone=structuredClone;
// DOM event propagation and text nodes are deliberately independent of the UI helpers.
class Element{
  constructor(tag,doc){this.tagName=tag.toUpperCase();this.ownerDocument=doc;this.children=[];this.attrs={};this.events=new Map();this.value='';this.hidden=false;this.disabled=false;this._text='';}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='value')this.value=String(v);}
  getAttribute(k){return this.attrs[k]??null;}
  appendChild(n){n.remove();this.children.push(n);n.parentNode=this;return n;}
  replaceChildren(...ns){for(const c of this.children)c.parentNode=null;this.children=[];this._text='';ns.forEach(n=>this.appendChild(n));}
  remove(){if(this.parentNode){this.parentNode.children=this.parentNode.children.filter(c=>c!==this);this.parentNode=null;}}
  set textContent(t){this.replaceChildren();this._text=String(t);}
  get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
  addEventListener(t,f){if(!this.events.has(t))this.events.set(t,new Set());this.events.get(t).add(f);}
  removeEventListener(t,f){this.events.get(t)?.delete(f);}
  focus(){this.ownerDocument.activeElement=this;}
  async fire(type,details={}){
    if(type==='click'&&this.disabled)return;
    const e={type,target:this,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...details};
    const promises=[];
    for(let n=this;n;n=n.parentNode){for(const fn of n.events.get(type)||[])promises.push(fn(e));if(typeof n['on'+type]==='function')promises.push(n['on'+type](e));}
    await Promise.all(promises);await tick();return e;
  }
}
const walk=n=>[n,...n.children.flatMap(walk)];
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function fixture(){
  const c=F.context(),b=A.bind(c);assert.equal(b.ok,true);
  const destinations=c.view.state.active.nutrition.meals.flatMap((m,meal)=>m.items.map((row,item)=>({meal,item,name:row.name,grams:row.grams,alternatives:row.alternatives})));
  return {c,context:{actor:c.view.actor,workspace:c.view.workspace,session:c.session,version:c.view.version,binding:b.binding,enabled:true,destinations}};
}
function harness(overrides={}){
  const f=fixture(),doc={activeElement:null,createElement(tag){return new Element(tag,this);}},host=doc.createElement('main');
  const state={context:f.context,language:'nl',reads:[],prepares:[],handed:[],...overrides};
  const common=()=>({actor:f.c.view.actor,workspace:f.c.view.workspace,session:f.c.session,binding:state.context.binding});
  const options={document:doc,host,context:()=>state.context,language:()=>state.language,
    read:r=>{state.reads.push(clone(r));return state.read?state.read(r):A.read(f.c,{...common(),...r});},
    prepare:r=>{state.prepares.push(clone(r));return state.prepare?state.prepare(r):A.prepareEdit(f.c,{...common(),...r});},
    onPrepared:r=>{state.handed.push(clone(r));return state.onPrepared?.(r);}};
  const api=UI.create(options),all=()=>walk(host),one=pred=>all().find(pred);
  const cls=name=>one(n=>(n.attrs.class||'').split(' ').includes(name));
  const controls={query:()=>one(n=>n.tagName==='INPUT'&&n.attrs.type==='search'),code:()=>one(n=>n.tagName==='INPUT'&&n.attrs.inputmode==='numeric'),
    grams:()=>one(n=>n.tagName==='INPUT'&&n.attrs.inputmode==='decimal'),dest:()=>one(n=>n.tagName==='SELECT'),
    tab:m=>one(n=>n.attrs.role==='tab'&&n.attrs.id.endsWith('-'+m)),status:()=>cls('nd-status'),result:()=>one(n=>n.attrs['data-nd-result']==='0'),
    searchForm:()=>cls('nd-search'),selectionForm:()=>cls('nd-selection-form'),review:()=>cls('nd-selection-form').children.at(-1),
    next:()=>cls('nd-actions').children[1],previous:()=>cls('nd-actions').children[0]};
  return {...f,doc,host,state,options,api,all,cls,...controls,
    async type(n,value){n.value=value;await n.fire('input');},
    async search(q='potato'){await this.type(this.query(),q);await this.searchForm().fire('submit');},
    async choose(){await this.result().fire('click');},
    async destination(value='0:0'){this.dest().value=value;await this.dest().fire('change');},
    async ready(){await this.search();await this.choose();await this.destination();}
  };
}
for(const language of ['nl','en','de'])test(language+': actual adapter search/select/prepare -> existing review request only',async()=>{
  const h=harness({language}),before=clone(h.c);
  assert.equal(h.state.reads.length,0);await h.ready();
  assert.equal(h.cls('nd-selection').textContent.includes('syn17-food-catalog v1'),true);
  assert.equal(h.cls('nd-selection').textContent.includes('potato v1'),true);
  assert.equal(h.grams().value,'200');assert.equal(h.state.prepares.length,0);assert.equal(h.state.handed.length,0);
  await h.selectionForm().fire('submit');
  assert.deepEqual(h.state.reads,[{mode:'search',query:'potato',limit:20,offset:0}]);
  const selection={food:'potato',foodVersion:1,meal:0,item:0,grams:200};
  assert.deepEqual(h.state.prepares,[{selection}]);
  assert.deepEqual(h.state.handed,[{action:'edit',data:{domain:'nutrition_item',value:selection}}]);
  assert.deepEqual(h.c,before);assert.equal(h.status().attrs['data-state'],'handed');
});
test('barcode tab sends exact string; no numeric conversion or automatic lookup on typing',async()=>{
  const h=harness();await h.tab('barcode').fire('click');await h.type(h.code(),'00000024');
  assert.equal(h.state.reads.length,0);await h.searchForm().fire('submit');
  assert.deepEqual(h.state.reads[0],{mode:'barcode',query:'00000024',limit:20,offset:0});
  assert.equal(h.result().textContent,'Kiezen');assert.equal(h.state.prepares.length,0);
});
test('recent/favorites read existing source; no new catalog or favorite writes',async()=>{
  const h=harness();await h.tab('recent').fire('click');assert.ok(h.result());
  assert.deepEqual(h.state.reads[0],{mode:'recent',query:'',limit:20,offset:0});
  await h.tab('favorites').fire('click');assert.equal(h.status().attrs['data-state'],'empty');assert.equal(h.result(),undefined);
  assert.equal(h.state.prepares.length,0);
});
for(const [reason,status]of [['source_missing','missing'],['barcode_unknown','unknown'],['barcode_invalid','badCode'],['source_conflict','stale'],['excluded','blocked']])
test(reason+' is localized and retains both search drafts',async()=>{
  const h=harness({read:()=>({ok:false,reason,items:[]})});await h.search('typed query');
  await h.tab('barcode').fire('click');await h.type(h.code(),'00000024');await h.searchForm().fire('submit');
  assert.equal(h.status().attrs['data-state'],status);assert.equal(h.code().value,'00000024');
  await h.tab('search').fire('click');assert.equal(h.query().value,'typed query');
});
test('thrown read and prepare failures preserve input and permit explicit retry',async()=>{
  const h=harness();await h.ready();await h.type(h.grams(),'225');
  h.state.prepare=()=>{throw Error('transport');};await h.selectionForm().fire('submit');
  assert.equal(h.status().attrs['data-state'],'error');assert.equal(h.grams().value,'225');assert.equal(h.query().value,'potato');assert.equal(h.dest().value,'0:0');
  h.state.prepare=null;await h.selectionForm().fire('submit');assert.equal(h.state.handed.length,1);
  h.state.read=()=>Promise.reject(Error('transport'));await h.searchForm().fire('submit');
  assert.equal(h.status().attrs['data-state'],'error');assert.equal(h.grams().value,'225');assert.equal(h.query().value,'potato');
});
for(const grams of ['', ' ', '0','-1','201','not-a-number'])test('invalid grams '+JSON.stringify(grams)+' never open review',async()=>{
  const h=harness();await h.ready();await h.type(h.grams(),grams);await h.selectionForm().fire('submit');
  assert.equal(h.state.handed.length,0);assert.equal(h.grams().value,grams);
});
test('destination and compatible alternative are mandatory; selecting product preserves typed grams',async()=>{
  const h=harness();await h.search();await h.type(h.grams(),'225');await h.choose();assert.equal(h.grams().value,'225');
  await h.selectionForm().fire('submit');assert.equal(h.state.prepares.length,0);
  await h.destination('0:1');assert.equal(h.review().disabled,true);await h.selectionForm().fire('submit');assert.equal(h.state.prepares.length,0);
});
test('slow older search and query changed while loading cannot replace latest results',async()=>{
  const d=deferred(),h=harness({read:()=>d.promise});await h.search('old query');assert.equal(h.status().attrs['data-state'],'loading');
  await h.type(h.query(),'new query');d.resolve({ok:false,reason:'source_missing'});await tick();
  assert.equal(h.status().attrs['data-state'],'idle');assert.equal(h.query().value,'new query');assert.equal(h.result(),undefined);
});
test('tab switch suppresses an older rejected request',async()=>{
  const d=deferred(),h=harness({read:()=>d.promise});await h.search();h.state.read=()=>({ok:true,binding:h.state.context.binding,items:[],total:0,nextOffset:null});
  await h.tab('favorites').fire('click');d.reject(Error('late'));await tick();assert.equal(h.status().attrs['data-state'],'empty');
});
for(const field of ['actor','workspace','session','binding','version'])test('read response after '+field+' change is suppressed',async()=>{
  const d=deferred(),h=harness({read:()=>d.promise});await h.search('private draft');
  h.state.context={...h.state.context,[field]:field==='version'?1:'changed'};
  d.resolve({ok:true,binding:h.context.binding,items:[],total:0,nextOffset:null});await tick();
  assert.equal(h.status().attrs['data-state'],'stale');assert.equal(h.result(),undefined);
  assert.equal(h.query().value,['actor','workspace','session'].includes(field)?'':'private draft');
});
for(const field of ['actor','workspace','session','binding','version','destinations'])test('prepare response after '+field+' change cannot reach review',async()=>{
  const h=harness();await h.ready();const d=deferred(),good=A.prepareEdit(h.c,{actor:h.context.actor,workspace:h.context.workspace,session:h.context.session,binding:h.context.binding,selection:{food:'potato',foodVersion:1,meal:0,item:0,grams:200}});
  h.state.prepare=()=>d.promise;const pending=h.selectionForm().fire('submit');await tick();
  h.state.context={...h.state.context,[field]:field==='version'?1:field==='destinations'?[]:'changed'};
  d.resolve(good);await pending;assert.equal(h.state.handed.length,0);assert.equal(h.status().attrs['data-state'],'stale');
});
test('typing during prepare cancels that result and retains new grams',async()=>{
  const h=harness();await h.ready();const d=deferred();h.state.prepare=()=>d.promise;
  const pending=h.selectionForm().fire('submit');await tick();await h.type(h.grams(),'225');
  d.resolve({ok:false,reason:'source_missing'});await pending;assert.equal(h.grams().value,'225');assert.equal(h.status().attrs['data-state'],'idle');assert.equal(h.state.handed.length,0);
});
test('duplicate prepare while pending does not dispatch twice',async()=>{
  const h=harness();await h.ready();const d=deferred();h.state.prepare=()=>d.promise;
  const pending=h.selectionForm().fire('submit');await tick();await h.selectionForm().fire('submit');
  assert.equal(h.state.prepares.length,1);d.resolve({ok:false,reason:'blocked'});await pending;
});
for(const tamper of ['binding','food','grams','action','extra'])test('wrong prepared '+tamper+' rejected before handoff',async()=>{
  const h=harness();await h.ready();h.state.prepare=r=>{
    const result=A.prepareEdit(h.c,{actor:h.context.actor,workspace:h.context.workspace,session:h.context.session,binding:h.context.binding,...r});
    if(tamper==='binding')result.binding='wrong';else if(tamper==='food')result.request.data.value.food='rice';else if(tamper==='grams')result.request.data.value.grams=225;
    else if(tamper==='action')result.request.action='apply';else result.request.extra=true;
    return result;
  };
  await h.selectionForm().fire('submit');assert.equal(h.state.handed.length,0);assert.equal(h.status().attrs['data-state'],'stale');assert.equal(h.grams().value,'200');
});
test('read response binding and malformed rows fail closed',async()=>{
  const h=harness();h.state.read=r=>({...A.read(h.c,{actor:h.context.actor,workspace:h.context.workspace,session:h.context.session,binding:h.context.binding,...r}),binding:'wrong'});
  await h.search();assert.equal(h.status().attrs['data-state'],'stale');assert.equal(h.result(),undefined);
  h.state.read=()=>({ok:true,binding:h.context.binding,items:[{food:'invented'}],total:1,nextOffset:null});
  await h.search();assert.equal(h.status().attrs['data-state'],'missing');assert.equal(h.result(),undefined);
});
test('disabled/revoked context shows missing and does not call either callback',async()=>{
  const h=harness();h.state.context.enabled=false;await h.searchForm().fire('submit');
  assert.equal(h.state.reads.length,0);assert.equal(h.state.prepares.length,0);assert.equal(h.status().attrs['data-state'],'missing');
});
test('keyboard tabs wrap with arrows, Home/End and native form submit',async()=>{
  const h=harness();const e=await h.tab('search').fire('keydown',{key:'ArrowLeft'});
  assert.equal(e.defaultPrevented,true);assert.equal(h.doc.activeElement,h.tab('favorites'));assert.equal(h.tab('favorites').attrs.tabindex,'0');
  await h.tab('favorites').fire('keydown',{key:'Home'});assert.equal(h.doc.activeElement,h.tab('search'));
  await h.tab('search').fire('keydown',{key:'End'});assert.equal(h.doc.activeElement,h.tab('favorites'));
  assert.equal(h.cls('nd-status').attrs['aria-live'],'polite');
});
test('untrusted names/source identifiers remain text, never HTML',async()=>{
  const h=harness();h.state.read=r=>{
    const result=A.read(h.c,{actor:h.context.actor,workspace:h.context.workspace,session:h.context.session,binding:h.context.binding,...r});
    result.items[0].name=['<img src=x onerror=alert(1)>','x','x'];result.items[0].catalogId='<script>bad</script>';return result;
  };
  await h.search();assert.ok(h.host.textContent.includes('<img src=x'));assert.equal(h.all().some(n=>['IMG','SCRIPT'].includes(n.tagName)),false);
});
test('destroy removes owned nodes/listeners and suppresses late response; other host content remains',async()=>{
  const d=deferred(),h=harness({read:()=>d.promise}),sibling=h.doc.createElement('p');sibling.textContent='existing nutrition';h.host.appendChild(sibling);
  await h.search();h.api.destroy();h.api.destroy();d.reject(Error('late'));await tick();
  assert.equal(h.host.textContent,'existing nutrition');assert.equal(h.state.handed.length,0);
});
test('remount on same host disposes previous component',()=>{
  const h=harness();const next=UI.create(h.options);assert.equal(h.host.children.length,1);h.api.destroy();assert.equal(h.host.children.length,1);next.destroy();assert.equal(h.host.children.length,0);
});
test('UMD exports browser and AMD entrypoints without accessing network or document',()=>{
  const browser={};vm.runInNewContext(source,browser);assert.equal(typeof browser.FMZNutritionDiscoveryUI.create,'function');
  let exported;const define=(deps,factory)=>{exported=factory();};define.amd=true;vm.runInNewContext(source,{define});assert.equal(typeof exported.create,'function');
});
test('responsive scoped theme/keyboard CSS has no remote resource or motion dependency',()=>{
  assert.match(css,/@media\(max-width:480px\)/);assert.match(css,/min-height:44px/);assert.match(css,/focus-visible/);assert.match(css,/forced-colors/);
  for(const name of ['surface','fg','line','green','muted'])assert.ok(css.includes('var(--'+name));
  assert.doesNotMatch(css,/@import|url\(/);assert.doesNotMatch(source,/innerHTML|localStorage|sessionStorage|fetch\(|XMLHttpRequest/);
});
test('pagination carries exact offsets and returns keyboard focus to results',async()=>{
  const h=harness();h.state.read=r=>A.read(h.c,{actor:h.context.actor,workspace:h.context.workspace,session:h.context.session,binding:h.context.binding,...r,limit:3});
  await h.search('');assert.equal(h.next().hidden,false);h.next().focus();await h.next().fire('click');
  assert.equal(h.state.reads.at(-1).offset,3);assert.equal(h.doc.activeElement,h.cls('nd-results'));
  await h.next().fire('click');assert.equal(h.state.reads.at(-1).offset,6);assert.equal(h.next().hidden,true);
  await h.previous().fire('click');assert.equal(h.state.reads.at(-1).offset,3);
  await h.previous().fire('click');assert.equal(h.state.reads.at(-1).offset,0);assert.equal(h.previous().hidden,true);
});
test('opaque numeric session generation is accepted and changes suppress late answers',async()=>{
  const d=deferred(),h=harness({read:()=>d.promise});h.state.context.session=0;await h.searchForm().fire('submit');
  assert.equal(h.state.reads.length,1);h.state.context.session=1;
  d.resolve({ok:false,reason:'source_missing'});await tick();assert.equal(h.status().attrs['data-state'],'stale');
});
test('destroy during preparation cannot hand off into another panel',async()=>{
  const h=harness();await h.ready();const d=deferred();h.state.prepare=()=>d.promise;
  const pending=h.selectionForm().fire('submit');await tick();h.api.destroy();d.reject(Error('late'));await pending;
  assert.equal(h.state.handed.length,0);assert.equal(h.host.children.length,0);
});
test('unknown empty versus absent context and false enablement remain distinct',async()=>{
  const h=harness();h.state.context=null;await h.searchForm().fire('submit');
  assert.equal(h.state.reads.length,0);assert.equal(h.status().attrs['data-state'],'missing');
});
test('existing plan and host sources can be deeply frozen during interaction',async()=>{
  const h=harness();const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}};freeze(h.c);freeze(h.state.context);
  await h.ready();await h.selectionForm().fire('submit');assert.equal(h.state.handed.length,1);
});
