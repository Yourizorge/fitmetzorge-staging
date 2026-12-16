'use strict';
// Voorstel/training tab: stored plan exercises carry only an id ("row"); the member
// must see the catalog name in their language, never the raw id (E2E finding).
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('./panels.js'),{createModel}=require('./meal_moment_preview.cjs'),display=require('./display.js');
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');

const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const raw=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8');
function section(start,end){const a=raw.indexOf(start),b=raw.indexOf(end,a);assert.ok(a>=0&&b>a);return raw.slice(a,b);}
for(const language of [0,1,2])test('Vandaag/Voorstel plan summary shows day and catalog exercise names, language '+language,()=>{
 const v=createModel().views('member')[0];
 const ctx=vm.createContext({language,FMZDisplay:display,current:v,plan:v.state.active});
 vm.runInContext("'use strict';"+section('const $=','let language=')+section('const extraWords=','function weight(')+
  section('function planSummary(','function reflection(')+';globalThis.summary=planSummary(plan);',ctx);
 const catalog=v.state.pair.training.fixture.catalog.exercises;
 for(const session of v.state.active.training.sessions){
  assert.ok(ctx.summary.includes('<li>'+display.caption(session.day,language)+': '),'day name for '+session.day);
  for(const e of session.exercises)assert.ok(ctx.summary.includes(display.caption(catalog.find(z=>z.id===e.exercise).label,language)+' '+e.sets+' × '+e.reps),'name and sets for '+e.exercise);
 }
 assert.ok(!/<li>(mon|tue|wed|thu|fri|sat|sun):/.test(ctx.summary));
});

for(const language of [0,1,2])test('training tab shows catalog exercise names, language '+language,()=>{
 const m=createModel(),v=m.views('member')[0],s=v.state,catalog=s.pair.training.fixture.catalog.exercises;
 const html=P.panel(s,v,'training',{language,views:[v],esc,t:k=>k,label:x=>display.caption(x,language),num:()=>''});
 const p=s.review?.target||s.active;
 for(const session of p.training.sessions)for(const e of session.exercises){
  const entry=catalog.find(z=>z.id===e.exercise);assert.ok(entry,'catalog has '+e.exercise);
  const name=display.caption(entry.label,language);assert.notEqual(name,e.exercise);
  assert.ok(html.includes('<p>'+esc(name)+' · '+e.sets+' × '+e.reps),'shows '+name+' with sets');
  assert.ok(!html.includes('<p>'+esc(e.exercise)+' ·'),'raw id '+e.exercise);
 }
});
