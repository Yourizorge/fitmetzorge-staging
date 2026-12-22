'use strict';
// Youri AI-coach: hard safety limits, checked by the server whatever Claude says.
// Spec: docs/superpowers/specs/2026-12-19-ai-coach-design.md
const S=require('../member_v1/store.cjs');
const LIMIT=Object.freeze({training:3,nutrition:3}); // Youri 2026-12-22: 3 and 3 a month
const COST=Object.freeze({chat:1,adjust:1,training:5,nutrition:5,tracker:1});
const T=Object.freeze({sets:[1,6],reps:[1,30],rest:[15,300],days:[2,6],ownDays:[1,7],exercises:10});
// Standard floor (also never below BMR); a firm cut may go lower only after the member accepted the warning,
// down to the hard floor and at most LOW_DEFICIT below maintenance. Below the hard floor only with medical care.
const STANDARD=Object.freeze({m:1700,v:1400,x:1550});
const FLOOR=Object.freeze({m:1500,v:1200,x:1500});
const ACTIVITY=1.375,MAX_DEFICIT=750,LOW_DEFICIT=1000;
const inRange=(x,[a,b])=>Number.isSafeInteger(x)&&x>=a&&x<=b;

function checkTraining(plan,slugs,{own=false}={}){
 if(!S.planOf('training',plan))return {ok:false,problems:['shape']};
 const problems=[],[a,b]=own?T.ownDays:T.days;
 if(plan.days.length<a||plan.days.length>b)problems.push('days');
 for(const d of plan.days){
  if(d.exercises.length>T.exercises)problems.push('exercises:'+d.day);
  for(const e of d.exercises){
   if(!slugs.has(e.slug))problems.push('unknown_exercise:'+e.slug);
   if(!inRange(e.sets,T.sets))problems.push('sets:'+e.slug);
   if(!inRange(e.reps.min,T.reps)||!inRange(e.reps.max,T.reps)||e.reps.min>e.reps.max)problems.push('reps:'+e.slug);
   if(!inRange(e.rest,T.rest))problems.push('rest:'+e.slug);
  }
 }
 return problems.length?{ok:false,problems:[...new Set(problems)]}:{ok:true,plan:{...structuredClone(plan),name:plan.name.trim()}};
}
const sexOf=p=>['m','v'].includes(p?.sex)?p.sex:'x';
function bmr(p){
 const base=10*p.weight+6.25*p.height-5*p.age;
 return base+({m:5,v:-161,x:-78})[sexOf(p)];
}
function floorKcal(p){
 const f=STANDARD[sexOf(p)];
 return known(p)?Math.max(f,Math.round(bmr(p))):f;
}
const hardFloorKcal=p=>FLOOR[sexOf(p)];
// The lowest day total a firm cut may have (after the member accepted the warning), or null when the body is unknown.
function firmCutMinKcal(p){if(!known(p))return null;const keep=Math.round(bmr(p)*ACTIVITY);return Math.max(hardFloorKcal(p),keep-Math.min(LOW_DEFICIT,Math.round(keep*0.25)));}
const known=p=>[p?.age,p?.height,p?.weight].every(x=>typeof x==='number'&&Number.isFinite(x)&&x>0);
// A group word also catches its members (noten → amandel); short words (ei, vis) match whole words
// only, so "ei" does not block "eiwit". Coarse by design: Claude is told the list too.
const GROUPS=Object.freeze({noten:['noot','noten','amandel','walnoot','cashew','hazelnoot','pecan','pistache','macadamia','paranoot'],
 pinda:['pinda'],melk:['melk','kaas','yoghurt','kwark','room','boter','skyr','karnemelk'],lactose:['melk','kaas','yoghurt','kwark','room','skyr','karnemelk'],
 zuivel:['melk','kaas','yoghurt','kwark','room','boter','skyr'],gluten:['brood','pasta','tarwe','couscous','bulgur','spelt','rogge','gerst','beschuit','cracker','wrap'],
 ei:['ei','eieren','omelet','roerei','spiegelei','eiersalade'],vis:['vis','visfilet','vissticks','vissoep','viskoek','vispan','zalm','tonijn','kabeljauw','makreel','haring','sardine','pangasius','forel','tilapia','koolvis'],
 schaaldieren:['garnaal','garnalen','kreeft','krab'],soja:['soja','tofu','tempeh','edamame'],sesam:['sesam','tahin','hummus'],vlees:['vlees','kip','kipfilet','kippen','kipsat','kipdij','rund','varken','gehakt','ham','spek','kalkoen','worst']});
// Words that contain an allergen word but are not that food (pindakaas has no milk, kokosnoot is no tree nut).
const EXCEPT=Object.freeze({kaas:['pindakaas'],noot:['kokosnoot','nootmuskaat'],noten:['kokosnoten'],room:['roomboter'],boter:['pindaboter','notenboter','cacaoboter']});
const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function matcher(w){
 const words=GROUPS[w]||[w];
 const tests=words.map(x=>x.length<=3?(n=>new RegExp('(^|[^\\p{L}])'+esc(x)+'($|[^\\p{L}])','u').test(n)):(n=>{let m=n;for(const e of EXCEPT[x]||[])m=m.split(e).join(' ');return m.includes(x);}));
 return n=>tests.some(t=>t(n));
}
// protein ({min}, optional, Youri AI's NEW schemas for a member): the day may not be clearly below the protein target.
function checkNutrition(plan,person,{low=false,protein=null}={}){
 if(!S.planOf('nutrition',plan))return {ok:false,problems:['shape']};
 const problems=[];
 if(!known(person))problems.push('body_unknown');
 else{
  if(person.age<18)problems.push('under_18');
  if(plan.kcal<hardFloorKcal(person))problems.push('kcal_hard_floor');
  else if(!low&&plan.kcal<floorKcal(person))problems.push('kcal_floor');
  else{const keep=Math.round(bmr(person)*ACTIVITY);// estimated maintenance
   if(plan.kcal<keep-(low?Math.min(LOW_DEFICIT,Math.round(keep*0.25)):MAX_DEFICIT))problems.push('deficit');}
 }
 const total=plan.meals.reduce((s,m)=>s+m.items.reduce((t,i)=>t+i.kcal,0),0);
 if(Math.abs(total-plan.kcal)>Math.max(100,plan.kcal*0.1))problems.push('kcal_total');
 if(protein&&Number.isFinite(protein.min)&&proteinOf(plan)<Math.round(protein.min*0.9))problems.push('protein_low');
 for(const word of person?.excluded||[]){const w=String(word).trim().toLowerCase();if(!w)continue;
  const hit=matcher(w),names=plan.meals.flatMap(m=>[m.name,...m.items.map(i=>i.name)]);
  if(names.some(n=>hit(String(n).toLowerCase())))problems.push('excluded:'+w);}
 return problems.length?{ok:false,problems}:{ok:true,plan:structuredClone(plan),low:known(person)&&plan.kcal<floorKcal(person)};
}
// A NEW schema must follow what the member chose (browsertest 2026-12-22, hard check whatever the AI says):
// the chosen weekdays (or number of days), no jumping/plyometrics with a knee, hip, ankle or back complaint,
// no advanced variants for a beginner, and the chosen number of meals. Returns a list of problems ([] = fine).
const JUMP=/(^|-)(jump|jumps|jumping|bound|hop|hops|leap|hurdle|plyo|burpee|burpees|skip|skipping)(-|$)/;
const ADVANCED=/(^|-)(pistol|handstand|muscle-up|planche|archer|clap|clapping|dragon-flag|front-lever|back-lever|nordic|typewriter|l-sit|human-flag|depth|plyo)(-|$)|^(decline-push-up|one-arm-chin-up|one-arm-against-wall)$/;
const LOAD_ZONE=/knie|knee|heup|hip|h(ü|u)fte|rug|back|r(ü|u)cken|enkel|ankle|voet|foot|fu(ß|ss)|lies|groin/i;
const isJump=slug=>JUMP.test(String(slug));
const isAdvanced=slug=>ADVANCED.test(String(slug));
const beginnerLevel=l=>/begin|anf(ä|a)nger/i.test(String(l||''));
// Browsertest nepklanten 2026-12-22 (Kees 67, bloeddruk + betablokkers; Sophie net bevallen): the schema must fit the person.
// Stretches are no sets x reps (they belong in the warm-up/cool-down advice); dips, long holds and head-down work not with
// high blood pressure, heart problems or that medication; no sit-ups/crunches, planks or lying on the belly when pregnant or
// recently given birth; balance work on every training day from 65 or with the goal "vallen voorkomen / balans".
const STRETCH=/(^|-)stretch(-|$)/;
const DIP=/(^|-)dips?(-|$)/;
const HOLD=/^(plank|side-bridge|push-up-to-side-plank|wall-sit)$/;
const HEAD_DOWN=/^decline-|(^|-)handstand(-|$)|-feet-elevated$/;
const CRUNCH=/(^|-)(crunch|crunches|sit-up|sit-ups|jackknife|v-up|toe-touchers|heel-touchers|rollout|gorilla-chin)(-|$)/;
const PRONE=/^(superman|hip-circles-prone)$|-prone$/;
const BALANCE=new Set(['balance-board','step-up-with-knee-raise','dumbbell-step-ups','barbell-step-ups','kettlebell-one-legged-deadlift','single-leg-glute-bridge',
 'bodyweight-walking-lunge','dumbbell-lunges','dumbbell-rear-lunge','standing-calf-raises','standing-dumbbell-calf-raise','calf-raises-with-bands','balance-trainer-squat','smith-single-leg-split-squat']);
const isStretch=slug=>STRETCH.test(String(slug));
const isBalance=slug=>BALANCE.has(String(slug));
const balanceGoal=g=>/balans|balance|vallen|fall|sturz|gleichgewicht/i.test(String(g||''));
// About how long one training takes (minutes): 5 min warm-up, about 45 s per set plus the rest after it.
const sessionMinutes=exercises=>5+(exercises||[]).reduce((a,e)=>a+(e.sets||0)*(45+(e.rest||0)),0)/60;
// What the member's health answers and age ask of a NEW training schema (also used by the practice coach).
function healthOf({health=null,age=null,goal=null,postpartum=null}={}){
 const h=health&&typeof health==='object'?health:{};
 return {strain:h.bp===true||h.heart===true||h.meds===true,mother:h.pregnant===true||!!postpartum,
  balance:(Number.isFinite(age)&&age>=65)||balanceGoal(goal),calm:Object.values(h).some(v=>v===true)||(Number.isFinite(age)&&age>=65)||!!postpartum};
}
function fitsChoices(kind,plan,{prefs=null,injury=null,health=null,age=null,goal=null,minutes=null,postpartum=null}={}){
 const out=[];
 if(kind==='training'&&Array.isArray(plan?.days)){
  const t=prefs?.training||{},W=['mon','tue','wed','thu','fri','sat','sun'],got=plan.days.map(d=>d.day);
  if(Array.isArray(t.weekdays)&&t.weekdays.length){if(got.length!==t.weekdays.length||W.filter(d=>got.includes(d)).join()!==t.weekdays.join())out.push('weekdays');}
  else if(Number.isSafeInteger(t.days)&&got.length!==t.days)out.push('days');
  const slugs=plan.days.flatMap(d=>(d.exercises||[]).map(e=>e.slug)),hs=healthOf({health,age,goal:goal??t.goal,postpartum});
  if(injury?.area&&LOAD_ZONE.test(injury.area))for(const s of slugs)if(isJump(s))out.push('jump:'+s);
  if(beginnerLevel(t.level))for(const s of slugs)if(isAdvanced(s))out.push('advanced:'+s);
  for(const s of slugs){
   if(isStretch(s))out.push('stretch:'+s);
   if(hs.strain&&(DIP.test(s)||HOLD.test(s)||HEAD_DOWN.test(s)||isJump(s)))out.push('strain:'+s);
   if(hs.mother&&(CRUNCH.test(s)||HOLD.test(s)||PRONE.test(s)||isJump(s)))out.push('postnatal:'+s);
  }
  if(hs.balance)for(const d of plan.days)if(!(d.exercises||[]).some(e=>isBalance(e.slug)))out.push('balance:'+d.day);
  const mins=Number.isSafeInteger(minutes)?minutes:Number.isSafeInteger(t.minutes)?t.minutes:null;
  if(mins)for(const d of plan.days){const m=sessionMinutes(d.exercises);if(m>mins*1.25+2)out.push('too_long:'+d.day);else if(m<mins*0.7)out.push('too_short:'+d.day);}
 }
 if(kind==='nutrition'&&Array.isArray(plan?.meals)){const m=prefs?.nutrition?.meals;if(Number.isSafeInteger(m)&&plan.meals.length!==m)out.push('meals');}
 return [...new Set(out)];
}
// Protein per day (kennis.txt): healthy 1.2-1.6 g/kg; muscle or strength 1.6-2.0; fat loss 1.6-2.2 on the goal weight
// (large overweight: about the weight at BMI 25); 65+ never below 1.2 g/kg; vegetarian or vegan about 10% higher.
// {min,max} in grams, or null when the body is unknown.
function proteinTarget(p,{goal=null,veg=false}={}){
 if(!known(p))return null;
 const g=String(goal||'').toLowerCase(),lose=/afval|lose|abnehm|cut/.test(g),build=/spier|muscle|muskel|bulk|aankom|sterk|strong|st(ä|a)rk|gain|zunehm/.test(g);
 const bmi25=Number.isFinite(p.height)&&p.height>0?Math.round(25*(p.height/100)**2):null;
 let ref=p.weight;
 if(bmi25&&p.weight>bmi25*1.2)ref=bmi25;
 if(lose&&Number.isFinite(p.target)&&p.target>=30&&p.target<ref)ref=p.target;
 const [a,b]=lose?[1.6,2.2]:build?[1.6,2.0]:[1.2,1.6],f=veg?1.1:1;
 return {min:Math.round(ref*a*f),max:Math.round(ref*b*f)};
}
const proteinOf=plan=>Math.round((plan?.meals||[]).reduce((s,m)=>s+(m.items||[]).reduce((t,i)=>t+(Number(i.protein)||0),0),0));
// Is this food name blocked by one of the excluded words (allergy, diet, dislike)? Same matcher as checkNutrition.
const blockedBy=(name,words)=>(words||[]).map(w=>String(w).trim().toLowerCase()).filter(Boolean).find(w=>matcher(w)(String(name).toLowerCase()))||null;
const AMS=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit'});
const monthKey=ms=>AMS.format(new Date(ms)).slice(0,7);
function left(doc,now){
 const u=doc?.ai?.used,same=u?.month===monthKey(now);
 return {training:Math.max(0,LIMIT.training-(same?u.training:0)),nutrition:Math.max(0,LIMIT.nutrition-(same?u.nutrition:0))};
}
// Intake allergy codes → Dutch words the nutrition check looks for in food names.
const ALLERGEN_WORDS=Object.freeze({peanut:['pinda'],peanuts:['pinda'],soy:['soja','tofu','tempeh','edamame'],milk:['melk','kaas','yoghurt','kwark','room','boter','skyr'],
 lactose:['melk','kaas','yoghurt','kwark','room','skyr'],gluten:['brood','pasta','tarwe','couscous','bulgur','spelt','rogge','gerst','beschuit','cracker','wrap','havermout'],
 wheat:['brood','pasta','tarwe','couscous','bulgur','spelt'],egg:['eieren','omelet','gekookt ei','roerei','spiegelei'],eggs:['eieren','omelet','gekookt ei','roerei','spiegelei'],
 nuts:['noten','amandel','walnoot','cashew','hazelnoot','pecan','pistache'],tree_nuts:['noten','amandel','walnoot','cashew','hazelnoot','pecan','pistache'],
 fish:['vis','zalm','tonijn','kabeljauw','makreel','haring','sardine','pangasius'],shellfish:['garnaal','garnalen','kreeft','krab','mossel','oester'],
 crustaceans:['garnaal','garnalen','kreeft','krab'],molluscs:['mossel','oester','inktvis'],sesame:['sesam','tahin','hummus'],celery:['selderij'],mustard:['mosterd'],lupin:['lupine']});
function allergyWords(codes){return [...new Set((Array.isArray(codes)?codes:[]).flatMap(c=>ALLERGEN_WORDS[String(c).toLowerCase()]||[String(c).toLowerCase()]))];}
module.exports=Object.freeze({fitsChoices,isJump,isAdvanced,isStretch,isBalance,healthOf,sessionMinutes,proteinTarget,proteinOf,blockedBy,ALLERGEN_WORDS,allergyWords,LIMIT,COST,T,FLOOR,STANDARD,checkTraining,checkNutrition,bmr,floorKcal,hardFloorKcal,firmCutMinKcal,monthKey,left,known});
