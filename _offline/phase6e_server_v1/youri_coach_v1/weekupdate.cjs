'use strict';
// Weekupdate + wekelijkse check-in van Youri AI (Youri 2026-12-22, details by the expert panel):
// - Sunday 19:00 (Europe/Amsterdam): "Je check-in staat klaar" (bell, Vandaag card, push {lang,topic}). The member
//   answers energy, sleep, stress, hunger, training, adherence (1-5), weight/waist (body_put) and a note; Youri AI
//   answers in a fixed format (went well, point of attention, proposal as a question, one focus) in the chat.
// - Not filled in before Tuesday 12:00: the update from the numbers alone (until Wednesday 12:00, catch-up).
// - The first Sunday of the month: the month check-in (4-week review); an open 4-week evaluation is combined with it.
// - PT clients (billing source personal_coaching): Youri is their coach. They fill in the same check-in, the answers
//   are only stored for Youri ("Youri bekijkt je check-in"): no AI answer, no AI proposal, no AI update.
// - Numbers are counted HERE (no AI): trainings vs plan, new records, weight vs target, food days, protein, water, steps.
//   Youri AI adds a short personal text (weekupdate_text.cjs): 1 compliment, 1-2 steps, what can be better.
// - Only with Youri AI consent and Youri AI access (subscription or trial), and the member's setting 'weekupdate' on.
//   Nothing logged that week: one friendly "start again?" notice without AI (once); after 14 days without activity: nothing.
// - Free for the member (no credit spent); the tokens count for Youri's cost (onUsage), with a month cap for all
//   updates together (FMZ_WEEKUPDATE_MAX_EUR, default 25: above it numbers only). FMZ_WEEKUPDATE=off switches it off.
// - Delivered as: the update in the member document (ai.update, Vandaag card), a Youri AI chat message (the member can
//   answer; that costs normal chat credit), a bell notice (category 'weekupdate') and a push with only {lang,topic}.
const S=require('../member_v1/store.cjs');
const D=require('../member_v1/doelen.js'),G=require('../member_v1/gezondheid_toestemming.cjs'),V=require('./veilig.cjs'); // monthly step of the daily goals (Youri 2026-12-27)
const sleepOk=D.slaapMag; // the consent text names sleep
const TZ='Europe/Amsterdam',DAY=864e5,INACTIVE_DAYS=14,EVAL_MS=28*DAY,DEFAULT_MAX_EUR=25;
const OPS=Object.freeze(['weekupdate_read','weekupdate_now','checkin_now','checkin_send','weekupdate_push','weekupdate_push_off','weekupdate_push_off_all','push_test']);
const LANGS=['nl','en','de'];
const T={
 head:{week:['Je weekupdate','Your weekly update','Dein Wochen-Update'],month:['Je maandterugblik','Your monthly review','Dein Monatsrückblick']},
 title:{week:['Je weekupdate van Youri AI staat klaar','Your weekly update from Youri AI is ready','Dein Wochen-Update von Youri AI ist da'],
  month:['Je maandterugblik van Youri AI staat klaar','Your monthly review from Youri AI is ready','Dein Monatsrückblick von Youri AI ist da']},
 read:['Lees wat Youri AI ervan vindt en antwoord in de chat.','Read what Youri AI thinks and reply in the chat.','Lies, was Youri AI dazu sagt, und antworte im Chat.'],
 ask:['Vragen of hulp bij je volgende stap? Stel ze hier.','Questions or help with your next step? Ask here.','Fragen oder Hilfe beim nächsten Schritt? Frag hier.'],
 invite:{week:['Je check-in staat klaar','Your check-in is ready','Dein Check-in ist da'],month:['Je maandcheck-in staat klaar','Your monthly check-in is ready','Dein Monats-Check-in ist da']},
 inviteBody:['Hoe ging je week? Een paar tikken, dan kijkt Youri AI mee en krijg je je focus voor volgende week.','How did your week go? A few taps, then Youri AI takes a look and gives you your focus for next week.','Wie lief deine Woche? Ein paar Klicks, dann schaut Youri AI drauf und gibt dir deinen Fokus für nächste Woche.'],
 inviteBodyPt:['Hoe ging je week? Een paar tikken, dan kan Youri je check-in bekijken.','How did your week go? A few taps, then Youri can look at your check-in.','Wie lief deine Woche? Ein paar Klicks, dann kann Youri deinen Check-in ansehen.'],
 // PT client who has not shared their data with Youri (review 2026-12-22): do not promise that he looks at it.
 inviteBodyPtShare:['Hoe ging je week? Een paar tikken. Youri kan je antwoorden pas zien als je je gegevens met hem wilt delen.','How did your week go? A few taps. Youri can only see your answers once you choose to share your data with him.','Wie lief deine Woche? Ein paar Klicks. Youri sieht deine Antworten erst, wenn du deine Daten mit ihm teilen möchtest.'],
 mine:['Mijn check-in','My check-in','Mein Check-in'],
 q:{energy:['energie','energy','Energie'],sleep:['slaap','sleep','Schlaf'],stress:['stress','stress','Stress'],hunger:['honger','hunger','Hunger'],training:['trainen','training','Training'],adherence:['plan','plan','Plan']},
 waist:['taille','waist','Taille'],weightW:['gewicht','weight','Gewicht'],
 stepAsk:['Je kunt het hieronder of op Vandaag aanzetten.','You can switch it on below or on Today.','Du kannst es unten oder auf Heute einschalten.'],
 look:['Bekijk je cijfers in de app.','See your numbers in the app.','Sieh dir deine Zahlen in der App an.'],
 restart:{title:['Zullen we opnieuw beginnen?','Shall we start again?','Wollen wir neu starten?'],
  body:['Deze week staat er niets in je app. Geeft niks: één training, één maaltijd of je water loggen is genoeg om weer op gang te komen.',
   'Nothing was logged in your app this week. No problem: one training, one meal or your water is enough to get going again.',
   'Diese Woche steht nichts in deiner App. Kein Problem: Ein Training, eine Mahlzeit oder dein Wasser reicht, um wieder reinzukommen.']},
 last4:['Laatste 4 weken','Last 4 weeks','Letzte 4 Wochen'],thisWeek:['Deze week','This week','Diese Woche'],
 of:['{a} van {b} trainingen','{a} of {b} trainings','{a} von {b} Trainings'],only:['{a} trainingen','{a} trainings','{a} Trainings'],
 prs:['{n} nieuw PR','{n} new PR','{n} neuer Rekord'],prsN:['{n} nieuwe PR\'s','{n} new PRs','{n} neue Rekorde'],
 weight:['gewicht {d} kg','weight {d} kg','Gewicht {d} kg'],food:['voeding {a} van {b} dagen gelogd','food logged on {a} of {b} days','Essen an {a} von {b} Tagen'],
 protein:['eiwit gem. {p} / {g} g','protein avg {p} / {g} g','Eiweiß Ø {p} / {g} g']
};
const li=l=>Math.max(0,LANGS.indexOf(l));
const fill=(s,v)=>Object.entries(v).reduce((t,[a,b])=>t.split('{'+a+'}').join(String(b)),s);
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const refused=code=>({ok:false,code});
const round1=x=>Math.round(x*10)/10;
function parts(ms){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));
 return {day:p.year+'-'+p.month+'-'+p.day,hhmm:p.hour+':'+p.minute};
}
const addDays=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*DAY).toISOString().slice(0,10);
const weekday=d=>new Date(d+'T12:00:00Z').getUTCDay(); // 0 = Sunday
const mondayOf=d=>addDays(d,-((weekday(d)+6)%7));
const daysBetween=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/DAY);
const monthKey=ms=>parts(ms).day.slice(0,7);

// The slot for this moment: 'invite' from Sunday 19:00 until Tuesday 12:00, then 'fallback' (update without
// check-in) until Wednesday 12:00 (catch-up after a restart); else null. week = ISO week key 'YYYY-Www'.
function slotOf(t){
 const p=parts(t),wd=weekday(p.day);
 const back=wd===0&&p.hhmm>='19:00'?0:wd===1?1:wd===2?2:wd===3&&p.hhmm<'12:00'?3:null;
 if(back===null)return null;
 const end=addDays(p.day,-back),phase=back<2||back===2&&p.hhmm<'12:00'?'invite':'fallback';
 return {week:S.isoWeek(end),end,kind:Number(end.slice(8))<=7?'month':'week',phase};
}

// The numbers of one week (7 days up to end) or month (28 days up to end). Pure, no AI.
function statsFor(d,{kind,end}){
 const n=kind==='month'?28:7,from=addDays(end,-(n-1)),inR=k=>k>=from&&k<=end;
 const log=Object.entries(d.log||{}).filter(([k])=>inR(k));
 // A training = a finished workout, or a day with logged sets without the "klaar" tap (review 2026-12-22).
 // Something extra without the schema (los.js) on a day with a schema workout is not a second training.
 const count=e=>(e.done||[]).filter(w=>!/^los:/.test(w)).length||((e.done||[]).length?1:0)||(Object.keys(e.sets||{}).length?1:0);
 const workouts=log.reduce((a,[,e])=>a+count(e),0);
 const perWeek=d.plans?.training?.days?.length||d.intake?.days||null;
 const prs=(d.progress?.prs||[]).filter(p=>inR(p.day));
 const ws=(d.body||[]).filter(b=>b.weight!==null&&b.day<=end).sort((a,b)=>a.day<b.day?-1:1),last=ws.at(-1);
 const first=[...ws].reverse().find(b=>b.day<from)||ws.find(b=>inR(b.day)),target=d.profile?.target??null;
 const weight=last?{now:last.weight,delta:first&&first!==last?round1(last.weight-first.weight):null,target,toGo:target!==null?round1(last.weight-target):null}:null;
 // Protein: own nutrition schemas (keys own:<plan>:<meal>:<item>) and extra food (per 100 g).
 const plans=[d.plans?.nutrition,...(d.plans?.history||[]).filter(h=>h.kind==='nutrition')].filter(p=>p?.id&&p.meals);
 const item=key=>{const m=/^own:(.+):(\d+):(\d+)$/.exec(key);if(!m)return null;const it=plans.find(p=>p.id===m[1])?.meals?.[+m[2]]?.items?.[+m[3]];return it&&it.grams>0?it:null;};
 let foodDays=0,pDays=0,pSum=0;
 for(const [,e] of log){
  const eaten=Object.entries(e.meals||{}).filter(([,v])=>v.state==='eaten'),extra=e.extra||[];
  if(!eaten.length&&!extra.length)continue;foodDays++;
  let p=null;
  for(const [k,v] of eaten){const it=item(k);if(it)p=(p||0)+it.protein*v.grams/it.grams;}
  for(const x of extra)p=(p||0)+x.protein*x.grams/100;
  if(p!==null){pDays++;pSum+=p;}
 }
 const np=d.plans?.nutrition,proteinGoal=np?.meals?Math.round(np.meals.reduce((a,m)=>a+m.items.reduce((b,i)=>b+i.protein,0),0)):null;
 const tracker=(map,goal)=>{const v=Object.entries(map||{}).filter(([k])=>inR(k)).map(([,x])=>x);return v.length?{days:v.length,avg:Math.round(v.reduce((a,b)=>a+b,0)/v.length),goal}:null;};
 const water=tracker(d.water,d.goals?.water||2000),steps=tracker(d.steps,d.goals?.steps||8000);
 const any=map=>Object.keys(map||{}).some(inR);
 const logged=log.length>0||any(d.water)||any(d.steps)||any(d.sore)||(d.body||[]).some(b=>inR(b.day));
 const out={kind,from,to:end,logged,workouts,planned:perWeek?perWeek*n/7:null,
  prs:{count:prs.length,top:prs.slice(-3).reverse().map(p=>({exercise:p.exercise,load:p.load,reps:p.reps,prev:{load:p.prev?.load??null,reps:p.prev?.reps??null}}))},
  weight,food:{days:foodDays,protein:pDays?Math.round(pSum/pDays):null,proteinGoal},water,steps};
 const sleep=sleepOk(d)&&d.goals?.sleep?tracker(d.sleep,d.goals.sleep):null;if(sleep)out.sleep=sleep;
 if(kind==='month')out.weeks=[0,1,2,3].map(w=>{const a=addDays(from,7*w),b=addDays(a,6);return log.filter(([k])=>k>=a&&k<=b).reduce((s,[,e])=>s+count(e),0);});
 return out;
}
// Monthly: a small step for the daily goals (or a bit lower), worked out by the app; only a proposal. null = no step.
function stepFor(d,today,at,answers=null){
 const last=answers||(d.checkins||[]).at(-1)||null,weight=[...(d.body||[])].filter(b=>b.weight!==null).sort((a,b)=>a.day<b.day?-1:1).at(-1)?.weight??null;
 return D.stap({goals:d.goals,ritme:d.ritme||null,weight,age:d.profile?.age??null,health:G.health(d),pp:G.postpartum(d),steps:d.steps,water:d.water,sleep:d.sleep,
  checkin:last,injury:!!d.ai?.injury||V.painIn(last?.note||''),today,now:at});
}
const stepForAi=(s,d)=>{const o=g=>({water_ml:g.water,steps:g.steps,...(sleepOk(d)&&g.sleep?{sleep_minutes:g.sleep,...(g.bed?{bedtime:g.bed}:{})}:{})}),from=o(s.van),to=o(s.doelen);
 return JSON.stringify(from)===JSON.stringify(to)?null:{direction:s.soort==='omlaag'?'down':'up',from,to};};
// The last day with anything logged, or null.
function lastActive(d){
 const days=[...Object.keys(d.log||{}),...Object.keys(d.water||{}),...Object.keys(d.steps||{}),...Object.keys(d.sore||{}),...(d.body||[]).map(b=>b.day)].sort();
 return days.at(-1)||null;
}
// One short line with the numbers (also the whole update when there is no AI text).
function numbersLine(st,lang){
 const i=li(lang),out=[];
 out.push(fill(st.planned?T.of[i]:T.only[i],{a:st.workouts,b:st.planned}));
 if(st.prs.count)out.push(fill((st.prs.count===1?T.prs:T.prsN)[i],{n:st.prs.count}));
 if(st.weight?.delta!==null&&st.weight?.delta!==undefined)out.push(fill(T.weight[i],{d:(st.weight.delta>0?'+':'')+String(st.weight.delta).replace('.',i===1?'.':',')}));
 out.push(fill(T.food[i],{a:st.food.days,b:st.kind==='month'?28:7}));
 if(st.food.protein!==null&&st.food.proteinGoal)out.push(fill(T.protein[i],{p:st.food.protein,g:st.food.proteinGoal}));
 return (st.kind==='month'?T.last4:T.thisWeek)[i]+': '+out.join(' · ')+'.';
}
// The 4-week evaluation (youri_coach_v1/service.cjs checkDue) is open: the month review points to it.
const checkDue=(d,t)=>['training','nutrition'].some(k=>{const p=d.plans?.[k];return !!p&&p.source==='ai'&&Number.isFinite(p.since)&&t-Math.max(p.since,d.ai?.checked||0)>=EVAL_MS;});
// Youri's AI cost of one member document this month: the never-wiped youri_cost counter (weekupdate + PT-assistent),
// or the older ai.update.cost for documents from before that counter (the larger of the two).
function spentOf(doc,month){const a=doc?.youriCost?.month===month?doc.youriCost.micro:0,b=doc?.ai?.update?.cost?.month===month?doc.ai.update.cost.micro:0;return Math.max(a,b);}
function capMicro(env){const v=Number.parseFloat(env?.FMZ_WEEKUPDATE_MAX_EUR);return Math.round((Number.isFinite(v)&&v>=0?v:DEFAULT_MAX_EUR)*1e6);}

function create({store,writer=null,check,notice=async()=>{},push=null,pushOn=async()=>false,settingOn=async()=>true,onUsage=async()=>{},
 isPt=async()=>false,shares=async()=>true,onPtCheckin=async()=>{},ownerActor=null,practice=false,practiceFor=async()=>true,env=process.env,now=()=>Date.now()}){
 const running=new Set(),langs=new Map();
 const off=()=>String(env?.FMZ_WEEKUPDATE||'').toLowerCase()==='off';
 const idOf=(p,at)=>p+at.toString(36)+'-'+Math.random().toString(36).slice(2,7);
 const langOf=actor=>langs.get(actor)||'nl';
 async function spentThisMonth(){
  const month=monthKey(now());let sum=0;
  for(const {doc} of await store.list())sum+=spentOf(doc,month);
  return sum;
 }
 // Review 2026-12-22: an error while checking PT is never "not PT" (that would give a PT client Youri AI): the caller skips.
 const pt=actor=>isPt(actor).then(x=>x===true);
 // 'ai': Youri AI consent + Youri AI access (subscription/trial; an empty credit is fine: it is free) + setting on.
 // 'pt': a PT client (Youri is the coach): check-in only, stored for Youri. Else a refusal code.
 async function who(actor,d){
  if(!S.KEY.test(String(actor))||actor===ownerActor)return {no:'request_invalid'};
  if(await settingOn(actor).catch(()=>true)===false)return {no:'setting_off'};
  let isPtNow;try{isPtNow=await pt(actor);}catch{return {no:'pt_unknown'};}
  if(isPtNow)return {as:'pt',share:await shares(actor).then(x=>x===true,()=>false)}; // share: the client shares their data with Youri
  if(!d.ai?.consent)return {no:'consent_required'};
  const c=await check(actor,'coach_chat').catch(()=>({ok:false,code:'store_unavailable'}));
  if(!(c.ok||c.code==='ai_credit_empty'))return {no:c.code||'ai_no_access'};
  return {as:'ai'};
 }
 async function write(actor,build){
  for(let i=0;;i++){const d=await store.load(actor),muts=build(d);if(!muts.length)return false;
   try{await store.apply(actor,d.revision,muts);return true;}catch(e){if(e.message!=='store_conflict'||i>=2)throw e;}}
 }
 const serial=async(actor,fn)=>{if(running.has(actor))return refused('busy');running.add(actor);try{return await fn();}finally{running.delete(actor);}};
 const answered=(d,week)=>(d.checkins||[]).some(c=>c.week===week);
 // The open check-in: invited, not answered, and no update made for that week yet.
 // Review 2026-12-22: after the Tuesday update (from the numbers) a late check-in is still taken, until Saturday.
 const openCheckin=d=>{const v=d.ai?.invite;return v&&!answered(d,v.week)&&(d.ai?.updated!==v.week||parts(now()).day<=addDays(v.end,6))?v:null;};

 // Sunday 19:00: invite to the check-in (once per week). Not for members without activity for 14 days.
 async function invite(actor,{slot,force=false}){
  return serial(actor,async()=>{
   const d=await store.load(actor),w=await who(actor,d);if(w.no)return refused(w.no);
   if(!force&&(d.ai?.invite?.week===slot.week||d.ai?.updated===slot.week))return refused('already_done');
   if(answered(d,slot.week))return refused('checkin_done');
   const last=lastActive(d);if(!force&&(!last||daysBetween(last,slot.end)>INACTIVE_DAYS))return refused('inactive');
   const ok=await write(actor,()=>[{op:'checkin_invite',record:{week:slot.week,kind:slot.kind,end:slot.end}}]);
   if(!ok)return refused('already_done');
   const i=li(langOf(actor));
   await notice(actor,{key:'checkin-'+slot.week+(force?'-'+now():''),title:T.invite[slot.kind][i],body:(w.as==='pt'?(w.share?T.inviteBodyPt:T.inviteBodyPtShare):T.inviteBody)[i],category:'weekupdate'}).catch(()=>{});
   if(push&&await pushOn(actor).catch(()=>false))try{push.deliver(actor,{lang:langOf(actor),topic:'checkin'});}catch{}
   return {ok:true};
  });
 }
 // The update (Youri AI members only): with the check-in answers, or from the numbers alone (Tuesday 12:00).
 async function run(actor,{slot,force=false,budget=null,answers=null}){
  let d=await store.load(actor);
  if(!force&&d.ai?.updated===slot.week)return refused('already_done');
  const w=await who(actor,d);if(w.no)return refused(w.no);if(w.as!=='ai')return refused('pt_client');
  const lang=langOf(actor),i=li(lang),at=now(),month=monthKey(at),st=statsFor(d,slot);
  const prev=d.ai.update?.cost?.month===month?d.ai.update.cost.micro:0;
  if(!st.logged&&!answers){
   const last=lastActive(d);
   if(!last||daysBetween(last,slot.end)>INACTIVE_DAYS)return refused('inactive');
   if(d.ai.update?.kind==='restart'&&d.ai.update.stats?.last===last)return refused('restart_sent');
   const ok=await write(actor,doc=>!force&&doc.ai?.updated===slot.week||!doc.ai?.consent?[]:[{op:'ai_update',record:{week:slot.week,kind:'restart',at,stats:{last},text:null,cost:{month,micro:prev}}}]);
   if(ok)await notice(actor,{key:'weekupdate-restart-'+slot.week,title:T.restart.title[i],body:T.restart.body[i],category:'weekupdate'}).catch(()=>{});
   return ok?{ok:true,kind:'restart'}:refused('already_done');
  }
  const evaluation=slot.kind==='month'&&checkDue(d,at);
  const step=slot.kind==='month'?stepFor(d,parts(at).day,at,answers):null,aiStep=step?stepForAi(step,d):null;
  let text=null,micro=0;
  const spent=budget?budget.spent:await spentThisMonth();
  if(writer&&spent<capMicro(env)){
   const out=await writer.weekText({stats:aiStep?{...st,goal_step:aiStep}:st,kind:slot.kind,lang,evaluation,checkin:answers}).catch(()=>({ok:false}));
   const u=out?.usage;
   if(u&&(u.input||u.output)){micro=u.input*2+u.output*10;onUsage(actor,u).catch(()=>{});if(budget)budget.spent+=micro;}
   if(out?.ok&&typeof out.text==='string'&&out.text.trim())text=out.text.trim().slice(0,1200);
  }
  const line=numbersLine(st,lang),chat=T.head[slot.kind][i]+'\n'+line+'\n\n'+(text||T.ask[i])+(step?'\n\n'+step.texts[lang]+' '+T.stepAsk[i]:'');
  const record={week:slot.week,kind:slot.kind,at,stats:st,text,cost:{month,micro:prev+micro}};
  const ok=await write(actor,doc=>!force&&doc.ai?.updated===slot.week||!doc.ai?.consent?[]:[{op:'ai_update',record},
   {op:'ai_msg',record:{id:idOf('wu',at),from:'ai',text:chat.slice(0,4000),at}},
   ...(slot.kind==='month'?(doc.ai?.proposals||[]).filter(p=>p.kind==='goals'&&p.status==='open').map(p=>({op:'ai_proposal_status',id:p.id,from:'open',to:'expired'})):[]),
   ...(step&&JSON.stringify(doc.goals)===JSON.stringify(d.goals)?[{op:'ai_proposal',record:{id:idOf('dg',at),kind:'goals',data:{van:step.van,doelen:step.doelen,texts:step.texts,explanation:step.texts[lang]},at,status:'open'}}]:[]),
   ...(answers&&evaluation?[{op:'ai_checked',at}]:[]),...(micro?[{op:'youri_cost',month,micro}]:[])]); // month check-in = the 4-week evaluation (not asked twice)
  if(!ok)return refused('already_done');
  if(!answers){ // the member is in the app after a check-in: no bell or push needed then
   await notice(actor,{key:'weekupdate-'+slot.week+(force?'-'+at:''),title:T.title[slot.kind][i],body:(line+' '+(text?T.read:T.look)[i]).slice(0,400),category:'weekupdate'}).catch(()=>{});
   if(push&&await pushOn(actor).catch(()=>false))try{push.deliver(actor,{lang,topic:'weekupdate'});}catch{}
  }
  return {ok:true,kind:slot.kind,ai:text!==null};
 }
 const scale=v=>Number.isSafeInteger(v)&&v>=1&&v<=5;
 const optNum=(v,lo,hi)=>v===null||typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi;
 async function checkinSend(actor,input){
  const K=['energy','sleep','stress','hunger','training','adherence'];
  if(!exact(input,[...K,'weight','waist','note'])||!K.every(k=>scale(input[k]))||!optNum(input.weight,30,300)||!optNum(input.waist,40,200)
   ||typeof input.note!=='string'||input.note.length>400)return refused('request_invalid');
  return serial(actor,async()=>{
   const d=await store.load(actor),v=openCheckin(d);if(!v)return refused('no_checkin_open');
   const w=await who(actor,d);if(w.no)return refused(w.no);
   const late=d.ai?.updated===v.week; // the update for this week was already made from the numbers
   const at=now(),today=parts(at).day,i=li(langOf(actor)),weight=input.weight===null?null:round1(input.weight),waist=input.waist===null?null:round1(input.waist);
   const answers={week:v.week,energy:input.energy,sleep:input.sleep,stress:input.stress,hunger:input.hunger,training:input.training,adherence:input.adherence,note:input.note.trim()};
   const said=T.mine[i]+': '+K.map(k=>T.q[k][i]+' '+input[k]+'/5').join(' · ')+(weight!==null?' · '+T.weightW[i]+' '+String(weight).replace('.',i===1?'.':',')+' kg':'')
    +(waist!==null?' · '+T.waist[i]+' '+waist+' cm':'')+(answers.note?'. '+answers.note:'.');
   const ok=await write(actor,doc=>{if(answered(doc,v.week))return [];const same=(doc.body||[]).find(b=>b.day===today)||{};
    return [{op:'checkin_put',record:answers},
     ...(weight!==null||waist!==null?[{op:'body_put',record:{day:today,weight:weight??same.weight??null,waist:waist??same.waist??null,chest:same.chest??null,hips:same.hips??null}}]:[]),
     ...(w.as==='ai'?[{op:'ai_msg',record:{id:idOf('ci',at),from:'lid',text:said.slice(0,4000),at}}]:[])];});
   if(!ok)return refused('no_checkin_open');
   if(w.as==='pt'){ // PT client: Youri reads it himself (no AI answer); with data sharing the PT-assistent makes him a concept
    if(!w.share)return {ok:true,received:'stored'};
    Promise.resolve().then(()=>onPtCheckin(actor,{week:v.week,end:v.end,kind:v.kind})).catch(()=>{});
    return {ok:true,received:'youri'};
   }
   if(late)return {ok:true,received:'stored'}; // no second AI update for the same week
   const r=await run(actor,{slot:{week:v.week,end:v.end,kind:v.kind},force:true,answers:{...input,weight,waist,note:answers.note}});
   return r.ok?{ok:true}:{ok:true,update_failed:r.code};
  });
 }
 async function tick(){
  if(off())return;
  const slot=slotOf(now());if(!slot)return;
  const docs=await store.list(),month=monthKey(now()),budget={spent:0};
  for(const {doc} of docs)budget.spent+=spentOf(doc,month);
  for(const {key,doc} of docs){
   if(doc.ai?.updated===slot.week||answered(doc,slot.week))continue;
   try{
    if(slot.phase==='invite'){if(doc.ai?.invite?.week!==slot.week)await invite(key,{slot});}
    else if(doc.ai?.consent)await serial(key,()=>run(key,{slot,budget}));
   }catch{}
  }
 }
 const shown=u=>u&&u.kind!=='restart'?{week:u.week,kind:u.kind,at:u.at,stats:u.stats,text:u.text}:null;
 async function view(actor){
  const d=await store.load(actor),isPtNow=openCheckin(d)?await pt(actor).catch(()=>false):false,v=isPtNow||d.ai?.consent?openCheckin(d):null;
  const share=isPtNow?await shares(actor).then(x=>x===true,()=>false):true;
  return {ok:true,update:d.ai?.consent?shown(d.ai.update):null,
   checkin:v?{week:v.week,kind:v.kind,evaluation:!isPtNow&&v.kind==='month'&&checkDue(d,now())}:null,
   // Testronde 3: the practice buttons (Maak weekupdate / Open check-in) only for whom the server allows it (the owner
   // testing), never for regular members, also not on the proef server.
   ...(isPtNow?{pt:true,...(share?{}:{share:false})}:{}),practice:!!practice&&!off()&&await practiceFor(actor).catch(()=>false)===true,push:{key:push?.publicKey||null}};
 }
 async function handle(actor,body){
  const op=body?.operation,input=body?.input??{};
  if(!OPS.includes(op)||!S.KEY.test(String(actor)))return refused('request_invalid');
  try{
   if(op==='weekupdate_read'){
    if(!(exact(input,[])||exact(input,['language'])))return refused('request_invalid');
    if(LANGS.includes(input.language))langs.set(actor,input.language);
    return await view(actor);
   }
   if(op==='checkin_send'){if(off())return refused('weekupdate_off');const r=await checkinSend(actor,input);return r.ok?{...await view(actor),...(r.received?{received:r.received}:{})}:r;}
   if(op==='weekupdate_now'||op==='checkin_now'){
    if(!exact(input,['kind'])||!['week','month'].includes(input.kind))return refused('request_invalid');
    if(off())return refused('weekupdate_off');
    if(!practice||await practiceFor(actor).catch(()=>false)!==true)return refused('practice_only');
    const today=parts(now()).day,sunday=addDays(mondayOf(today),6),week=S.isoWeek(today);
    const r=op==='checkin_now'?await invite(actor,{slot:{week,end:sunday,kind:input.kind},force:true})
     :await serial(actor,()=>run(actor,{slot:{week,end:today,kind:input.kind},force:true}));
    return r.ok?await view(actor):r;
   }
   if(!push)return refused('push_unavailable');
   // R6 push (2026-12-23): "Stuur testmelding" to the asking actor's own devices only (the hook limits it to 5 a day).
   if(op==='push_test'){if(!(exact(input,[])||exact(input,['lang'])))return refused('request_invalid');const r=await push.test(actor,{lang:LANGS.includes(input.lang)?input.lang:'nl'});
    // R11 security (scan F1): the push services' HTTP statuses only for the owner (his own phones); a member gets counts.
    if(!r.ok)return refused(r.code);
    return {ok:true,devices:r.devices,delivered:r.delivered,failed:actor===ownerActor&&ownerActor?r.failed.map(f=>({status:f.status})):r.failed.length,removed:r.removed};}
   if(op==='weekupdate_push'){if(!exact(input,['subscription']))return refused('request_invalid');const r=push.subscribe(actor,input.subscription);return r.ok?{ok:true,devices:r.devices}:refused(r.code);}
   // R8 klein (2026-12-23): "Uit op al mijn apparaten": every phone of only this member (also the durable copy).
   if(op==='weekupdate_push_off_all'){if(!exact(input,[]))return refused('request_invalid');push.forget(actor);return {ok:true,devices:push.devices(actor)};}
   if(!exact(input,['endpoint'])||typeof input.endpoint!=='string')return refused('request_invalid');
   return {ok:true,devices:push.unsubscribe(actor,input.endpoint).devices};
  }catch(e){return refused(e.message==='store_conflict'?'store_conflict':'store_unavailable');}
 }
 return Object.freeze({OPS,tick,handle,run,invite});
}
module.exports=Object.freeze({create,slotOf,statsFor,numbersLine,lastActive,capMicro,spentOf,OPS});
