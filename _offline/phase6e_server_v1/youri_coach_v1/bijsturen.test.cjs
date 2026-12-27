'use strict';
// Automatisch bijsturen (spec 2026-12-22-youri-ai-online-coach-design.md punt 2): Youri AI stelt zelf
// aanpassingen voor (progressie, lichtere week, kcal), altijd als voorstel dat het lid bevestigt.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),R=require('./rules.cjs'),B=require('./bijsturen.cjs'),Svc=require('./service.cjs');
const catalog=require('../oefeningen_v1/catalog.json'),slugs=new Set(catalog.map(c=>c.slug));
const A='16000000-0000-4000-8000-0000000000b1',DAY=864e5;
const NOW=Date.UTC(2026,11,22,10); // dinsdag 22 december 2026
const day=ms=>new Date(ms).toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'});
const ex=(slug,sets,min,max,load)=>({slug,sets,reps:{min,max},rest:90,load});
const TRAIN={id:'ai-1',name:'Kracht',days:[{day:'mon',exercises:[ex('barbell-squat',3,8,12,60),ex('dumbbell-bicep-curl',3,10,12,10)]},
 {day:'thu',exercises:[ex('pushups',3,8,12,null)]}]};
const FOOD={id:'ai-2',name:'Eten',kcal:2000,meals:[{name:'Ontbijt',moment:'08:00',items:[{name:'Havermout',grams:100,kcal:800,protein:13,carbs:60,fat:7}]},
 {name:'Avond',moment:'18:00',items:[{name:'Kip met rijst',grams:400,kcal:1200,protein:60,carbs:120,fat:30}]}]};
function doc(muts){let d=S.empty();for(const m of muts)d=S.apply(d,A,[m]);return d;}
const sets=(dayMs,pid,dayKey,i,reps,load)=>reps.map((r,s)=>({op:'set_put',day:day(dayMs),key:`own:${pid}:${dayKey}:${i}:${s+1}`,load,reps:r,rpe:null}));
const base=(extra=[],{since=NOW-14*DAY,plan=TRAIN}={})=>doc([{op:'ai_consent',consent:{version:'2026-12-20',at:NOW-30*DAY,photos:false}},
 {op:'plan_put',kind:'training',plan,source:'ai',at:since},...extra]);
const of=(list,soort)=>list.filter(v=>v.soort===soort);
// Review 2026-12-22: a lighter week only after real training. Logged workouts on the schema days from `from` to `to` (ms).
const trained=(from,to,pid='ai-1')=>{const out=[];for(let t=from;t<to;t+=DAY){const wd=['sun','mon','tue','wed','thu','fri','sat'][new Date(t).getUTCDay()];
 if(wd==='mon'||wd==='thu')out.push({op:'workout_done',day:day(t),workout:'own:'+pid+':'+wd});}return out;};
const level=lv=>({op:'intake_put',record:{goal:'sterker',level:lv,days:2,place:'sportschool',minutes:60,food:'alles',meals:4,wish:'',at:NOW-60*DAY}});

test('progressie: bovenkant bij alle sets, 2 trainingen op rij -> gewicht/herhalingen omhoog',()=>{
 const d=base([...sets(NOW-8*DAY,'ai-1','mon',0,[12,12,12],60),...sets(NOW-1*DAY,'ai-1','mon',0,[12,12,13],60),
  ...sets(NOW-1*DAY,'ai-1','mon',1,[12,12,12],10),// krul maar 1 keer: blijft gelijk
  ...sets(NOW-12*DAY,'ai-1','thu',0,[12,12,12],null),...sets(NOW-5*DAY,'ai-1','thu',0,[12,13,12],null)]);
 const v=of(B.voorstellen(d,NOW,{catalog}),'progressie');
 assert.equal(v.length,1);const p=v[0];
 assert.equal(p.kind,'adjust_training');assert.equal(p.data.bijsturen,'progressie');assert.equal(p.data.basis,'ai-1');
 const e=p.data.plan.days[0].exercises,pu=p.data.plan.days[1].exercises[0];
 assert.equal(e[0].load,62.5);assert.equal(e[1].load,10);
 assert.equal(pu.load,null);assert.deepEqual(pu.reps,{min:10,max:14});
 assert.notEqual(p.data.plan.id,'ai-1');assert.match(p.data.plan.id,/^bs-/);
 assert.ok(R.checkTraining(p.data.plan,slugs,{own:true}).ok);
 assert.ok(S.planOf('training',p.data.plan));
 for(const l of ['nl','en','de'])assert.ok(p.data.texts[l].length>20&&p.data.texts[l].length<=600,l);
 assert.equal(p.data.explanation,p.data.texts.nl);
 assert.match(p.data.texts.nl,/62,5 kg/);assert.match(p.data.texts.en,/62\.5 kg/);
});
test('progressie: niet bij alle sets de bovenkant, of maar 1 training -> geen voorstel',()=>{
 const d=base([...sets(NOW-8*DAY,'ai-1','mon',0,[12,12,11],60),...sets(NOW-1*DAY,'ai-1','mon',0,[12,12,12],60)]);
 assert.equal(of(B.voorstellen(d,NOW,{catalog}),'progressie').length,0);
 const minder=base([...sets(NOW-8*DAY,'ai-1','mon',0,[12,12],60),...sets(NOW-1*DAY,'ai-1','mon',0,[12,12],60)]);
 assert.equal(of(B.voorstellen(minder,NOW,{catalog}),'progressie').length,0,'te weinig sets gelogd');
 assert.equal(of(B.voorstellen(base(),NOW,{catalog}),'progressie').length,0);
});
test('progressie: sets uit een vorig schema (ander plan-id) tellen mee via de oefening',()=>{
 const old={...TRAIN,id:'ai-0'};
 const d=doc([{op:'ai_consent',consent:{version:'2026-12-20',at:NOW-30*DAY,photos:false}},{op:'plan_put',kind:'training',plan:old,source:'ai',at:NOW-40*DAY},
  ...sets(NOW-8*DAY,'ai-0','mon',0,[12,12,12],60),{op:'plan_put',kind:'training',plan:TRAIN,source:'ai',at:NOW-5*DAY},...sets(NOW-1*DAY,'ai-1','mon',0,[12,12,12],60)]);
 const p=of(B.voorstellen(d,NOW,{catalog}),'progressie')[0];
 assert.equal(p.data.plan.days[0].exercises[0].load,62.5);
});
test('progressie: een oefening op tijd (sec) krijgt geen "herhalingen" erbij',()=>{
 const met=sec=>({...TRAIN,days:[TRAIN.days[0],{day:'thu',exercises:[{...ex('pushups',3,20,20,null),...(sec?{sec:true}:{})}]}]});
 const logs=[...sets(NOW-12*DAY,'ai-1','thu',0,[20,20,20],null),...sets(NOW-5*DAY,'ai-1','thu',0,[20,20,20],null)];
 assert.equal(of(B.voorstellen(base(logs,{plan:met(false)}),NOW,{catalog}),'progressie').length,1);
 assert.equal(of(B.voorstellen(base(logs,{plan:met(true)}),NOW,{catalog}),'progressie').length,0);
});
test('blessure (ai.injury): geen gewicht omhoog voor die zone',()=>{
 const logs=[...sets(NOW-8*DAY,'ai-1','mon',0,[12,12,12],60),...sets(NOW-1*DAY,'ai-1','mon',0,[12,12,12],60),
  ...sets(NOW-8*DAY,'ai-1','mon',1,[12,12,12],10),...sets(NOW-1*DAY,'ai-1','mon',1,[12,12,12],10)];
 const knie=base([...logs,{op:'ai_injury',injury:{area:'knie',seen:false,advice:null}}]);
 const p=of(B.voorstellen(knie,NOW,{catalog}),'progressie')[0];
 assert.equal(p.data.plan.days[0].exercises[0].load,60,'squat blijft');assert.equal(p.data.plan.days[0].exercises[1].load,11,'curl mag');
 assert.match(p.data.texts.nl,/knie/);
 // Onbekende zone: voor de zekerheid helemaal geen gewicht omhoog.
 const raar=base([...logs,{op:'ai_injury',injury:{area:'iets vaags',seen:false,advice:null}}]);
 assert.equal(of(B.voorstellen(raar,NOW,{catalog}),'progressie').length,0);
});
test('lichtere week: gevorderd 5 weken na start (en echt getraind) -> sets -1/3, voorrang boven progressie',()=>{
 assert.equal(of(B.voorstellen(base([level('gevorderd'),...trained(NOW-34*DAY,NOW)],{since:NOW-34*DAY}),NOW,{catalog}),'licht').length,0);
 const d=base([level('gevorderd'),...trained(NOW-35*DAY,NOW-9*DAY),...sets(NOW-8*DAY,'ai-1','mon',0,[12,12,12],60),...sets(NOW-1*DAY,'ai-1','mon',0,[12,12,12],60)],{since:NOW-35*DAY});
 const v=B.voorstellen(d,NOW,{catalog});
 assert.deepEqual(v.map(x=>x.soort),['licht'],'maar 1 trainingsvoorstel tegelijk');
 const p=v[0];assert.equal(p.kind,'adjust_training');assert.match(p.data.plan.id,/^bs-licht-/);
 assert.deepEqual(p.data.plan.days.flatMap(x=>x.exercises.map(e=>e.sets)),[2,2,2]);
 assert.deepEqual(p.data.plan.days.flatMap(x=>x.exercises.map(e=>e.load)),[60,10,null]);
 assert.ok(R.checkTraining(p.data.plan,slugs,{own:true}).ok);
 for(const l of ['nl','en','de'])assert.ok(p.data.texts[l].length>20,l);
});
test('lichtere week: 2 weken op rij energie <=2 in de check-in -> eerder; zonder check-in niets',()=>{
 const ci=(week,energy)=>({week,energy,sleep:3,stress:3,hunger:3,training:3,adherence:3,note:''});
 const d=base(trained(NOW-10*DAY,NOW),{since:NOW-10*DAY});
 assert.equal(of(B.voorstellen({...base([],{since:NOW-10*DAY}),checkins:[ci('2026-W51',2),ci('2026-W52',1)]},NOW,{catalog}),'licht').length,0,'niet getraind: geen lichtere week');
 assert.equal(of(B.voorstellen({...d,checkins:[ci('2026-W51',2),ci('2026-W52',1)]},NOW,{catalog}),'licht').length,1);
 assert.equal(of(B.voorstellen({...d,checkins:[ci('2026-W50',1),ci('2026-W52',1)]},NOW,{catalog}),'licht').length,0,'niet op rij');
 assert.equal(of(B.voorstellen({...d,checkins:[ci('2026-W51',2),ci('2026-W52',3)]},NOW,{catalog}),'licht').length,0);
 assert.equal(of(B.voorstellen({...d,checkins:[ci('2026-W45',1),ci('2026-W46',1)]},NOW,{catalog}),'licht').length,0,'te oud');
 assert.equal(of(B.voorstellen({...d,checkins:'raar'},NOW,{catalog}),'licht').length,0);
 assert.equal(of(B.voorstellen(d,NOW,{catalog}),'licht').length,0);
});
test('na de lichtere week (7 dagen): terug naar het gewone schema; volgende lichte week (gevorderd) pas 5 weken later',()=>{
 const licht={...TRAIN,id:'bs-licht-1',days:TRAIN.days.map(x=>({...x,exercises:x.exercises.map(e=>({...e,sets:2}))}))};
 const d=t=>doc([{op:'ai_consent',consent:{version:'2026-12-20',at:NOW-90*DAY,photos:false}},{op:'plan_put',kind:'training',plan:TRAIN,source:'ai',at:NOW-80*DAY},
  {op:'ai_bijsturen',soort:'licht',at:t-DAY},{op:'plan_put',kind:'training',plan:licht,source:'ai',at:t}]);
 assert.equal(B.voorstellen(d(NOW-6*DAY),NOW,{catalog}).length,0);
 const v=B.voorstellen(d(NOW-7*DAY),NOW,{catalog});
 assert.deepEqual(v.map(x=>x.soort),['terug']);
 assert.deepEqual(v[0].data.plan.days.flatMap(x=>x.exercises.map(e=>e.sets)),[3,3,3]);assert.match(v[0].data.plan.id,/^bs-terug-/);
 // Teruggezet: het blok telt vanaf de lichte week, niet vanaf het oude schema.
 const terug={...TRAIN,id:'bs-terug-1'},t=NOW-20*DAY;
 const na=doc([{op:'ai_consent',consent:{version:'2026-12-20',at:NOW-90*DAY,photos:false}},level('gevorderd'),{op:'plan_put',kind:'training',plan:TRAIN,source:'ai',at:NOW-80*DAY},
  {op:'ai_bijsturen',soort:'licht',at:t},{op:'plan_put',kind:'training',plan:licht,source:'ai',at:t},{op:'plan_put',kind:'training',plan:terug,source:'ai',at:t+7*DAY},...trained(t+7*DAY,t+35*DAY,'bs-terug-1')]);
 assert.equal(of(B.voorstellen(na,NOW,{catalog}),'licht').length,0);
 assert.equal(of(B.voorstellen(na,t+35*DAY,{catalog}),'licht').length,1);
});
const weigh=(w1,w2,{target=70,kcal=2000,since=NOW-20*DAY,sex='m'}={})=>doc([{op:'ai_consent',consent:{version:'2026-12-20',at:NOW-30*DAY,photos:false}},
 {op:'profile_put',record:{sex,age:35,height:180,excluded:[],target}},{op:'plan_put',kind:'nutrition',plan:{...FOOD,kcal,meals:FOOD.meals.map(m=>({...m,items:m.items.map(i=>({...i,kcal:Math.round(i.kcal*kcal/2000)}))}))},source:'ai',at:since},
 {op:'body_put',record:{day:day(NOW-12*DAY),weight:w1,waist:null,chest:null,hips:null}},{op:'body_put',record:{day:day(NOW-9*DAY),weight:w1,waist:null,chest:null,hips:null}},
 {op:'body_put',record:{day:day(NOW-5*DAY),weight:w2,waist:null,chest:null,hips:null}},{op:'body_put',record:{day:day(NOW-1*DAY),weight:w2,waist:null,chest:null,hips:null}}]);
test('kcal: gewicht staat 2 weken stil richting streefgewicht -> -100 (afvallen) / +100 (aankomen)',()=>{
 const v=of(B.voorstellen(weigh(80,80),NOW,{catalog}),'kcal');
 assert.equal(v.length,1);const p=v[0];assert.equal(p.kind,'adjust_nutrition');assert.equal(p.data.plan.kcal,1900);assert.equal(p.data.basis,'ai-2');
 const total=p.data.plan.meals.reduce((s,m)=>s+m.items.reduce((t,i)=>t+i.kcal,0),0);assert.ok(Math.abs(total-1900)<=100,String(total));
 assert.ok(S.planOf('nutrition',p.data.plan));
 assert.ok(R.checkNutrition(p.data.plan,{sex:'m',age:35,height:180,weight:80,excluded:[]}).ok);
 for(const l of ['nl','en','de'])assert.ok(p.data.texts[l].length>20,l);
 assert.equal(of(B.voorstellen(weigh(70,70,{target:80,kcal:2400}),NOW,{catalog}),'kcal')[0].data.plan.kcal,2500);
});
test('kcal: de verkeerde kant op -> -150; goed op weg, bij doel of te kort bezig -> niets',()=>{
 assert.equal(of(B.voorstellen(weigh(80,80.6),NOW,{catalog}),'kcal')[0].data.plan.kcal,1850);
 assert.equal(of(B.voorstellen(weigh(80,79.5),NOW,{catalog}),'kcal').length,0);
 assert.equal(of(B.voorstellen(weigh(70.3,70.3),NOW,{catalog}),'kcal').length,0);
 assert.equal(of(B.voorstellen(weigh(80,80,{since:NOW-10*DAY}),NOW,{catalog}),'kcal').length,0);
 assert.equal(of(B.voorstellen(weigh(80,80,{target:null}),NOW,{catalog}),'kcal').length,0);
});
test('kcal: nooit onder de ondergrens (R.floorKcal)',()=>{
 const p={sex:'v',age:35,height:180,weight:80},floor=R.floorKcal(p);
 const at=of(B.voorstellen(weigh(80,80,{sex:'v',kcal:floor+60}),NOW,{catalog}),'kcal');
 assert.equal(at.length,1);assert.equal(at[0].data.plan.kcal,floor);
 assert.equal(of(B.voorstellen(weigh(80,80,{sex:'v',kcal:floor+20}),NOW,{catalog}),'kcal').length,0);
});
test('max 1 per week per soort, en niet als er al een voorstel open staat',()=>{
 const logs=[...sets(NOW-8*DAY,'ai-1','mon',0,[12,12,12],60),...sets(NOW-1*DAY,'ai-1','mon',0,[12,12,12],60)];
 assert.equal(of(B.voorstellen(base([...logs,{op:'ai_bijsturen',soort:'progressie',at:NOW-6*DAY}]),NOW,{catalog}),'progressie').length,0);
 assert.equal(of(B.voorstellen(base([...logs,{op:'ai_bijsturen',soort:'progressie',at:NOW-7*DAY}]),NOW,{catalog}),'progressie').length,1);
 const open=base([...logs,{op:'ai_proposal',record:{id:'p1',kind:'adjust_training',data:{plan:TRAIN,explanation:''},at:NOW-DAY,status:'open'}}]);
 assert.equal(of(B.voorstellen(open,NOW,{catalog}),'progressie').length,0);
 // Een open trainingsvoorstel houdt een kcal-voorstel niet tegen (andere soort).
 const both={...weigh(80,80),plans:{...weigh(80,80).plans,training:open.plans.training},ai:open.ai,log:open.log};
 assert.deepEqual(B.voorstellen(both,NOW,{catalog}).map(x=>x.soort),['kcal']);
 assert.equal(of(B.voorstellen({...weigh(80,80),ai:{...weigh(80,80).ai,bijsturen:{kcal:NOW-2*DAY}}},NOW,{catalog}),'kcal').length,0);
});
test('zonder schema of zonder toestemming: niets',()=>{
 assert.deepEqual(B.voorstellen(S.empty(),NOW,{catalog}),[]);
 assert.deepEqual(B.voorstellen({revision:0},NOW,{catalog}),[]);
 const d=base([],{since:NOW-40*DAY});d.ai.consent=null;
 assert.deepEqual(B.voorstellen(d,NOW,{catalog}),[]);
});
test('store: ai_bijsturen is een geldige mutatie, andere soorten niet',()=>{
 const d=doc([{op:'ai_bijsturen',soort:'kcal',at:NOW}]);assert.equal(d.ai.bijsturen.kcal,NOW);
 assert.throws(()=>S.apply(S.empty(),A,[{op:'ai_bijsturen',soort:'iets',at:NOW}]),/mutation_invalid/);
 assert.throws(()=>S.apply(S.empty(),A,[{op:'ai_bijsturen',soort:'kcal',at:'nu'}]),/mutation_invalid/);
});

// The hourly tick with a memory store, and the member's yes through the normal proposal route.
function world({allowed=async()=>true}={}){
 const store=S.memory(),clock={t:NOW},spent=[];
 const tick=B.create({store,now:()=>clock.t,catalog,allowed});
 const svc=Svc.create({store,coach:null,mode:'off',slugs,ownerActor:'16000000-0000-4000-8000-0000000000ff',now:()=>clock.t,
  check:async()=>({ok:true}),spend:async(a,op)=>{spent.push(op);return {ok:true};},personFor:async()=>({})});
 return {store,clock,tick,svc,spent};
}
async function seed(store,muts){const d=await store.load(A);await store.apply(A,d.revision,muts);}
test('tick: maakt het voorstel 1 keer, het lid zegt ja, het telt niet als nieuw schema en kost niets',async()=>{
 const w=world();
 await seed(w.store,[{op:'ai_consent',consent:{version:'2026-12-20',at:NOW-30*DAY,photos:false}},{op:'plan_put',kind:'training',plan:TRAIN,source:'ai',at:NOW-14*DAY},
  ...sets(NOW-8*DAY,'ai-1','mon',0,[12,12,12],60),...sets(NOW-1*DAY,'ai-1','mon',0,[12,12,12],60)]);
 assert.equal((await w.tick.tick()).made,1);assert.equal((await w.tick.tick()).made,0);
 const d=await w.store.load(A),p=d.ai.proposals.find(x=>x.status==='open');
 assert.equal(p.kind,'adjust_training');assert.equal(d.ai.bijsturen.progressie,NOW);
 const r=await w.svc.handle(A,{operation:'coach_answer',input:{id:p.id,yes:true,language:'nl'}});
 assert.equal(r.ok,true);assert.equal(r.plans.training.days[0].exercises[0].load,62.5);
 assert.deepEqual(r.left,{training:3,nutrition:3});assert.deepEqual(w.spent,[]);
 // Een week later: niets nieuws (de nieuwe sets zijn er nog niet).
 w.clock.t=NOW+7*DAY;assert.equal((await w.tick.tick()).made,0);
});
test('tick: zonder toestemming of zonder Youri AI niets; verouderd voorstel (ander schema) verloopt',async()=>{
 const w=world({allowed:async()=>false});
 await seed(w.store,[{op:'ai_consent',consent:{version:'2026-12-20',at:NOW-60*DAY,photos:false}},{op:'plan_put',kind:'training',plan:TRAIN,source:'ai',at:NOW-40*DAY}]);
 assert.equal((await w.tick.tick()).made,0);
 const w2=world();
 await seed(w2.store,[{op:'plan_put',kind:'training',plan:TRAIN,source:'ai',at:NOW-40*DAY}]);
 assert.equal((await w2.tick.tick()).made,0,'geen toestemming');
 const w3=world();
 await seed(w3.store,[{op:'ai_consent',consent:{version:'2026-12-20',at:NOW-60*DAY,photos:false}},{op:'plan_put',kind:'training',plan:TRAIN,source:'ai',at:NOW-50*DAY},...trained(NOW-50*DAY,NOW)]);
 assert.equal((await w3.tick.tick()).made,1);
 await seed(w3.store,[{op:'plan_put',kind:'training',plan:{...TRAIN,id:'own-9'},source:'zelf',at:NOW}]);
 await w3.tick.tick();
 const d=await w3.store.load(A);
 assert.equal(d.ai.proposals.filter(x=>x.status==='open').length,0);assert.equal(d.ai.proposals[0].status,'expired');
});
test('PT-klant (Youri is de coach): pure functie zegt aan:youri, de tick stuurt het lid niets',async()=>{
 const d=base(trained(NOW-50*DAY,NOW),{since:NOW-50*DAY});
 assert.deepEqual(B.voorstellen(d,NOW,{catalog}).map(x=>x.aan),['lid']);
 assert.deepEqual(B.voorstellen(d,NOW,{catalog,pt:true}).map(x=>[x.soort,x.aan]),[['licht','youri']]);
 const store=S.memory(),tick=B.create({store,now:()=>NOW,catalog,isClient:async()=>true});
 await seed(store,[{op:'ai_consent',consent:{version:'2026-12-20',at:NOW-60*DAY,photos:false}},{op:'plan_put',kind:'training',plan:TRAIN,source:'ai',at:NOW-40*DAY}]);
 assert.equal((await tick.tick()).made,0);
 const after=await store.load(A);assert.equal(after.ai.proposals.length,0);assert.equal(after.ai.bijsturen,undefined);
});

test('review 2026-12-22: lichtere week volgens ervaring (kennis.txt) en alleen na echt trainen',()=>{
 const v=(lv,weeks,logs=true)=>of(B.voorstellen(base([...(lv?[level(lv)]:[]),...(logs?trained(NOW-weeks*7*DAY,NOW):[])],{since:NOW-weeks*7*DAY}),NOW,{catalog}),'licht').length;
 assert.equal(v('beginner',10),0,'beginner: geen vaste lichtere week');
 assert.equal(v('beetje',6),0);assert.equal(v('beetje',7),1,'intermediate: na 7 weken');
 assert.equal(v('gevorderd',5),1,'experienced: na 5 weken');
 assert.equal(v(null,6),0);assert.equal(v(null,7),1,'onbekend niveau: zoals intermediate');
 assert.equal(v('gevorderd',8,false),0,'zonder logs: nooit');
 // te weinig getraind (1 van de ~16 trainingen)
 assert.equal(of(B.voorstellen(base([level('gevorderd'),{op:'workout_done',day:day(NOW-3*DAY),workout:'own:ai-1:mon'}],{since:NOW-56*DAY}),NOW,{catalog}),'licht').length,0);
 // niveau uit de Youri AI-vragenlijst als er geen intake is
 const prefs=base(trained(NOW-35*DAY,NOW),{since:NOW-35*DAY});prefs.ai.prefs={training:{goal:null,level:'Gevorderd',days:2,place:null,likes:null,dislikes:null},nutrition:null};
 assert.equal(of(B.voorstellen(prefs,NOW,{catalog}),'licht').length,1);
 const txt=of(B.voorstellen(base([level('beetje'),...trained(NOW-49*DAY,NOW)],{since:NOW-49*DAY}),NOW,{catalog}),'licht')[0].data.texts;
 assert.match(txt.nl,/7 weken/);assert.match(txt.en,/7 weeks/);assert.match(txt.de,/7 Wochen/);
});
test('review 2026-12-22: kcal omlaag of omhoog -> het eiwit blijft (eiwit per kg houden)',()=>{
 const protein=p=>p.meals.reduce((s,m)=>s+m.items.reduce((t,i)=>t+i.protein,0),0);
 for(const [d,kcal] of [[weigh(80,80),1900],[weigh(70,70,{target:80,kcal:2400}),2500]]){
  const p=of(B.voorstellen(d,NOW,{catalog}),'kcal')[0].data.plan;
  assert.equal(p.kcal,kcal);
  const before=protein(d.plans.nutrition);assert.ok(Math.abs(protein(p)-before)<=1,protein(p)+' vs '+before);
  const total=p.meals.reduce((s,m)=>s+m.items.reduce((t,i)=>t+i.kcal,0),0);assert.ok(Math.abs(total-kcal)<=30,String(total));
  assert.ok(S.planOf('nutrition',p));
 }
 assert.match(of(B.voorstellen(weigh(80,80),NOW,{catalog}),'kcal')[0].data.texts.nl,/eiwit/i);
});
test('review 2026-12-22: een bulk die te snel gaat (> 0,5% per week) wordt iets teruggeschroefd',()=>{
 const v=of(B.voorstellen(weigh(70,70.6,{target:80,kcal:2600}),NOW,{catalog}),'kcal');
 assert.equal(v.length,1);assert.equal(v[0].data.plan.kcal,2500);assert.match(v[0].data.texts.nl,/te snel|sneller/);
 for(const l of ['en','de'])assert.ok(v[0].data.texts[l].length>20);
 assert.equal(of(B.voorstellen(weigh(70,70.3,{target:80,kcal:2600}),NOW,{catalog}),'kcal').length,0,'0,3 kg/week bij 70 kg: goed tempo');
});
test('browsertest 2026-12-22: a complaint in the latest check-in -> no heavier step (progressie) that week',()=>{
 const logs=[...sets(NOW-8*DAY,'ai-1','mon',0,[12,12,12],60),...sets(NOW-1*DAY,'ai-1','mon',0,[12,12,12],60)];
 const d=base(logs);
 assert.equal(of(B.voorstellen(d,NOW,{catalog}),'progressie').length,1);
 const ci={week:B.isoWeek(day(NOW-2*DAY)),energy:4,sleep:4,stress:2,hunger:3,training:4,adherence:5,note:'Knie doet pijn bij squats'};
 assert.equal(of(B.voorstellen({...d,checkins:[ci]},NOW,{catalog}),'progressie').length,0);
});
