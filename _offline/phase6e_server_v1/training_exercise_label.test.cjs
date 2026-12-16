'use strict';
// Voorstel/training tab: stored plan exercises carry only an id ("row"); the member
// must see the catalog name in their language, never the raw id (E2E finding).
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('./panels.js'),{createModel}=require('./meal_moment_preview.cjs'),display=require('./display.js');
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');

for(const language of [0,1,2])test('training tab shows catalog exercise names, language '+language,()=>{
 const m=createModel(),v=m.views('member')[0],s=v.state,catalog=s.pair.training.fixture.catalog.exercises;
 const html=P.panel(s,v,'training',{language,views:[v],esc,t:k=>k,label:x=>display.caption(x,language),num:()=>''});
 const p=s.review?.target||s.active;
 for(const session of p.training.sessions)for(const e of session.exercises){
  const entry=catalog.find(z=>z.id===e.exercise);assert.ok(entry,'catalog has '+e.exercise);
  const name=display.caption(entry.label,language);assert.notEqual(name,e.exercise);
  assert.ok(html.includes('<p>'+esc(name)+' ·'),'shows '+name);
  assert.ok(!html.includes('<p>'+esc(e.exercise)+' ·'),'raw id '+e.exercise);
 }
});
