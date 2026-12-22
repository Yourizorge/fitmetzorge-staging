'use strict';
// Wens-meldingen 2026-12-22: herinneringen (melding_prefs / melding_sent) and afspraak verzetten (verzet_put / verzet_state).
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs');
const A='17000000-0000-4000-8000-0000000000a1',T=Date.UTC(2026,11,22,11);
const req=(x={})=>({id:'vz1',appt:'ap0123456789abcdef',date:'2026-12-24',time:'10:00',type:'Personal training',options:[{date:'2026-12-25',time:'09:00'}],
 note:'Ik moet werken.',at:T,status:'open',reason:null,chosen:null,decided:null,...x});

test('melding_prefs: three switches and a training time between 08:00 and 12:00',async()=>{
 const st=S.memory();
 await st.apply(A,0,[{op:'melding_prefs',prefs:{eten:false,training:true,afspraak:true,tijd:'09:30'}}]);
 assert.deepEqual((await st.load(A)).meldingen.prefs,{eten:false,training:true,afspraak:true,tijd:'09:30'});
 for(const prefs of [{eten:false,training:true,afspraak:true,tijd:'07:30'},{eten:false,training:true,afspraak:true,tijd:'12:30'},{eten:1,training:true,afspraak:true,tijd:'09:00'},
  {eten:false,training:true,tijd:'09:00'},{eten:false,training:true,afspraak:true,tijd:'9:00'}])
  assert.throws(()=>S.check({op:'melding_prefs',prefs}),/mutation_invalid/);
});
test('melding_sent: kept per key (never twice), the newest 60 only',async()=>{
 const st=S.memory();let rev=0;
 for(let i=0;i<65;i++)rev=await st.apply(A,rev,[{op:'melding_sent',kind:'eten',key:'eten-'+i,at:T+i}]);
 const sent=(await st.load(A)).meldingen.sent;assert.equal(sent.length,60);assert.equal(sent[0].key,'eten-5');
 await assert.rejects(st.apply(A,rev,[{op:'melding_sent',kind:'eten',key:'eten-64',at:T}]),/store_conflict/);
 assert.throws(()=>S.check({op:'melding_sent',kind:'iets',key:'x',at:T}),/mutation_invalid/);
});
test('verzet_put: 1-3 different options, one open request per appointment',async()=>{
 const st=S.memory();
 let rev=await st.apply(A,0,[{op:'verzet_put',record:req()}]);
 await assert.rejects(st.apply(A,rev,[{op:'verzet_put',record:req({id:'vz2'})}]),/store_conflict/);
 for(const bad of [req({options:[]}),req({options:[1,2,3,4].map(i=>({date:'2026-12-2'+i,time:'09:00'}))}),req({options:[{date:'2026-12-25',time:'09:00'},{date:'2026-12-25',time:'09:00'}]}),
  req({status:'accepted'}),req({note:'x'.repeat(501)}),req({options:[{date:'2026-13-01',time:'09:00'}]})])
  assert.throws(()=>S.check({op:'verzet_put',record:bad}),/mutation_invalid/);
 rev=await st.apply(A,rev,[{op:'verzet_state',id:'vz1',to:'rejected',reason:' Dan ben ik er niet. ',chosen:null,at:T+1}]);
 const x=(await st.load(A)).verzet[0];assert.equal(x.status,'rejected');assert.equal(x.reason,'Dan ben ik er niet.');assert.equal(x.decided,T+1);
 // decided once: a second decision is a conflict; a new request for the same appointment may follow
 await assert.rejects(st.apply(A,rev,[{op:'verzet_state',id:'vz1',to:'accepted',reason:null,chosen:0,at:T+2}]),/store_conflict/);
 await st.apply(A,rev,[{op:'verzet_put',record:req({id:'vz2'})}]);
});
test('verzet_state: accepted needs a choice, rejected needs a reason, withdrawn needs neither',()=>{
 const ok=x=>{try{S.check({op:'verzet_state',id:'vz1',at:T,...x});return true;}catch{return false;}};
 assert.equal(ok({to:'accepted',reason:null,chosen:0}),true);assert.equal(ok({to:'accepted',reason:null,chosen:3}),false);
 assert.equal(ok({to:'rejected',reason:'Vol.',chosen:null}),true);assert.equal(ok({to:'rejected',reason:'  ',chosen:null}),false);
 assert.equal(ok({to:'withdrawn',reason:null,chosen:null}),true);assert.equal(ok({to:'open',reason:null,chosen:null}),false);
});
test('PT-assistent concepts may be of kind stil (wie haakt af)',()=>{
 assert.ok(S.DRAFT.kinds.includes('stil'));
});
