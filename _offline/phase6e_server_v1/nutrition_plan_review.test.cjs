'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const P=require('./panels.js'),D=require('./domain.cjs'),source=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8'),queue=fs.readFileSync(path.join(__dirname,'queue_ui.js'),'utf8');
const initial=D.initial('B'),view=(s=initial)=>({actor:'synthetic-member',workspace:'synthetic-workspace',role:'member',version:s.revision,state:D.view(s),capabilities:{full_day21:false}});
function proposed(){const v=view(),b=P.nutritionPlanBinding(v,0,0,4),data=P.nutritionPlanInput(b,'potato','250'),s=D.transition(initial,{action:'edit',data},'member');return {v,b,data,s,after:view(s)};}
test('unchanged frozen domain supplies proposal; active/history/records stay unchanged',()=>{const {b,data,after,v}=proposed();assert.equal(P.nutritionPlanConfirmed(b,after,4,data),true);for(const k of ['active','history','records'])assert.deepEqual(after.state[k],v.state[k]);assert.equal(after.state.review.kind,'nutrition_item');assert.equal(after.state.review.member,false);});
test('editing existing approved proposal resets approvals without applying',()=>{const a=proposed(),s=D.transition(a.s,{action:'confirm',data:{}},'member'),v=view(s),b=P.nutritionPlanBinding(v,0,0,4),data=P.nutritionPlanInput(b,'rice','225'),after=view(D.transition(s,{action:'edit',data},'member'));assert.equal(P.nutritionPlanConfirmed(b,after,4,data),true);assert.equal(after.state.review.member,false);assert.deepEqual(after.state.active,v.state.active);});
for(const raw of ['',null,' ','0','251','1.5','Infinity','NaN','-1','401'])test('invalid or missing grams never become zero '+String(raw),()=>{const {b}=proposed();assert.equal(P.nutritionPlanInput(b,'potato',raw),null);});
for(const [name,mutate] of Object.entries({
 role:v=>v.role='trainer',route:v=>v.state.route='A',consent:v=>v.state.consent=false,safety:v=>v.state.healthLatch=true,registration:v=>v.capabilities.registration12=true,day21:v=>v.capabilities.full_day21=true,
 expired:v=>v.state.clock=v.state.pair.nutrition.fixture.catalog.expires,missingCatalog:v=>delete v.state.pair.nutrition.fixture.catalog,
 catalogVersion:v=>v.state.pair.nutrition.fixture.catalog.version++,source:v=>v.state.active.nutrition.source='{}',
 bounds:v=>v.state.active.nutrition.meals[0].items[0].bounds.max++,foodVersion:v=>v.state.active.nutrition.meals[0].items[0].alternatives[1].version++,
 duplicates:v=>v.state.active.nutrition.meals[0].items[0].alternatives.push(v.state.active.nutrition.meals[0].items[0].alternatives[0])
}))test('editing source rejects '+name,()=>{const v=view();mutate(v);assert.equal(P.nutritionPlanBinding(v,0,0,4),null);});
for(const [name,mutate]of Object.entries({
 actor:v=>v.actor='other',workspace:v=>v.workspace='other',version:v=>v.version++,consent:v=>v.state.consent=false,
 oldPlan:v=>v.state.active.version++,history:v=>v.state.history.push({}),records:v=>v.state.records[0].revision++,health:v=>v.state.healthLatch=true,
 completion:v=>v.state.completion={new:true},unknown:v=>v.state.newUnexpectedField=true,
 kind:v=>v.state.review.kind='nutrition_moment',reviewSource:v=>v.state.review.source='old',sourceRevision:v=>v.state.review.sourceRevision--,
 reviewBase:v=>v.state.review.base++,member:v=>v.state.review.member=true,trainer:v=>v.state.review.trainer=true,
 cadence:v=>v.state.review.target.cadence.at='99:99',training:v=>v.state.review.target.training.sessions[0].day='sun',
 food:v=>v.state.review.target.nutrition.meals[0].items[0].food='rice',foodVersion:v=>v.state.review.target.nutrition.meals[0].items[0].foodVersion++,
 grams:v=>v.state.review.target.nutrition.meals[0].items[0].grams++,otherItem:v=>v.state.review.target.nutrition.meals[0].items[1].grams++,
 totalsMissing:v=>v.state.review.target.nutrition.total=null,nutrientNull:v=>v.state.review.target.nutrition.total.energy=null,
 totalFraction:v=>v.state.review.target.nutrition.total.energy=1.5,deltaMissing:v=>v.state.review.target.nutrition.difference=null,
 mealsMissing:v=>v.state.review.target.nutrition.meals=null,itemsMissing:v=>v.state.review.target.nutrition.meals[0].items=null,
 audit:v=>v.state.audit.at(-1).action='apply'
}))test('readback rejects '+name,()=>{const {b,data,after}=proposed();mutate(after);assert.equal(P.nutritionPlanConfirmed(b,after,4,data),false);});
test('HTTP success alone, absent original binding and old epoch cannot confirm',()=>{const {b,data,after,v}=proposed();assert.equal(P.nutritionPlanConfirmed(b,v,4,data),false);assert.equal(P.nutritionPlanConfirmed(null,after,4,data),false);assert.equal(P.nutritionPlanConfirmed(b,after,5,data),false);});
for(const language of [0,1,2])test('localized active/proposal/raw totals/signed delta/item facts remain distinct '+language,()=>{
 const {b,data,after,v}=proposed(),html=P.nutritionPlanPanel(after,language),dialog=P.nutritionPlanDialog(b,data,language);
 for(const key of ['active','pending','boundary','editPending','open','difference','target'])assert.ok(html.includes(P.nutritionPlanWords[key][language]),key);
 for(const key of ['title','before','after','note','send','cancel'])assert.ok(dialog.includes(P.nutritionPlanWords[key][language]),key);
 assert.ok(dialog.includes('rice v1'));assert.ok(dialog.includes('potato v1'));assert.ok(dialog.includes('200 g'));assert.ok(dialog.includes('250 g'));
 const active=html.split('data-nutrition-plan-active')[1].split('data-nutrition-plan-pending')[0],pending=html.split('data-nutrition-plan-pending')[1];
 for(const k of ['energy','protein','carb','fat']){assert.ok(active.includes(`data-nutrition-total="${k}" data-value="${v.state.active.nutrition.total[k]}"`));assert.ok(pending.includes(`data-nutrition-total="${k}" data-value="${after.state.review.target.nutrition.total[k]}"`));}
 const delta=P.nutritionTotalsHTML({energy:-75000,protein:0,carb:0,fat:0},language,true,'data-nutrition-difference');assert.ok(delta.includes('data-value="-75000"'));assert.ok(delta.includes('-75 kcal'));assert.ok(html.includes('data-nutrition-item-total'));assert.ok(html.includes('data-nutrition-target'));
 assert.ok(html.includes('data-tab="review"'));assert.ok(!html.includes('data-action="apply"'));assert.ok(!P.nutritionPlanPanel(v,language).includes('data-nutrition-plan-pending'));
 const missing=P.nutritionTotalsHTML({energy:null},language);assert.ok(missing.includes(P.nutritionPlanWords.missing[language]));assert.ok(!missing.includes('data-value="0"'));
});
test('stale source retains facts but explicitly explains unavailable editor',()=>{const v=view();v.state.clock=v.state.pair.nutrition.fixture.catalog.expires;const html=P.nutritionPlanPanel(v,1);assert.ok(html.includes('data-nutrition-plan-unavailable'));assert.ok(!html.includes('data-portion='));assert.ok(html.includes('data-nutrition-plan-active'));});
function harness(){
 const v=view(),input={value:'250',isConnected:true,validity:{badInput:false},focus(){this.focused=true;},setCustomValidity(v){this.customValidity=v;}},select={value:'potato',isConnected:true},nodes=new Map(),calls=[];let dialog,epoch=4;
 const get=k=>{if(!nodes.has(k))nodes.set(k,{disabled:false,checked:false,textContent:'',before(){},focus(){this.focused=true;}});return nodes.get(k);};
 const form={isConnected:true,dataset:{portion:'0:0'},querySelector:k=>k==='[name=grams]'?input:k==='[name=food]'?select:get(k)};input.form=form;select.form=form;
 const content={append(){},addEventListener(){}},ctx=vm.createContext({current:v,views:[v],busy:false,authInFlight:false,pendingRequest:null,language:0,FMZPanels:P,uiSessionEpoch:()=>epoch,navigationEdits:()=>({fields:[input,select]}),message:(...x)=>calls.push(['message',...x]),act:async(...x)=>calls.push(['act',...x]),$:k=>k==='#content'?content:k==='#nutrition-plan-review-dialog'&&dialog?.isConnected?dialog:null,document:{createElement(tag){if(tag==='section')return {innerHTML:''};dialog={isConnected:true,innerHTML:'',setAttribute(){},querySelector:get,showModal(){},close(){this.onclose?.();},remove(){this.isConnected=false;}};return dialog;}}});
 vm.runInContext(source.slice(source.indexOf('function updateNutritionBounds('),source.indexOf('function openRecoveryReview(')),ctx);
 return {ctx,v,form,input,select,get,calls,open:()=>ctx.openNutritionPlanReview(form),advance:()=>++epoch,dialog:()=>dialog};
}
test('product choice sets exact catalog bounds without ever changing grams',()=>{const h=harness();h.input.value='251';h.ctx.updateNutritionBounds(h.form);assert.equal(h.input.value,'251');assert.equal(h.input.min,'50');assert.equal(h.input.max,'400');assert.equal(h.input.step,'25');h.select.value='unlisted';h.ctx.updateNutritionBounds(h.form);assert.ok(h.input.customValidity);assert.equal(h.input.value,'251');});
test('review and cancel are read-only and preserve selection/grams/focus',()=>{const h=harness();h.open();assert.equal(h.calls.length,0);h.get('[data-nutrition-plan-cancel]').onclick();assert.equal(h.input.value,'250');assert.equal(h.select.value,'potato');assert.equal(h.input.focused,true);});
test('other dirty fields require explicit discard choice; cancel retains both',async()=>{const h=harness(),other={form:{},isConnected:true,value:'175'};h.ctx.navigationEdits=()=>({fields:[h.input,h.select,other]});h.open();assert.equal(h.get('[data-nutrition-plan-send]').disabled,true);await h.get('[data-nutrition-plan-send]').onclick();assert.equal(h.calls.length,0);h.get('[data-nutrition-plan-cancel]').onclick();assert.equal(other.value,'175');h.open();const check=h.get('[data-nutrition-plan-discard]');check.checked=true;check.onchange();await h.get('[data-nutrition-plan-send]').onclick();assert.equal(h.calls.length,1);assert.equal(h.calls[0][1],'edit');assert.equal(h.calls[0][2].value.food,'potato');assert.equal(other.value,'175');});
for(const kind of ['actor','workspace','version','epoch','source','consent','input','food'])test('changed '+kind+' cannot send old dialog',async()=>{const h=harness();h.open();if(kind==='epoch')h.advance();else if(kind==='source')h.v.state.sourceRevision++;else if(kind==='consent')h.v.state.consent=false;else if(kind==='input')h.input.value='275';else if(kind==='food')h.select.value='rice';else h.v[kind]='other';await h.get('[data-nutrition-plan-send]').onclick();assert.equal(h.calls.length,0);assert.equal(h.get('[data-nutrition-plan-feedback]').textContent,P.nutritionPlanWords.changed[0]);});
test('pending unrelated request is never replaced by edit',async()=>{const h=harness(),pending={request_id:'original',request:{action:'recovery'}};h.ctx.pendingRequest=pending;h.open();await h.get('[data-nutrition-plan-send]').onclick();assert.equal(h.calls.length,0);assert.equal(h.ctx.pendingRequest,pending);});
test('single explicit send, no double send and no optimistic success',async()=>{const h=harness();h.open();await h.get('[data-nutrition-plan-send]').onclick();await h.get('[data-nutrition-plan-send]').onclick();assert.equal(h.calls.length,1);assert.equal(h.input.value,'250');assert.equal(h.get('[data-nutrition-plan-feedback]').textContent,P.nutritionPlanWords.unverified[0]);});
test('late response after session loss cannot touch replacement request',async()=>{const h=harness();let release;h.ctx.act=()=>new Promise(r=>release=r);h.open();const waiting=h.get('[data-nutrition-plan-send]').onclick();h.advance();h.dialog().remove();const pending={request_id:'new'};h.ctx.pendingRequest=pending;release();await waiting;assert.equal(h.ctx.pendingRequest,pending);assert.notEqual(h.input.focused,true);});
const access=queue.slice(queue.indexOf('function acceptRecoveryReadAccess('),queue.indexOf('globalThis.FMZQueueSession'));
function readbackHarness(fresh){
 const {v,b,data}=proposed(),fields={grams:'250',other:'175'},messages=[];let renders=0;
 const ctx=vm.createContext({current:v,views:[v],csrf:'old',language:1,tab:'nutrition',FMZPanels:P,uiSessionEpoch:()=>4,checkUiSession:()=>{},api:async()=>fresh,render:()=>{renders++;fields.grams='';fields.other='';},message:(...x)=>messages.push(x),$:()=>({}),document:{documentElement:{},body:{dataset:{}}}});
 vm.runInContext(access+source.slice(source.indexOf('async function refresh('),source.indexOf('async function submitRequest(')),ctx);
 return {ctx,v,b,data,fields,messages,renders:()=>renders};
}
test('invalid readback is rejected before adopting view or wiping any input',async()=>{const {after}=proposed();after.state.review.target.nutrition.meals[0].items[0].grams=275;const h=readbackHarness({views:[after],csrf:'new'});assert.equal(await h.ctx.refresh({nutritionReadback:{binding:h.b,data:h.data}}),false);assert.equal(h.ctx.current,h.v);assert.equal(h.renders(),0);assert.equal(h.ctx.csrf,'old');assert.deepEqual(h.fields,{grams:'250',other:'175'});});
for(const kind of ['consent','missing','role','actor'])test('access loss '+kind+' has priority over input retention',async()=>{const {after}=proposed();if(kind==='consent')after.state.consent=false;if(kind==='role')after.role='trainer';if(kind==='actor')after.actor='other';const h=readbackHarness({views:kind==='missing'?[]:[after],csrf:'new'});assert.equal(await h.ctx.refresh({nutritionReadback:{binding:h.b,data:h.data}}),'access_lost');assert.equal(h.renders(),1);assert.notEqual(h.ctx.current,h.v);assert.notEqual(h.ctx.current?.state?.consent,true);assert.equal(h.fields.grams,'');});
test('submitRequest dispatches readback check and returns unverified instead of generic saved',async()=>{
 const {v,data,after}=proposed(),messages=[];let options;
 const ctx=vm.createContext({current:v,busy:false,pendingRequest:null,language:1,FMZPanels:P,uiSessionEpoch:()=>4,checkUiSession:()=>{},uiFailureEpoch:()=>4,api:async()=>({ok:true}),refresh:async o=>{options=o;return false;},message:(...x)=>messages.push(x),t:k=>k,error:()=>{}});
 vm.runInContext(source.slice(source.indexOf('async function submitRequest('),source.indexOf('async function act(')),ctx);
 const payload={workspace:v.workspace,version:v.version,request:{action:'edit',data}};
 assert.equal(await ctx.submitRequest(payload),'unverified');assert.ok(options.nutritionReadback.binding);assert.equal(ctx.current,v);assert.equal(messages.at(-1)[0],P.nutritionPlanWords.unverified[1]);
 ctx.refresh=async()=>{ctx.current=after;};assert.equal(await ctx.submitRequest(payload),'confirmed');assert.equal(messages.at(-1)[0],P.nutritionPlanWords.saved[1]);
});
test('only explicit retry reuses original payload after lost response',async()=>{
 const {v,data}=proposed(),seen=[];let retry;
 const ctx=vm.createContext({current:v,busy:false,pendingRequest:null,language:1,FMZPanels:P,uiSessionEpoch:()=>4,checkUiSession:()=>{},uiFailureEpoch:()=>4,api:async(route,p)=>{seen.push(p);throw Error('offline');},refresh:async()=>{throw Error('unexpected');},message:()=>{},t:k=>k,error:()=>{},document:{createElement:()=>({})},$:()=>({append:b=>retry=b})});
 vm.runInContext(source.slice(source.indexOf('async function submitRequest('),source.indexOf('async function act(')),ctx);
 const payload={workspace:v.workspace,version:v.version,request_id:'same',request:{action:'edit',data}};
 assert.equal(await ctx.submitRequest(payload),'uncertain');assert.equal(seen.length,1);assert.equal(ctx.pendingRequest,payload);await retry.onclick();assert.equal(seen.length,2);assert.equal(seen[1],payload);
});
test('existing nutrition_portion request retains row food/version and confirms genuine domain response',()=>{const v=view(),b=P.nutritionPlanBinding(v,0,0,4),data={domain:'nutrition_portion',value:{meal:0,item:0,grams:225}},s=D.transition(initial,{action:'edit',data},'member');assert.equal(P.nutritionPlanConfirmed(b,view(s),4,data),true);assert.equal(s.review.target.nutrition.meals[0].items[0].food,b.row.food);assert.equal(s.review.target.nutrition.meals[0].items[0].foodVersion,b.row.foodVersion);});
for(const [kind,mutate]of Object.entries({
 item:n=>n.meals[0].items[0].nutrients.energy++,
 meal:n=>n.meals[0].totals.energy++,
 total:n=>n.total.energy++,
 difference:n=>n.difference.energy++,
 consistentTamper:n=>{n.meals[0].items[0].nutrients.energy++;n.meals[0].totals.energy++;n.total.energy++;n.difference.energy++;},
 per100:n=>{n.meals[0].items[0].per100.energy+=100;n.meals[0].items[0].nutrients.energy+=250;n.meals[0].totals.energy+=250;n.total.energy+=250;n.difference.energy+=250;},
 nullItem:n=>n.meals[0].items[0]=null,
 overflow:n=>{n.meals[0].items[0].per100.energy=Number.MAX_SAFE_INTEGER;},
 rounding:n=>{n.meals[0].items[0].per100.energy=1;},
 target:n=>{n.target.totals.energy++;n.difference.energy--;}
}))test('exact received nutrient facts reject '+kind,()=>{const {b,data,after}=proposed();mutate(after.state.review.target.nutrition);assert.equal(P.nutritionPlanConfirmed(b,after,4,data),false);});
test('numeric verification agrees with frozen model amount/sum, not a local target formula',()=>{
 const N=require('../../nutrition-rules-demo/model.js'),{b,data,after}=proposed(),n=after.state.review.target.nutrition,c=b.state.pair.nutrition.fixture.catalog;
 for(const m of n.meals){for(const i of m.items)assert.deepEqual(i.nutrients,N.amount(c.foods.find(f=>f.id===i.food),i.grams));assert.deepEqual(m.totals,N.sum(m.items.map(i=>i.nutrients)));}
 assert.deepEqual(n.total,N.sum(n.meals.map(m=>m.totals)));assert.equal(P.nutritionPlanConfirmed(b,after,4,data),true);
});
