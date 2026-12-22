'use strict';
// Synthetic appfmz-shaped data only. Real extracts stay in _lokaal/ outside git.
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('./plan.cjs'),R=require('./run.cjs');
let n=0;const newId=()=>'26000000-0000-4000-8000-'+String(++n).padStart(12,'0');
const EXTRACT={clients:[
 {appfmzId:'cA',kind:'plan',name:'Test Vriend',email:'Vriend@Example.invalid',status:'active',startDate:'2026-11-17',billing:null,personalPackage:'x',goal:'',trainingPlan:[{day:'Maandag',exercise:'Squat'}]},
 {appfmzId:'cB',kind:'package',name:'Test Klant',email:'klant@example.invalid',status:'active',startDate:'2026-09-10',
  billing:{cycle:'calendar_month',enabled:true,sessions:8,amount_cents:38000,package_label:'Personal training Progressie',effective_from:'2026-09-01'},personalPackage:'pt-progressie',goal:'Sterker worden'},
 {appfmzId:'cC',kind:'package',name:'Niet Mee',email:'niet@example.invalid',status:'active',startDate:'2026-01-01',billing:null,goal:''}]};
const DECISIONS={cA:'ai_free',cB:'pt'};

test('plan: free AI and PT, the rest stays behind, no schema, no history',()=>{
 n=0;const p=P.buildPlan(EXTRACT,DECISIONS,{newId,today:'2026-12-18'});
 assert.equal(p.accounts.length,2);
 assert.deepEqual(p.accounts[0],{user:'26000000-0000-4000-8000-000000000001',primary:'26000000-0000-4000-8000-000000000002',email:'vriend@example.invalid',name:'Test Vriend'});
 const [a,b]=p.clients;
 assert.deepEqual(a.steps,[{kind:'grant_ai',actor:a.actor}]);
 assert.deepEqual(b.steps.map(s=>s.kind),['pt_add','consent','geld_client','note']);
 assert.deepEqual(b.steps[2].package,{text:'Personal training Progressie',price:38000,cycle:'month',next:'2027-01-01'});
 assert.equal(b.steps[3].text,'Doel uit appfmz: Sterker worden');
 assert.equal(JSON.stringify(p).includes('Squat'),false);
 assert.equal(JSON.stringify(p).includes('Niet Mee'),false);
});
test('plan: refuses passwords, unknown decisions, PT without a monthly package',()=>{
 const withPw={clients:[{...EXTRACT.clients[0],password:'x'}]};
 assert.throws(()=>P.buildPlan(withPw,{cA:'ai_free'},{newId,today:'2026-12-18'}),/password_field/);
 const nested={clients:[{...EXTRACT.clients[0],account:{registered:true}}]};
 assert.throws(()=>P.buildPlan(nested,{cA:'ai_free'},{newId,today:'2026-12-18'}),/password_field/);
 assert.throws(()=>P.buildPlan(EXTRACT,{cA:'gratis'},{newId,today:'2026-12-18'}),/decision/);
 assert.throws(()=>P.buildPlan(EXTRACT,{cC:'pt'},{newId,today:'2026-12-18'}),/package/);
 assert.throws(()=>P.buildPlan(EXTRACT,{zz:'pt'},{newId,today:'2026-12-18'}),/unknown_client/);
});
test('plan: no goal means no note',()=>{
 const x={clients:[{...EXTRACT.clients[1],goal:'  '}]};
 const p=P.buildPlan(x,{cB:'pt'},{newId,today:'2026-12-31'});
 assert.deepEqual(p.clients[0].steps.map(s=>s.kind),['pt_add','consent','geld_client']);
 assert.equal(p.clients[0].steps[2].package.next,'2027-01-01');
});

// ---- runner with a fake owner API ----
function fakeApi(){
 const calls=[];let k=0;
 const call=async(op,body)=>{calls.push([op,body]);
  if(op==='owner_grant'||op==='owner_pt_add')return {ok:true,grantId:'g'+(++k)};
  if(op==='geld_client_save')return {ok:true,id:body.record.id||'c'+(++k)};
  if(op==='coach_note_add')return {ok:true,id:'n'+(++k)};
  if(op==='geld_read')return {ok:true,drafts:[{id:'d1',client:'c3'},{id:'d2',client:'other'}]};
  return {ok:true};};
 return {calls,call};
}
test('run: apply once, a second apply with the receipt does nothing, undo reverses',async()=>{
 n=0;const p=P.buildPlan(EXTRACT,DECISIONS,{newId,today:'2026-12-18'});
 const api=fakeApi(),receipt={};
 await R.apply(p,api.call,receipt);
 assert.deepEqual(api.calls.map(c=>c[0]),['owner_grant','owner_pt_add','coach_consent_import','geld_client_save','coach_note_add']);
 assert.equal(api.calls[1][1].migration,true,'PT zonder ja van het lid alleen als expliciete migratie');
 assert.deepEqual(api.calls[0][1],{actor:p.clients[0].actor,tier:'ai',end:null,reason:'Gratis van Youri'});
 assert.deepEqual(api.calls[3][1].record,{actor:p.clients[1].actor,name:'Test Klant',address:'',email:'klant@example.invalid',package:{text:'Personal training Progressie',price:38000,cycle:'month',next:'2027-01-01'}});
 const before=api.calls.length;
 await R.apply(p,api.call,receipt);
 assert.equal(api.calls.length,before);
 const u=fakeApi();
 await R.undo(receipt,u.call);
 assert.deepEqual(u.calls.map(c=>c[0]),['coach_note_delete','geld_read','geld_invoice_delete','geld_client_save','owner_revoke','owner_revoke']);
 assert.deepEqual(u.calls[2][1],{id:'d1'});
 assert.equal(u.calls[3][1].record.package,null);
 assert.deepEqual(receipt,{});
});
test('run: a failing step stops and keeps what was done in the receipt',async()=>{
 n=0;const p=P.buildPlan(EXTRACT,DECISIONS,{newId,today:'2026-12-18'});
 const receipt={};let i=0;
 const call=async op=>(++i===3?{ok:false,code:'no_relation'}:{ok:true,grantId:'g'+i});
 await assert.rejects(R.apply(p,call,receipt),/no_relation/);
 assert.equal(Object.keys(receipt).length,2);
});
