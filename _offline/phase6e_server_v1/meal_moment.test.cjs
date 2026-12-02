'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const P=require('./panels.js'),D=require('./domain.cjs'),{createModel,html}=require('./meal_moment_preview.cjs');
const view=()=>createModel().view('member');
function editing(v=view()){const c=P.createMealMoment();c.bind(v,1);assert.equal(c.begin(),true);assert.equal(c.change('20:00'),true);return {c,v};}
test('only unoccupied source moments are selectable; this is first-meal editing only',()=>{
 const v=view(),before=JSON.stringify(v),s=P.momentSource(v);assert.deepEqual(s.times,['08:00','20:00']);assert.equal(s.current,'08:00');assert.equal(s.reason,null);assert.equal(JSON.stringify(v),before);
});
test('checking, changing back and cancelling do not mutate a source or produce a request',()=>{
 const {c,v}=editing(),before=JSON.stringify(v);assert.equal(c.send(),null);assert.equal(c.check(),true);assert.equal(c.snapshot().phase,'review');c.change('08:00');assert.equal(c.check(),false);assert.equal(c.snapshot().phase,'invalid');c.change('20:00');c.check();c.cancel();assert.equal(c.snapshot().phase,'cancelled');assert.equal(c.snapshot().value,'08:00');assert.equal(c.send(),null);assert.equal(JSON.stringify(v),before);
});
for(const bad of ['','13:00','19:00','25:00','20:01','08:00','<script>'])test(`unavailable or unchanged selection ${JSON.stringify(bad)} cannot submit`,()=>{const {c}=editing();c.change(bad);assert.equal(c.check(),false);assert.equal(c.send(),null);});
test('real domain creates only a proposal; confirm and apply remain separate; old versions preserved',()=>{
 let state=D.initial('B');const before=structuredClone(state),v={...view(),state:D.view(state),version:state.revision};const {c}=editing(v);c.check();const token=c.send();
 assert.deepEqual(token.request,{action:'edit',data:{domain:'nutrition_moment',value:'20:00'}});assert.equal(c.send(),null);
 state=D.transition(state,token.request,'member');assert.deepEqual(state.active,before.active);assert.equal(state.review.target.nutrition.meals[0].moment,'20:00');
 assert.deepEqual(state.review.target.nutrition.meals.slice(1),before.active.nutrition.meals.slice(1));assert.deepEqual(state.review.target.nutrition.meals[0].items,before.active.nutrition.meals[0].items);assert.deepEqual(state.review.target.nutrition.total,before.active.nutrition.total);
 c.bind({...v,version:state.revision,state:D.view(state)},1);assert.equal(c.finish(token,'confirmed'),true);assert.equal(c.snapshot().phase,'success');
 assert.throws(()=>D.transition(state,{action:'apply',data:{}},'member'),/approvals/);state=D.transition(state,{action:'confirm',data:{}},'member');assert.deepEqual(state.active,before.active);
 state=D.transition(state,{action:'apply',data:{}},'member');assert.equal(state.active.nutrition.meals[0].moment,'20:00');assert.equal(state.active.version,before.active.version+1);assert.deepEqual(state.history[0],before.history[0]);
});
for(const name of ['trainer','routea'])test(`${name} has no member moment editor`,()=>assert.equal(P.momentSource(createModel().view(name)),null));
for(const [name,mutate,reason] of [
 ['missing source',v=>delete v.state.pair,'blocked'],['missing nutrition',v=>delete v.state.active.nutrition,'blocked'],['missing moments',v=>v.state.pair.nutrition.fixture.intake.moments.status='missing','blocked'],
 ['duplicate source time',v=>v.state.pair.nutrition.fixture.intake.moments.value.push('20:00'),'blocked'],['duplicate occupied time',v=>v.state.active.nutrition.meals[1].moment='08:00','blocked'],
 ['unsafe source',v=>v.state.healthLatch=true,'blocked'],['withdrawn consent',v=>v.state.consent=false,'blocked'],['expired source',v=>v.state.clock=v.state.pair.nutrition.expires,'blocked'],
 ['no alternative time',v=>v.state.pair.nutrition.fixture.intake.moments.value.pop(),'noTimes'],['existing proposal',v=>v.state.review={kind:'other'},'existing']
])test(`${name} prevents new proposals`,()=>{const v=view();mutate(v);assert.equal(P.momentSource(v).reason,reason);const c=P.createMealMoment();c.bind(v,1);assert.equal(c.begin(),false);assert.equal(c.send(),null);});
for(const outcome of ['rejected','uncertain','committed_unread'])test(`${outcome} retains selection without invented success or automatic retry`,()=>{
 const {c,v}=editing();c.check();const token=c.send();assert.equal(c.cancel(),false);c.finish(token,outcome);assert.equal(c.snapshot().value,'20:00');assert.equal(c.snapshot().phase,{rejected:'failed',uncertain:'unknown',committed_unread:'unread'}[outcome]);assert.equal(c.send(),null);c.bind(v,1);
 if(outcome==='rejected'){assert.equal(c.check(),true);assert.ok(c.send());}else{assert.equal(c.cancel(),false);assert.equal(c.check(),false);}
});
test('a confirmed HTTP result without matching refreshed proposal never claims success',()=>{const {c}=editing();c.check();const token=c.send();c.finish(token,'confirmed');assert.equal(c.snapshot().phase,'stale');assert.equal(c.snapshot().value,'20:00');});
for(const change of ['account','workspace','epoch','source'])test(`late completion after ${change} cannot update another context`,()=>{
 const {c,v}=editing();c.check();const token=c.send(),next=structuredClone(v);let epoch=1;
 if(change==='account')next.actor='other';else if(change==='workspace')next.workspace='other';else if(change==='epoch')epoch++;else next.version++;
 c.bind(next,epoch);c.finish(token,'confirmed');assert.notEqual(c.snapshot().phase,'success');assert.equal(c.send(),null);
 if(change!=='source')assert.equal(c.snapshot().value,'08:00');
});
test('language/tab redraw keeps choice, while changed source invalidates review without losing it',()=>{
 const {c,v}=editing();c.check();for(let lang=0;lang<3;lang++){c.bind(v,1);assert.ok(P.momentPanel(c.snapshot(),lang).includes(P.momentWords.send[lang]));assert.equal(c.snapshot().value,'20:00');}
 const next=structuredClone(v);next.version++;c.bind(next,1);assert.equal(c.snapshot().phase,'stale');assert.equal(c.snapshot().value,'20:00');assert.equal(c.send(),null);c.cancel();assert.equal(c.begin(),true);
});
test('preview executes real pure transitions and same-ID replay once, with separate account state',()=>{
 const model=createModel(),v=model.view('member'),other=model.view('member2'),body={workspace:v.workspace,request_id:'16000000-0000-4000-8000-000000000001',version:v.version,request:{action:'edit',data:{domain:'nutrition_moment',value:'20:00'}}};
 assert.equal(model.execute('member',body).idempotent,false);assert.equal(model.execute('member',body).idempotent,true);assert.equal(model.view('member').version,1);assert.deepEqual(model.view('member2'),other);
 assert.throws(()=>model.execute('member',{...body,request:{action:'edit',data:{domain:'nutrition_moment',value:'08:00'}}}),/duplicate_conflict/);
 assert.throws(()=>model.execute('member2',body),/fixture_request/);assert.equal(model.view('member').durable,false);
});
test('technical raw labels are escaped; preview declares memory-only and overrides only simulated save copy',()=>{
 const {c}=editing();c.change('<img onerror=x>');const text=P.momentPanel(c.snapshot(),0);assert.ok(text.includes('&lt;img'));assert.doesNotMatch(text,/<img/);
 const preview=html(fs.readFileSync(path.join(__dirname,'ui.html'),'utf8'));for(const s of ['geen database of duurzame opslag','no database or durable saving','keine Datenbank oder dauerhafte Speicherung','words.saved='])assert.ok(preview.includes(s));
});
test('actual UI failure-generation helper never clears a newer account choice on stale failure',()=>{
 const raw=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8'),start=raw.indexOf('function uiFailureEpoch('),end=raw.indexOf('\nasync function refresh',start);let cleared=0;
 const ctx=vm.createContext({uiSessionEpoch:()=>2,mealMoment:{clear(){cleared++;}}});vm.runInContext(raw.slice(start,end),ctx);
 assert.equal(ctx.uiFailureEpoch({staleSession:true},1),null);assert.equal(ctx.uiFailureEpoch({},1),null);assert.equal(cleared,0);assert.equal(ctx.uiFailureEpoch({invalidatedSession:true,invalidatedEpoch:2},1),2);assert.equal(cleared,1);
});
function handlerContext(){
 const {c,v}=editing();c.check();const host={},button={isConnected:true,dataset:{mealMoment:'send'},closest:()=>host},calls=[];
 const context=vm.createContext({mealMoment:c,current:v,tab:'nutrition',busy:false,authInFlight:false,pendingRequest:null,uiSessionEpoch:()=>1,$:()=>host,paintMealMoment:()=>{},act:async(action,data)=>{calls.push({action,data});return 'rejected';},submitRequest:()=>{throw Error('must_use_wrapped_act');}});
 const raw=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8'),start=raw.indexOf('async function handleMealMoment('),end=raw.indexOf("\n$('#content').addEventListener('click'",start);assert.ok(start>0&&end>start);vm.runInContext(raw.slice(start,end),context);
 return {context,c,v,button,calls};
}
test('actual UI handler uses wrapped act, with rejection retaining the selected time',async()=>{
 const h=handlerContext();await h.context.handleMealMoment(h.button);assert.deepEqual(h.calls,[{action:'edit',data:{domain:'nutrition_moment',value:'20:00'}}]);assert.equal(h.c.snapshot().phase,'failed');assert.equal(h.c.snapshot().value,'20:00');
});
test('actual queue wrapper keeps an existing draft blocking the new proposal',async()=>{
 const h=handlerContext(),raw=fs.readFileSync(path.join(__dirname,'queue_ui.js'),'utf8'),start=raw.indexOf('const queueAct=act;'),end=raw.indexOf("\nwindow.addEventListener('pageshow'",start);
 Object.assign(h.context,{queueCurrent:{hash:'existing'},queueWords:{draft:['existing draft']},language:0,message:()=>{}});vm.runInContext(raw.slice(start,end),h.context);
 await h.context.handleMealMoment(h.button);assert.equal(h.calls.length,0);assert.notEqual(h.c.snapshot().phase,'success');assert.equal(h.c.snapshot().value,'20:00');
});
for(const flag of ['busy','authInFlight','pendingRequest','detached'])test(`actual UI handler blocks ${flag}`,async()=>{
 const h=handlerContext();if(flag==='detached')h.button.isConnected=false;else h.context[flag]=true;await h.context.handleMealMoment(h.button);assert.equal(h.calls.length,0);
});
test('late actual handler completion leaves the next account editing unchanged',async()=>{
 const h=handlerContext();let finish;h.context.act=()=>new Promise(resolve=>{finish=resolve;});const pending=h.context.handleMealMoment(h.button);
 h.context.current={...view(),actor:'next-actor'};h.c.bind(h.context.current,1);h.c.begin();h.c.change('20:00');finish('confirmed');await pending;assert.equal(h.c.snapshot().phase,'editing');assert.equal(h.c.snapshot().value,'20:00');
});
test('new sources are in candidate inventories; browser requires stable captures and real interactions',()=>{
 for(const name of ['ci.py','release_train.py']){const raw=fs.readFileSync(path.join(__dirname,name),'utf8');for(const file of ['meal_moment.test.cjs','meal_moment_preview.cjs','meal_moment_browser.cjs'])assert.ok(raw.includes("'"+file+"'"));}
 const browser=fs.readFileSync(path.join(__dirname,'meal_moment_browser.cjs'),'utf8');assert.ok(browser.includes('captureStable'));assert.doesNotMatch(browser,/force\s*:\s*true|waitForTimeout\(|dispatchEvent\(/);assert.equal(typeof require('./meal_moment_browser.cjs').run,'function');
});
test('browser navigation accepts an attached empty Route A host while retaining the no-editor assertion',async()=>{
 const raw=fs.readFileSync(path.join(__dirname,'meal_moment_browser.cjs'),'utf8'),start=raw.indexOf('const nutrition=async()=>'),end=raw.indexOf('\n  const control=',start),calls=[];
 assert.ok(start>0&&end>start);
 const context=vm.createContext({checkpoint:'',account:'routea',page:{locator(selector){return {async click(){calls.push(selector);},async waitFor(options){assert.equal(selector,'#meal-moment-host');assert.equal(options.state,'attached');calls.push('attached');}};}}});
 vm.runInContext(raw.slice(start,end)+';globalThis.openNutrition=nutrition;',context);await context.openNutrition();
 assert.deepEqual(calls,['#tab-nutrition','attached']);assert.equal(context.checkpoint,'nutrition_routea');
 assert.ok(raw.includes("page.locator('.meal-moment').count()===0,'route_a_no_member_edit'"));assert.ok(raw.includes('error.diagnostic={checkpoint,account,'));
});
