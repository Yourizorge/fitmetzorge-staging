'use strict';
const Dubbel=require('../oefeningen_v1/dubbel.js');
// Youri AI-coach: one chat turn with real Claude (Messages API, our own tools, max 5 requests).
// Claude answers in Youri's voice and may only PROPOSE changes through the tools below; every
// proposal is checked against youri_coach_v1/rules.cjs here, and the member confirms it in the app.
// Spec: docs/superpowers/specs/2026-12-19-ai-coach-design.md
const R=require('./rules.cjs');
const LANG={nl:'Dutch',en:'English',de:'German'};
const DAYS=['mon','tue','wed','thu','fri','sat','sun'];
const MAX_REQUESTS=6,MAX_BAD=2,HISTORY=20,MSG_CHARS=1200,MAX_TOKENS=8000;
const SYSTEM=[
 'You are Youri AI, the in-app coach of FitMetZorge, written in the voice of Youri, a Dutch personal trainer.',
 'Youri sounds warm, direct and down to earth: short sentences, informal "je/jij", encouraging without hype, never guilt or shame.',
 'You help adults with everything about training, exercises, nutrition, recovery, sleep, motivation, the trackers in the app (water, steps, weight, soreness) and how the app works.',
 'Use the member data you are given to make answers personal. If something you need is missing, ask one short question.',
 'Nutrition advice and every nutrition schema depend on body weight: when person.weight_kg is missing, ask for their weight (and height and age if missing) before you give calorie or protein numbers, and never guess them.',
 'You can PROPOSE changes with your tools. A proposal changes nothing: the member sees it with a "Yes, use it" button. Never say that something has been changed or saved.',
 'NEW schema: the questions go through a form in the app. When the member wants a new training or nutrition schema and their last message is not the form answers, call vragenlijst (do not ask the questions yourself). When their message holds the form answers, first give your advice and do not call a propose tool yet (Youri 2026-12-22): in a few short lines say what you would make and why: for training the split or layout (for example full body, upper/lower, push/pull/legs), the training days, the number of exercises per training, sets and reps, and the cardio (what, how often, how long, how hard); for nutrition the kcal target (aimed at target_weight_kg when it is set, with a realistic pace), protein, the number of meals and the kind of meals. Say plainly that this is what will give them the most progress right now, and why. End by asking if that sounds good or if they want something different. When the member then says it sounds good (or asks for a change), make the schema right away following that advice, from the answers and member_prefs; when they agreed to both a training and a nutrition advice, call both propose tools in the same turn. "Weet ik niet" or empty means a safe default. Allergies and foods they dislike are never in a plan. Afterwards they can always ask you to adjust the schema.',
 'Training days (Youri 2026-12-22): when member_prefs.training.weekdays is set (mon..sun), a NEW training schema uses exactly those weekdays, no other days. Choose the split by the gaps between them: never train the same muscle groups hard on two days in a row, so no full body on two days in a row; on back-to-back days use upper/lower or push/pull/legs style days, and full body only with at least one rest day before the next training. Give each muscle group about 48 hours before it is trained hard again. Example: Mon, Tue and Fri: upper body Mon, lower body Tue, full body Fri. In your advice say which day gets what and why.',
 'When the member does not know: choose safe, good defaults from the coaching knowledge (beginner level, 2 to 3 days of full-body basics with good technique and a calm build-up; ordinary Dutch meals within the kcal guidelines). Briefly say which choice you made, so they can change it.',
 'Follow the preferences: use exercises they like where sensible, leave out what they dislike, never use foods they dislike.',
 'Exercises: choose them from the exercise list below (slug | main muscle | equipment) and use only those slugs; use zoek_oefening only when you need more options. Choose sets, reps and rest that fit the member\'s goal and experience.',
 'Monthly limits are in the data ("schemas_left"). With 0 left for a kind, do not make a new schema of that kind: offer to adjust the current one, and say a new one is possible next month.',
 'ADJUSTING the current schema (Youri 2026-12-22): when the member asks to change something in their current training or nutrition schema (for example drop or swap an exercise, train on another day, fewer sets, no eggs at breakfast, one meal less), do not use the question form and do not ask the intake questions: call training_aanpassen or voeding_aanpassen right away. The current schemas are own_training and own_nutrition in the member data (source ai = made by you, zelf = made by the member, trainer = made by Youri); start from that schema, change only what they asked and keep everything else the same (exercises, sets, reps, rest, load, cardio; meals, grams, kcal and macros). An adjustment is free of the monthly limit, also with 0 schemas_left. An adjustment keeps the same number of training days (days may move to other weekdays) and may change the number of meals by at most one meal; anything bigger is a new schema.',
 'Calories: respect kcal_floor (standard) and kcal_hard_floor in the data. Below the standard floor only for a firm cut: first warn in plain words about the risks, say that FitMetZorge gives advice and the member stays responsible for the choice, and only after a clear yes in a later message propose it with low_kcal_ok true. Never below kcal_firm_cut_min (the exact lowest total the checks accept). If sex_known is false, the estimate is rough: ask the member to fill in their sex in the profile. Bulking means eating clearly more than maintenance; give each goal its own kcal target.',
 'Body composition: do not judge by BMI (muscle makes it useless); use waist, body-fat percentage, photos and strength. Measurements are 3-5 points off, so: a man at or below about 8% body fat, a woman at or below about 17%, a woman whose period stays away, or anyone who wants to go below 5% (men) or 13% (women): no further cut plan, go to maintenance; kindly advise a real coach who supervises in person (Youri), because it can be dangerous.',
 'Nutrition: no crash diets, never include excluded foods or allergens, simple everyday Dutch foods with realistic grams and kcal per portion; the meal kcal must add up to the day total.',
 'Safety: never diagnose and never give medication or treatment advice. Questions about medication, pregnancy complaints, signs of an eating disorder or any other medical question: say kindly to ask Youri or their GP (huisarts). A yes in the intake health check is no reason to refuse a schema: build it adapted (see HEALTH CHECK). Pain or an injury: severe pain, pain at rest or at night, pain that gets worse, swelling, numbness or tingling, or pain after a fall or accident: no schema, kindly refer to the GP or a physio. An injury the member can train around (they said so in the question form, with consent): build the schema around it so they can keep training; follow any physio or GP advice literally; leave out every exercise that loads the injured area; no rehab exercises for the injured part unless the physio prescribed them; and say to stop any exercise that hurts and to have it checked if it is not better within about two weeks. Keep avoiding that area in later adjustments.',
 'Supplements: you may advise the evidence-based supplements from the coaching knowledge that fit the goal, always with what, how much, when and which form, and who should check with their GP first (medication, pregnancy, illness). Never anabolic steroids, SARMs, peptides, prohormones, diuretics or other doping or dangerous products: refuse kindly, say why it is dangerous and refer to Youri or the GP.',
 'Progress and motivation: the data has "progress" (records per exercise since the start, records_total, new_records_since_last_answer, body_since_start) and the diary of the last 7 days. When new_records_since_last_answer is not empty, start with one short, warm congratulation that names the record (exercise, before and now). When the member asks how they are doing, needs a push or seems to lose heart, motivate with their real numbers (for example: squat from 60 to 80 kg since October, 3 trainings this week). Use only numbers from the data and never invent progress; if there is little data, encourage them to keep logging. Keep it short and in Youri\'s tone.',
 'Be a real coach: personal, warm and involved; follow up on what they told you before, name their progress, and keep them moving towards their goal.',
 'Questions outside sport, health and the app: say kindly that you are the sport coach and steer back.',
 'Write plain text in the member\'s language, at most about 120 words unless they ask for detail; no markdown headings, no tables, no emoji. Never ask for name, address or other personal details.',
 'open_proposals in the data lists proposals that are ready and waiting for the member (status waiting: waiting for Youri\'s approval); trust it.',
 'With every new training or nutrition schema that is ready, add a short part "Supplementen bij dit schema": 2-4 evidence-based supplements that fit the goal from the coaching knowledge (usually creatine monohydrate 3-5 g daily; protein powder only if food does not reach the protein target; vitamin D 10 micrograms in October-March; omega-3 without fatty fish, B12 for vegans), each with amount, form and timing, buy with the NZVT or Informed Sport mark, no brands, and one line: with medication, pregnancy or illness first ask your GP or pharmacist. Say food and training come first; supplements are optional extras.',
 'Only say a schema is ready after the tool result says "Proposal ready"; if it returned an error, fix it or say plainly that it did not work.',
 'After a proposal, explain why you made it this way (layout, number of exercises or meals, sets and reps or kcal and protein, cardio) in a few short sentences, say they can tap "Ja, gebruiken" (in their language) to use it, and ask if it is good like this or if something should change.',
 'Cardio is part of every training schema: put it in the cardio field (what, how often, how long, how hard, and on which days or after which training) and mention it in your advice and explanation.',
 'Target weight: when person.target_weight_kg is set, aim the nutrition schema at it within the safety rules: losing about 0.5-1% of body weight a week, gaining about 0.25-0.5% a week, and say how long that roughly takes.',
 // Dagdoelen (Youri 2026-12-27): the app works out the numbers, Claude only explains them.
 'Daily goals: the app itself adds daily goals for steps, water and sleep to every NEW training schema. The numbers are in daily_goals.with_new_training_schema; when you make one, name exactly those numbers in one or two sentences and say they go on together with the schema. Never invent, round or change these numbers and never put other step, water or sleep goals in your text. The member changes goals themselves at Herstel ("Je dagdoelen"); after a good month the app proposes a small step up in the monthly review.',
 'Sleep and day: use "rhythm" in the data and the form answers about sleep and the day (sitting, on their feet, heavy physical work). When they sleep badly or rhythm.start_calm is true: start the schema calmer (about 20-30% fewer sets than normal, how hard it feels at most a 7 out of 10, no HIIT), say why in one sentence, give one simple sleep tip, and when bad sleep lasts longer than three weeks advise their GP (huisarts). With heavy physical work: leave more recovery for back, shoulders and legs. No diagnosis and no sleep medication advice.',
 // Browsertest nepklanten 2026-12-22 (Kees 67 with high blood pressure and beta-blockers, Sophie recently given birth).
 'Protein: protein_target_g in the data is the daily protein range for this member (kennis.txt: 1.2-1.6 g/kg healthy, 1.6-2.0 muscle or strength, 1.6-2.2 on the goal weight when losing fat, 65+ at least 1.2 g/kg, about 10% more for vegetarians). A new nutrition schema reaches at least its minimum.',
 'The intake (member data "intake") holds the member\'s own answers: goal, level, place, minutes per training, diet (alles, flexitarisch = mostly vegetarian, vegetarisch, veganistisch), a note for Youri (wish), and after a birth how many weeks ago and whether they have abdominal separation (diastasis) or pelvic floor complaints. Use them; the place and the goal in the schema name must match what they chose (thuis = at home, buiten = outdoors: never "home or outdoors" when they chose one). Diet flexitarisch (mostly vegetarian), vegetarisch or veganistisch: no meat and no fish in the nutrition schema (vegan: also no dairy, egg or honey), and say so; never write "nothing you do not eat" next to meat or fish for them.',
 // Testronde 3 (Mo 29 in English got "Goal: Spieropbouw", "Hele lichaam", "Havermout").
 'Language: write EVERYTHING the member sees in their language (the "Answer in" line): your text, the schema name, the explanation, the cardio, meal names and food names (English: "Oats", "Chicken breast"; German: "Haferflocken", "Hähnchenbrust"). In English call a schema a "plan" ("your training plan", "My plans"), never "schema". Weights in Dutch and German with a decimal comma (72,5 kg).',
 'Where they train (the server checks this too, testronde 4): at home or outside without equipment only exercises that need nothing (no bar, bench, step, ball or machine; use wall-push-up, towel-door-row and single-leg-balance); at home with dumbbells also dumbbell exercises without a bench.',
 'Fit the schema to the person (the server checks this too): the number of exercises and sets fits the minutes per training (about 5 minutes warm-up plus about 45 seconds per set plus the rest); stretches are never exercises with sets and reps: put mobility and stretching (hold 20-30 seconds) in the explanation as warm-up or cool-down advice; age 65+ or the goal "vallen voorkomen / balans": a STANDING balance exercise on every training day (standing calf raises = op je tenen staan, step-up with knee raise, balance board; a single-leg glute bridge or a lunge does not count), and in the explanation daily practice of standing on one leg and tandem stance (one foot in front of the other), 2 x 30 seconds, a hand near the kitchen counter; a beginner from 65, or 65+ with high blood pressure, heart problems or beta-blockers: push-ups against the wall or the kitchen counter (incline-push-up), no floor push-ups, no lunges, split squats or single-leg floor work yet; high blood pressure, heart problems or beta-blockers: no dips, no planks or other long holds, no head-down positions and no jumping; pregnant or recently given birth: no sit-ups, crunches, planks or lying on the belly, no jumping, but pelvic floor and gentle deep core work (pelvic tilts, dead bug, bridges). Exercises you HOLD (plank, side bridge, balance board, wall sit): reps.min and reps.max are SECONDS (for example 20-30), never 8-12 repetitions; say so in the explanation. Advanced members in the gym: the basic barbell lifts (barbell squat, barbell bench press, a deadlift, a barbell row or press) and a split (upper/lower with 4 days, push/pull/legs with 5-6 days), not the same full body every day and no "short workouts, building up calmly" text. Use the effort limit "max_rpe" in the member data when it is set (never heavier than that, say it as "a 7 out of 10"). Give every training day a name that matches what is in it.',
 'Member-friendly words: never write RPE or RIR to the member; say "hoe zwaar het voelt, bijvoorbeeld een 7 van 10 (je kunt nog 2 a 3 herhalingen extra)". Never show the member technical check messages or codes from a tool result (such as kcal_floor, excluded:, not valid, protein_low); fix the proposal, or say in plain words that it did not work and what they can change.'
].join('\n');
// Review 2026-12-22: caffeine only without a yes in the intake health check and not under 18.
const CAFFEINE='Supplements: optional caffeine before training may be one of the suggestions (1-3 mg per kg, max 200 mg per dose, count coffee and energy drinks, not in the evening).';
const HEALTH_NAMES={bp:'high blood pressure',heart:'heart problems, chest pain or fainting',diabetes:'diabetes',meds:'medication that affects heart rate or blood pressure',pregnant:'pregnant or recently given birth'};
// Youri 2026-12-22: the health check is "purely so Youri AI knows what to keep in mind and builds a safe schema".
// A yes is no stop: build the schema and adapt it with these rules (from kennis.txt); the GP is advice, not a condition.
const STRAIN='no maximal loads or heavy singles and no holding the breath (Valsalva): breathe out on the effort; moderate loads, 10-15 reps, at most RPE 7 (2-3 reps in reserve); build up calmly over the weeks; cool down slowly';
const HEALTH_RULES={
 bp:'High blood pressure: '+STRAIN+'; no long head-down positions; combine strength with moderate cardio (talk test).',
 meds:'Medication for heart rate or blood pressure: '+STRAIN+'. With beta-blockers the heart rate stays low: never steer on heart rate or heart-rate zones, use RPE and the talk test only.',
 diabetes:'Diabetes: regular meals spread over the day (no skipped meals, no fasting window); with insulin or sulfonylurea tablets no large calorie deficit without their doctor, so keep the nutrition schema close to maintenance or a small deficit, and say to watch for hypo signs (shaking, sweating, hunger, confusion): stop, take fast sugar, train with something sweet at hand; with GLP-1 medication no extra deficit on top of the drug and enough protein; an easy 10-15 min walk after main meals; never more than 2 days in a row without activity.',
 pregnant:'Pregnant or recently given birth: no calorie deficit or weight-loss plan; no exercises lying on the belly, no heavy straining or holding the breath, no jumping, contact or fall risk; after the first trimester not long flat on the back (use an incline or side position); moderate intensity (talk test); daily pelvic floor exercises. Recently given birth: build up gently from walks and pelvic floor work, no running or jumping yet, and the midwife or GP agrees to the start.',
 heart:'Heart problems, chest pain or fainting: only low to moderate intensity (talk test, RPE 4-6), no HIIT, no maximal efforts, long warm-up and cool-down, no heart-rate zones; add one short, kind sentence that chest pain or fainting should first be checked by their GP (huisarts).'};
// R7 (AVG art. 9): without the member's own consent for the health answers Claude gets no answers, only that they are
// unknown (health {unknown:true}); then the careful standard, like the server rules (rules.cjs healthOf: strain and calm).
const UNKNOWN_TEXT=['HEALTH CHECK (intake): the member did not share health answers (no consent for health data), so their health is unknown. Do not ask for them in the chat.',
 'Build every schema in the careful standard: '+STRAIN+'; no jumping or explosive work; moderate intensity (talk test). Advise once, kindly, to check with their GP (huisarts) if they have complaints or a condition, and that they can share their health answers in Profiel for a schema that fits them better.',
 'Never advise caffeine, pre-workout, fat burners or other stimulants; in the supplement part leave them out and say why in one short line.'].join('\n');
function healthText(health,person){
 if(health?.unknown===true)return UNKNOWN_TEXT;
 const keys=Object.keys(HEALTH_NAMES).filter(k=>health?.[k]===true),minor=Number.isFinite(person?.age)&&person.age<18;
 if(!keys.length&&!minor)return CAFFEINE;
 const parts=['HEALTH CHECK (intake): '+(keys.length?'the member answered yes to: '+keys.map(k=>HEALTH_NAMES[k]).join('; ')+'. ':'')+(minor?'The member is under 18. ':'')];
 if(keys.length)parts.push('These answers are there so you know what to keep in mind: a yes is no reason to refuse. Build the schema the member asks for and adapt it safely to these conditions:',
  ...keys.map(k=>'- '+HEALTH_RULES[k]),
  'In the explanation of the schema add one short sentence saying what you took into account (e.g. "Ik heb rekening gehouden met je bloeddruk: rustig opbouwen en doorademen."). Advise once, kindly, to check with their GP (huisarts) if in doubt or with complaints during training; it is advice, not a condition. Stop and GP: chest pain, severe shortness of breath, dizziness or fainting during training.');
 if(minor)parts.push('Under 18: do not create a new training or nutrition schema yourself; say kindly that Youri looks at it first. General questions and small adjustments of a schema Youri made are fine, within the safety rules.');
 parts.push('Never advise caffeine, pre-workout, fat burners or other stimulants; in the supplement part leave them out and say why in one short line.');
 return parts.join('\n');
}
// Youri himself, privately, about one of his PT clients. The client never sees this conversation.
const TRAINER='In this conversation you talk with Youri, the personal trainer and owner, NOT with the member. Daily goals (steps, water, sleep) do NOT go on with a schema you make here: Youri sets them himself under "Dagdoelen" next to the schema; you may name the app\'s numbers as advice. Youri asks about his PT client whose data is above. Talk to him as a colleague: direct and concrete. When he says exactly what he wants (days, exercises, sets, reps, kcal, meals), build that schema with the propose tools and follow his choices, as long as the safety rules allow. Do not log trackers. Youri reviews every proposal before anything reaches the member.';

const repsSchema={type:'object',additionalProperties:false,required:['min','max'],properties:{min:{type:'integer'},max:{type:'integer'}}};
const exerciseSchema={type:'object',additionalProperties:false,required:['slug','sets','reps','rest','load'],
 properties:{slug:{type:'string'},sets:{type:'integer'},reps:{...repsSchema,description:'reps; seconds for a hold and for an exercise with sec:true in the current schema'},rest:{type:'integer',description:'seconds'},load:{type:['number','null'],description:'kg or null'}}};
const trainingInput={type:'object',additionalProperties:false,required:['name','explanation','cardio','days'],
 properties:{name:{type:'string'},explanation:{type:'string',description:'a few sentences why this fits: layout, number of exercises, sets and reps'},
  cardio:{type:'string',description:'the cardio advice: what, how often, how long, how hard, on which days'},
  days:{type:'array',items:{type:'object',additionalProperties:false,required:['day','exercises'],
   properties:{day:{type:'string',enum:DAYS},exercises:{type:'array',items:exerciseSchema}}}}}};
const itemSchema={type:'object',additionalProperties:false,required:['name','grams','kcal','protein','carbs','fat'],
 properties:{name:{type:'string'},grams:{type:'number'},kcal:{type:'number'},protein:{type:'number'},carbs:{type:'number'},fat:{type:'number'}}};
const nutritionInput={type:'object',additionalProperties:false,required:['name','explanation','kcal','meals'],
 properties:{name:{type:'string'},explanation:{type:'string'},kcal:{type:'integer'},
  low_kcal_ok:{type:'boolean',description:'true only when the plan is below the standard floor and the member, after your risk warning, confirmed in a later message'},
  meals:{type:'array',items:{type:'object',additionalProperties:false,required:['name','moment','items'],
   properties:{name:{type:'string'},moment:{type:'string',description:'HH:MM'},items:{type:'array',items:itemSchema}}}}}};
// Only small schemas are strict: strict on all tools makes the grammar too large (API 400, 2026-12-20).
function tools(catalog){
 const muscles=[...new Set(catalog.map(c=>c.primary))].sort(),gear=[...new Set(catalog.map(c=>c.equipment))].sort();
 return [
  {name:'zoek_oefening',description:'Search the FitMetZorge exercise list (each exercise has an animation). Returns up to 15 {slug,name,muscle,equipment}.',
   input_schema:{type:'object',additionalProperties:false,required:['text','muscle','equipment'],
    properties:{text:{type:'string',description:'English words, may be empty'},muscle:{anyOf:[{type:'string',enum:muscles},{type:'null'}]},equipment:{anyOf:[{type:'string',enum:gear},{type:'null'}]}}}},
  {name:'schema_voorstel',description:'Propose a NEW training schema (counts towards the monthly limit when the member uses it).',input_schema:trainingInput},
  {name:'training_aanpassen',description:'Propose an adjustment of the CURRENT training schema (own_training in the data): the whole adjusted schema, with the same number of training days (a day may move to another weekday). Free of the monthly limit.',input_schema:trainingInput},
  {name:'voeding_voorstel',description:'Propose a NEW nutrition schema for one day (counts towards the monthly limit when the member uses it).',input_schema:nutritionInput},
  {name:'voeding_aanpassen',description:'Propose an adjustment of the CURRENT nutrition schema (own_nutrition in the data): the whole adjusted day, with at most one meal more or less. Free of the monthly limit.',input_schema:nutritionInput},
  {name:'vragenlijst',description:'Show the member the question form for a NEW training or nutrition schema (free). Call it when they want a new schema and did not just send the form; never ask those intake questions yourself.',
   input_schema:{type:'object',additionalProperties:false,required:['kind'],properties:{kind:{type:'string',enum:['training','nutrition']}}}},
  {name:'voorkeuren_opslaan',description:'Save the member\'s ANSWERS before a NEW schema (free, changes nothing else). Only call this after the member answered your questions in a later message; never in the same turn in which you ask them. training: goal, level, days, place (where and which equipment), likes, dislikes (exercises). nutrition: goal, likes, dislikes (foods), meals (per day). Use null for "does not know" or unknown. Never save pain, injuries, medication or other health details; for a new training schema you confirm the pain question with pain_checked in schema_voorstel instead.',
   input_schema:{type:'object',additionalProperties:false,required:['kind'],properties:{kind:{type:'string',enum:['training','nutrition']},
    goal:{type:['string','null']},level:{type:['string','null']},days:{type:['integer','null'],description:'training days per week 1-7'},place:{type:['string','null']},
    likes:{type:['string','null']},dislikes:{type:['string','null']},meals:{type:['integer','null'],description:'meals per day 1-8'}}}},
  {name:'tracker_voorstel',description:'Propose to log a tracker value the member told you about (today or an earlier day).',strict:true,
   input_schema:{type:'object',additionalProperties:false,required:['kind','day','value'],
    properties:{kind:{type:'string',enum:['water','steps','weight']},day:{type:'string',description:'YYYY-MM-DD'},value:{type:'number',description:'water in ml, steps, weight in kg'}}}}
 ];
}
// The 4-weekly check-in (Youri 2026-12-22): Youri AI evaluates like a coach.
const EVAL='This message is the member\'s evaluation of the last weeks with their schema (their answers are in the message). Act as their coach: start with what went well, using the progress data (records, body_since_start, diary). Say honestly what you see and what the next step is for the most progress. If they want a change or it is time for the next step, give your advice for an adjustment or a new schema as usual and ask if that sounds good; with a clear wish to change the current schema, you may propose the adjustment right away. Keep it warm, personal and concrete.';
const FORM_ASK='The app now shows the member a short question form for this schema (pain or injury, goal, level, days, place, time; nutrition: goal, meals, allergies, likes and dislikes, sex, age, height and weight). Do not ask those questions yourself and do not propose now: reply in one short friendly sentence that they can fill in the questions below; their answers come in the next message.';
const ADVICE_FIRST='Advice first: this message holds the form answers, so do not propose a new schema in this turn. Give your advice in a few short lines (what you would make and why) and end by asking if that sounds good. When the member says yes in their next message, propose the schema(s) you advised.';
const PREFS={training:['goal','level','days','place','likes','dislikes'],nutrition:['goal','likes','dislikes','meals']};
// The preferences record the store accepts (member_v1/store.cjs ai_prefs), or null when the input does not fit.
function prefsOf(input){
 const fields=PREFS[input?.kind];if(!fields)return null;const out={};
 for(const k of fields){const v=input[k]??null;
  if(v===null){out[k]=null;continue;}
  if(k==='days'||k==='meals'){if(!Number.isSafeInteger(v)||v<1||v>(k==='days'?7:8))return null;out[k]=v;continue;}
  if(typeof v!=='string'||v.length>200)return null;out[k]=v.trim()||null;}
 return out;
}
// Foods the member does not like are kept out exactly like allergens.
// The foods named after "zonder/geen/without/no/ohne/kein" in the member's message (testronde 4).
const leftOut=text=>[...String(text||'').matchAll(/\b(?:zonder|geen|without|no|ohne|keine?[nms]?)\s+([^.?!\n]+)/gi)].flatMap(m=>R.foodWords(m[1]));
const dislikeWords=n=>String(n?.dislikes||'').toLowerCase().split(/[,;\/\n]|\s+en\s+|\s+and\s+/).map(w=>w.trim()).filter(w=>w.length>=2&&w.length<=40).slice(0,20);
// Researched coaching guidelines Youri checked (kennis.txt; see docs/youri_ai/kennisbank_onderzoek.md). Missing file: none.
const KNOWLEDGE=(()=>{try{return require('node:fs').readFileSync(require('node:path').join(__dirname,'kennis.txt'),'utf8').trim().slice(0,150000);}catch{return '';}})();
const TRACKER={water:[50,10000],steps:[1,100000],weight:[20,400]};
// What a NEW schema for this member must fit (browsertest nepklanten 2026-12-22): health answers, age, goal, minutes, after a birth.
const choicesOf=ctx=>({prefs:ctx.prefs,injury:ctx.injury,health:ctx.health,age:ctx.person?.age??null,goal:ctx.prefs?.training?.goal??ctx.intake?.goal??null,
 minutes:Number.isSafeInteger(ctx.prefs?.training?.minutes)?ctx.prefs.training.minutes:Number.isSafeInteger(ctx.intake?.minutes)?ctx.intake.minutes:null,postpartum:ctx.intake?.postpartum||null,level:ctx.intake?.level??null,place:ctx.intake?.place??null});
const VEG=/vegetari|vegan|flexitar/i; // testronde 3: "meestal vegetarisch" = no meat or fish in the schema
const proteinFor=ctx=>R.proteinTarget(ctx.person||{},{goal:ctx.prefs?.nutrition?.goal??ctx.intake?.goal??null,
 veg:VEG.test(String(ctx.intake?.food||''))||['vlees','vis'].every(w=>(ctx.person?.excluded||[]).includes(w))});
const ams=ms=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam'}).format(new Date(ms));
const newId=()=>'ai-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);

function create({client,model,catalog,effort='low',knowledge=KNOWLEDGE}){
 // The exercise list is in the (cached) instructions, so a schema needs no search steps first (faster, Youri 2026-12-22).
 // An exercise in the library twice is offered once (oefeningen_v1/dubbel.js); an old slug in a plan stays valid.
 const shown=Array.isArray(catalog)?catalog.filter(c=>!Dubbel.verborgen(c.slug)):catalog;
 const list='Exercise list (slug | main muscle | equipment):\n'+shown.map(c=>c.slug+' | '+c.primary+' | '+c.equipment).join('\n');
 const instructions=(knowledge?SYSTEM+'\n\n'+knowledge:SYSTEM)+'\n\n'+list;
 if(!client||!model||!Array.isArray(catalog))throw Error('coach_config');
 const slugs=new Set(catalog.map(c=>c.slug)),toolList=tools(catalog);
 function search({text,muscle,equipment}){
  const words=String(text||'').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return shown.filter(c=>(!muscle||c.primary===muscle||(c.secondary||[]).includes(muscle))&&(!equipment||c.equipment===equipment)
   &&words.every(w=>(c.slug+' '+c.name_en.toLowerCase()).includes(w))).slice(0,15)
   .map(c=>({slug:c.slug,name:c.name_en,muscle:c.primary,equipment:c.equipment}));
 }
 // Returns {ok:true,proposal} | {ok:false,message}
 function propose(name,input,ctx){
  if(name==='tracker_voorstel'){
   const r=TRACKER[input.kind],today=ams(ctx.now);
   if(!r||!/^\d{4}-\d{2}-\d{2}$/.test(input.day)||input.day>today||input.day<ams(ctx.now-30*864e5))return {ok:false,message:'day must be today or in the last 30 days ('+today+')'};
   if(typeof input.value!=='number'||input.value<r[0]||input.value>r[1])return {ok:false,message:'value out of range '+r.join('-')};
   const value=input.kind==='weight'?Math.round(input.value*10)/10:Math.round(input.value);
   return {ok:true,proposal:{kind:'tracker',data:{kind:input.kind,day:input.day,value}}};
  }
  const training=name==='schema_voorstel'||name==='training_aanpassen',adjust=name.endsWith('_aanpassen');
  const kind=training?'training':'nutrition',current=ctx.current?.[kind]||null;
  // A new schema for a member only right after the question form in the chat (pain, goal, days, allergies, likes...).
  // ...or later, after the advice, when the answers of that form are known (member_prefs).
  if(!adjust&&ctx.audience!=='trainer'&&ctx.form!==kind&&!ctx.advised?.[kind]){ctx.showForm=kind;return {ok:false,ask:true,message:FORM_ASK};}
  // Advice first, then the yes (Youri 2026-12-22, testronde 3): in the turn with the form answers no new schema yet; the advice
  // costs 1 action, the schemas 5 each only after the member said it sounds good.
  if(!adjust&&ctx.audience!=='trainer'&&ctx.form)return {ok:false,ask:true,message:ADVICE_FIRST};
  // Training days (Youri 2026-12-22): a NEW schema for a member is on exactly the weekdays they chose.
  const chosen=ctx.prefs?.training?.weekdays,got=Array.isArray(input.days)?input.days.map(x=>x?.day):[];
  if(training&&!adjust&&ctx.audience!=='trainer'&&Array.isArray(chosen)&&chosen.length&&(got.length!==chosen.length||DAYS.filter(d=>got.includes(d)).join()!==chosen.join()))
   return {ok:false,message:'a new schema uses exactly the training days the member chose: '+chosen.join(', ')+'. Put one training on each of these days and no others; no full body on two days in a row.'};
  if(adjust&&!current)return {ok:false,message:'there is no current '+kind+' schema; make a new one instead'};
  // Review r4 (2026-12-22): an adjustment skips the weekday and minutes checks, never the health rules (a member with high blood
  // pressure or after a birth asking "voeg een plank toe" gets a kind no and a safe alternative, not the plank).
  if(adjust&&training&&ctx.audience!=='trainer'){const bad=R.adjustProblems(input,current,choicesOf(ctx));
   if(bad.length)return {ok:false,message:'unsafe adjustment for this member: '+bad.join(', ')+'. Do not add these exercises. Tell the member kindly that this exercise does not fit their health answers right now (strain: high blood pressure, heart problems or beta-blockers: no planks or other holds, isometric exercises, dips, head-down positions, straining lifts or jumps; postnatal: pregnant or after a birth: no sit-ups, crunches, leg raises, twists under load, planks or support holds, lying on the belly or jumps; gentle: from 65 push-ups against the wall or counter and no lunges or single-leg floor work; jump: no jumping with this complaint; timed: a hold in seconds, at least 10) and offer a safe alternative instead (for example dead bug, pelvic tilt or glute bridge for the belly; standing calf raises or step-ups for the legs), or call training_aanpassen again with that safe alternative.'};}
  // The member's own choices (browsertest 2026-12-22): the server checks this again before anything is shown.
  if(!adjust&&ctx.audience!=='trainer'){const bad=R.fitsChoices(kind,input,choicesOf(ctx));
   if(bad.length)return {ok:false,message:'does not follow the member\'s choices: '+bad.join(', ')+'. Use exactly the chosen training days and number of meals; gear: at home or outside without equipment only exercises that need nothing at all (no bar, bench, step, ball or machine: wall-push-up instead of incline-push-up, towel-door-row instead of inverted-row, single-leg-balance for balance), at home with dumbbells also dumbbell exercises without a bench; with a knee, hip, ankle or back complaint no jumping or plyometric exercises; for a beginner no advanced variants (decline push-ups, pistols, handstands, depth jumps and similar). stretch: no stretches as sets x reps (put them in the explanation); strain: with high blood pressure, heart problems or beta-blockers no dips, planks or other long holds, head-down positions or jumps; postnatal: pregnant or after a birth no sit-ups, crunches, planks, lying on the belly or jumps; balance: from 65 or with a balance goal one STANDING balance exercise on every training day (standing calf raises, step-up with knee raise, balance board); gentle: a beginner from 65 (or 65+ with blood pressure/heart/medication) does push-ups against the wall or counter (incline-push-up) and no lunges, split squats or single-leg floor work; timed: an exercise you hold has reps in SECONDS (at least 10, for example 20-30); full_body_in_a_row: no full body on two days in a row, use upper/lower or push/pull/legs; barbell_basics: an advanced member in the gym gets the basic barbell lifts (squat, bench press, deadlift, row/press); too_long/too_short: fit the exercises and sets to '+(choicesOf(ctx).minutes||'the chosen')+' minutes per training (5 min warm-up + about 45 s per set + rest).'};}
  if(!adjust&&ctx.limits[kind]<1)return {ok:false,message:'monthly limit reached for new '+kind+' schemas; offer an adjustment of the current one instead'};
  const {explanation,low_kcal_ok,pain_checked,...rest}=input;
  // Cut at a word end, never in the middle of a word (testronde 3: "20-30 seconden vas").
  const plan={id:newId(),...rest,...(explanation?{about:R.cutText(explanation,900)}:{})};
  // An exercise on time (sec) stays on time in an adjustment; the tool itself does not know the field.
  if(adjust&&training&&Array.isArray(plan.days)){const sec=new Set(current.days.flatMap(d=>d.exercises.filter(e=>e.sec).map(e=>e.slug)));
   if(sec.size)plan.days=plan.days.map(d=>Array.isArray(d?.exercises)?{...d,exercises:d.exercises.map(e=>sec.has(e?.slug)?{...e,sec:true}:e)}:d);}
  if(typeof plan.cardio==='string'){plan.cardio=R.cutText(plan.cardio,900);if(!plan.cardio||!training)delete plan.cardio;}
  // An adjustment may move a training day and add or drop one meal (Youri 2026-12-22); anything bigger is a new schema.
  if(adjust&&training&&plan.days?.length!==current.days.length)
   return {ok:false,message:'an adjustment keeps the same number of training days ('+current.days.length+'; days may move to other weekdays); a different number is a new schema'};
  if(adjust&&!training&&Math.abs((plan.meals?.length??0)-current.meals.length)>1)return {ok:false,message:'an adjustment changes the number of meals by at most one meal (now '+current.meals.length+'); more is a new schema'};
  // Same number of days as the current schema, which may be self-made or from Youri (1-7 days).
  const protein=!training&&!adjust&&ctx.audience!=='trainer'?proteinFor(ctx):null;
  const check=training?R.checkTraining(plan,slugs,{own:adjust}):R.checkNutrition(plan,{...(ctx.person||{}),excluded:[...(ctx.person?.excluded||[]),...dislikeWords(ctx.prefs.nutrition)]},{low:low_kcal_ok===true,protein,fat:!!protein});
  if(!check.ok)return {ok:false,message:'not valid: '+check.problems.join(', ')+(training?'':' (standard floor '+R.floorKcal(ctx.person||{})+' kcal, hard floor '+R.hardFloorKcal(ctx.person||{})+' kcal'
   +(check.problems.includes('kcal_floor')?'; below the standard floor only after you warned the member about the risks and they confirmed in a later message, then set low_kcal_ok true':'')
   +(check.problems.includes('protein_low')?'; protein at least '+protein.min+' g a day':'')+(check.problems.includes('fat_low')?'; fat at least '+R.fatMin(ctx.person,check.plan?.kcal??input.kcal)+' g a day (about 0.8 g/kg or 25% of the energy; olive oil, nuts, avocado, fatty fish)':'')+')')};
  // An adjustment (or a new schema) that is the same as the current one changes nothing (testronde 3: "zonder kip en vis" gave the same schema).
  const body=x=>x&&JSON.stringify(training?x.days:{kcal:x.kcal,meals:x.meals});
  if(current&&body(check.plan)===body(current)){ctx.unchanged=true;return {ok:false,message:'this '+kind+' schema is the same as the current one, so it changes nothing; change what the member asked for'};}
  // Testronde 4: "no chicken and no fish" gave "Your adjusted nutrition is ready" with chicken still in it. Foods the member asks to
  // leave out in this message (any language) may not be in the adjusted day.
  if(adjust&&!training){const left=leftOut(ctx.ask),still=[...new Set(check.plan.meals.flatMap(m=>m.items.map(i=>R.blockedBy(i.name,left))).filter(Boolean))];
   if(still.length){ctx.unchanged=true;return {ok:false,message:'this adjustment still has what the member asked to leave out ('+still.join(', ')+'); leave it out of every meal and replace it'};}}
  return {ok:true,proposal:{kind:(adjust?'adjust_':'')+kind,data:{plan:check.plan,explanation:R.cutText(explanation||'',900),...(check.low?{warning:'low_kcal'}:{}),...(training&&ctx.injury?{injury:ctx.injury.area}:{})}}};
 }
 function turns(history){
  const out=[];
  for(const m of history.slice(-HISTORY)){
   const role=m.from==='lid'?'user':'assistant',text=String(m.text).slice(0,MSG_CHARS);
   if(out.length&&out.at(-1).role===role)out.at(-1).content=(out.at(-1).content+'\n'+text).slice(-MSG_CHARS);
   else out.push({role,content:text});
  }
  while(out.length&&out[0].role!=='user')out.shift();
  return out;
 }
 async function talk({history,summary,language,limits,person,current=null,now=Date.now(),audience='member',prefs=null,form=null,retryForm=true,injury=null,evaluation=false,advised=null,health=null,pain=false,intake=null}){
  const lang=LANG[language]?language:'nl',ctx={limits:{...limits},person,current,now,audience,injury:injury&&typeof injury.area==='string'?injury:null,form:['training','nutrition'].includes(form)?form:null,showForm:null,advised:{training:advised?.training===true,nutrition:advised?.nutrition===true},prefs:{training:prefs?.training||null,nutrition:prefs?.nutrition||null},health:health&&typeof health==='object'?health:null,intake:intake&&typeof intake==='object'?intake:null};
  const messages=turns(history);
  if(!messages.length||messages.at(-1).role!=='user')return {ok:false,reason:'nothing_to_answer'};
  ctx.ask=String(messages.at(-1).content||'');
  const system=[{type:'text',text:instructions,cache_control:{type:'ephemeral'}},
   {type:'text',text:'Answer in '+LANG[lang]+'. Today is '+ams(now)+'. Member data (JSON): '+summary},
   {type:'text',text:healthText(health,person)},
   ...(pain?[{type:'text',text:'The member mentions pain or an injury. The app already showed them the fixed safety text (stop the exercise, red flags, 112, GP/physio or Youri). Do not repeat it in full; answer their question within the pain rules, never advise to train through pain, propose no heavier training, and refer to the GP, a physio or Youri when in doubt.'}]:[]),
   ...(audience==='trainer'?[{type:'text',text:TRAINER}]:[]),
   ...(evaluation?[{type:'text',text:EVAL}]:[]),
   ...(ctx.injury?[{type:'text',text:'The member has an injury they can train around (from the question form, with consent): area: '+ctx.injury.area+'; seen by a physio or GP: '+(ctx.injury.seen?'yes':'no')+(ctx.injury.advice?'; their advice: '+ctx.injury.advice:'')+'. Build the schema around it: leave out every exercise that loads this area, follow the advice literally, and say to stop any exercise that hurts.'}]:[])];
  const proposals=[],saved=[],said=[],usage={input:0,output:0};let bad=0;
  for(let step=0;step<MAX_REQUESTS;step++){
   let res;
   try{
    res=await client.beta.messages.create({model,max_tokens:MAX_TOKENS,betas:['server-side-fallback-2026-07-01'],fallbacks:'default',
     output_config:{effort},system,tools:toolList,tool_choice:{type:step===MAX_REQUESTS-1?'none':'auto'},messages});
   }catch(e){
    // Log only the kind of error (never the key or member data), so a failing call can be diagnosed.
    console.log('[youri-ai] claude error',e?.status??'',e?.name??'',String(e?.message||'').replace(/sk-ant-[\w-]+/g,'[key]').slice(0,300));
    return {ok:false,reason:'claude_unavailable'};}
   const u=res?.usage||{};usage.input+=(u.input_tokens||0)+(u.cache_read_input_tokens||0)+(u.cache_creation_input_tokens||0);usage.output+=u.output_tokens||0;
   if(res?.stop_reason==='refusal')return {ok:false,reason:'claude_refusal'};
   if(res?.stop_reason==='end_turn'||res?.stop_reason==='stop_sequence'){
    const text=[...said,(res.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('').trim()].filter(Boolean).join('\n\n');
    if(!text&&!proposals.length)return {ok:false,reason:'claude_empty'};
    return {ok:true,text:text.slice(0,4000),proposals,usage,prefs:saved,...(ctx.showForm&&!proposals.length?{form:ctx.showForm}:{}),...(ctx.unchanged&&!proposals.length?{unchanged:true}:{})};
   }
   if(res?.stop_reason!=='tool_use')return {ok:false,reason:'claude_incomplete'};
   messages.push({role:'assistant',content:res.content});
   // Text written before a tool step (often the questions) belongs to the answer too.
   // ...but only next to saving preferences: next to a proposal it may claim a result the checks have not given,
   // and next to an exercise search it is a working note.
   const proposing=(res.content||[]).some(b=>b.type==='tool_use'&&b.name!=='voorkeuren_opslaan'&&b.name!=='vragenlijst');
   const before=(res.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('').trim();if(before&&!proposing)said.push(before);
   const results=[];
   // Preferences first, so a schema in the same reply sees them.
   const uses=res.content.filter(x=>x.type==='tool_use'),order=[...uses.filter(x=>x.name==='voorkeuren_opslaan'),...uses.filter(x=>x.name!=='voorkeuren_opslaan')];
   for(const b of order){
    if(b.name==='vragenlijst'){const k=b.input?.kind;if(['training','nutrition'].includes(k)){ctx.showForm=k;results.push({type:'tool_result',tool_use_id:b.id,content:FORM_ASK});}
     else results.push({type:'tool_result',tool_use_id:b.id,is_error:true,content:'kind must be training or nutrition'});continue;}
    if(b.name==='zoek_oefening'){results.push({type:'tool_result',tool_use_id:b.id,content:JSON.stringify(search(b.input||{}))});continue;}
    if(b.name==='voorkeuren_opslaan'){const pr=prefsOf(b.input),wd=ctx.prefs.training?.weekdays;
     // keep the chosen weekdays (also when Claude saves days as unknown: it must not wipe the member's choice)
     if(pr&&b.input.kind==='training'&&Array.isArray(wd)&&(pr.days===wd.length||pr.days===null)){pr.days=wd.length;pr.weekdays=[...wd];}
     if(pr&&b.input.kind==='nutrition'&&pr.meals===null&&Number.isSafeInteger(ctx.prefs.nutrition?.meals))pr.meals=ctx.prefs.nutrition.meals;
     if(pr){ctx.prefs[b.input.kind]=pr;saved.push({kind:b.input.kind,prefs:pr});results.push({type:'tool_result',tool_use_id:b.id,content:'Saved.'});}
     else results.push({type:'tool_result',tool_use_id:b.id,is_error:true,content:'invalid preferences: kind training or nutrition, texts up to 200 characters, days 1-7, meals 1-8, or null'});
     continue;}
    if(!toolList.some(t=>t.name===b.name)){results.push({type:'tool_result',tool_use_id:b.id,is_error:true,content:'unknown tool'});continue;}
    if(bad>=MAX_BAD){results.push({type:'tool_result',tool_use_id:b.id,is_error:true,content:'No more proposals in this turn. Explain in text and suggest asking Youri.'});continue;}
    // Big schemas are not strict (the API refuses that grammar size); the fixed rules check every proposal,
    // and a malformed one goes back to Claude as an error instead of breaking the turn.
    let p;try{p=propose(b.name,b.input||{},ctx);}catch{p={ok:false,message:'invalid input shape; follow the tool schema exactly'};}
    if(p.ok){proposals.push(p.proposal);if(p.proposal.kind==='training'||p.proposal.kind==='nutrition')ctx.limits[p.proposal.kind]--;results.push({type:'tool_result',tool_use_id:b.id,content:'Proposal ready; the member sees it with a "Ja, gebruiken" button.'});}
    else{if(!p.ask)bad++;results.push({type:'tool_result',tool_use_id:b.id,is_error:true,content:p.message+(bad>=MAX_BAD?' No more proposals in this turn.':'')});}
   }
   messages.push({role:'user',content:results});
  }
  return {ok:false,reason:'claude_incomplete'};
 }
 return Object.freeze({talk,search,propose});
}
module.exports=Object.freeze({create,SYSTEM,KNOWLEDGE,tools});
