'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const A=require('./account_center.js'),D=require('./domain.cjs'),R=require('./registration12.cjs'),{createModel}=require('./meal_moment_preview.cjs');
const view=()=>createModel().view('member');
function harness(){
 const v=view(),calls=[],messages=[],inputs={value:'123.5',checked:true},nodes=new Map();let epoch=1,live=null;
 const node=()=>({disabled:false,textContent:'',className:'',focused:false,focus(){this.focused=true;}});
 const dialog={id:'',isConnected:false,open:false,innerHTML:'',setAttribute(){},querySelector(s){if(!nodes.has(s))nodes.set(s,node());return nodes.get(s);},showModal(){this.open=true;},close(){this.open=false;this.onclose?.();},remove(){this.isConnected=false;live=null;}};
 const host={append(d){d.isConnected=true;live=d;}};
 const trigger={isConnected:true,focused:false,focus(){this.focused=true;}};
 const ctx=vm.createContext({current:v,views:[v],busy:false,authInFlight:false,pendingRequest:null,language:0,FMZAccountCenter:A,uiSessionEpoch:()=>epoch,$:s=>s==='#content'?host:live,document:{createElement:()=>dialog},act:async(...args)=>{calls.push(args);return 'rejected';},message:(...x)=>messages.push(x)});
 const raw=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8'),start=raw.indexOf('function openConsentReview('),end=raw.indexOf("\ndocument.addEventListener('click'",start);assert.ok(start>0&&end>start);vm.runInContext(raw.slice(start,end),ctx);
 return {ctx,v,dialog,nodes,trigger,inputs,calls,messages,open:()=>ctx.openConsentReview(trigger),advance:()=>++epoch,detach:()=>{dialog.remove();trigger.isConnected=false;}};
}
test('opening/cancelling keeps original input and returns focus without any request',()=>{
 const h=harness(),raw=JSON.stringify(h.v);h.open();assert.equal(h.dialog.open,true);assert.equal(h.nodes.get('#consent-review-title').focused,true);h.nodes.get('[data-consent-cancel]').onclick();
 assert.equal(h.dialog.isConnected,false);assert.equal(h.trigger.focused,true);assert.deepEqual(h.inputs,{value:'123.5',checked:true});assert.equal(JSON.stringify(h.v),raw);assert.equal(h.calls.length,0);
});
test('Escape cancellation is native, does not mutate input, and is blocked only during active send',async()=>{
 const h=harness();h.open();let prevented=false;h.dialog.oncancel({preventDefault(){prevented=true;}});assert.equal(prevented,false);
 let finish;h.ctx.act=()=>new Promise(resolve=>{finish=resolve;});const p=h.nodes.get('[data-consent-confirm]').onclick();h.dialog.oncancel({preventDefault(){prevented=true;}});assert.equal(prevented,true);finish('rejected');await p;
 h.dialog.close();assert.equal(h.trigger.focused,true);assert.equal(h.inputs.value,'123.5');
});
for(const name of ['trainer','routea','blocked'])test(`account eligibility ${name}`,()=>{const v=createModel().view(name);assert.equal(A.canWithdraw(v),name==='routea');});
for(const change of [v=>v.state.consent=undefined,v=>v.role='owner',v=>v.version=-1,v=>v.capabilities.full_day21=true,v=>v.actor='',v=>v.workspace=''])test('missing or unsupported binding cannot open consent mutation',()=>{const v=view();change(v);assert.equal(A.canWithdraw(v),false);});
for(const lang of [0,1,2])test(`localized explicit scope, no deletion/auto-write, language ${lang}`,()=>{
 const v=view(),html=A.withdrawDialog(v,lang);assert.ok(html.includes(A.withdrawWords.scope[lang]));assert.ok(html.includes(A.withdrawWords.keeps[lang]));assert.ok(html.includes(A.withdrawWords.confirm[lang]));assert.doesNotMatch(html,/<form|<input|type="submit"|data-action=/);
 v.workspace='<img src=x>';assert.doesNotMatch(A.withdrawDialog(v,lang),/<img/);
});
for(const name of ['actor','workspace','epoch','version','source','role'])test(`binding rejects ${name} change before dispatch`,async()=>{
 const h=harness();h.open();if(name==='epoch')h.advance();else if(name==='source')h.v.state.reason='changed';else if(name==='version')h.v.version++;else h.v[name]='other';
 await h.nodes.get('[data-consent-confirm]').onclick();assert.equal(h.calls.length,0);assert.equal(h.nodes.get('[data-consent-confirm]').disabled,true);
});
test('confirmed status requires actual new actor-bound version and withdrawn state',async()=>{
 const h=harness();h.open();h.ctx.act=async()=>{h.calls.push(['revoke']);h.ctx.current={...h.v,version:h.v.version+1,state:{...h.v.state,consent:false}};h.ctx.views=[h.ctx.current];h.detach();return 'confirmed';};
 await h.nodes.get('[data-consent-confirm]').onclick();assert.deepEqual(h.calls,[['revoke']]);assert.equal(h.messages.length,1);assert.equal(h.messages[0][0],A.withdrawWords.confirmed[0]);
});
for(const mismatch of ['version','consent','actor','workspace','epoch'])test(`confirmed reply with mismatched ${mismatch} cannot announce withdrawal`,async()=>{
 const h=harness();h.open();h.ctx.act=async()=>{h.ctx.current={...h.v,version:h.v.version+1,state:{...h.v.state,consent:false}};h.ctx.views=[h.ctx.current];if(mismatch==='epoch')h.advance();else if(mismatch==='consent')h.ctx.current.state.consent=true;else if(mismatch==='version')h.ctx.current.version++;else h.ctx.current[mismatch]='other';return 'confirmed';};
 await h.nodes.get('[data-consent-confirm]').onclick();assert.equal(h.messages.length,0);
});
for(const outcome of ['rejected','uncertain','committed_unread'])test(`${outcome} retains inputs and does not announce confirmed withdrawal`,async()=>{
 const h=harness();h.open();h.ctx.act=async()=>outcome;await h.nodes.get('[data-consent-confirm]').onclick();assert.equal(h.messages.length,0);assert.equal(h.nodes.get('[data-consent-status]').textContent,A.withdrawWords[outcome][0]);assert.equal(h.nodes.get('[data-consent-confirm]').disabled,outcome!=='rejected');assert.equal(h.inputs.value,'123.5');
});
test('double confirmation sends once; unexpected undefined rejection remains uncertain',async()=>{
 const h=harness();h.open();let finish;h.ctx.act=()=>{h.calls.push('revoke');return new Promise((_,reject)=>{finish=reject;});};const p=h.nodes.get('[data-consent-confirm]').onclick();await h.nodes.get('[data-consent-confirm]').onclick();assert.equal(h.calls.length,1);finish(undefined);await p;assert.equal(h.nodes.get('[data-consent-status]').textContent,A.withdrawWords.uncertain[0]);assert.equal(h.messages.length,0);
});
test('an existing uncertain revoke is not replaced when its review is reopened',async()=>{
 const h=harness(),pending={workspace:h.v.workspace,request_id:'existing',request:{action:'revoke',data:{}}};h.ctx.pendingRequest=pending;h.open();await h.nodes.get('[data-consent-confirm]').onclick();h.nodes.get('[data-consent-cancel]').onclick();assert.equal(h.ctx.pendingRequest,pending);assert.equal(h.calls.length,0);
});
test('late send cannot overwrite another account UI or restore its old focus',async()=>{
 const h=harness();h.open();let finish;h.ctx.act=()=>new Promise(resolve=>{finish=resolve;});const p=h.nodes.get('[data-consent-confirm]').onclick();h.advance();h.ctx.current={...view(),actor:'next'};h.ctx.views=[h.ctx.current];h.detach();finish('confirmed');await p;assert.equal(h.messages.length,0);assert.equal(h.trigger.focused,false);
});
test('real pure primary and historical withdrawal preserve original data and block later writes',()=>{
 const s=D.initial('B'),before=structuredClone(s),after=D.transition(s,{action:'revoke',data:{}},'member');assert.equal(after.consent,false);assert.deepEqual(after.history,before.history);assert.deepEqual(after.records,before.records);assert.throws(()=>D.transition(after,{action:'build',data:{}},'member'),/consent/);
 let r=R.initial();r=R.transition(r,{action:'register12',data:{input:R.view(r).draft}});const original=structuredClone(r.records);r=R.transition(r,{action:'revoke',data:{}});assert.deepEqual(r.records,original);assert.equal(R.view(r).registrations.length,1);assert.throws(()=>R.transition(r,{action:'register12',data:{input:R.view(r).draft}}),/consent/);
});
test('the actual act + queue wrapper retain a pending OTHER request and do not send revoke',async()=>{
 const h=harness(),raw=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8'),start=raw.indexOf('async function act('),end=raw.indexOf('\nconst button=',start);
 let submitted=0;Object.assign(h.ctx,{crypto:{randomUUID:()=>{throw Error('no_new_request');}},submitRequest:async()=>{submitted++;}});vm.runInContext(raw.slice(start,end),h.ctx);
 const pending={request:{action:'edit'},request_id:'keep-exact'};h.ctx.pendingRequest=pending;
 const q=fs.readFileSync(path.join(__dirname,'queue_ui.js'),'utf8'),a=q.indexOf('const queueAct=act;'),b=q.indexOf("\nwindow.addEventListener('pageshow'",a);Object.assign(h.ctx,{queueCurrent:null,queueWords:{draft:['draft']}});vm.runInContext(q.slice(a,b),h.ctx);
 h.open();await h.nodes.get('[data-consent-confirm]').onclick();assert.equal(h.ctx.pendingRequest,pending);assert.equal(submitted,0);assert.equal(h.messages.length,0);
});
test('all revoke entrypoints share the review and the existing composed browser confirms explicitly',()=>{
 const ui=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8');assert.ok(ui.includes("if(a==='revoke'){openConsentReview(b);return;}"));const composed=fs.readFileSync(path.join(__dirname,'composed_browser.cjs'),'utf8');assert.ok(composed.includes("await click(page.locator('[data-consent-confirm]'))"));
 const v=view(),markup=A.panel(v,[v],'account',0,k=>k);assert.match(markup,/data-action="revoke"/);v.state.consent=false;assert.doesNotMatch(A.panel(v,[v],'account',0,k=>k),/data-action="revoke"/);
});
test('consent preview keeps original account roles and separates combined historical consent',()=>{
 const model=createModel('consent');assert.equal(model.view('trainer').role,'trainer');assert.equal(model.view('routea').state.route,'A');
 const pair=model.views('combined');assert.equal(pair.length,2);assert.equal(pair[0].actor,pair[1].actor);assert.notEqual(pair[0].workspace,pair[1].workspace);
 const [primary,history]=pair,body={workspace:history.workspace,request_id:'17000000-0000-4000-8000-000000000001',version:history.version,request:{action:'revoke',data:{}}};
 const rows=structuredClone(history.state.registrations);model.execute('combined',body);assert.equal(model.views('combined')[1].state.consent,false);assert.equal(model.view('combined').state.consent,true);assert.deepEqual(model.views('combined')[1].state.registrations,rows);assert.equal(model.execute('combined',body).idempotent,true);
 assert.throws(()=>model.execute('consent1',{...body,request_id:'17000000-0000-4000-8000-000000000002'}),/fixture_request/);assert.equal(model.view('consent1').durable,false);assert.equal(primary.capabilities.full_day21,false);
});
test('new test/browser are in source inventories and browser uses real clicks plus bounded fixtures',()=>{
 for(const name of ['ci.py','release_train.py']){const raw=fs.readFileSync(path.join(__dirname,name),'utf8');for(const file of ['consent_review.test.cjs','consent_review_browser.cjs'])assert.ok(raw.includes("'"+file+"'"));}
 const browser=fs.readFileSync(path.join(__dirname,'consent_review_browser.cjs'),'utf8');assert.ok(browser.includes('captureStable'));assert.ok(browser.includes('regression_checks_included'));assert.doesNotMatch(browser,/force\s*:\s*true|waitForTimeout\(|dispatchEvent\(/);assert.equal(typeof require('./consent_review_browser.cjs').run,'function');
});
test('consent modal constrains both grid tracks and mobile labels, with real browser geometry checks',()=>{
 const css=fs.readFileSync(path.join(__dirname,'ui.css'),'utf8'),browser=fs.readFileSync(path.join(__dirname,'consent_review_browser.cjs'),'utf8');
 assert.ok(css.includes('#consent-review-dialog dl{grid-template-columns:minmax(0,1fr) minmax(0,2fr)}'));
 assert.ok(css.includes('@media(max-width:600px){#consent-review-dialog dl{grid-template-columns:minmax(0,1fr)'));
 assert.ok(css.includes('#consent-review-dialog dt,#consent-review-dialog dd{min-width:0;overflow-wrap:anywhere}'));
 assert.match(css,/#consent-review-dialog\{[^}]*max-height:min\(calc\(100dvh - 24px\),calc\(100% - 24px\)\);overflow:auto/);
 for(const name of ['getBoundingClientRect','getClientRects','dialog_inside_viewport','heading_visible_at_scroll_top','labels_not_letter_stacked','uuid_within_dialog','buttons_reachable_by_scroll',"await layout('zoom200')"])assert.ok(browser.includes(name));
});
