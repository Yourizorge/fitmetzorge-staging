'use strict';
// Existing in-memory fixture + real frozen nutrition/domain validators. No server starts.
const test=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const M=require('./meal_moment_preview.cjs'),N=require('../../nutrition-rules-demo/model.js');
const item=(food='potato',grams=200,meal=0,index=0,foodVersion=1)=>({domain:'nutrition_item',value:{meal,item:index,food,foodVersion,grams}});
const portion=(grams=225,meal=0,index=0)=>({domain:'nutrition_portion',value:{meal,item:index,grams}});
function fixture(profile='cohesion',name='next3'){
 const model=M.createModel(profile),view=()=>model.view(name),snapshot=()=>structuredClone(model.views(name));
 const body=(action,data={})=>({workspace:view().workspace,version:view().version,request_id:randomUUID(),request:{action,data}});
 const execute=request=>model.execute(name,request),go=(action,data={})=>execute(body(action,data));
 const intake=change=>{const pair=view().state.pair,data={training:structuredClone(pair.training.fixture.intake),nutrition:structuredClone(pair.nutrition.fixture.intake)};change(data);return go('intake',data);};
 return {model,name,view,snapshot,body,execute,go,intake};
}
function rejectUnchanged(f,action,data,error){const before=f.snapshot();assert.throws(()=>f.go(action,data),error);assert.deepEqual(f.snapshot(),before);}
function confirmApply(f){f.go('confirm');f.go('apply');return f.view().state;}
function exactNutrition(state,plan){
 const f=state.pair.nutrition.fixture,before=JSON.stringify({state,plan});
 assert.deepEqual(plan,N.calculate(N.raw(plan),f.intake,f.catalog,state.clock));
 assert.equal(plan.catalogId,f.catalog.id);assert.equal(plan.catalogVersion,f.catalog.version);
 assert.equal(plan.ruleId,f.catalog.rules[0].id);assert.equal(plan.ruleVersion,f.catalog.rules[0].version);
 assert.deepEqual(plan.target,f.catalog.targets.find(t=>t.id===f.intake.target.value.id&&t.version===f.intake.target.value.version));
 for(const meal of plan.meals){assert.equal(meal.recipeVersion,f.catalog.recipes.find(r=>r.id===meal.recipe).version);
  for(const row of meal.items){const food=f.catalog.foods.find(x=>x.id===row.food);assert.equal(row.foodVersion,food.version);assert.deepEqual(row.nutrients,N.amount(food,row.grams));}}
 assert.equal(JSON.stringify({state,plan}),before,'recalculation does not rewrite sources or plan');
}
for(const language of ['nl','en','de'])test(language+': complete B product/portion proposal, separate activation and historical restore',()=>{
 const f=fixture();f.go('preferences',{language,theme:'light',units:'metric'});
 const original=f.snapshot(),old=structuredClone(f.view().state.active),initialHistory=structuredClone(f.view().state.history);
 assert.equal(old.nutrition.meals[0].items[0].food,'rice');assert.equal(old.nutrition.meals[0].items[0].grams,200);
 f.go('edit',item());let s=f.view().state;
 assert.deepEqual(s.active,old);assert.deepEqual(s.history,initialHistory);assert.deepEqual(s.review.target.training,old.training);
 assert.equal(s.review.target.nutrition.meals[0].items[0].food,'potato');exactNutrition(s,s.review.target.nutrition);
 assert.equal(s.review.target.nutrition.total.energy,1625000);assert.equal(old.nutrition.total.energy,1725000);
 f.go('confirm');assert.deepEqual(f.view().state.active,old);
 f.go('edit',portion());s=f.view().state;assert.equal(s.review.member,false);assert.equal(s.review.trainer,false);
 assert.equal(s.review.target.nutrition.meals[0].items[0].food,'potato');assert.equal(s.review.target.nutrition.meals[0].items[0].grams,225);
 assert.equal(s.review.target.nutrition.total.energy,1645000);exactNutrition(s,s.review.target.nutrition);
 rejectUnchanged(f,'apply',{},/approvals/);rejectUnchanged(f,'approve',{},/fixture_scope/);
 f.go('confirm');const request=f.body('apply');f.execute(request);s=f.view().state;
 assert.equal(s.active.version,old.version+1);assert.deepEqual(s.history.slice(0,-1),initialHistory);
 assert.deepEqual(s.active.training,old.training);assert.equal(s.history.at(-1).approvals.trainer,null);exactNutrition(s,s.active.nutrition);
 const applied=f.snapshot();assert.equal(f.execute(request).idempotent,true);assert.deepEqual(f.snapshot(),applied);
 f.go('restore',{version:old.version});s=f.view().state;assert.deepEqual(s.active,applied[0].state.active);
 assert.deepEqual(s.review.target.nutrition,old.nutrition);assert.equal(s.review.member,false);assert.equal(s.review.trainer,false);
 rejectUnchanged(f,'apply',{},/approvals/);s=confirmApply(f);
 assert.equal(s.active.version,old.version+2);assert.deepEqual(s.active.nutrition,old.nutrition);
 assert.deepEqual(s.history.slice(0,-1),applied[0].state.history);assert.equal(s.history.at(-1).restores,old.version);
 assert.deepEqual(f.snapshot().slice(1),original.slice(1),'historical workout workspace untouched');
 for(const plan of s.history)exactNutrition(s,plan.nutrition);
 rejectUnchanged(f,'apply',{},/version_conflict/);
});
for(const grams of [50])test('existing grain portion boundary '+grams+' remains exact',()=>{
 const f=fixture();f.go('edit',portion(grams));const s=f.view().state;
 assert.equal(s.review.target.nutrition.meals[0].items[0].grams,grams);exactNutrition(s,s.review.target.nutrition);
});
test('a valid single-portion maximum cannot bypass the existing whole-plan target bounds',()=>{
 const f=fixture(),row=f.view().state.active.nutrition.meals[0].items[0];assert.equal(row.bounds.max,400);
 assert.equal(N.within(400,row.bounds),true);rejectUnchanged(f,'edit',portion(400),/target_bounds/);
});
for(const [name,data,error] of [
 ['unknown product',item('unknown-food'),/food_source/],['wrong product version',item('potato',200,0,0,2),/food_source/],
 ['wrong category',item('tofu'),/food_source/],['negative meal',item('potato',200,-1),/food_source/],
 ['unknown meal',portion(225,99),/plan_source/],['unknown item',portion(225,0,99),/plan_source/],
 ['below minimum',portion(25),/portion/],['above maximum',portion(425),/portion/],
 ['invalid step',portion(201),/portion/],['null is not zero',portion(null),/portion/],
 ['zero outside rule',portion(0),/portion/],['string grams',portion('225'),/portion/],
 ['fractional grams',portion(225.5),/portion/],['missing product', {domain:'nutrition_item',value:{meal:0,item:0,foodVersion:1,grams:200}},/payload/],
 ['missing version',{domain:'nutrition_item',value:{meal:0,item:0,food:'potato',grams:200}},/payload/],
 ['missing grams',{domain:'nutrition_portion',value:{meal:0,item:0}},/payload/],
 ['null edit value',{domain:'nutrition_portion',value:null},/payload/]
])test(name+' leaves all fixture state/history/notices unchanged',()=>rejectUnchanged(fixture(),'edit',data,error));
test('allergy intake forbids soy product even when an old active plan still lists it',()=>{
 const f=fixture(),old=structuredClone(f.view().state.active);f.intake(d=>d.nutrition.allergies={status:'known',value:['soy']});
 assert.deepEqual(f.view().state.active,old);rejectUnchanged(f,'edit',item('tofu',150,0,1),/excluded/);
 f.go('build');const s=f.view().state;assert.ok(s.review.target.nutrition.meals.every(m=>m.items.every(x=>!x.allergens.includes('soy')&&!x.mayContain.includes('soy')&&x.alternatives.every(a=>a.id!=='tofu'))));
 exactNutrition(s,s.review.target.nutrition);
});
test('explicit product exclusion blocks replacement and survives new plan assessment',()=>{
 const f=fixture();f.intake(d=>d.nutrition.excluded={status:'known',value:['potato']});
 rejectUnchanged(f,'edit',item(),/excluded/);f.go('build');const s=f.view().state;
 assert.ok(s.review.target.nutrition.meals.every(m=>m.items.every(x=>x.food!=='potato'&&x.alternatives.every(a=>a.id!=='potato'))));exactNutrition(s,s.review.target.nutrition);
});
for(const field of ['allergies','target'])test('missing '+field+' blocks conclusions without destroying current plan',()=>{
 const f=fixture(),old=structuredClone(f.view().state.active);f.intake(d=>d.nutrition[field]={status:'missing',value:null});
 assert.deepEqual(f.view().state.active,old);rejectUnchanged(f,'edit',portion(),new RegExp('missing:'+field));
 const before=f.snapshot();assert.throws(()=>f.go('build'));assert.deepEqual(f.snapshot(),before);
});
test('conflicting target version cannot be guessed or repaired by product edit',()=>{
 const f=fixture();f.intake(d=>d.nutrition.target.value.version=999);rejectUnchanged(f,'edit',portion(),/source_conflict/);
});
for(const via of ['revoke','intake'])test('consent withdrawn via '+via+' blocks both new edit domains',()=>{
 const f=fixture();if(via==='revoke')f.go('revoke');else f.intake(d=>d.nutrition.consent={status:'known',value:false});
 for(const data of [item(),portion()])rejectUnchanged(f,'edit',data,/consent/);
});
test('health intake and later self-reported recovery never reopen physical edits',()=>{
 const f=fixture();f.intake(d=>d.nutrition.health={status:'known',value:'current'});
 for(const data of [item(),portion()])rejectUnchanged(f,'edit',data,/safety/);
 f.intake(d=>d.nutrition.health={status:'known',value:'reported_resolved'});
 assert.equal(f.view().state.healthLatch,true);for(const data of [item(),portion()])rejectUnchanged(f,'edit',data,/safety/);
});
test('corrected intake invalidates approval; old source cannot silently restore',()=>{
 const f=fixture();f.go('edit',item());f.go('confirm');const stale=f.body('apply');
 f.intake(d=>d.nutrition.allergies={status:'known',value:['soy']});const before=f.snapshot();
 assert.equal(f.view().state.review,null);assert.throws(()=>f.execute(stale),/version_conflict/);assert.deepEqual(f.snapshot(),before);
 f.go('build');confirmApply(f);rejectUnchanged(f,'restore',{version:1},/restore_source/);
});
test('stale version and altered duplicate are refused; exact retry changes nothing',()=>{
 const f=fixture(),stale=f.body('edit',portion()),request=f.body('edit',item());f.execute(request);
 const before=f.snapshot();assert.equal(f.execute(request).idempotent,true);assert.deepEqual(f.snapshot(),before);
 assert.throws(()=>f.execute(stale),/version_conflict/);assert.deepEqual(f.snapshot(),before);
 const altered=structuredClone(request);altered.request.data.value.grams=225;
 assert.throws(()=>f.execute(altered),/duplicate_conflict/);assert.deepEqual(f.snapshot(),before);
});
test('a rejected malformed request does not reserve a success receipt or partially update nutrition',()=>{
 const f=fixture(),request=f.body('edit',portion(201)),before=f.snapshot();
 assert.throws(()=>f.execute(request),/portion/);assert.deepEqual(f.snapshot(),before);
 request.request.data.value.grams=225;assert.equal(f.execute(request).idempotent,false);exactNutrition(f.view().state,f.view().state.review.target.nutrition);
});
for(const profile of ['meal','consent','workout'])test(profile+' profile gains no nutrition product/portion authority',()=>{
 const f=fixture(profile,'member');for(const data of [item(),portion()])rejectUnchanged(f,'edit',data,/fixture_scope/);
});
for(const name of ['routea','trainer','trainee1','coach1'])test(name+' gains no nutrition editing scope',()=>{
 const f=fixture('cohesion',name);for(const data of [item(),portion()])rejectUnchanged(f,'edit',data,/fixture_scope/);
});
test('foreign fixture account and historical workout workspace cannot perform nutrition edits',()=>{
 const f=fixture(),own=f.snapshot(),other=structuredClone(f.model.views('next4')),request=f.body('edit',item());
 assert.throws(()=>f.model.execute('next4',request),/fixture_request/);assert.deepEqual(f.snapshot(),own);assert.deepEqual(f.model.views('next4'),other);
 const historical=own.find(v=>v.capabilities.registration12),body={...request,workspace:historical.workspace,version:historical.version};
 assert.throws(()=>f.execute(body),/fixture_scope/);assert.deepEqual(f.snapshot(),own);
 assert.equal(f.view().durable,false);assert.equal(f.view().hosted,false);assert.equal(f.view().capabilities.full_day21,false);
});
