'use strict';
const test=require('node:test'),assert=require('node:assert');
const IN=require('./intake.js');
const ctx=(tier,extra={})=>({d:{member:{intake:null},billing:{tier}},isOwner:false,mem:()=>({}),...extra});
test('welcome intake opens only for Youri AI members, not free/Pro or the owner (Youri 2026-12-22)',()=>{
 assert.equal(IN.blocking(ctx('ai')),true);
 assert.equal(IN.blocking(ctx('free')),false);
 assert.equal(IN.blocking(ctx('pro')),false);
 assert.equal(IN.blocking(ctx('ai',{isOwner:true})),false);
 assert.equal(IN.blocking({...ctx('ai'),d:{member:{intake:{goal:'fitter'}},billing:{tier:'ai'}}}),false);
});
test('answers become Youri AI forms; severe pain gives no training form, diet goes to the blocked foods',()=>{
 const C=require('./coach.js');
 const a={goal:'spieren',level:'beetje',days:4,minutes:60,place:'sportschool',food:'vegetarisch',meals:5,allergies:'noten',sex:'m',age:'30',height:'182',weight:'78,5',
  pain:true,injury:{area:'knie',severe:true,seen:null,advice:'',consent:false},wish:''};
 const f=IN.forms(a,0,C);
 assert.equal(f.length,1);assert.equal(f[0].form.kind,'nutrition');assert.equal(f[0].form.answers.weight,78.5);
 assert.deepEqual(IN.excluded(a),['noten','vlees','vis']);
 const g=IN.forms({...a,pain:false},0,C);assert.deepEqual(g.map(x=>x.form.kind),['training','nutrition']);
});
test('intake: the target weight goes into the nutrition form (Youri 2026-12-22)',()=>{
 const Coach=require('./coach.js');
 const a={goal:'afvallen',level:'beginner',days:3,place:'sportschool',minutes:45,food:'alles',meals:4,wish:'',sex:'v',age:'31',height:'170',weight:'80',target:'70',pain:false,injury:{},allergies:''};
 const list=IN.forms(a,0,Coach);
 assert.equal(list.find(x=>x.form.kind==='nutrition').form.answers.target,70);
});
