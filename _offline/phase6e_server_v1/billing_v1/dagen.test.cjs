'use strict';
// Gratis dagen zonder Stripe: cadeaucodes, loyaliteit en vrienden (Youri 2026-12-26).
const test=require('node:test'),assert=require('node:assert/strict');
const F=require('./front.cjs'),S=require('./store.cjs'),R=require('./rules.cjs'),D=require('./dagen.cjs');
const M='16000000-0000-4000-8000-000000000001',M2='16000000-0000-4000-8000-000000000002',O=F.OWNER_ACTOR,DAY=86400000;
const make=(o={})=>F.create({nameFor:a=>a===M?'member@example.invalid':null,knownActors:()=>[M,M2],...o});
const sub=(over={})=>({id:'apple:1',store:'apple',product:'fmz_ai_maand',plan:'ai',interval:'month',status:'active',period_end:0,auto_renew:true,first_at:0,environment:'production',...over});
const put=async(b,actor,record)=>{const s=await b.store.load(actor);await b.store.apply(actor,s.revision,[{op:'store_sub_put',record}]);};
const op=(b,actor,operation,input={})=>b.handle(actor,{operation,...input});
const code=(b,over={})=>op(b,O,'owner_gift_code_create',{code:'START14',tier:'ai',days:14,max:2,expiresAt:null,...over});
const sum=async(b,a)=>R.summary(await b.store.load(a),b.now());

test('Youri maakt een cadeaucode en een lid krijgt daarmee dagen Youri AI, één keer per lid',async()=>{
 const b=make();assert.equal((await code(b)).ok,true);
 const r=await op(b,M,'billing_gift_redeem',{code:' start14 '});assert.deepEqual([r.ok,r.days,r.tier,r.saved],[true,14,'ai',false]);
 assert.deepEqual([(await sum(b,M)).tier,(await sum(b,M)).source],['ai','referral']);
 const g=(await b.store.load(M)).grants[0];assert.equal(g.end-g.start,14*DAY);
 assert.equal((await op(b,M,'billing_gift_redeem',{code:'START14'})).code,'gift_used');
 assert.equal((await b.store.load(M)).grants.length,1);
 const ov=await op(b,O,'owner_overview');assert.deepEqual([ov.giftCodes[0].code,ov.giftCodes[0].used,ov.giftCodes[0].max],['START14',1,2]);
});
test('maximum, einddatum en pauze houden een code tegen; onbekend telt mee voor het slot',async()=>{
 const b=make();await code(b,{max:1});assert.equal((await op(b,M,'billing_gift_redeem',{code:'START14'})).ok,true);
 assert.equal((await op(b,M2,'billing_gift_redeem',{code:'START14'})).code,'gift_full');
 await code(b,{code:'PAUZE'});await op(b,O,'owner_gift_code_pause',{code:'PAUZE',active:false});
 assert.equal((await op(b,M2,'billing_gift_redeem',{code:'PAUZE'})).code,'gift_invalid');
 await code(b,{code:'KORT',expiresAt:b.now()+DAY});await b.stripe.sim.advance(2*DAY);
 assert.equal((await op(b,M2,'billing_gift_redeem',{code:'KORT'})).code,'gift_invalid');
 for(let i=0;i<5;i++)await op(b,M2,'billing_gift_redeem',{code:'FOUT'+i});
 await code(b,{code:'GOED'});assert.equal((await op(b,M2,'billing_gift_redeem',{code:'GOED'})).code,'pt_code_locked');
});
test('alleen Youri maakt codes, met grenzen; dezelfde code kan niet twee keer',async()=>{
 const b=make();assert.equal((await op(b,M,'owner_gift_code_create',{code:'X12',tier:'ai',days:7,max:1})).code,'owner_only');
 for(const bad of [{days:0},{days:91},{max:0},{max:1001},{tier:'free'},{code:'A'},{code:'met spatie'}])assert.equal((await code(b,bad)).code,'request_invalid',JSON.stringify(bad));
 assert.equal((await code(b)).ok,true);assert.equal((await code(b)).code,'request_invalid');
});
test('lopend winkelabonnement: dagen blijven staan en gaan pas in als het echt gestopt is',async()=>{
 const b=make();await code(b);const t=b.now();await put(b,M,sub({first_at:t-DAY,period_end:t+20*DAY}));
 const r=await op(b,M,'billing_gift_redeem',{code:'START14'});assert.deepEqual([r.ok,r.saved],[true,true]);
 assert.equal((await b.store.load(M)).grants.length,0);
 assert.deepEqual((await op(b,M,'billing_read')).savedDays,[{id:(await b.store.load(M)).day_bank[0].id,tier:'ai',days:14,source:'code'}]);
 // opgezegd, periode voorbij: bij het openen van de app gaan de dagen in
 await put(b,M,sub({first_at:t-DAY,period_end:t+20*DAY,auto_renew:false}));await b.stripe.sim.advance(21*DAY);
 const d=await op(b,M,'billing_read');assert.deepEqual([d.tier,d.source,d.savedDays.length],['ai','referral',0]);
 await b.svc.tick();assert.equal((await b.store.load(M)).grants.length,1);
});
test('verlengend abonnement net over de datum: nog een dag wachten op de melding van de winkel',()=>{
 const t=Date.UTC(2027,1,1),st={...S.empty(),store_subs:[sub({first_at:t-30*DAY,period_end:t})],day_bank:[D.entry({id:'c1',source:'code',tier:'ai',days:7,at:t-5*DAY})]};
 assert.equal(D.settle(st,t+3600000).length,0);assert.equal(D.settle(st,t+DAY+1).length,2);
 st.store_subs[0].status='expired';assert.equal(D.settle(st,t+3600000).length,2);
});
test('Pro-abonnee krijgt AI-dagen meteen (dat is meer dan hij heeft); Pro-dagen wachten',async()=>{
 const b=make(),t=b.now();await put(b,M,sub({plan:'pro',product:'fmz_pro_maand',first_at:t-DAY,period_end:t+20*DAY}));
 await code(b);await code(b,{code:'PRO7',tier:'pro',days:7});
 assert.equal((await op(b,M,'billing_gift_redeem',{code:'START14'})).saved,false);assert.equal((await op(b,M,'billing_gift_redeem',{code:'PRO7'})).saved,true);
 assert.equal((await sum(b,M)).tier,'ai');
});
test('tijdens een proef blijven de dagen bewaard en daarna gaan ze na elkaar in: geen dag gaat verloren',async()=>{
 const b=make();await op(b,M,'billing_trial_start');
 await b.reward(M,{id:'r-1',form:'grant',days:14,source:'referral'});await b.stripe.sim.advance(1000);await b.reward(M,{id:'r-2',form:'grant',days:7,source:'loyalty'});await b.reward(M,{id:'r-2',form:'grant',days:7,source:'loyalty'});
 let s=await b.store.load(M);assert.deepEqual([s.grants.length,D.saved(s).length],[0,2]);
 await b.stripe.sim.advance(31*DAY);await op(b,M,'billing_read');s=await b.store.load(M);
 assert.deepEqual([s.grants.map(g=>(g.end-g.start)/DAY),D.saved(s).map(x=>x.days)],[[14],[7]]);
 await b.stripe.sim.advance(15*DAY);const d=await op(b,M,'billing_read');assert.deepEqual([d.tier,d.savedDays.length],['ai',0]);
});
test('controle 26-12: abonnement nemen terwijl gratis dagen lopen: de rest gaat terug in de spaarpot en komt later weer',async()=>{
 const b=make();await code(b,{days:90});await op(b,M,'billing_gift_redeem',{code:'START14'});await b.stripe.sim.advance(DAY);
 const t=b.now();await put(b,M,sub({first_at:t,period_end:t+30*DAY}));
 let d=await op(b,M,'billing_read');assert.deepEqual([d.source,d.savedDays.map(x=>x.days)],['subscription',[89]]);
 d=await op(b,M,'billing_read');assert.deepEqual(d.savedDays.map(x=>x.days),[89],'nog eens openen verandert niets');
 await put(b,M,sub({first_at:t,period_end:t+30*DAY,auto_renew:false}));await b.stripe.sim.advance(31*DAY);
 d=await op(b,M,'billing_read');assert.deepEqual([d.tier,d.source,d.savedDays.length],['ai','referral',0]);
 const g=(await b.store.load(M)).grants;assert.deepEqual([g.length,(g[0].end-g[0].start)/DAY],[1,89]);
 assert.equal((await op(b,M,'billing_gift_redeem',{code:'START14'})).code,'gift_used');
});
test('controle 26-12: ingetrokken dagen komen niet terug via een abonnement',async()=>{
 const b=make();await b.reward(M,{id:'r-1',form:'grant',days:14});const g=(await b.store.load(M)).grants[0];
 assert.equal((await op(b,O,'owner_revoke',{actor:M,grantId:g.id})).ok,true);
 const t=b.now();await put(b,M,sub({first_at:t,period_end:t+30*DAY}));assert.equal((await op(b,M,'billing_read')).savedDays.length,0);
});
test('controle 26-12: loyaliteit telt alleen betaalde periodes van een winkelabonnement',async()=>{
 const b=make(),t=b.now();await put(b,M,sub({first_at:t-400*DAY,period_end:t+20*DAY,bought_at:t-10*DAY,paid:[[t-400*DAY,t-340*DAY],[t-10*DAY,t+20*DAY]]}));
 assert.deepEqual((await b.spansFor(M)).spans.map(x=>[Math.round((x.start-t)/DAY),Math.round((x.end-t)/DAY)]),[[-400,-340],[-10,0]]);
 await put(b,M2,sub({id:'apple:2',first_at:t-100*DAY,period_end:t+10*DAY,status:'revoked'}));
 const e=(await b.spansFor(M2)).spans;assert.equal(Math.round((e[0].end-t)/DAY),-20,'laatste (terugbetaalde) maand telt niet');
});
test('onbeperkt gratis toegang (Youri of PT): de dagen blijven bewaard',async()=>{
 const b=make();await op(b,O,'owner_grant',{actor:M,tier:'ai',end:null});await b.reward(M,{id:'r-1',form:'grant',days:14});
 const s=await b.store.load(M);assert.equal(s.grants.length,1);assert.equal(D.saved(s).length,1);
});
test('Youri trekt bewaarde dagen in',async()=>{
 const b=make();await op(b,O,'owner_grant',{actor:M,tier:'ai',end:null});await b.reward(M,{id:'r-1',form:'grant',days:14});
 const m=(await op(b,O,'owner_overview')).members.find(x=>x.actor===M);assert.deepEqual(m.savedDays.map(x=>x.id),['r-1']);
 assert.equal((await op(b,O,'owner_days_revoke',{actor:M,id:'r-1'})).ok,true);assert.equal(D.saved(await b.store.load(M)).length,0);
 assert.equal((await b.reward(M,{id:'r-1',form:'grant',days:14})).ok,true);assert.equal(D.saved(await b.store.load(M)).length,0,'dezelfde beloning komt niet terug');
});
test('code geclaimd maar toen viel de server uit: opnieuw invullen maakt het af',async()=>{
 const b=make();await code(b);const own=await b.store.load(S.OWNER_DOC);await b.store.apply(S.OWNER_DOC,own.revision,[{op:'gift_code_use',code:'START14',actor:M,at:b.now()}]);
 assert.equal((await op(b,M,'billing_gift_redeem',{code:'START14'})).ok,true);assert.equal((await b.store.load(M)).grants.length,1);
});
test('winkelbetaler telt als betaler: loyaliteit, niet meer nieuw, en opzeggen is zichtbaar; testaankopen tellen niet voor loyaliteit',async()=>{
 const b=make(),t=b.now();await put(b,M,sub({first_at:t-60*DAY,period_end:t+5*DAY,auto_renew:false}));
 assert.deepEqual(await b.payingFor(M),{plan:'ai',interval:'month',store:true});assert.equal(await b.isNewAccount(M),false);
 const sp=await b.spansFor(M);assert.equal(sp.firstPaid,t-60*DAY);assert.equal(sp.spans.length,1);assert.equal(sp.spans[0].start,t-60*DAY);
 assert.equal((await b.endingFor(M)).cancelAt,t+5*DAY);
 await put(b,M2,sub({id:'apple:2',environment:'sandbox',first_at:t-60*DAY,period_end:t+5*DAY}));
 assert.equal(await b.payingFor(M2),null);assert.equal((await b.spansFor(M2)).firstPaid,null);
});
test('winkelmodus: geen Stripe-kortingscodes meer maken',async()=>{
 const b=make({betalen:'winkels'});const r=await op(b,O,'owner_coupon_create',{code:'OUD25',percentOff:25,duration:'once',plans:['ai']});
 assert.equal(r.code,'store_only');assert.equal((await op(b,O,'owner_overview')).betalen,'winkels');
});
