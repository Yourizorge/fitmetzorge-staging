'use strict';
// Youri AI-coach: hard safety limits, checked by the server whatever Claude says.
// Spec: docs/superpowers/specs/2026-12-19-ai-coach-design.md
const S=require('../member_v1/store.cjs');
const LIMIT=Object.freeze({training:3,nutrition:3}); // Youri 2026-12-22: 3 and 3 a month
const COST=Object.freeze({chat:1,adjust:1,training:5,nutrition:5,tracker:1});
const T=Object.freeze({sets:[1,6],reps:[1,30],rest:[15,300],days:[2,6],ownDays:[1,7],exercises:10,ownExercises:12});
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
  if(d.exercises.length>(own?T.ownExercises:T.exercises))problems.push('exercises:'+d.day);
  for(const e of d.exercises){
   if(!slugs.has(e.slug))problems.push('unknown_exercise:'+e.slug);
   if(!inRange(e.sets,T.sets))problems.push('sets:'+e.slug);
   const range=isTimed(e.slug)||e.sec===true?[1,120]:T.reps; // seconds for an exercise you hold, or one Youri put on time
   if(!inRange(e.reps.min,range)||!inRange(e.reps.max,range)||e.reps.min>e.reps.max)problems.push('reps:'+e.slug);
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
// Testronde 3 (2026-12-22): also the English and German food names, because Youri AI writes the schema in the member's
// language ("Chicken breast" for an English member who eats no meat), and "kip" as a group ("kip" alone missed "Kipfilet").
const MEAT=['vlees','kip','kipfilet','kippen','kipsat','kipdij','rund','varken','gehakt','ham','spek','kalkoen','worst','meat','chicken','beef','pork','bacon','turkey','sausage','mince','steak',
 'fleisch','hähnchen','hühnchen','huhn','rind','schwein','schinken','speck','pute','wurst','hackfleisch'];
const FISH=['vis','visfilet','vissticks','vissoep','viskoek','vispan','zalm','tonijn','kabeljauw','makreel','haring','sardine','pangasius','forel','tilapia','koolvis',
 'fish','salmon','tuna','cod','mackerel','herring','trout','fisch','lachs','thunfisch','kabeljau','makrele','hering','forelle'];
const CHICKEN=['kip','kipfilet','kippen','kipsat','kipdij','chicken','hähnchen','hühnchen','huhn'];
const DAIRY=['melk','kaas','yoghurt','kwark','room','skyr','karnemelk','milk','cheese','yogurt','yoghurt','quark','cream','milch','käse','joghurt','sahne'];
const GROUPS=Object.freeze({noten:['noot','noten','amandel','walnoot','cashew','hazelnoot','pecan','pistache','macadamia','paranoot','nuts','almond','walnut','hazelnut','nüsse','nuss','mandel','walnuss','haselnuss'],
 pinda:['pinda','peanut','erdnuss'],melk:[...DAIRY,'boter','butter'],lactose:DAIRY,
 zuivel:[...DAIRY,'boter','butter'],gluten:['brood','pasta','tarwe','couscous','bulgur','spelt','rogge','gerst','beschuit','cracker','wrap','bread','wheat','rye','barley','brot','nudeln','weizen','roggen','gerste'],
 ei:['ei','eieren','omelet','roerei','spiegelei','eiersalade','egg','eggs','omelette','eier','rührei','spiegelei'],vis:FISH,
 schaaldieren:['garnaal','garnalen','kreeft','krab','shrimp','prawn','prawns','lobster','crab','garnele','garnelen','hummer','krabbe'],soja:['soja','tofu','tempeh','edamame','soy','soya'],sesam:['sesam','tahin','hummus','sesame','tahini'],
 vlees:MEAT,kip:CHICKEN,meat:MEAT,fish:FISH,fleisch:MEAT,fisch:FISH,
 // Testronde 4: an English or German word also blocks the Dutch food name ("without chicken" kept "Kipfilet").
 chicken:CHICKEN,hähnchen:CHICKEN,hühnchen:CHICKEN,huhn:CHICKEN,salmon:['zalm','salmon','lachs'],lachs:['zalm','salmon','lachs'],zalm:['zalm','salmon','lachs'],
 tuna:['tonijn','tuna','thunfisch'],thunfisch:['tonijn','tuna','thunfisch'],tonijn:['tonijn','tuna','thunfisch'],cod:['kabeljauw','cod','kabeljau'],kabeljau:['kabeljauw','cod','kabeljau'],
 egg:['ei','eieren','omelet','roerei','spiegelei','eiersalade','egg','eggs','omelette','eier','rührei'],eggs:['ei','eieren','omelet','roerei','spiegelei','eiersalade','egg','eggs','omelette','eier','rührei'],
 eier:['ei','eieren','omelet','roerei','spiegelei','eiersalade','egg','eggs','omelette','eier','rührei'],dairy:[...DAIRY,'boter','butter'],milchprodukte:[...DAIRY,'boter','butter'],
 pork:['varken','ham','spek','pork','bacon','schwein','schinken','speck'],beef:['rund','beef','steak','rind'],mince:['gehakt','mince','hackfleisch'],hackfleisch:['gehakt','mince','hackfleisch'],gehakt:['gehakt','mince','hackfleisch']});
// Words that contain an allergen word but are not that food (pindakaas has no milk, kokosnoot is no tree nut).
const EXCEPT=Object.freeze({kaas:['pindakaas'],noot:['kokosnoot','nootmuskaat'],noten:['kokosnoten'],room:['roomboter'],boter:['pindaboter','notenboter','cacaoboter'],
 butter:['peanut butter','nut butter','cocoa butter','erdnussbutter','nussbutter','kakaobutter'],milk:['soy milk','oat milk','almond milk','coconut milk','rice milk'],
 milch:['sojamilch','hafermilch','mandelmilch','kokosmilch','reismilch'],nuts:['coconuts','nutmeg'],nuss:['kokosnuss'],nüsse:['kokosnüsse']});
const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function matcher(w){
 const words=GROUPS[w]||[w];
 const tests=words.map(x=>x.length<=3?(n=>new RegExp('(^|[^\\p{L}])'+esc(x)+'($|[^\\p{L}])','u').test(n)):(n=>{let m=n;for(const e of EXCEPT[x]||[])m=m.split(e).join(' ');return m.includes(x);}));
 return n=>tests.some(t=>t(n));
}
// Testronde 4: a sentence as food words ("without chicken and fish" -> chicken, fish; "geen kip en geen vis"; "ohne Hähnchen und Fisch").
const NEG=/^(?:(?:zonder|geen|niet|without|no|not|any|ohne|keine?[nms]?|nicht|please|graag|bitte|liever|rather|met|with|mit|my|mijn|meine?)\s+)+/i;
// Words after the food that are no food ("zonder kip en vis maken", "no fish in my lunch please").
// R11 security (2026-12-24, scan F4): this used to be one regex with a repeated group holding `.*`, which backtracked
// exponentially on hostile chat text with a \r (a frozen server). Now word by word, in linear time, with the same result:
// from the first word on, the words up to the end that are all TAIL_WORDS, or TAIL_WORDS followed by a preposition that
// still has a word after it (then everything after it goes too), are cut off. Each segment is first cut to SEG_MAX
// characters; \r, U+2028 and U+2029 count as spaces.
const TAIL_PREP=new Set(['in','op','bij','at','for','im','zum','beim','bei']);
const TAIL_WORDS=new Set(['maken','make','machen','doen','do','please','graag','bitte','alsjeblieft','pls','meer','more','mehr','erin','drin','eten','eat','essen','voortaan','anymore','svp']);
const SEG_MAX=60;
function cutTail(s){
 const words=[];for(const m of s.matchAll(/\S+/g))words.push({w:m[0],at:m.index});
 const n=words.length;let good=true; // good = words[i..] are TAIL_WORDS up to the end, or up to a preposition with a word after it
 let cut=-1;
 for(let i=n-1;i>=1;i--){const w=words[i].w;good=(TAIL_WORDS.has(w)&&good)||(TAIL_PREP.has(w)&&i<n-1);if(good)cut=i;}
 if(cut<0)return s;
 const prev=words[cut-1];return s.slice(0,prev.at+prev.w.length);
}
// A hard cut: a half word at the end stays, so an over-long segment never turns into a short (false) food word.
const capSeg=x=>x.length>SEG_MAX?x.slice(0,SEG_MAX):x;
const foodWords=text=>[...new Set(String(text||'').toLowerCase().replace(/[\r\u2028\u2029]/g,' ').split(/[,;\/\n.!?]|\s+(?:en|and|und|of|or|oder|&)\s+/)
 .map(x=>cutTail(capSeg(x.trim()).replace(NEG,'')).trim()).filter(x=>x.length>=2&&x.length<=40))];
const wordsOf=list=>[...new Set((list||[]).flatMap(w=>foodWords(w)))];
// protein ({min}, optional, Youri AI's NEW schemas for a member): the day may not be clearly below the protein target.
// Testronde 4 (Ingrid 67: 29 g fat at 1727 kcal): fat at least about 0.8 g/kg or 25% of the energy, the lower of the two.
const fatMin=(p,kcal)=>known(p)&&Number.isFinite(kcal)&&kcal>0?Math.round(Math.min(0.8*p.weight,kcal*0.25/9)):null;
const fatOf=plan=>(plan?.meals||[]).reduce((s,m)=>s+(m.items||[]).reduce((t,i)=>t+(Number(i.fat)||0),0),0);
function checkNutrition(plan,person,{low=false,protein=null,fat=false}={}){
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
 if(fat&&known(person)&&fatOf(plan)<fatMin(person,plan.kcal)*0.9)problems.push('fat_low');
 for(const w of wordsOf(person?.excluded)){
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
const isJump=slug=>JUMP.test(String(slug))||JUMP_NO.has(String(slug));
const isAdvanced=slug=>ADVANCED.test(String(slug));
const beginnerLevel=l=>/begin|anf(ä|a)nger/i.test(String(l||''));
// Browsertest nepklanten 2026-12-22 (Kees 67, bloeddruk + betablokkers; Sophie net bevallen): the schema must fit the person.
// Stretches are no sets x reps (they belong in the warm-up/cool-down advice); dips, long holds and head-down work not with
// high blood pressure, heart problems or that medication; no sit-ups/crunches, planks or lying on the belly when pregnant or
// recently given birth; balance work on every training day from 65 or with the goal "vallen voorkomen / balans".
const STRETCH=/(^|-)stretch(-|$)/;
const DIP=/(^|-)dips?(-|$)/;
const HOLD=/^(plank|high-plank|side-bridge|push-up-to-side-plank|wall-sit)$/;
const HEAD_DOWN=/(^|-)decline(-|$)|(^|-)handstand(-|$)|-feet-elevated$|-feet-on-an-exercise-ball$|(^|-)hyperextensions?(-|$)/;
const CRUNCH=/(^|-)(crunch|crunches|sit-up|sit-ups|jackknife|v-up|toe-touchers|heel-touchers|rollout|ab-roller|fallout|gorilla-chin|leg-raise|leg-pull-in|pull-in|leg-tucks|flutter-kicks|scissor-kick|mountain-climbers|russian-twists?|plate-twist|barbell-twist|full-twist|windmill|wood-chop|side-bend|side-bends)(-|$)/;
const PRONE=/^(superman|hip-circles-prone)$|-prone$|(^|-)prone-|(^|-)lying-face-down(-|$)/;
// Review r4 (2026-12-22): every one of the 898 catalog slugs was looked at once (script over oefeningen_v1/catalog.json);
// these are the ones the patterns above do not catch. Pregnant / after a birth: crunch and sit-up movements, lifting
// the legs, rotation or side bending under load, plank and support holds (hands and feet on the floor) and lying on
// the belly. High blood pressure / heart / beta-blockers: holding still (isometric), pressing hard with the breath held
// (strongman lifts, partial and band/chain max-effort lifts) and the head below the heart.
const POSTNATAL_NO=new Set(['ab-roller','air-bike','advanced-kettlebell-windmill','alternating-renegade-row','barbell-side-bend','bear-crawl-sled-drags',
 'bent-knee-hip-raise','bent-press','bottoms-up','butt-ups','cable-judo-flip','cocoons','downward-facing-balance','dumbbell-side-bend','elbow-to-knee',
 'exercise-ball-pull-in','flat-bench-leg-pull-in','flat-bench-lying-leg-raise','hanging-leg-raise','hanging-pike','inchworm','knee-hip-raise-on-parallel-bars',
 'kettlebell-turkish-get-up-lunge-style','kettlebell-turkish-get-up-squat-style','landmine-180-s','leg-pull-in','leg-raise','lower-back-curl',
 'medicine-ball-full-twist','one-arm-high-pulley-cable-side-bends','one-arm-medicine-ball-slam','otis-up','pallof-press-with-rotation','plate-twist',
 'russian-twist','cable-russian-twists','scissor-kick','seated-barbell-twist','seated-flat-bench-leg-pull-in','seated-leg-tucks','sledgehammer-swings',
 'smith-machine-hip-raise','spell-caster','spider-crawl','standing-cable-lift','standing-cable-wood-chop','supine-one-arm-overhead-throw',
 'supine-two-arm-overhead-throw','suspended-fallout','torso-rotation','weighted-ball-side-bend','wind-sprints','flutter-kicks','mountain-climbers',
 'one-half-locust','lying-prone-quadriceps','prone-manual-hamstring','lying-leg-curls','lying-t-bar-row','lying-cambered-barbell-row','incline-bench-pull',
 'dumbbell-incline-row','dumbbell-prone-incline-curl','barbell-curls-lying-against-an-incline','spider-curl','lying-high-bench-barbell-curl','lying-rear-delt-raise',
 'dumbbell-lying-rear-lateral-raise','lying-face-down-plate-neck-resistance','hyperextensions-back-extensions','hyperextensions-with-no-hyperextension-bench',
 'reverse-hyperextension','weighted-ball-hyperextension','hug-a-ball']);
const STRAIN_NO=new Set(['isometric-wipers','isometric-chest-squeezes','isometric-neck-exercise-front-and-back','isometric-neck-exercise-sides','superman',
 'one-half-locust','stomach-vacuum','downward-facing-balance','one-handed-hang','plate-pinch','lying-face-down-plate-neck-resistance','lying-face-up-plate-neck-resistance',
 'seated-head-harness-neck-resistance','atlas-stone-trainer','atlas-stones','keg-load','yoke-walk','tire-flip','log-lift','car-deadlift','rickshaw-carry',
 'rickshaw-deadlift','conan-s-wheel','sandbag-load','circus-bell','axle-deadlift','board-press','pin-presses','power-partials','rack-pulls','rack-pull-with-bands',
 'reverse-band-deadlift','reverse-band-sumo-deadlift','reverse-band-bench-press','reverse-band-box-squat','reverse-band-power-squat','deadlift-with-chains',
 'sumo-deadlift-with-chains','bench-press-with-chains','floor-press-with-chains','box-squat-with-chains','squat-with-chains','deficit-deadlift',
 'standing-toe-touches','inchworm','hanging-pike']);
// Plyometric drills the jump pattern does not catch by name.
const JUMP_NO=new Set(['double-leg-butt-kick','clock-push-up','drop-push','side-to-side-box-shuffle','single-leg-push-off','power-stairs']);
const postnatalNo=s=>CRUNCH.test(s)||HOLD.test(s)||PRONE.test(s)||isJump(s)||POSTNATAL_NO.has(s);
const strainNo=s=>DIP.test(s)||HOLD.test(s)||HEAD_DOWN.test(s)||isJump(s)||STRAIN_NO.has(s);
// Testronde 3 (Ingrid 67): balance work means standing balance (on one leg, on your toes, a balance board); a single-leg
// glute bridge lies on the floor and lunges are no beginner balance exercise, so they no longer count.
const BALANCE=new Set(['single-leg-balance','balance-board','step-up-with-knee-raise','dumbbell-step-ups','barbell-step-ups','kettlebell-one-legged-deadlift',
 'standing-calf-raises','standing-dumbbell-calf-raise','standing-barbell-calf-raise','rocking-standing-calf-raise','calf-raises-with-bands','balance-trainer-squat']);
// Exercises you hold (seconds, not repetitions): reps.min/max are SECONDS for these (testronde 3: "plank 4x8-12", "Balansbord 3x10-15").
const TIMED=new Set(['single-leg-balance','plank','high-plank','side-bridge','balance-board','wall-sit','downward-facing-balance','stomach-vacuum']);
const isTimed=slug=>TIMED.has(String(slug));
// A beginner from 65, or 65+ with high blood pressure/heart/medication: push-ups against the wall or the kitchen counter
// (incline-push-up), no lunges, split squats or single-leg floor work yet (testronde 3, Ingrid 67).
const FLOOR_PUSH=/(^|-)push-ups?(-|$)/,GENTLE_NO=/(^|-)(lunge|lunges|split-squat|split-squats|pistol)(-|$)|^single-leg-|^one-leg-|-one-leg-|^smith-single-leg/;
const advancedLevel=l=>/gevorderd|advanced|fortgeschritten/i.test(String(l||''));
const gymPlace=p=>/sportschool|gym|fitness/i.test(String(p||''));
const CATALOG=(()=>{try{return new Map(require('../oefeningen_v1/catalog.json').map(c=>[c.slug,c]));}catch{return new Map();}})();
const LOWER=new Set(['quadriceps','hamstrings','glutes']),UPPER=new Set(['chest','back','lats','shoulders','middle-back','triceps','biceps']);
const fullBodyDay=d=>{const m=(d?.exercises||[]).map(e=>CATALOG.get(e.slug)?.primary);return m.some(x=>LOWER.has(x))&&m.some(x=>UPPER.has(x));};
const DAY_ORDER=['mon','tue','wed','thu','fri','sat','sun'];
const nextTo=(a,b)=>{const i=DAY_ORDER.indexOf(a),j=DAY_ORDER.indexOf(b);return i>=0&&j>=0&&(Math.abs(i-j)===1||Math.abs(i-j)===6);};
const isBarbell=slug=>CATALOG.get(String(slug))?.equipment==='Barbell';
// The highest effort (0-10, "hoe zwaar voelt het") for this member, or null when there is no limit (testronde 3, Fleur after a birth:
// the schema says "not heavier than 7 of 10", so the training screen must not say "7 to 9"). Heart: 6; any other health yes, 65+ or after a birth: 7.
function maxRpe({health=null,age=null,postpartum=null}={}){
 const h=health&&typeof health==='object'?health:{};
 if(h.heart===true)return 6;
 return Object.values(h).some(v=>v===true)||(Number.isFinite(age)&&age>=65)||!!postpartum?7:null;
}
// Cut a text at a word (or sentence) end, never in the middle of a word (testronde 3: "20-30 seconden vas").
function cutText(t,n){const s=String(t??'').trim();if(s.length<=n)return s;
 const part=s.slice(0,n),dot=Math.max(part.lastIndexOf('. '),part.lastIndexOf('! '),part.lastIndexOf('? '));
 if(dot>=n*0.6)return part.slice(0,dot+1);
 const sp=part.lastIndexOf(' ');return (sp>0?part.slice(0,sp):part).replace(/[,;:s-]+$/,'')+'…';}
const isStretch=slug=>STRETCH.test(String(slug));
const isBalance=slug=>BALANCE.has(String(slug));
const balanceGoal=g=>/balans|balance|vallen|fall|sturz|gleichgewicht/i.test(String(g||''));
// About how long one training takes (minutes): 5 min warm-up, about 45 s per set plus the rest after it.
const sessionMinutes=exercises=>5+(exercises||[]).reduce((a,e)=>a+(e.sets||0)*(45+(e.rest||0)),0)/60;
// What the member's health answers and age ask of a NEW training schema (also used by the practice coach).
function healthOf({health=null,age=null,goal=null,postpartum=null}={}){
 const h=health&&typeof health==='object'?health:{};
 // R7: UNKNOWN health (no consent for the health answers, member_v1/gezondheid_toestemming.cjs) gets the careful standard:
 // no heavy straining and at most 7 of 10 (calm), as with high blood pressure; not the pregnancy rules.
 return {strain:h.bp===true||h.heart===true||h.meds===true||h.unknown===true,mother:h.pregnant===true||!!postpartum,
  balance:(Number.isFinite(age)&&age>=65)||balanceGoal(goal),calm:Object.values(h).some(v=>v===true)||(Number.isFinite(age)&&age>=65)||!!postpartum};
}
// The problems of one exercise for this member (also used by the practice coach to pick exercises).
function slugProblems(s,{prefs=null,injury=null,health=null,age=null,goal=null,postpartum=null,level=null}={}){
 const t=prefs?.training||{},hs=healthOf({health,age,goal:goal??t.goal,postpartum}),lv=t.level??level,out=[];
 if(injury?.area&&LOAD_ZONE.test(injury.area)&&isJump(s))out.push('jump:'+s);
 if(beginnerLevel(lv)&&isAdvanced(s))out.push('advanced:'+s);
 if(isStretch(s))out.push('stretch:'+s);
 if(hs.strain&&strainNo(s))out.push('strain:'+s);
 if(hs.mother&&postnatalNo(s))out.push('postnatal:'+s);
 if(Number.isFinite(age)&&age>=65&&(beginnerLevel(lv)||hs.strain)&&((FLOOR_PUSH.test(s)&&!/^(incline|wall)-push-up/.test(s))||GENTLE_NO.test(s)&&s!=='single-leg-balance'))out.push('gentle:'+s);
 return out;
}
// Review r4 (2026-12-22): an ADJUSTMENT of the current training schema skips the weekday, number-of-days and minutes checks,
// but never the health rules. Every exercise that is new compared with the current schema (or held for a different time)
// must fit the member: complaint (jump), blood pressure/heart/medication (strain), pregnant or after a birth (postnatal),
// gentle from 65 and holds in seconds (timed). Exercises already in the current schema (Youri's or the member's own) stay.
const HEALTH_CODE=/^(jump|strain|postnatal|gentle):/;
function adjustProblems(plan,current,{prefs=null,injury=null,health=null,age=null,goal=null,postpartum=null,level=null}={}){
 if(!Array.isArray(plan?.days))return [];
 const had=new Map();for(const d of current?.days||[])for(const e of d.exercises||[])(had.get(e.slug)||had.set(e.slug,[]).get(e.slug)).push(e);
 const out=[];
 for(const d of plan.days)for(const e of d.exercises||[]){
  const s=String(e?.slug),old=had.get(s)||[];
  if(!old.length)out.push(...slugProblems(s,{prefs,injury,health,age,goal,postpartum,level}).filter(x=>HEALTH_CODE.test(x)));
  if(isTimed(s)&&!(e.reps?.min>=10)&&!old.some(o=>o.reps?.min===e.reps?.min))out.push('timed:'+s);
 }
 return [...new Set(out)];
}
// Testronde 4 (Kees 67, home without equipment): "Omgekeerd roeien" needs a bar and "Opdrukken met handen verhoogd" a bench.
// Where the member trains decides what may be in a NEW schema: at home or outside without equipment only exercises with
// nothing at all (a wall, a door and a towel are fine: wall-push-up, towel-door-row), at home with dumbbells also dumbbells.
// The catalog says "Body Only" for some exercises that do need a bar, bench, step or ball: NEEDS_GEAR catches those.
const NEEDS_GEAR=/(^|-)(chin-ups?|inverted-row|pull-?ups?|pullups?|decline|dips?|incline|feet-elevated|exercise-ball|bench|hanging|step-ups?|glute-ham-raise|off-of-a-dumbbell|body-tricep-press|hyperextensions?)(-|$)/;
const gearOf=place=>{const p=String(place||'').toLowerCase();if(!p)return null;
 if(/sportschool|gym|fitness/.test(p))return null;
 if(/dumbbell|spullen|kurzhantel|hantel/.test(p))return 'dumbbell';
 if(/thuis|home|zuhause|zu hause|buiten|outdoor|drau(ß|ss)en|niets|zonder|without|ohne|no equipment/.test(p))return 'none';
 return null;};
function gearProblems(slugs,{prefs=null,place=null}={}){
 const g=gearOf(prefs?.training?.place)||gearOf(place);if(!g)return [];
 const ok=s=>{const e=CATALOG.get(s)?.equipment;return !NEEDS_GEAR.test(s)&&(e==='Body Only'||g==='dumbbell'&&e==='Dumbbell');};
 return [...new Set((slugs||[]).map(String).filter(s=>CATALOG.has(s)&&!ok(s)).map(s=>'gear:'+s))];
}
function fitsChoices(kind,plan,{prefs=null,injury=null,health=null,age=null,goal=null,minutes=null,postpartum=null,level=null,place=null}={}){
 const out=[];
 if(kind==='training'&&Array.isArray(plan?.days)){
  const t=prefs?.training||{},W=['mon','tue','wed','thu','fri','sat','sun'],got=plan.days.map(d=>d.day);
  if(Array.isArray(t.weekdays)&&t.weekdays.length){if(got.length!==t.weekdays.length||W.filter(d=>got.includes(d)).join()!==t.weekdays.join())out.push('weekdays');}
  else if(Number.isSafeInteger(t.days)&&got.length!==t.days)out.push('days');
  const slugs=plan.days.flatMap(d=>(d.exercises||[]).map(e=>e.slug)),hs=healthOf({health,age,goal:goal??t.goal,postpartum});
  for(const s of slugs)out.push(...slugProblems(s,{prefs,injury,health,age,goal,postpartum,level}));
  out.push(...gearProblems(slugs,{prefs,place}));
  // An exercise you hold is given in seconds (at least 10), never as 8-12 repetitions.
  for(const d of plan.days)for(const e of d.exercises||[])if(isTimed(e.slug)&&!(e.reps?.min>=10))out.push('timed:'+e.slug);
  if(hs.balance)for(const d of plan.days)if(!(d.exercises||[]).some(e=>isBalance(e.slug)))out.push('balance:'+d.day);
  // No full body on two days in a row (about 48 hours for a muscle group): upper/lower or push/pull/legs then.
  const days=[...plan.days].sort((a,b)=>W.indexOf(a.day)-W.indexOf(b.day));
  const pairs=days.slice(1).map((b,i)=>[days[i],b]);if(days.length>2)pairs.push([days.at(-1),days[0]]); // sun -> mon of the next week
  for(const [a,b] of pairs)if(nextTo(a.day,b.day)&&fullBodyDay(a)&&fullBodyDay(b))out.push('full_body_in_a_row:'+b.day);
  // Advanced in the gym: the basic barbell lifts (squat, bench press, deadlift, row, press), unless they do not want a barbell.
  if(advancedLevel(t.level??level)&&gymPlace(t.place??place)&&!/stang|barbell|langhantel/i.test(String(t.dislikes||''))&&!slugs.some(isBarbell))out.push('barbell_basics');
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
const blockedBy=(name,words)=>wordsOf(words).find(w=>matcher(w)(String(name).toLowerCase()))||null;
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
module.exports=Object.freeze({gearProblems,gearOf,NEEDS_GEAR,fitsChoices,adjustProblems,slugProblems,POSTNATAL_NO,STRAIN_NO,JUMP_NO,isTimed,TIMED,maxRpe,cutText,advancedLevel,gymPlace,fullBodyDay,isBarbell,nextTo,isJump,isAdvanced,isStretch,isBalance,healthOf,sessionMinutes,proteinTarget,proteinOf,fatMin,fatOf,blockedBy,foodWords,ALLERGEN_WORDS,allergyWords,LIMIT,COST,T,FLOOR,STANDARD,checkTraining,checkNutrition,bmr,floorKcal,hardFloorKcal,firmCutMinKcal,monthKey,left,known});
