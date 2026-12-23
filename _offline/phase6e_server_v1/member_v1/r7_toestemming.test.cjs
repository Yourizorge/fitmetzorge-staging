'use strict';
// R7 (juridische check 2026-12-23, punt 1, 6, 7, 17): the health answers (blood pressure, heart, diabetes, medication,
// pregnant or recently given birth) get their own explicit consent (AVG art. 9), default off; without it the questions may be
// skipped, nothing is kept or sent to Claude, and the member gets the careful standard ("unknown" -> careful rules).
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs'),Svc=require('./service.cjs'),G=require('./gezondheid_toestemming.cjs');
const R=require('../youri_coach_v1/rules.cjs'),Wens=require('./wensen.js');
const A='16000000-0000-4000-8000-0000000000a7',O='00000000-0000-4000-8000-00000000000f',T=Date.UTC(2026,11,23,11);
const INTAKE={goal:'fitter',level:'beginner',days:2,weekdays:['mon','thu'],place:'sportschool',minutes:45,food:'alles',meals:3,wish:''};
const H={bp:true,heart:false,diabetes:false,meds:true,pregnant:false};
function make({client=false}={}){
 const store=S.memory();
 const svc=Svc.create({store,ownerActor:O,isMember:()=>true,isClient:async()=>client,now:()=>T});
 return {store,call:(operation,input={})=>svc.handle(A,{operation,...input})};
}

test('module: given only with the current text version; without it health is unknown (careful), never the answers',()=>{
 assert.match(G.VERSION,/^\d{4}-\d{2}-\d{2}$/);
 const doc={intake:{...INTAKE,health:H,postpartum:null}};
 assert.equal(G.given(doc),false);
 assert.deepEqual(G.health(doc),G.UNKNOWN,'stored answers without consent count as unknown');
 assert.equal(G.postpartum({intake:{...INTAKE,health:{...H,pregnant:true},postpartum:{state:'zwanger',weeks:null,diastase:null,pelvic:null}}}),null);
 assert.equal(G.health({}),null,'no intake yet: not asked yet (no change)');
 const ok={...doc,gezondheid:{consent:true,version:G.VERSION,at:T}};
 assert.equal(G.given(ok),true);assert.deepEqual(G.health(ok),H);
 assert.equal(G.given({...doc,gezondheid:{consent:true,version:'2020-01-01',at:T}}),false,'an older text version asks again');
 assert.equal(G.given({...doc,gezondheid:{consent:false,version:G.VERSION,at:T}}),false);
});

test('module: who gets the question on opening (existing members, imported PT clients), never twice for this version',()=>{
 assert.equal(G.ask({},false),false,'a new member: the intake asks it');
 assert.equal(G.ask({intake:INTAKE},false),true);
 assert.equal(G.ask({ai:{consent:{version:'2026-12-20',at:T,photos:false}}},false),true);
 assert.equal(G.ask({},true),true,'PT client (also the imported ones with an automatic consent)');
 assert.equal(G.ask({intake:INTAKE,gezondheid:{consent:false,version:G.VERSION,at:T}},true),false,'said no: not asked again');
 assert.equal(G.ask({intake:INTAKE,gezondheid:{consent:true,version:G.VERSION,at:T}},true),false);
});

test('rules: unknown health gives the careful standard (no heavy straining, at most 7 of 10, no jumps)',()=>{
 assert.equal(R.healthOf({health:G.UNKNOWN}).strain,true);
 assert.equal(R.healthOf({health:G.UNKNOWN}).calm,true);
 assert.equal(R.healthOf({health:G.UNKNOWN}).mother,false);
 assert.equal(R.maxRpe({health:G.UNKNOWN}),7);
 assert.equal(Wens.lowImpact({health:G.UNKNOWN}),true);
 assert.equal(R.maxRpe({health:null}),null,'not asked yet: as before');
});

test('store: the consent is kept with text version and time; withdrawing wipes the stored health answers',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'intake_put',record:{...INTAKE,health:{...H,pregnant:true},postpartum:{state:'zwanger',weeks:null,diastase:null,pelvic:null},at:T}}]);
 await s.apply(A,1,[{op:'health_consent',consent:true,version:G.VERSION,at:T}]);
 assert.deepEqual((await s.load(A)).gezondheid,{consent:true,version:G.VERSION,at:T});
 await s.apply(A,2,[{op:'health_consent',consent:false,version:G.VERSION,at:T+1}]);
 const d=await s.load(A);
 assert.deepEqual(d.gezondheid,{consent:false,version:G.VERSION,at:T+1});
 assert.equal(d.intake.health,undefined);assert.equal(d.intake.postpartum,undefined);assert.equal(d.intake.goal,'fitter','the rest of the intake stays');
 await assert.rejects(s.apply(A,3,[{op:'health_consent',consent:'ja',version:G.VERSION,at:T}]),/mutation_invalid/);
 await assert.rejects(s.apply(A,3,[{op:'health_consent',consent:true,version:'nu',at:T}]),/mutation_invalid/);
});

test('store: age in the profile is 18+ (one age rule in the whole app)',async()=>{
 const s=S.memory(),p=age=>({op:'profile_put',record:{sex:'v',age,height:170,excluded:[]}});
 await assert.rejects(s.apply(A,0,[p(16)]),/mutation_invalid/);
 await s.apply(A,0,[p(18)]);
});

test('service: without the consent the health answers are not kept (skipping is allowed); with it they are',async()=>{
 const {call}=make();
 let r=await call('member_intake_save',{...INTAKE,health:H});
 assert.equal(r.ok,true);assert.equal(r.intake.health,undefined,'nothing kept without consent');
 assert.equal(r.healthConsent,false);assert.equal(r.maxRpe,7,'careful standard');assert.equal(r.lowImpact,true);
 r=await call('member_health_consent',{consent:true});
 assert.equal(r.ok,true);assert.equal(r.healthConsent,true);assert.equal(r.askHealth,false);
 r=await call('member_intake_save',{...INTAKE,health:H});
 assert.deepEqual(r.intake.health,H);assert.equal(r.maxRpe,7);
 r=await call('member_intake_save',{...INTAKE,health:{bp:false,heart:false,diabetes:false,meds:false,pregnant:false}});
 assert.equal(r.maxRpe,null,'consent and all no: no limit');
});

test('service: withdrawing (Profiel) wipes the answers at once; the careful standard comes back',async()=>{
 const {call,store}=make();
 await call('member_health_consent',{consent:true});
 await call('member_intake_save',{...INTAKE,health:{...H,heart:true}});
 assert.equal((await call('member_read')).maxRpe,6);
 const r=await call('member_health_consent',{consent:false});
 assert.equal(r.ok,true);assert.equal(r.healthConsent,false);assert.equal(r.intake.health,undefined);assert.equal(r.maxRpe,7);
 const d=await store.load(A);assert.equal(d.gezondheid.consent,false);assert.equal(d.gezondheid.version,G.VERSION);assert.equal(d.gezondheid.at,T);
 assert.deepEqual(await call('member_health_consent',{consent:'ja'}),{ok:false,code:'request_invalid'});
 assert.deepEqual(await call('member_health_consent',{consent:true,extra:1}),{ok:false,code:'request_invalid'});
});

test('service: an existing member (or imported PT client) with health answers but no own consent is asked on opening',async()=>{
 const {call,store}=make({client:true});
 await store.apply(A,0,[{op:'intake_put',record:{...INTAKE,health:H,at:T}}]);
 let r=await call('member_read');
 assert.equal(r.askHealth,true);assert.equal(r.healthConsent,false);assert.equal(r.maxRpe,7,'until then: careful, not their answers');
 r=await call('member_health_consent',{consent:true});
 assert.equal(r.askHealth,false);assert.deepEqual(r.intake.health,H,'confirmed: the answers count again');
});
