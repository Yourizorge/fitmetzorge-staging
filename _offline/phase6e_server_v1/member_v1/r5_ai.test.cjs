'use strict';
// Testronde 4 (2026-12-22): Youri AI-teksten tijdens de proef, intake-route, knoppen en kleine teksten.
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('./coach.js');
const cOf=(lang,ac)=>({lang,d:{coach:{left:{training:2,nutrition:3}},billing:{aiCredit:ac}}});
test('2: during the trial no "this month" schema counter; a trial text for the 30 actions of the whole trial',()=>{
 const ac={access:true,total:18,leftMonth:18,monthly:30,period:'trial',renewsAt:Date.UTC(2027,0,20)};
 for(const L of [0,1,2]){const s=C.leftText(cOf(L,ac));
  assert.doesNotMatch(s,/deze maand|this month|diesen Monat|van 3\b|of 3\b|von 3\b/,s);
  assert.match(s,/18/);assert.match(s,/30/);assert.match(s,/proef|trial|Testphase/i,s);}
 const month=C.leftText(cOf(0,{access:true,total:250,leftMonth:250,monthly:300,period:'month'}));
 assert.match(month,/deze maand: nog 2 van 3 training/);
});
test('6: a leg day with a deadlift and a core exercise is called legs, not full body',()=>{
 const K=require('./kit.js'),ex=s=>s.map(x=>({exercise:x}));
 assert.equal(K.workoutFocus(ex(['barbell-squat','barbell-deadlift','leg-press','lying-leg-curls','standing-calf-raises','dead-bug']),1),'Legs & glutes');
 assert.equal(K.workoutFocus(ex(['bodyweight-squat','single-leg-balance','wall-push-up','towel-door-row']),0),'Hele lichaam');
 assert.equal(K.workoutFocus(ex(['barbell-bench-press','bent-over-barbell-row','standing-military-press','plank']),0),'Bovenlichaam');
});
test('6: a hold in the training overview says seconds ("4 × 20–30 sec"), and the balance stand is a hold too',()=>{
 assert.equal(C.repsLine({reps:{min:20,max:30}},'plank',0),'20–30 sec');
 assert.equal(C.repsLine({reps:{min:20,max:30}},'single-leg-balance',2),'20–30 Sek.');
 assert.equal(C.repsLine({reps:{min:8,max:12}},'push-up',1),'8–12');
 assert.equal(C.repsLine(null,'plank',0),'—');
 const src=require('fs').readFileSync(require('path').join(__dirname,'screens.js'),'utf8');
 assert.match(src,/repsLine\?\.\(e\.sets\[0\]\.planned,e\.exercise,c\.lang\)/,'the training overview uses it');
});
test('6: the "Sounds good, make it" button stays on one line, the cost goes below it',()=>{
 const css=require('fs').readFileSync(require('path').join(__dirname,'ui.css'),'utf8');
 const rule=css.match(/\.lm \.snel-antwoord\{[^}]*\}/)[0];assert.match(rule,/flex-direction:column/);
 assert.match(css,/\.lm \.snel-antwoord \.knop\{[^}]*white-space:nowrap/);
});
test('6: "Vraag het Youri AI" reads well: ask it TO Youri AI',()=>{
 for(const k of ['training','nutrition']){assert.doesNotMatch(C.T.doneText[k][0],/Vraag het Youri AI/);assert.match(C.T.doneText[k][0],/Vraag het dan aan Youri AI in de chat\.$/);}
});
test('6: English member texts say plan, never schema (subscription screen and the member app)',()=>{
 const fs=require('fs'),path=require('path'),S="'((?:[^'\\\\]|\\\\.)*)'",re=new RegExp('\\[\\s*'+S+'\\s*,\\s*'+S+'\\s*,\\s*'+S+'\\s*\\]','g'),bad=[];
 for(const f of ['../billing_v1/ui.js',...fs.readdirSync(__dirname).filter(f=>/\.js$/.test(f)&&!/recepten_data/.test(f))]){
  const s=fs.readFileSync(path.join(__dirname,f),'utf8');let m;while((m=re.exec(s)))if(/schema/i.test(m[2]))bad.push(f+': '+m[2]);}
 assert.deepEqual(bad,[]);
});
test('5: recipes follow the member\'s diet and the foods they do not eat',()=>{
 const RC=require('./recepten.js'),ing=r=>Object.keys(r.ing).map(k=>RC.INGR[k]);
 const names=r=>ing(r).flatMap(i=>i.name).join(' ').toLowerCase();
 const veg=RC.pick(RC.RECIPES,{diet:'vegetarisch'});assert.ok(veg.length>10);
 assert.ok(veg.every(r=>ing(r).every(i=>i.diet==='vegan'||i.diet==='vega')),'no meat or fish for a vegetarian');
 assert.ok(RC.pick(RC.RECIPES,{diet:'flexitarisch'}).every(r=>ing(r).every(i=>i.diet!=='vlees'&&i.diet!=='vis')));
 assert.ok(RC.pick(RC.RECIPES,{diet:'veganistisch'}).every(r=>ing(r).every(i=>i.diet==='vegan')));
 for(const [ex,bad] of [[['kip','tonijn'],/kip|chicken|tonijn|tuna/],[['vis'],/zalm|tonijn|kabeljauw|makreel|haring|garnalen|witvis/],[['vlees'],/kipfilet|rundergehakt|kipgehakt|biefstuk|magere ham|kalkoen|varken|kippendij/],
  [['without chicken and fish'],/kip|chicken|zalm|salmon|tonijn|kabeljauw/],[['ei'],/eieren|eggs/],[['melk'],/melk|kwark|yoghurt|kaas|skyr/]]){
  const l=RC.pick(RC.RECIPES,{excluded:ex});assert.ok(l.length>5,ex.join());for(const r of l)assert.doesNotMatch(names(r),bad,ex+': '+r.name[0]);}
 assert.equal(RC.pick(RC.RECIPES,{}).length,RC.RECIPES.length,'no diet: every recipe');
 // the Voeding card uses the member's diet (intake) and blocked foods (Youri AI profile)
 assert.deepEqual(RC.forMember({d:{member:{intake:{food:'vegetarisch'}},coach:{profile:{excluded:['kip','tonijn']}}}}),{diet:'vegetarisch',excluded:['kip','tonijn']});
 assert.deepEqual(RC.forMember({d:{}}),{diet:null,excluded:[]});
});
