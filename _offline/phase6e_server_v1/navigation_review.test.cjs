'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const P=require('./panels.js'),{createModel}=require('./meal_moment_preview.cjs');
const source=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8'),start=source.indexOf('function navigationEdits('),end=source.indexOf('\nfunction render(',start);
function harness(){
 const field={type:'number',value:'0',defaultValue:'0',name:'load0',validity:{badInput:false},isConnected:true,focus(){this.focused=true;}},fields=[field],nodes=new Map(),calls=[];let epoch=1,live=null;
 const node=()=>({disabled:false,textContent:'',isConnected:true,focus(){this.focused=true;}}),trigger=node(),host={querySelectorAll(){return fields;},append(d){d.isConnected=true;live=d;}};
 const dialog={isConnected:false,open:false,setAttribute(){},querySelector(s){if(!nodes.has(s))nodes.set(s,node());return nodes.get(s);},showModal(){this.open=true;},close(){this.open=false;this.onclose?.();},remove(){this.isConnected=false;live=null;}};
 const view={actor:'one',workspace:'workspace-one',version:1,state:{consent:true}};let phase='idle',cancelled=0;
 const ctx=vm.createContext({current:view,views:[view],tab:'training',language:0,busy:false,authInFlight:false,pendingRequest:null,FMZPanels:P,FMZAccountCenter:{tabs:()=>['training','today','account']},uiSessionEpoch:()=>epoch,mealMoment:{snapshot:()=>({phase}),cancel:()=>{cancelled++;phase='cancelled';}},$:s=>s==='#content'?host:s==='#navigation-review-dialog'?live:trigger,document:{createElement:()=>dialog},render:()=>calls.push('render')});
 assert.ok(start>0&&end>start);vm.runInContext(source.slice(start,end),ctx);
 return {ctx,field,fields,view,trigger,dialog,calls,nodes,phase:p=>phase=p,cancelled:()=>cancelled,advance:()=>++epoch,request:()=>ctx.requestNavigation(()=>calls.push('go'),trigger),stay:()=>nodes.get('[data-navigation-stay]'),leave:()=>nodes.get('[data-navigation-leave]')};
}
test('clean navigation proceeds immediately without storage/request capability',()=>{const h=harness();assert.equal(h.request(),true);assert.deepEqual(h.calls,['go']);assert.equal(h.dialog.open,false);});
for(const [value,baseline] of [['','0'],['0',''],['0','1'],['1.0','1']])test('raw '+JSON.stringify(value)+' versus '+JSON.stringify(baseline)+' retains exact input on cancel',()=>{
 const h=harness();Object.assign(h.field,{value,defaultValue:baseline});h.request();assert.equal(h.dialog.open,true);h.stay().onclick();assert.equal(h.field.value,value);assert.equal(h.field.focused,true);assert.equal(h.calls.length,0);
});
for(const key of ['load','reps','rir','rpe'])test('numeric field '+key+' never coerces null or zero',()=>{assert.equal(P.navigationFieldChanged({type:'number',value:'',defaultValue:'0'}),true);assert.equal(P.navigationFieldChanged({type:'number',value:'0',defaultValue:'0'}),false);});
test('checkbox/radio changes and invalid partial numeric input are protected',()=>{
 for(const type of ['checkbox','radio'])assert.equal(P.navigationFieldChanged({type,checked:false,defaultChecked:true}),true);
 const h=harness();h.field.validity.badInput=true;h.request();assert.equal(h.dialog.open,true);
});
test('single and multiple select defaults are distinguished without saving',()=>{
 const h=harness();h.fields.splice(0,1,{type:'select-one',isConnected:true,options:[{value:'a',selected:false,defaultSelected:false},{value:'b',selected:true,defaultSelected:false}]});assert.equal(h.ctx.navigationEdits().fields.length,1);
 h.fields[0].options[0].selected=true;h.fields[0].options[1].selected=false;assert.equal(h.ctx.navigationEdits().fields.length,0);
 assert.equal(P.navigationFieldChanged({type:'select-multiple',selected:['a'],original:['a','b']}),true);
});
test('disabled read-only submit and hidden controls do not create false edits',()=>{
 for(const property of ['disabled','readOnly'])assert.equal(P.navigationFieldChanged({type:'number',value:'9',defaultValue:'0',[property]:true}),false);
 const h=harness();h.field.type='hidden';h.field.value='9';h.request();assert.deepEqual(h.calls,['go']);
});
test('explicit leave runs once, does not restore old focus, and does not modify input itself',()=>{const h=harness();h.field.value='123.5';h.request();h.leave().onclick();h.leave().onclick();assert.deepEqual(h.calls,['go']);assert.equal(h.field.value,'123.5');assert.notEqual(h.field.focused,true);});
test('native close/Escape preserves exact values and returns to input',()=>{const h=harness();h.field.value='88';h.request();assert.equal(h.dialog.oncancel,undefined);h.dialog.close();assert.equal(h.field.value,'88');assert.equal(h.field.focused,true);assert.equal(h.calls.length,0);});
for(const change of ['actor','workspace','version','epoch','tab','object','consent'])test('old choice after '+change+' change never navigates',()=>{
 const h=harness();h.field.value='9';h.request();if(change==='epoch')h.advance();else if(change==='tab')h.ctx.tab='today';else if(change==='object'){h.ctx.current={...h.view};h.ctx.views=[h.ctx.current];}else if(change==='consent')h.view.state.consent=false;else h.view[change]='changed';h.leave().onclick();h.stay().onclick();assert.equal(h.calls.length,0);assert.notEqual(h.field.focused,true);
});
test('detached navigation from logout does not act in next session',()=>{const h=harness();h.field.value='9';h.request();h.dialog.remove();h.advance();h.ctx.current={actor:'two',workspace:'two'};h.ctx.views=[h.ctx.current];h.leave().onclick();assert.equal(h.calls.length,0);});
for(const action of ['recovery','edit','finish12','revoke'])test('pending '+action+' remains same identity and bytes across navigation',()=>{
 const h=harness(),p={workspace:'workspace-one',request_id:'unchanged',request:{action,data:{}}};h.ctx.pendingRequest=p;const raw=JSON.stringify(p);h.request();assert.match(h.dialog.innerHTML,/data-navigation-unknown/);h.leave().onclick();assert.equal(h.ctx.pendingRequest,p);assert.equal(JSON.stringify(p),raw);assert.deepEqual(h.calls,['go']);
});
test('meal preparation prompts and cancellation preserves it; leave only cancels unsubmitted local choice',()=>{
 const h=harness();h.ctx.tab='nutrition';h.phase('review');h.request();h.stay().onclick();assert.equal(h.cancelled(),0);h.request();h.leave().onclick();assert.equal(h.cancelled(),1);assert.deepEqual(h.calls,['go']);
});
test('unknown meal request is not cancelled by navigation',()=>{const h=harness();h.ctx.tab='nutrition';h.phase('unknown');h.ctx.pendingRequest={request:{action:'edit'}};h.request();h.leave().onclick();assert.equal(h.cancelled(),0);assert.ok(h.ctx.pendingRequest);});
test('busy/auth-in-flight and second navigation are bounded no-ops',()=>{
 for(const name of ['busy','authInFlight']){const h=harness();h.ctx[name]=true;assert.equal(h.request(),false);assert.equal(h.calls.length,0);}
 const h=harness();h.field.value='9';h.request();h.request();h.leave().onclick();assert.deepEqual(h.calls,['go']);
});
test('same tab never re-renders edited input; other tab changes only after explicit choice',()=>{const h=harness();h.field.value='9';h.ctx.openTab('training');assert.equal(h.calls.length,0);h.ctx.openTab('account');assert.equal(h.ctx.tab,'training');h.stay().onclick();h.ctx.openTab('today');h.leave().onclick();assert.equal(h.ctx.tab,'today');assert.deepEqual(h.calls,['render']);});
test('workspace cards and selector share a guarded transition; cancellation retains exact input',()=>{
 const h=harness(),next={actor:'one',workspace:'workspace-two',version:1,state:{consent:true}};h.ctx.views.push(next);h.field.value='9';h.ctx.openWorkspace(next.workspace,'account',h.trigger);assert.equal(h.ctx.current,h.view);h.stay().onclick();assert.equal(h.field.value,'9');assert.equal(h.calls.length,0);
 h.ctx.openWorkspace(next.workspace,'account',h.trigger);h.leave().onclick();assert.equal(h.ctx.current,next);assert.equal(h.ctx.tab,'account');assert.deepEqual(h.calls,['render']);
 assert.ok(source.includes('if(b)openWorkspace(b.dataset.workspace,b.dataset.destination||tab,b)'));assert.ok(source.includes('openWorkspace(next,tab,e.target)'));
});
test('real connection button waits for guard: cancel has zero reads; continue one read retains pending',async()=>{
 const h=harness(),C=require('./connection_status.js'),nodes=new Map(),get=s=>{if(!nodes.has(s))nodes.set(s,{value:'0',textContent:'',disabled:false,addEventListener(){}});return nodes.get(s);};let reads=0,release;
 const pending={workspace:h.view.workspace,request_id:'keep',request:{action:'recovery',data:{value:0}}};h.ctx.pendingRequest=pending;h.field.value='9';
 C.mount(C.create(),{document:{querySelector:get},window:{addEventListener(){}},checkConnection:()=>{reads++;return new Promise(resolve=>release=resolve);},reviewNavigation:(proceed,trigger)=>h.ctx.requestNavigation(proceed,trigger)});
 const button=get('#connection-check');button.onclick();assert.equal(reads,0);h.stay().onclick();assert.equal(reads,0);assert.equal(h.field.value,'9');assert.equal(h.ctx.pendingRequest,pending);
 button.onclick();h.leave().onclick();button.onclick();assert.equal(reads,1);assert.equal(h.ctx.pendingRequest,pending);release(true);await new Promise(r=>setImmediate(r));assert.equal(button.disabled,false);
});
test('failed read after guard does not change input or pending request; old auth lock stays outside guard',async()=>{
 const h=harness(),C=require('./connection_status.js'),nodes=new Map(),get=s=>{if(!nodes.has(s))nodes.set(s,{value:'0',addEventListener(){}});return nodes.get(s);};let reads=0;h.field.value='9';const original=Error('read_failure'),pending={request:{action:'edit'}};h.ctx.pendingRequest=pending;
 C.mount(C.create(),{document:{querySelector:get},window:{addEventListener(){}},checkConnection:async()=>{reads++;throw original;},reviewNavigation:(proceed,trigger)=>h.ctx.requestNavigation(proceed,trigger)});
 get('#connection-check').onclick();h.leave().onclick();await new Promise(r=>setImmediate(r));assert.equal(reads,1);assert.equal(h.field.value,'9');assert.equal(h.ctx.pendingRequest,pending);
 const raw=fs.readFileSync(path.join(__dirname,'connection_status.js'),'utf8');assert.ok(raw.includes('reviewNavigation:(proceed,trigger)=>root.requestNavigation(proceed,trigger)'));
 const queue=fs.readFileSync(path.join(__dirname,'queue_ui.js'),'utf8'),lock=queue.slice(queue.indexOf('function lockQueueSession('),queue.indexOf('function queueError('));assert.ok(lock.includes('queueSessionEpoch++'));assert.doesNotMatch(lock,/requestNavigation/);
 const retry=queue.slice(queue.indexOf('  send.onclick=()=>{'),queue.indexOf('  const grant=',queue.indexOf('  send.onclick=()=>{')));assert.match(retry,/requestNavigation\(async\(\)=>/);assert.match(retry,/api\('today'\)/);assert.doesNotMatch(retry,/await refresh\(/);
});
for(const language of [0,1,2])test('localized navigation separates screen input, IndexedDB and unknown request '+language,()=>{
 const html=P.navigationDialog(3,true,true,language);for(const key of ['title','intro','fields','meal','persistent','uncertain','stay','leave'])assert.ok(html.includes(P.navigationWords[key][language]));assert.doesNotMatch(html,/<input|type="submit"|data-action=/);
});
test('one cohesion fixture exposes primary and journey without broadening role/21 routes',()=>{
 const m=createModel('cohesion'),v=m.views('cohesion1');assert.equal(v.length,2);assert.equal(v[0].actor,v[1].actor);assert.notEqual(v[0].workspace,v[1].workspace);assert.equal(v[1].capabilities.journey12,true);assert.equal(v.every(x=>x.capabilities.full_day21===false),true);assert.equal(m.views('trainer').length,1);assert.equal(m.view('trainer').role,'trainer');assert.equal(m.view('routea').state.route,'A');
 for(const action of ['record','finish_day','finish_workout'])assert.throws(()=>m.execute('cohesion1',{workspace:v[0].workspace,version:v[0].version,request_id:require('node:crypto').randomUUID(),request:{action,data:{}}}),/fixture_scope/);
});
test('navigation implementation has no network/storage/delete or pending mutation',()=>{
 const raw=source.slice(start,end);assert.doesNotMatch(raw,/\bfetch\(|\bapi\(|\bact\(|indexedDB|localStorage|FMZDraftQueue\.|pendingRequest\s*=/);
 assert.ok(source.includes("e.target.value=String(language)"));assert.ok(source.includes('if(current)e.target.value=current.workspace'));
});
test('source inventory and real browser checks include new flow',()=>{
 for(const file of ['ci.py','release_train.py']){const text=fs.readFileSync(path.join(__dirname,file),'utf8');for(const name of ['navigation_review.test.cjs','navigation_review_browser.cjs'])assert.ok(text.includes("'"+name+"'"));}
 const browser=fs.readFileSync(path.join(__dirname,'navigation_review_browser.cjs'),'utf8');assert.ok(browser.includes('getBoundingClientRect'));assert.ok(browser.includes('captureStable'));assert.doesNotMatch(browser,/force\s*:\s*true|waitForTimeout\(|dispatchEvent\(/);
});
