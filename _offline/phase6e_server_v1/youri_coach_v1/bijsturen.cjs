'use strict';
// Automatisch bijsturen (spec docs/superpowers/specs/2026-12-22-youri-ai-online-coach-design.md, punt 2).
// Youri AI proposes small changes like an online coach after a check-in; it never changes anything by itself.
// Pure: voorstellen(doc, now, {catalog, pt}) -> [{soort, kind, aan, data}] from one member_v1 document.
//  - progressie: top of the rep range in every set, last 2 sessions of an exercise -> more weight (or reps)
//  - licht: one lighter week (sets -1/3) by experience (kennis.txt, review 2026-12-22): beginner no fixed one,
//    intermediate (or unknown) after 7 weeks, experienced after 5 weeks; or after 2 check-ins in a row with energy <= 2.
//    Only after real training (logged workouts), never for someone who barely trained.
//  - terug: after 7 days of the lighter week, back to the normal schema
//  - kcal: average weight 2 weeks not moving toward profile.target -> -/+100..150 kcal, never below R.floorKcal;
//    a bulk faster than 0.5% of body weight a week -> -100 kcal. Protein stays the same (protein per kg, review 2026-12-22).
// aan: 'lid' (Youri AI package: goes to the member as a proposal) or 'youri' (PT client: Youri is the coach,
// so nothing goes to the member; a later step may show it to Youri as a suggestion).
// Free for the member (no credit), adjust_* proposals do not count as a new schema, max 1 per soort a week,
// none while a proposal of the same area is open. No medical advice; an injury zone gets no extra weight.
const R=require('./rules.cjs'),V=require('./veilig.cjs');
let NAAM=null;try{NAAM=require('../oefeningen_v1/naam.js');}catch{}
const DAY=864e5,WEEK=7*DAY,BLOCK={intermediate:49*DAY,experienced:35*DAY},LIGHT_WEEK=7*DAY,RECENT=28*DAY,ENERGY_GAP=21*DAY;
const dayOf=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'});
const LANGS=['nl','en','de'];
const num=(x,l)=>l==='en'?String(x):String(x).replace('.',',');
const isObj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
function isoWeek(d){const t=new Date(d+'T00:00:00Z'),dow=(t.getUTCDay()+6)%7,thu=new Date(t.getTime()+(3-dow)*DAY),y=thu.getUTCFullYear();
 const w=Math.ceil(((thu-Date.UTC(y,0,1))/DAY+1)/7);return y+'-W'+String(w).padStart(2,'0');}
const clean=p=>{const {source,since,kind,...rest}=p;return structuredClone(rest);};
const newId=(soort,now)=>'bs-'+soort+'-'+now.toString(36);

// Which muscles an injury area touches (Dutch, English, German words). Unknown area: everything (safe side).
const ZONES=[[/knie|knee|enkel|ankle|voet|foot|fu(ß|ss)|kuit|calf|wade/,['quadriceps','hamstrings','calves','glutes','adductors','abductors']],
 [/heup|hip|h(ü|u)fte|lies|groin|leiste/,['glutes','abductors','adductors','hamstrings','quadriceps','lower-back']],
 [/rug|back|r(ü|u)cken|wervel|spine/,['lower-back','back','hamstrings','glutes','trapezius','core']],
 [/schouder|shoulder|schulter/,['shoulders','chest','triceps','back','trapezius']],
 [/elleboog|elbow|ellbogen|pols|wrist|handgelenk|onderarm|forearm|unterarm|arm/,['biceps','triceps','forearms']],
 [/nek|neck|nacken|hals/,['neck','trapezius','shoulders']],[/buik|core|bauch/,['core']]];
function zoneOf(area){const a=String(area||'').toLowerCase(),hit=ZONES.filter(([re])=>re.test(a));
 return hit.length?new Set(hit.flatMap(([,m])=>m)):'all';}
const BIG=new Set(['quadriceps','hamstrings','glutes','chest','back','lower-back']);

function trainingChain(d){return [d.plans?.training,...(d.plans?.history||[]).filter(h=>h?.kind==='training')].filter(p=>p&&typeof p.id==='string'&&Array.isArray(p.days));}
// The sessions per exercise from the diary: set keys are own:<plan>:<day>:<exercise index>:<set>.
function sessions(d,now){
 const plans=new Map(trainingChain(d).map(p=>[p.id,p])),from=dayOf(now-RECENT),out=new Map();
 for(const [dk,e] of Object.entries(isObj(d.log)?d.log:{})){
  if(dk<from||!isObj(e?.sets))continue;
  for(const [key,v] of Object.entries(e.sets)){
   const m=/^own:(.+):(mon|tue|wed|thu|fri|sat|sun):(\d+):(\d+)$/.exec(key);if(!m||!v||!Number.isFinite(v.reps))continue;
   const slug=plans.get(m[1])?.days.find(x=>x.day===m[2])?.exercises?.[+m[3]]?.slug;if(!slug)continue;
   if(!out.has(slug))out.set(slug,new Map());const by=out.get(slug);
   if(!by.has(dk))by.set(dk,[]);by.get(dk).push({reps:v.reps,load:Number.isFinite(v.load)?v.load:null});
  }
 }
 return new Map([...out].map(([s,by])=>[s,[...by].sort(([a],[b])=>a<b?1:-1).map(([day,list])=>({day,sets:list}))]));
}
// A complaint (pain, injury) in a check-in of the last 2 weeks: no heavier step (browsertest 2026-12-22).
function complaint(d,now){const raw=Array.isArray(d.checkins)?d.checkins:[],w=[0,1].map(k=>isoWeek(dayOf(now-k*WEEK)));
 return raw.some(c=>isObj(c)&&w.includes(c.week)&&V.painIn(c.note));}
function progressie(d,now,cat){
 if(complaint(d,now))return null;
 const tp=d.plans.training,ses=sessions(d,now),injury=d.ai?.injury?.area||null,zone=injury?zoneOf(injury):null;
 if(zone==='all')return null;
 const plan=clean(tp),lines=Object.fromEntries(LANGS.map(l=>[l,[]]));let held=false;
 for(const dd of plan.days)for(const e of dd.exercises){
  if(e.sec)continue; // on time: Youri sets the seconds
  const last=(ses.get(e.slug)||[]).slice(0,2);
  if(last.length<2||!last.every(s=>s.sets.length>=e.sets&&s.sets.every(x=>x.reps>=e.reps.max)))continue;
  const c=cat.get(e.slug)||{},muscles=[c.primary,...(c.secondary||[])];
  const loads=last[0].sets.map(x=>x.load).filter(x=>x!==null&&x>0),base=loads.length?Math.min(...loads):(e.load>0?e.load:null);
  const name0=c.name_en||e.slug,name=l=>NAAM?NAAM.naam(e.slug,l,name0):name0; // in the member's language (klanten 2026-12-22)
  // Only sessions done at (at least) the weight in the schema count: after a step up the old ones no longer do.
  if(e.load>0&&last.some(s=>s.sets.some(x=>x.load===null||x.load<e.load)))continue;
  if(base!==null&&!['Body Only','Bands'].includes(c.equipment)){
   if(zone&&muscles.some(m=>zone.has(m))){held=true;continue;}
   const step=BIG.has(c.primary)&&(c.secondary||[]).length>=2?2.5:base>=20?2:1,to=Math.round((base+step)*2)/2;
   e.load=to;for(const l of LANGS)lines[l].push(name(l)+': '+num(base,l)+' → '+num(to,l)+' kg');
  }else{
   if(e.reps.max+2>R.T.reps[1])continue;
   const was=e.reps.min+'–'+e.reps.max;e.reps={min:e.reps.min+2,max:e.reps.max+2};
   const now2=e.reps.min+'–'+e.reps.max;
   lines.nl.push(name('nl')+': '+was+' → '+now2+' herhalingen (of kies een zwaardere variant)');
   lines.en.push(name('en')+': '+was+' → '+now2+' reps (or pick a harder variation)');
   lines.de.push(name('de')+': '+was+' → '+now2+' Wiederholungen (oder nimm eine schwerere Variante)');
  }
 }
 if(!lines.nl.length)return null;
 const area=String(injury||'').slice(0,40);
 const texts={
  nl:'Sterk bezig! De laatste 2 trainingen haalde je bij alle sets de bovenkant van je herhalingen. Tijd voor de volgende stap: '+lines.nl.slice(0,6).join('; ')+'. Lukt het de eerste keer nog niet helemaal? Geen probleem, daar groei je vanzelf in.'+(held?' Bij oefeningen voor je '+area+' houd ik het gewicht gelijk.':''),
  en:'Great work! In your last 2 workouts you hit the top of your rep range in every set. Time for the next step: '+lines.en.slice(0,6).join('; ')+'. Not quite there the first time? No problem, you will grow into it.'+(held?' For exercises that load your '+area+' I keep the weight the same.':''),
  de:'Stark! In deinen letzten 2 Trainings hast du in jedem Satz das obere Ende deiner Wiederholungen geschafft. Zeit für den nächsten Schritt: '+lines.de.slice(0,6).join('; ')+'. Klappt es beim ersten Mal noch nicht ganz? Kein Problem, da wächst du rein.'+(held?' Bei Übungen für dein(e) '+area+' bleibt das Gewicht gleich.':'')};
 plan.id=newId('p',now);return {soort:'progressie',plan,texts};
}
// When the current training block started: the first plan that is not one of our own adjustments, or the last lighter week.
function blockStart(d){
 const chain=trainingChain(d);let i=0;while(i<chain.length-1&&chain[i].id.startsWith('bs-'))i++;
 return Math.max(Number.isFinite(chain[i]?.since)?chain[i].since:0,Number.isFinite(d.ai?.bijsturen?.licht)?d.ai.bijsturen.licht:0);
}
function lowEnergy(d,now){
 const raw=Array.isArray(d.checkins)?d.checkins:isObj(d.checkins)?Object.entries(d.checkins).map(([week,v])=>({...(isObj(v)?v:{}),week})):[];
 const list=raw.filter(c=>isObj(c)&&typeof c.week==='string'&&/^\d{4}-W\d{2}$/.test(c.week)&&Number.isFinite(c.energy)).sort((a,b)=>a.week<b.week?-1:1);
 if(list.length<2)return false;
 const [c0,c1]=list.slice(-2),w=[0,1,2].map(k=>isoWeek(dayOf(now-k*WEEK)));
 const inRow=c1.week===w[0]&&c0.week===w[1]||c1.week===w[1]&&c0.week===w[2];
 return inRow&&c0.energy<=2&&c1.energy<=2;
}
// Experience: the intake level, else the level from the Youri AI question form; unknown counts as intermediate.
function levelOf(d){
 const i=d.intake?.level;if(i==='beginner')return 'beginner';if(i==='gevorderd')return 'experienced';if(i==='beetje')return 'intermediate';
 const p=String(d.ai?.prefs?.training?.level||'').toLowerCase();
 if(/begin|anf/.test(p))return 'beginner';if(/gevorderd|advanced|fortgeschritten|ervaren|experienced/.test(p))return 'experienced';return 'intermediate';
}
// Days with a logged workout (finished, or sets logged) from day `from` up to today.
const trainedDays=(d,from,now)=>{const a=dayOf(from),b=dayOf(now);return Object.entries(isObj(d.log)?d.log:{}).filter(([k,e])=>k>=a&&k<=b&&isObj(e)&&((Array.isArray(e.done)&&e.done.length>0)||(isObj(e.sets)&&Object.keys(e.sets).length>0))).length;};
function licht(d,now){
 const tp=d.plans.training,last=d.ai?.bijsturen?.licht;
 if(tp.id.startsWith('bs-licht-'))return null;
 const level=levelOf(d),block=BLOCK[level]||null,start=blockStart(d);
 // Really trained: at least 60% of the planned workouts of the block.
 const byTime=!!block&&start>0&&now-start>=block&&trainedDays(d,start,now)>=Math.max(4,Math.round(0.6*tp.days.length*(now-start)/WEEK));
 const byEnergy=!byTime&&lowEnergy(d,now)&&trainedDays(d,now-2*WEEK,now)>=2&&!(Number.isFinite(last)&&now-last<ENERGY_GAP);
 if(!byTime&&!byEnergy)return null;
 const plan=clean(tp);for(const dd of plan.days)for(const e of dd.exercises)e.sets=Math.max(1,Math.round(e.sets*2/3));
 plan.id=newId('licht',now);
 const why=byEnergy?{nl:'Je gaf 2 weken op rij aan dat je energie laag is.',en:'You told me 2 weeks in a row that your energy is low.',de:'Du hast 2 Wochen hintereinander gesagt, dass deine Energie niedrig ist.'}
  :(n=>({nl:'Je traint nu '+n+' weken flink door.',en:'You have been training hard for '+n+' weeks now.',de:'Du trainierst jetzt seit '+n+' Wochen richtig durch.'}))(Math.round((now-start)/WEEK));
 const texts={nl:why.nl+' Tijd voor een lichtere week: dezelfde oefeningen en gewichten, maar ongeveer een derde minder sets. Zo herstelt je lijf en kom je daarna sterker terug. Na een week zet ik je gewone schema weer voor je klaar.',
  en:why.en+' Time for a lighter week: the same exercises and weights, but about a third fewer sets. Your body recovers and you come back stronger. After a week I will have your normal plan ready again.',
  de:why.de+' Zeit für eine leichtere Woche: dieselben Übungen und Gewichte, aber etwa ein Drittel weniger Sätze. So erholt sich dein Körper und du kommst stärker zurück. Nach einer Woche steht dein normaler Plan wieder für dich bereit.'};
 return {soort:'licht',plan,texts};
}
function terug(d,now){
 const tp=d.plans.training;
 if(!tp.id.startsWith('bs-licht-')||!Number.isFinite(tp.since)||now-tp.since<LIGHT_WEEK)return null;
 const before=(d.plans.history||[]).find(h=>h?.kind==='training'&&Array.isArray(h.days));if(!before)return null;
 const plan=clean(before);plan.id=newId('terug',now);
 return {soort:'terug',plan,texts:{nl:'Je lichtere week zit erop, goed gedaan! Klaar om weer vol te gaan? Met dit voorstel staat je gewone schema weer klaar, met je normale aantal sets.',
  en:'Your lighter week is done, well done! Ready to go full again? With this proposal your normal plan is back, with your usual number of sets.',
  de:'Deine leichtere Woche ist geschafft, gut gemacht! Bereit, wieder voll einzusteigen? Mit diesem Vorschlag steht dein normaler Plan wieder bereit, mit deiner üblichen Satzzahl.'}};
}
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
function kcal(d,now){
 const np=d.plans.nutrition,target=d.profile?.target;
 if(!Number.isFinite(target)||!Number.isSafeInteger(np.kcal)||!Number.isFinite(np.since)||now-np.since<2*WEEK)return null;
 const today=dayOf(now),w1=dayOf(now-WEEK),w2=dayOf(now-2*WEEK),body=(Array.isArray(d.body)?d.body:[]).filter(b=>Number.isFinite(b?.weight)&&typeof b.day==='string');
 const recent=body.filter(b=>b.day>w1&&b.day<=today).map(b=>b.weight),earlier=body.filter(b=>b.day>w2&&b.day<=w1).map(b=>b.weight);
 if(!recent.length||!earlier.length)return null;
 const now1=avg(recent),then=avg(earlier);
 if(Math.abs(now1-target)<=0.5)return null; // at the goal
 const lose=now1>target,toward=(lose?then-now1:now1-then);
 // A bulk faster than about 0.5% of body weight a week mostly adds fat: a little less (kennis.txt: gain 0.25-0.5%/week).
 const fastBulk=!lose&&toward>0.005*then;
 if(toward>=0.2&&!fastBulk)return null; // moving toward the goal: keep going
 const p={sex:d.profile?.sex??null,age:d.profile?.age??null,height:d.profile?.height??null,weight:body.at(-1).weight,excluded:d.profile?.excluded||[]};
 let step=fastBulk?100:toward<=-0.3?150:100;
 const down=lose||fastBulk;
 if(down){const floor=R.floorKcal(p);step=Math.min(step,np.kcal-floor);if(step<50)return null;}
 const to=np.kcal+(down?-step:step),r1=x=>Math.round(x*10)/10;
 const plan=clean(np);plan.kcal=to;
 // Protein stays (protein per kg body weight): only the carbs and fat of every item change, so the day total fits.
 // grams follow the item's kcal. If that is not possible (almost all kcal from protein), every portion changes (old way).
 const items=plan.meals.flatMap(m=>m.items),pk=i=>Math.min(i.kcal,i.protein*4),P=items.reduce((a,i)=>a+pk(i),0),total=items.reduce((a,i)=>a+i.kcal,0);
 const g=total-P>0?(to-P)/(total-P):0;
 if(g>=0.5&&g<=1.5)for(const i of items){const k=pk(i)+(i.kcal-pk(i))*g;i.grams=i.kcal>0?Math.round(i.grams*k/i.kcal):i.grams;i.kcal=Math.round(k);i.carbs=r1(i.carbs*g);i.fat=r1(i.fat*g);}
 else for(const i of items){const f=to/np.kcal;i.grams=Math.round(i.grams*f);i.kcal=Math.round(i.kcal*f);for(const k of ['protein','carbs','fat'])i[k]=r1(i[k]*f);}
 if(R.known(p)&&!R.checkNutrition(plan,p).ok)return null;
 plan.id=newId('k',now);
 const t=num(target,'nl'),tEn=num(target,'en');
 const texts=fastBulk?{nl:'Je komt sneller aan dan goed is (meer dan een halve procent per week); dan groeit vooral vet mee. Een kleine stap terug: '+step+' kcal per dag minder (nu '+np.kcal+', nieuw '+to+'). Je eiwit blijft gelijk, de maaltijden ook.',
   en:'You are gaining faster than is useful (more than half a percent a week); then mostly fat comes along. A small step back: '+step+' kcal a day less (now '+np.kcal+', new '+to+'). Your protein stays the same, and so do the meals.',
   de:'Du nimmst schneller zu als sinnvoll (mehr als ein halbes Prozent pro Woche); dann wächst vor allem Fett mit. Ein kleiner Schritt zurück: '+step+' kcal pro Tag weniger (jetzt '+np.kcal+', neu '+to+'). Dein Eiweiß bleibt gleich, die Mahlzeiten auch.'}
  :lose?{nl:'Je gewicht beweegt de laatste 2 weken niet richting je doel van '+t+' kg. Een kleine stap is genoeg: '+step+' kcal per dag minder (nu '+np.kcal+', nieuw '+to+'). Ik heb je porties een klein beetje kleiner gemaakt; je eiwit blijft gelijk en de maaltijden ook.',
   en:'Over the last 2 weeks your weight has not moved toward your goal of '+tEn+' kg. A small step is enough: '+step+' kcal a day less (now '+np.kcal+', new '+to+'). I made your portions a little smaller; your protein and the meals stay the same.',
   de:'In den letzten 2 Wochen bewegt sich dein Gewicht nicht in Richtung deines Ziels von '+t+' kg. Ein kleiner Schritt reicht: '+step+' kcal pro Tag weniger (jetzt '+np.kcal+', neu '+to+'). Ich habe deine Portionen etwas kleiner gemacht; dein Eiweiß und die Mahlzeiten bleiben gleich.'}
  :{nl:'Je gewicht beweegt de laatste 2 weken niet richting je doel van '+t+' kg. Een kleine stap is genoeg: '+step+' kcal per dag meer (nu '+np.kcal+', nieuw '+to+'). Ik heb je porties een klein beetje groter gemaakt; je eiwit blijft gelijk en de maaltijden ook.',
   en:'Over the last 2 weeks your weight has not moved toward your goal of '+tEn+' kg. A small step is enough: '+step+' kcal a day more (now '+np.kcal+', new '+to+'). I made your portions a little bigger; your protein and the meals stay the same.',
   de:'In den letzten 2 Wochen bewegt sich dein Gewicht nicht in Richtung deines Ziels von '+t+' kg. Ein kleiner Schritt reicht: '+step+' kcal pro Tag mehr (jetzt '+np.kcal+', neu '+to+'). Ich habe deine Portionen etwas größer gemacht; dein Eiweiß und die Mahlzeiten bleiben gleich.'};
 return {soort:'kcal',plan,texts};
}
const openArea=(d,area)=>(d.ai?.proposals||[]).some(p=>(p.status==='open'||p.status==='waiting')&&String(p.kind).replace('adjust_','')===area);
const recentSoort=(d,soort,now)=>{const t=d.ai?.bijsturen?.[soort];return Number.isFinite(t)&&now-t<WEEK;};
function voorstellen(doc,now,{catalog=[],pt=false}={}){
 const d=doc;if(!isObj(d)||!d.ai?.consent||!isObj(d.plans))return [];
 const cat=new Map((Array.isArray(catalog)?catalog:[]).map(c=>[c.slug,c])),out=[];
 const add=(kind,x,basis)=>{if(!x||recentSoort(d,x.soort,now))return false;
  out.push({soort:x.soort,kind,aan:pt?'youri':'lid',data:{plan:x.plan,explanation:x.texts.nl.slice(0,600),texts:Object.fromEntries(LANGS.map(l=>[l,x.texts[l].slice(0,600)])),bijsturen:x.soort,basis}});return true;};
 const tp=d.plans.training;
 if(tp&&Array.isArray(tp.days)&&typeof tp.id==='string'&&!openArea(d,'training')){
  // One training proposal at a time: back from the lighter week, else a lighter week, else progression.
  for(const f of [terug,licht,(x,n)=>tp.id.startsWith('bs-licht-')?null:progressie(x,n,cat)])if(add('adjust_training',f(d,now),tp.id))break;
 }
 const np=d.plans.nutrition;
 if(np&&Array.isArray(np.meals)&&typeof np.id==='string'&&!openArea(d,'nutrition'))add('adjust_nutrition',kcal(d,now),np.id);
 return out;
}
// The hourly run: only members with the Youri AI package (allowed) and consent; never PT clients (Youri coaches them).
function create({store,now=()=>Date.now(),catalog=[],allowed=async()=>true,isClient=async()=>false}){
 async function tick(){
  let made=0;const at=now();
  for(const {key,doc} of await store.list()){
   try{
    if(!doc?.ai?.consent)continue;
    // An open proposal of ours for a schema that has changed since is no longer right.
    const stale=(doc.ai.proposals||[]).filter(p=>p.status==='open'&&p.data?.bijsturen&&p.data.basis!==doc.plans?.[String(p.kind).replace('adjust_','')]?.id)
     .map(p=>({op:'ai_proposal_status',id:p.id,from:'open',to:'expired'}));
    const fresh=stale.length?{...doc,ai:{...doc.ai,proposals:doc.ai.proposals.map(p=>stale.some(s=>s.id===p.id)?{...p,status:'expired'}:p)}}:doc;
    let list=voorstellen(fresh,at,{catalog});
    if(list.length&&(await isClient(key).catch(()=>true)||!await allowed(key).catch(()=>false)))list=[];
    const muts=[...stale,...list.flatMap((v,i)=>[{op:'ai_bijsturen',soort:v.soort,at},
     {op:'ai_proposal',record:{id:'bs'+at.toString(36)+i+'-'+Math.random().toString(36).slice(2,6),kind:v.kind,data:v.data,at,status:'open'}}])];
    if(!muts.length)continue;
    await store.apply(key,doc.revision,muts);made+=list.length;
   }catch{} // a conflict or one odd document: try again next hour
  }
  return {made};
 }
 return Object.freeze({tick});
}
module.exports=Object.freeze({voorstellen,create,isoWeek,zoneOf});
