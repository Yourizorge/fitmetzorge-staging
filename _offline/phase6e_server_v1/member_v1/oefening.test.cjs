'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const O=require('./oefening.js');
// Tiny stand-in for the DOM helpers of FMZMember (c.h / c.svg).
const node=(tag,props,kids)=>({tag,props:typeof props==='string'?{class:props}:(props||{}),kids:kids.flat().filter(k=>k!==null&&k!==undefined&&k!==false)});
const text=n=>typeof n==='string'?n:(n.markup||'')+(n.kids||[]).map(text).join(' ');
const ctx=lang=>({lang,h:(t,p,...k)=>node(t,p,k),svg:(markup,attrs)=>({tag:'svg',markup,props:attrs||{},kids:[]}),icon:()=>null});
test('oefening: naam in de taal van het lid (klanten 2026-12-22), Engels blijft de bibliotheeknaam',()=>{
 assert.deepEqual([0,1,2].map(lang=>O.info({exercise:'row',label:['Dumbbell roeien','Dumbbell row','Kurzhantelrudern']},lang).name),['Roeien met dumbbell','Dumbbell Row','Kurzhantelrudern']);
 assert.equal(O.info({exercise:'barbell-bench-press',label:['Bankdrukken','Bench press','Bankdrücken']},2).name,'Bankdrücken mit Langhantel');
});
test('oefening: uitleg komt in de taal van het lid',()=>{
 const nl=O.info({exercise:'barbell-bench-press'},0),de=O.info({exercise:'barbell-bench-press'},2);
 assert.ok(nl.text&&de.text);assert.notEqual(nl.text.steps[0],de.text.steps[0]);assert.match(nl.text.tip,/^Let op/);
});
test('oefening: onbekende naam toont eigen tekst zonder animatie',()=>{
 const i=O.info({exercise:'eigen-1',label:'Mijn eigen circuit blablabla'},0);
 assert.equal(i.name,'Mijn eigen circuit blablabla');assert.equal(i.slug,null);assert.equal(i.pose,null);
 const card=O.card(ctx(0),{exercise:'eigen-1',label:'Mijn eigen circuit blablabla'},{reduced:true});
 assert.ok(!JSON.stringify(card).includes('"tag":"svg"'),'geen animatie');assert.match(text(card),/Mijn eigen circuit/);
});
test('oefening: reduced motion start stil, met de eindstand en een afspeelknop',()=>{
 const card=O.card(ctx(0),{exercise:'barbell-bench-press'},{reduced:true});
 assert.equal(card.props['data-still'],'1');assert.match(text(card),/Bankdrukken met stang/);assert.match(text(card),/Let op/);
 assert.ok(JSON.stringify(card).includes('"tag":"button"'),'afspeelknop');
 const moving=O.card(ctx(1),{exercise:'barbell-bench-press'},{reduced:false});assert.equal(moving.props['data-still'],undefined);
});
test('exercise picker: filter by muscle group and search words, with the still of the animation (Youri 2026-12-22)',()=>{
 const O=require('./oefening.js');
 const legs=O.pickList('',' benen'.trim(),0);
 assert.ok(legs.length>50);assert.ok(legs.every(x=>x.group==='benen'));
 const hits=O.pickList('bench press','',1);
 assert.ok(hits.length>0&&hits.every(x=>/bench/i.test(x.name)&&/press/i.test(x.name)));
 assert.equal(O.pickList('bench press','benen',0).length,0);
 assert.ok(O.GROUPS.map(g=>g.key).join()==='borst,rug,schouders,armen,benen,buik');
 assert.equal(typeof O.still(hits[0].slug),'object');
});
