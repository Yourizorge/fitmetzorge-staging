'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const P=require('./panels.js'),D=require('./domain.cjs'),source=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8'),queue=fs.readFileSync(path.join(__dirname,'queue_ui.js'),'utf8');
const initial=D.initial('B'),choice={language:'de',theme:'dark',units:'imperial'};
const view=s=>({actor:'synthetic-member',workspace:'synthetic-workspace',role:'member',version:s.revision,state:D.view(s),capabilities:{full_day21:false}});
function pair(data=choice,s=initial){const before=view(s),binding=P.preferencesBinding(before,4),after=view(D.transition(s,{action:'preferences',data},'member'));return {before,binding,after,data};}
for(const language of ['nl','en','de'])for(const theme of ['light','dark'])for(const units of ['metric','imperial'])test('unchanged frozen transition / exact preferences '+[language,theme,units].join('/'),()=>{
 const data={language,theme,units},{before,binding,after}=pair(data),changed=JSON.stringify(data)!==JSON.stringify(initial.preferences);
 assert.equal(P.preferencesConfirmed(binding,after,4,data),changed);
 for(const key of Object.keys(before.state).filter(k=>!['preferences','revision','audit'].includes(k)))assert.deepEqual(after.state[key],before.state[key],key);
 assert.equal(P.preferencesCurrent(binding,before,4),true);
});
for(const bad of [null,{},[],{...choice,theme:'system'},{...choice,units:'kg'},{...choice,language:'fr'},{...choice,retention:true}])test('unsupported settings denied '+JSON.stringify(bad),()=>{assert.equal(P.preferencesInput(bad),null);assert.throws(()=>D.transition(initial,{action:'preferences',data:bad},'member'));});
for(const [name,mutate]of Object.entries({
 actor:v=>v.actor='other',workspace:v=>v.workspace='other',version:v=>v.version++,role:v=>v.role='trainer',consent:v=>v.state.consent=false,
 preferences:v=>v.state.preferences.language='en',physical:v=>v.state.active.version++,record:v=>v.state.records[0].revision++,source:v=>v.state.sourceHash='f'.repeat(64),
 audit:v=>v.state.audit.at(-1).action='apply',missingAudit:v=>v.state.audit.pop(),unit:v=>v.state.records[0].unit='invented',review:v=>v.state.review={member:true},health:v=>v.state.healthLatch=!v.state.healthLatch,
 unknown:v=>v.state.retention='forever',capability:v=>v.capabilities.full_day21=true,revision:v=>v.state.revision++,oldAudit:v=>v.state.audit.unshift({action:'unexpected'})
}))test('tampered readback never saved: '+name,()=>{const {binding,after,data}=pair();mutate(after);assert.equal(P.preferencesConfirmed(binding,after,4,data),false);});
for(const [name,mutate]of Object.entries({
 revoked:v=>v.state.consent=false,trainer:v=>v.role='trainer',registration:v=>v.capabilities.registration12=true,day21:v=>v.capabilities.full_day21=true,
 nullPrefs:v=>v.state.preferences=null,revision:v=>v.version++,expired:v=>v.state.clock=v.state.pair.link.expires,missingExpiry:v=>delete v.state.recovery.sources.expires,
 actor:v=>v.actor='',workspace:v=>v.workspace='',hash:v=>v.state.sourceHash=null
}))test('unavailable original binding '+name,()=>{const v=view(initial);mutate(v);assert.equal(P.preferencesBinding(v,4),null);});
test('absent binding, wrong epoch and HTTP success alone never saved',()=>{const {before,binding,after,data}=pair();assert.equal(P.preferencesConfirmed(null,after,4,data),false);assert.equal(P.preferencesConfirmed(binding,after,5,data),false);assert.equal(P.preferencesConfirmed(binding,before,4,data),false);});
test('valid existing proposal/health/completion retained rather than erased by preferences',()=>{let s=structuredClone(initial);s.healthLatch=true;s.completion={id:'old',record:'old',version:1};const {binding,after,data}=pair(choice,s);assert.equal(P.preferencesConfirmed(binding,after,4,data),true);assert.equal(after.state.healthLatch,true);});
for(const l of [0,1,2])test('localized old/new review and physical-unit boundary '+l,()=>{const {binding}=pair(),html=P.preferencesDialog(binding,choice,l,null);for(const key of ['title','boundary','old','next','confirm','cancel','language','theme','units'])assert.ok(html.includes(P.preferencesWords[key][l]),key);for(const key of ['language','theme','units'])assert.ok(html.includes('data-preferences-next="'+key+'"'));assert.ok(html.includes('Deutsch'));assert.ok(html.includes(P.preferencesWords.imperial[l]));});
function dialogHarness(){
 const v=view(initial),nodes=new Map(),calls=[];let epoch=4,dialog,fields=[],selected={...choice};
 const node=k=>{if(!nodes.has(k))nodes.set(k,{disabled:false,textContent:'',isConnected:true,focus(){this.focused=true;}});return nodes.get(k);};
 const form={isConnected:true,querySelector(selector){if(selector==='select')return node('field');const name=/name="(.*?)"/.exec(selector)?.[1];return name?{value:selected[name]}:null;}};
 node('field').form=form;fields=[node('field')];
 const ctx=vm.createContext({current:v,views:[v],busy:false,authInFlight:false,pendingRequest:null,language:0,FMZPanels:P,uiSessionEpoch:()=>epoch,navigationEdits:()=>({fields,meal:false}),
  act:async(...a)=>calls.push(a),submitRequest:async p=>calls.push(p),$:k=>k==='#content'?{append(){}}:k==='#preferences-review-dialog'&&dialog?.isConnected?dialog:null,
  document:{createElement(){dialog={isConnected:true,setAttribute(){},querySelector:node,showModal(){},close(){this.onclose?.();},remove(){this.isConnected=false;}};return dialog;}}});
 vm.runInContext(source.slice(source.indexOf('function preferencesFormValue('),source.indexOf('function openCheckinComplete(')),ctx);
 return {ctx,v,form,node,calls,open:p=>ctx.openPreferencesReview(form,null,p),dialog:()=>dialog,change:p=>selected=p,fields:a=>fields=a,advance:()=>++epoch};
}
test('cancel/Escape preserves exact values and returns focus; no implicit dispatch',()=>{const h=dialogHarness();h.open();assert.equal(h.calls.length,0);h.node('[data-preferences-cancel]').onclick();assert.equal(h.node('field').focused,true);assert.deepEqual({...h.ctx.preferencesFormValue(h.form)},choice);h.open();h.dialog().onclose();assert.deepEqual({...h.ctx.preferencesFormValue(h.form)},choice);});
test('no change opens explanation but zero requests',async()=>{const h=dialogHarness();h.change(initial.preferences);h.open();assert.equal(h.node('[data-preferences-confirm]').disabled,true);await h.node('[data-preferences-confirm]').onclick();assert.equal(h.calls.length,0);});
test('other dirty field is not silently discarded or saved',async()=>{const h=dialogHarness(),other={value:'8',form:{}};h.fields([other]);h.open();assert.equal(h.node('[data-preferences-confirm]').disabled,true);await h.node('[data-preferences-confirm]').onclick();assert.equal(h.calls.length,0);assert.equal(other.value,'8');});
for(const kind of ['actor','workspace','source','epoch','consent','input','otherField'])test('late change blocks confirmation '+kind,async()=>{
 const h=dialogHarness();h.open();if(kind==='epoch')h.advance();else if(kind==='source')h.v.state.sourceHash='f'.repeat(64);else if(kind==='consent')h.v.state.consent=false;else if(kind==='input')h.change({...choice,units:'metric'});else if(kind==='otherField')h.fields([{form:{}}]);else h.v[kind]='other';await h.node('[data-preferences-confirm]').onclick();assert.equal(h.calls.length,0);
});
test('double confirmation dispatches once; uncertain result keeps input and no saved status',async()=>{const h=dialogHarness();h.open();await h.node('[data-preferences-confirm]').onclick();await h.node('[data-preferences-confirm]').onclick();assert.equal(h.calls.length,1);assert.equal(h.calls[0][0],'preferences');assert.deepEqual({...h.calls[0][1]},choice);assert.equal(h.node('[data-preferences-feedback]').textContent,P.preferencesWords.unverified[0]);assert.deepEqual({...h.ctx.preferencesFormValue(h.form)},choice);});
test('unrelated pending request retained; cannot be replaced by preferences',async()=>{const h=dialogHarness(),pending={request_id:'other',request:{action:'recovery'}};h.ctx.pendingRequest=pending;h.open();await h.node('[data-preferences-confirm]').onclick();assert.equal(h.ctx.pendingRequest,pending);assert.equal(h.calls.length,0);});
test('lost response opens exact original request; cancel retains pending; explicit retry retains object/id',async()=>{
 const h=dialogHarness(),pending={workspace:h.v.workspace,version:h.v.version,request_id:'original',request:{action:'preferences',data:choice}};
 h.ctx.pendingRequest=pending;h.open(pending);h.node('[data-preferences-cancel]').onclick();assert.equal(h.ctx.pendingRequest,pending);assert.equal(h.calls.length,0);
 h.open(pending);await h.node('[data-preferences-confirm]').onclick();assert.equal(h.calls.length,1);assert.equal(h.calls[0],pending);
});
test('pending old choice cannot silently overwrite newer input',async()=>{const h=dialogHarness(),pending={workspace:h.v.workspace,version:h.v.version,request_id:'original',request:{action:'preferences',data:choice}};h.ctx.pendingRequest=pending;h.change({...choice,units:'metric'});h.open(pending);assert.equal(h.node('[data-preferences-confirm]').disabled,true);await h.node('[data-preferences-confirm]').onclick();assert.equal(h.calls.length,0);assert.equal(h.ctx.pendingRequest,pending);});
test('late action after account change cannot focus/update new account',async()=>{const h=dialogHarness();let release;h.ctx.act=()=>new Promise(r=>release=r);h.open();const waiting=h.node('[data-preferences-confirm]').onclick();h.advance();h.dialog().remove();const pending={request_id:'new-account'};h.ctx.pendingRequest=pending;release();await waiting;assert.equal(h.ctx.pendingRequest,pending);assert.notEqual(h.node('field').focused,true);});
const access=queue.slice(queue.indexOf('function acceptRecoveryReadAccess('),queue.indexOf('globalThis.FMZQueueSession'));
function runtime(){
 const {before,binding,after,data}=pair(),nodes=new Map(),messages=[],posts=[];let epoch=4,reply={views:[after],csrf:'next-csrf'},renders=0;
 const node=k=>{if(!nodes.has(k))nodes.set(k,{value:'',hidden:false,append(b){this.button=b;}});return nodes.get(k);};
 const ctx=vm.createContext({current:before,views:[before],csrf:'old',language:1,tab:'settings',busy:false,pendingRequest:null,FMZPanels:P,uiSessionEpoch:()=>epoch,
  checkUiSession:e=>{if(e!==epoch)throw Object.assign(Error('stale'),{staleSession:true});},uiFailureEpoch:(err,e)=>e===epoch?epoch:null,
  api:async(p,body)=>{if(p==='action'){posts.push(body);return {ok:true};}return reply;},render(){renders++;},message:(...a)=>messages.push(a),error:()=>{},t:k=>k,$:node,
  document:{documentElement:{lang:'en'},body:{dataset:{theme:'dark'}},createElement:()=>({})}});
 vm.runInContext(access+source.slice(source.indexOf('async function refresh('),source.indexOf('async function act(')),ctx);
 return {ctx,before,binding,after,data,posts,messages,node,renders:()=>renders,advance:()=>++epoch,reply:v=>reply=v,payload:{workspace:before.workspace,version:before.version,request_id:'original',request:{action:'preferences',data}}};
}
test('real submit and refresh apply only matching preferences; original physical values remain',async()=>{const h=runtime();assert.equal(await h.ctx.submitRequest(h.payload),'confirmed');assert.equal(h.ctx.current,h.after);assert.equal(h.ctx.language,2);assert.equal(h.ctx.document.body.dataset.theme,'dark');assert.equal(h.renders(),1);assert.equal(h.messages.at(-1)[0],P.preferencesWords.saved[2]);});
for(const kind of ['mismatch','consent','missing','role','actor'])test('real readback adoption/access precedence '+kind,async()=>{
 const h=runtime(),copy=structuredClone(h.after);if(kind==='mismatch')copy.state.preferences.theme='light';if(kind==='consent')copy.state.consent=false;if(kind==='role')copy.role='trainer';if(kind==='actor')copy.actor='other';
 h.reply({views:kind==='missing'?[]:[copy],csrf:'new'});
 assert.equal(await h.ctx.submitRequest(h.payload),kind==='mismatch'?'unverified':'auth');
 assert.equal(h.ctx.document.documentElement.lang,'en');assert.equal(h.ctx.document.body.dataset.theme,'dark');
 if(kind==='mismatch'){assert.equal(h.ctx.current,h.before);assert.equal(h.renders(),0);}else{assert.notEqual(h.ctx.current?.state.consent,true);assert.equal(h.renders(),1);}
});
test('late refresh after session change cannot adopt or apply preferences',async()=>{const h=runtime();let release;h.ctx.api=()=>new Promise(r=>release=r);const task=h.ctx.refresh({applyPreferences:true,preferencesReadback:{binding:h.binding,data:choice}});h.advance();release({views:[h.after],csrf:'late'});await assert.rejects(task,/stale/);assert.equal(h.ctx.current,h.before);assert.equal(h.ctx.language,1);assert.equal(h.renders(),0);});
test('source changed during read rejects matching old response',async()=>{const h=runtime();let release;h.ctx.api=()=>new Promise(r=>release=r);const task=h.ctx.refresh({applyPreferences:true,preferencesReadback:{binding:h.binding,data:choice}});h.before.state.sourceRevision++;release({views:[h.after],csrf:'late'});assert.equal(await task,false);assert.equal(h.renders(),0);});
for(const type of ['conflict','unread','consent','lost'])test('request failure keeps inputs/no display application '+type,async()=>{
 const h=runtime();h.ctx.api=async(path,p)=>{if(path==='action'){h.posts.push(p);if(type==='unread')return {};const error=Error(type==='consent'?'consent':type==='conflict'?'version_conflict':'network');if(type!=='lost')error.confirmed=true;throw error;}throw Error('network');};
 const result=await h.ctx.submitRequest(h.payload);assert.equal(result,({conflict:'rejected',unread:'committed_unread',consent:'auth',lost:'uncertain'})[type]);assert.equal(h.ctx.language,1);assert.equal(h.ctx.document.documentElement.lang,'en');
 if(type==='consent')assert.equal(h.ctx.current,null);else assert.equal(h.ctx.current,h.before);
 if(type==='lost'){assert.equal(h.ctx.pendingRequest,h.payload);let opened;h.ctx.openPreferencesReview=(form,b,p)=>opened=p;h.node('#message').button.onclick();assert.equal(opened,h.payload);assert.equal(h.posts.length,1);}
});
test('preferences listener uses review; legacy checkin still awaited and protected',()=>{assert.match(source,/hasAttribute\('data-preferences'\)\)return openPreferencesReview/);assert.doesNotMatch(source,/hasAttribute\('data-preferences'\)\)return act/);assert.match(source,/verified=await FMZPanels.checkinConfirmed/);assert.match(source,/checkUiSession\(epoch\);if\(current!==previous\)return false/);});
test('existing display formatter retains exact original units, zero and missing; no source mutation',()=>{const display=require('./display.js'),raw=JSON.stringify(initial),{after}=pair();for(const n of [0,20]){const value=display.weight(n,'kg',after.state.preferences.units);assert.equal(value.original,n);assert.equal(value.originalUnit,'kg');assert.equal(value.unit,'lb');assert.equal(value.sourceUnchanged,true);assert.match(display.text(n,'kg','imperial','missing'),/\(.*kg\)/);}assert.equal(display.text(null,'kg','imperial','missing'),'missing');assert.equal(JSON.stringify(initial),raw);assert.deepEqual(after.state.records,view(initial).state.records);});
