'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const UI=require('./nutrition_preferences_ui.js'),A=require('./nutrition_preferences_v1/adapter.cjs'),D=require('./domain.cjs'),Panels=require('./panels.js');
const tick=()=>new Promise(r=>setImmediate(r)),clone=structuredClone;
const defer=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
class Node{
 constructor(tag,doc){this.tagName=tag.toUpperCase();this.doc=doc;this.children=[];this.attrs={};this.events=new Map();this.value='';this.checked=false;this.defaultChecked=false;this.disabled=false;this.hidden=false;this.open=false;this._text='';}
 setAttribute(k,v){this.attrs[k]=String(v);if(k==='type')this.type=String(v);if(k==='name')this.name=String(v);}
 appendChild(n){n.remove();this.children.push(n);n.parentNode=this;return n;}
 replaceChildren(...ns){for(const c of this.children)c.parentNode=null;this.children=[];this._text='';ns.forEach(n=>this.appendChild(n));}
 remove(){if(this.parentNode){this.parentNode.children=this.parentNode.children.filter(c=>c!==this);this.parentNode=null;}}
 set textContent(t){this.replaceChildren();this._text=String(t);}get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
 addEventListener(t,f){if(!this.events.has(t))this.events.set(t,new Set());this.events.get(t).add(f);}removeEventListener(t,f){this.events.get(t)?.delete(f);}
 focus(){this.doc.activeElement=this;}showModal(){this.open=true;}close(){this.open=false;}
 fire(t){const e={target:this,preventDefault(){}};return Promise.all([...this.events.get(t)||[]].map(f=>f(e)));}
}
const walk=n=>[n,...n.children.flatMap(walk)];
function fixture(){const s=D.initial('B');return {view:{actor:'synthetic-member',workspace:'synthetic-workspace',role:'member',version:s.revision,state:D.view(s),capabilities:{registration12:false,full_day21:false},hosted:false,durable:false},session:'server-session'};}
function harness({language=0,read,prepare,onPrepared,ctx=fixture()}={}){
 const doc={createElement:tag=>new Node(tag,doc),activeElement:null},host=doc.createElement('main');let current={actor:ctx.view.actor,workspace:ctx.view.workspace,version:ctx.view.version,session:'ui-7'};
 const source=A.bind(ctx),calls={read:0,prepare:[],save:[]};assert.equal(source.ok,true);
 const api=UI.create({document:doc,host,context:()=>current,language:()=>language,
 read:()=>{calls.read++;return read?read():clone(source);},prepare:arg=>{calls.prepare.push(clone(arg));return prepare?prepare(arg):A.prepare(ctx,{actor:ctx.view.actor,workspace:ctx.view.workspace,session:ctx.session,binding:source.binding,...arg});},
 onPrepared:r=>{calls.save.push(clone(r));return onPrepared?onPrepared(r):'blocked';}});
 const one=(attr,value)=>walk(host).find(n=>Object.hasOwn(n.attrs,attr)&&(value===undefined||n.attrs[attr]===value));
 return {doc,host,ctx,source,calls,api,context:c=>{current=c;},one,
  field:(k,id)=>walk(host).find(n=>n.attrs['data-np-field']===k&&n.value===id),
  async choose(k,id,value=true){const n=this.field(k,id);n.checked=value;await n.fire('change');},
  async review(){await one('data-np-form').fire('submit');await tick();},
  async ready(){await tick();await this.choose('favorites','rice');await this.choose('excluded','tofu');}
 };
}
for(const language of [0,1,2])test(`localized explicit prepare/review/cancel/save uses actual adapter ${language}`,async()=>{
 const h=harness({language,onPrepared:()=> 'confirmed'});await h.ready();const before=clone(h.ctx);
 assert.ok(h.host.textContent.includes(UI.words.title[language]));assert.ok(h.host.textContent.includes(UI.words.na[language]));
 await h.review();assert.equal(h.calls.save.length,0);assert.ok(h.one('data-np-dialog').open);assert.equal(h.one('data-np-status').attrs['data-np-state'],'review');
 assert.ok(h.one('data-np-dialog').textContent.includes(UI.words.chosen[language]));assert.ok(h.one('data-np-dialog').textContent.includes(UI.words.invalidates[language]));
 await h.one('data-np-cancel').fire('click');assert.ok(h.field('favorites','rice').checked);assert.equal(h.doc.activeElement,h.one('data-np-review'));assert.equal(h.one('data-np-status').attrs['data-np-state'],'review');
 await h.review();await h.one('data-np-save').fire('click');assert.equal(h.calls.save.length,1);assert.equal(h.calls.save[0].request.action,'intake');
 assert.ok(h.host.textContent.includes(UI.words.saved[language]));assert.deepEqual(h.ctx,before);h.api.destroy();
});
test('checkboxes are named form fields with saved defaults detected by existing dirty-navigation helper',async()=>{
 const h=harness();await h.ready();const n=h.field('favorites','rice');assert.equal(n.defaultChecked,false);assert.equal(n.type,'checkbox');assert.ok(n.name);assert.equal(n.disabled,false);
 assert.equal(Panels.navigationFieldChanged(n),true);assert.ok(walk(h.one('data-np-form')).includes(n));assert.equal(walk(h.host).some(x=>Object.hasOwn(x.attrs,'data-action')),false);h.api.destroy();
});
test('empty explicit selection reviews not-applicable separately from known empty and does not invent zero',async()=>{
 const h=harness();await tick();await h.review();assert.equal(h.calls.save.length,0);assert.ok(h.one('data-np-dialog').textContent.includes(UI.words.na[0]));assert.ok(h.one('data-np-dialog').textContent.includes(UI.words.none[0]));
 assert.deepEqual(h.calls.prepare[0],{selection:{favorites:[],excluded:[]}});h.api.destroy();
});
test('missing source is unavailable rather than an editable empty preference list',async()=>{
 const h=harness({read:()=>({ok:false,reason:'source_invalid'})});await tick();assert.equal(h.one('data-np-form').hidden,true);assert.equal(h.one('data-np-status').attrs['data-np-state'],'unavailable');assert.equal(h.calls.save.length,0);h.api.destroy();
});
test('source labels and IDs are text-only and arbitrary bounded IDs never become markup',async()=>{
 const h=harness({read:()=>{const r=A.bind(fixture());r.foods[0].name=['<img onerror="x">','<script>x</script>','<&'];r.foods[0].id='id"<>&';return r;}});await tick();
 assert.ok(h.host.textContent.includes('<img onerror="x">'));assert.equal(walk(h.host).some(n=>['IMG','SCRIPT'].includes(n.tagName)),false);assert.ok(h.field('favorites','id"<>&'));h.api.destroy();
});
test('wrong actor binding and malformed source cannot expose choices',async()=>{
 for(const change of [r=>r.binding.actor='foreign',r=>r.foods.push(r.foods[0]),r=>r.current.favorites={status:'known',value:['missing']},r=>r.foods[0].name=null]){
  const h=harness({read:()=>{const r=A.bind(fixture());change(r);return r;}});await tick();assert.equal(h.one('data-np-form').hidden,true);assert.equal(h.field('favorites','rice'),undefined);h.api.destroy();
 }
});
test('actual blocked potato and conflicting rice retain selected fields without callback',async()=>{
 const h=harness();await tick();await h.choose('favorites','potato');await h.review();assert.equal(h.one('data-np-status').attrs['data-np-state'],'blocked');assert.ok(h.field('favorites','potato').checked);
 await h.choose('favorites','potato',false);await h.choose('favorites','rice');await h.choose('excluded','rice');await h.review();assert.equal(h.one('data-np-status').attrs['data-np-state'],'conflict');assert.equal(h.calls.save.length,0);h.api.destroy();
});
test('prepare failure retains exact draft and a later explicit check can succeed',async()=>{
 let fail=true;const c=fixture(),b=A.bind(c);const h=harness({ctx:c,prepare:arg=>{if(fail)throw Error('private-detail');return A.prepare(c,{actor:c.view.actor,workspace:c.view.workspace,session:c.session,binding:b.binding,...arg});}});
 await h.ready();await h.review();assert.ok(h.field('favorites','rice').checked);assert.equal(h.one('data-np-status').attrs['data-np-state'],'error');assert.ok(!h.host.textContent.includes('private-detail'));
 fail=false;await h.review();assert.ok(h.one('data-np-dialog'));assert.equal(h.calls.save.length,0);h.api.destroy();
});
test('prepared wrong binding or changed preference payload never opens review',async()=>{
 for(const change of [r=>r.binding.sourceHash='other',r=>r.request.data.nutrition.favorites.value=[],r=>r.request.action='apply']){
 const c=fixture(),b=A.bind(c),h=harness({ctx:c,prepare:arg=>{const r=A.prepare(c,{actor:c.view.actor,workspace:c.view.workspace,session:c.session,binding:b.binding,...arg});change(r);return r;}});
 await h.ready();await h.review();assert.equal(h.one('data-np-dialog'),undefined);assert.equal(h.calls.save.length,0);assert.ok(h.field('favorites','rice').checked);h.api.destroy();}
});
test('deferred prepare is deduplicated and input changes discard its stale response',async()=>{
 const d=defer(),h=harness({prepare:()=>d.promise});await h.ready();const pending=h.review();await tick();await h.one('data-np-form').fire('submit');assert.equal(h.calls.prepare.length,1);
 await h.choose('favorites','rice',false);d.resolve({ok:false,reason:'blocked'});await pending;assert.equal(h.one('data-np-status').attrs['data-np-state'],'review');assert.equal(h.one('data-np-dialog'),undefined);h.api.destroy();
});
test('deferred reads and prepare results clear on actor/version/session change or logout',async()=>{
 for(const next of [null,{actor:'other',workspace:'synthetic-workspace',version:0,session:'ui-7'},{actor:'synthetic-member',workspace:'synthetic-workspace',version:1,session:'ui-8'}]){
 const d=defer(),h=harness({read:()=>d.promise});h.context(next);d.resolve(h.source);await tick();assert.equal(h.field('favorites','rice'),undefined);assert.equal(h.one('data-np-status').attrs['data-np-state'],'changed');h.api.destroy();}
 const d=defer(),h=harness({prepare:()=>d.promise});await h.ready();const p=h.review();h.context(null);d.reject(Error('late'));await p;assert.equal(h.field('favorites','rice'),undefined);assert.equal(h.calls.save.length,0);h.api.destroy();
});
test('blocked save keeps both selection and review available for cancellation and later review',async()=>{
 const h=harness();await h.ready();await h.review();await h.one('data-np-save').fire('click');assert.equal(h.one('data-np-status').attrs['data-np-state'],'failed');assert.ok(h.field('favorites','rice').checked);assert.equal(h.one('data-np-save').disabled,true);
 await h.one('data-np-cancel').fire('click');await h.review();assert.ok(h.one('data-np-save'));assert.equal(h.calls.save.length,1);h.api.destroy();
});
test('unknown/unverified/undefined outcomes never claim success or offer another send',async()=>{
 for(const outcome of [undefined,'uncertain','unverified','committed_unread']){const h=harness({onPrepared:()=>outcome});await h.ready();await h.review();await h.one('data-np-save').fire('click');assert.equal(h.one('data-np-status').attrs['data-np-state'],'uncertain');await h.one('data-np-cancel').fire('click');await h.review();assert.equal(h.calls.save.length,1);assert.equal(h.one('data-np-review').disabled,true);assert.ok(h.field('favorites','rice').checked);h.api.destroy();}
});
test('deferred save duplicates and Escape are blocked until settlement',async()=>{
 const d=defer(),h=harness({onPrepared:()=>d.promise});await h.ready();await h.review();const send=h.one('data-np-save').fire('click');await h.one('data-np-save').fire('click');await h.one('data-np-dialog').fire('cancel');assert.ok(h.one('data-np-dialog'));assert.equal(h.calls.save.length,1);
 d.resolve('blocked');await send;assert.equal(h.one('data-np-cancel').disabled,false);h.api.destroy();
});
test('logout/destroy during save removes content and ignores late success/error',async()=>{
 for(const failure of [false,true]){const d=defer(),h=harness({onPrepared:()=>d.promise});await h.ready();await h.review();const send=h.one('data-np-save').fire('click');h.api.destroy();if(failure)d.reject(Error('late'));else d.resolve('confirmed');await send;assert.equal(h.host.children.length,0);assert.equal(h.calls.save.length,1);}
});
test('input tampering during save cannot mark new values as saved',async()=>{
 const d=defer(),h=harness({onPrepared:()=>d.promise});await h.ready();await h.review();const send=h.one('data-np-save').fire('click');await h.choose('favorites','rice',false);d.resolve('confirmed');await send;assert.equal(h.one('data-np-status').attrs['data-np-state'],'uncertain');assert.equal(h.field('excluded','tofu').defaultChecked,false);h.api.destroy();
});
test('initial read error can be retried explicitly without an intake write',async()=>{
 let fail=true;const h=harness({read:()=>{if(fail)throw Error('read');return A.bind(fixture());}});await tick();assert.equal(h.calls.read,1);fail=false;await h.one('data-np-reload').fire('click');assert.ok(h.field('favorites','rice'));assert.equal(h.calls.save.length,0);h.api.destroy();
});
test('real existing intake transition and exact readback confirm only the reviewed two fields',async()=>{
 const c=fixture(),before=clone(c.view.state),binding=Panels.intakeBinding(c.view,7);let after;
 const h=harness({ctx:c,onPrepared:r=>{after=D.transition(c.view.state,r.request,'member');return Panels.intakeConfirmed(binding,{...c.view,version:after.revision,state:D.view(after)},7,r.request.data,'intake')?'confirmed':'unverified';}});
 await h.ready();await h.review();await h.one('data-np-save').fire('click');
 assert.equal(h.one('data-np-status').attrs['data-np-state'],'saved');assert.deepEqual(after.active,before.active);assert.deepEqual(after.history,before.history);
 assert.deepEqual(after.pair.training.fixture.intake,before.pair.training.fixture.intake);assert.equal(after.review,null);
 const nutrition=clone(after.pair.nutrition.fixture.intake),original=clone(before.pair.nutrition.fixture.intake);
 for(const key of ['favorites','excluded']){delete nutrition[key];delete original[key];}assert.deepEqual(nutrition,original);h.api.destroy();
});
test('prepare authority/source revocation clears old choices and prevents another preparation',async()=>{
 for(const reason of ['consent','expired','stale','actor','scope']){
  const h=harness({prepare:()=>({ok:false,reason})});await h.ready();await h.review();
  assert.equal(h.one('data-np-form').hidden,true);assert.equal(h.one('data-np-review').disabled,true);
  assert.equal(h.field('favorites','rice'),undefined);assert.equal(h.one('data-np-status').attrs['data-np-state'],'changed');
  await h.review();assert.equal(h.calls.prepare.length,1);assert.equal(h.calls.save.length,0);h.api.destroy();
 }
});
