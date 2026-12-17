'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const U=require('./ui.js');
const M='16000000-0000-4000-8000-000000000003';

test('route from hash',()=>{
 assert.deepEqual(U.route('#eigenaar/dashboard'),{page:'dashboard',member:null,tab:null});
 assert.deepEqual(U.route('#eigenaar/pt'),{page:'pt',member:null,tab:null});
 assert.deepEqual(U.route('#eigenaar/pt/'+M+'/notities'),{page:'pt',member:M,tab:'notities'});
 assert.deepEqual(U.route('#eigenaar/pt/'+M),{page:'pt',member:M,tab:'overzicht'});
 assert.deepEqual(U.route('#eigenaar/pt/'+M+'/hack'),{page:'pt',member:M,tab:'overzicht'});
 assert.deepEqual(U.route('#eigenaar/leden'),{page:'leden',member:null,tab:null});
 assert.equal(U.route('#iets'),null);assert.equal(U.route(''),null);
 assert.deepEqual(U.route('#eigenaar/onbekend'),{page:'dashboard',member:null,tab:null});
});
test('task and attention links',()=>{
 assert.equal(U.taskHref({target:{page:'abonnementen'}}),'#eigenaar/abonnementen');
 assert.equal(U.taskHref({target:{page:'pt',member:M}}),'#eigenaar/pt/'+M+'/overzicht');
 assert.equal(U.taskHref({target:{page:'geld'}}),'#eigenaar/geld');
});
test('euro and texts',()=>{
 assert.equal(U.euro(124050),'€ 1.240,50');assert.equal(U.euro(0),'€ 0,00');assert.equal(U.euro(-500),'−€ 5,00');
 assert.equal(U.dayText('2026-12-17'),'17 dec 2026');assert.equal(U.dayText(null),'—');
 assert.equal(U.weeksText(1),'1 week');assert.equal(U.weeksText(3),'3 weken');
 assert.equal(U.eventText('consent_on'),'Gaf toestemming om gegevens te delen');
 assert.equal(U.eventText('pt_start'),'Personal Coaching gestart');
 assert.equal(U.headline({tasks:5,attention:2}),'5 dingen te doen, 2 klanten vragen aandacht.');
 assert.equal(U.headline({tasks:1,attention:0}),'1 ding te doen, niemand vraagt extra aandacht.');
 assert.equal(U.headline({tasks:0,attention:1}),'Niets te doen, 1 klant vraagt aandacht.');
});
test('menu has the owner items in order',()=>{
 assert.deepEqual(U.MENU.map(m=>m.label),['Dashboard','PT-klanten','App-leden','Geld','Abonnementen','Groei','Instellingen']);
});
test('tracker texts',()=>{
 assert.equal(U.hoursText(450),'7,5 uur');assert.equal(U.hoursText(480),'8 uur');
 assert.equal(U.average([{minutes:420},{minutes:480}],'minutes'),450);assert.equal(U.average([],'minutes'),null);
 assert.equal(U.recoveryText('low'),'Matig');assert.equal(U.recoveryText('okay'),'Goed');assert.equal(U.recoveryText(null),null);
});
test('9B every work tab has a renderer',()=>{
 const W=require('./work.js'),w=W.create({doc:{},call:async()=>({}),errText:String,longDay:String,member:'x',name:'x',rerender(){},go(){}});
 for(const t of U.TABS.filter(t=>['schema','youri','fotos'].includes(t.id)))assert.equal(typeof w[t.id],'function',t.id);
 assert.deepEqual(W.totals({meals:[{items:[{kcal:200,protein:10},{kcal:null,protein:5}]}]}),{kcal:200,protein:15});
 assert.equal(W.num(''),null);assert.equal(W.num('12,4'),12);
});
test('9B review: builder reports unsaved changes until saved',async()=>{
 const W=require('./work.js');const ev={};
 const node=()=>{const n={children:[],style:{},dataset:{},classList:{add(){},remove(){}},setAttribute(){},append(...c){n.children.push(...c);},replaceChildren(){n.children=[];},
  addEventListener(t,f){(n.on||(n.on={}))[t]=f;},focus(){},closest(){return null;}};return n;};
 const doc={createElement:node,getElementById:()=>null,body:node()};let saved=0;
 const w=W.create({doc,call:async op=>{if(op==='coach_plan_save')saved++;return {draft:null,published:null};},errText:String,longDay:String,member:'x',name:'x',rerender(){},go(){}});
 const panel=node();await w.schema(panel);
 assert.equal(w.dirty(),false);
 const form=panel.children.find(c=>c.on&&c.on.input);assert.ok(form,'form listens for input');
 form.on.input({target:{}});assert.equal(w.dirty(),true);
 assert.equal(W.T.leave.length>10,true);
});
