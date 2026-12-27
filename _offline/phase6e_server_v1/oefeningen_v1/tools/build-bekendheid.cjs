'use strict';
// Builds oefeningen_v1/bekendheid.js: how well known each of the 898 library exercises is (1-100), so every
// exercise list shows the classics first (Youri 2026-12-22). Run: node oefeningen_v1/tools/build-bekendheid.cjs
// Bands: 90-100 the classics everyone in a gym knows; 70-89 well-known variants; 40-69 specialist or sport-specific;
// 1-39 rare ones, stretches, foam rolling, throws and static holds. The hand-picked list below (a PT's judgment)
// sets the classics and the well-known variants; the rules after it give every other exercise its band.
const fs=require('fs'),path=require('path');
const C=require('../catalog.json');

const HAND={
 // chest
 // stretches en mobiliteit (2026-12-23): onderaan, de bekendste stretches iets hoger
 'half-kneeling-hamstring-stretch':30,'downward-dog-stretch':38,'leg-swings':32,'couch-stretch':30,'lizard-stretch':28,'knee-to-wall-ankle-stretch':26,'step-calf-stretch':30,'pigeon-stretch':34,'seated-figure-four-stretch':28,'deep-squat-stretch':30,'standing-knee-hug':30,'happy-baby-stretch':26,'butterfly-stretch':34,'side-lunge-stretch':28,'cobra-stretch':36,'sphinx-stretch':26,'thread-the-needle-stretch':28,'kneeling-lat-stretch':26,'puppy-stretch':24,'wall-angels':30,'hands-behind-back-chest-stretch':28,'arm-swings':32,'wrist-flexor-stretch':26,
 'wall-push-up':80,'towel-door-row':62,'single-leg-balance':72, // testronde 4: at home without equipment
 'barbell-bench-press':100,'dumbbell-bench-press':97,'barbell-incline-bench-press':95,'incline-dumbbell-press':95,'push-up':99,'pushups':96,
 'cable-chest-fly':93,'dumbbell-flyes':93,'butterfly':92,'machine-pec-fly':91,'leverage-chest-press':90,'dips-chest-version':88,'dip':92,
 'barbell-bench-press-medium-grip':88,'barbell-incline-bench-press-medium-grip':84,'cable-seated-lateral-raise':72,'standing-palms-in-dumbbell-press':72,'machine-bench-press':87,'decline-barbell-bench-press':87,'incline-dumbbell-flyes':87,'incline-push-up':88,
 'smith-machine-bench-press':85,'smith-machine-incline-bench-press':82,'decline-dumbbell-bench-press':84,'push-up-wide':86,'decline-push-up':86,
 'push-ups-with-feet-elevated':82,'low-cable-crossover':86,'single-arm-cable-crossover':80,'incline-cable-flye':82,'flat-bench-cable-flyes':80,
 'cable-chest-press':80,'incline-cable-chest-press':76,'standing-cable-chest-press':76,'leverage-incline-chest-press':82,'leverage-decline-chest-press':74,
 'dumbbell-bench-press-with-neutral-grip':80,'hammer-grip-incline-db-bench-press':78,'wide-grip-barbell-bench-press':80,'bent-arm-dumbbell-pullover':82,
 'straight-arm-dumbbell-pullover':80,'one-arm-dumbbell-bench-press':74,'decline-dumbbell-flyes':74,'cross-over-with-bands':70,'bench-press-with-bands':66,
 'smith-machine-decline-press':72,'decline-smith-press':72,'incline-push-up-medium':78,'incline-push-up-wide':74,'pushups-close-and-wide-hand-positions':72,
 'push-ups-with-feet-on-an-exercise-ball':70,'clock-push-up':60,'plyo-push-up':72,'single-arm-push-up':62,'suspended-push-up':66,'svend-press':60,'around-the-worlds':58,
 // back
 'barbell-deadlift':100,'deadlift':99,'pull-up':98,'pullups':96,'wide-grip-lat-pulldown':98,'bent-over-barbell-row':97,'seated-cable-rows':97,
 'one-arm-dumbbell-row':95,'dumbbell-row':94,'chin-up':93,'close-grip-front-lat-pulldown':89,'v-bar-pulldown':88,'t-bar-row-with-handle':89,
 'cable-row':88,'bent-over-two-dumbbell-row':89,'machine-row':86,'inverted-row':86,'straight-arm-pulldown':86,'rope-straight-arm-pulldown':84,
 'underhand-cable-pulldowns':85,'lying-t-bar-row':85,'hyperextensions-back-extensions':88,'superman':84,'reverse-grip-bent-over-rows':84,
 'weighted-pull-ups':82,'band-assisted-pull-up':82,'one-arm-lat-pulldown':78,'leverage-high-row':80,'leverage-iso-row':80,'dumbbell-incline-row':82,
 'seated-one-arm-cable-pulley-rows':80,'smith-machine-bent-over-row':78,'one-arm-kettlebell-row':78,'bent-over-two-dumbbell-row-with-palms-in':78,
 'full-range-of-motion-lat-pulldown':80,'alternating-renegade-row':76,'inverted-row-with-straps':74,'suspended-row':72,'muscle-up':74,
 'trap-bar-deadlift':86,'rack-pulls':78,'sumo-deadlift':89,'deficit-deadlift':70,'good-morning':85,'stiff-leg-barbell-good-morning':76,
 'kneeling-high-pulley-row':70,'elevated-cable-rows':70,'two-arm-kettlebell-row':70,'alternating-kettlebell-row':68,'bent-over-one-arm-long-bar-row':72,
 'wide-grip-pulldown-behind-the-neck':70,'v-bar-pullup':72,'mixed-grip-chin':66,'incline-bench-pull':70,'bent-arm-barbell-pullover':72,
 'hyperextensions-with-no-hyperextension-bench':72,'weighted-ball-hyperextension':66,
 // trapezius
 'dumbbell-shrug':90,'barbell-shrug':90,'upright-barbell-row':85,'upright-row':86,'cable-shrugs':80,'leverage-shrug':76,'smith-machine-upright-row':76,
 'standing-dumbbell-upright-row':82,'upright-cable-row':78,'scapular-pull-up':70,'smith-machine-behind-the-back-shrug':66,'barbell-shrug-behind-the-back':66,
 'kettlebell-sumo-high-pull':72,'upright-row-with-bands':66,
 // shoulders
 'dumbbell-shoulder-press':97,'barbell-shoulder-press':96,'side-lateral-raise':95,'lateral-raise':94,'standing-military-press':93,'face-pull':93,
 'seated-dumbbell-press':90,'arnold-dumbbell-press':89,'front-dumbbell-raise':90,'reverse-flyes':88,'cable-lateral-raise':88,'machine-shoulder-military-press':87,
 'leverage-shoulder-press':86,'dumbbell-reverse-fly':86,'reverse-machine-flyes':86,'seated-barbell-military-press':85,'cable-rear-delt-fly':84,
 'band-pull-apart':83,'front-plate-raise':82,'front-cable-raise':80,'seated-side-lateral-raise':84,'standing-dumbbell-press':84,'cable-shoulder-press':80,
 'seated-bent-over-rear-delt-raise':82,'smith-machine-overhead-shoulder-press':80,'push-press':80,'handstand-push-ups':76,'external-rotation-with-band':76,
 'external-rotation-with-cable':74,'external-rotation':74,'internal-rotation-with-band':66,'cable-internal-rotation':66,'one-arm-side-laterals':78,
 'front-two-dumbbell-raise':78,'alternating-deltoid-raise':74,'side-laterals-to-front-raise':74,'lateral-raise-with-bands':74,'shoulder-press-with-bands':72,
 'standing-alternating-dumbbell-press':78,'dumbbell-one-arm-shoulder-press':80,'seated-cable-shoulder-press':76,'cable-rope-rear-delt-rows':76,
 'barbell-rear-delt-row':70,'kettlebell-thruster':80,'two-arm-kettlebell-military-press':72,'kettlebell-turkish-get-up-lunge-style':72,'kettlebell-turkish-get-up-squat-style':70,
 'battling-ropes':82,'clean-and-press':74,'clean-and-jerk':74,'dumbbell-one-arm-upright-row':72,'cuban-press':62,'dumbbell-scaption':62,
 'standing-barbell-press-behind-neck':66,'lying-rear-delt-raise':72,'bent-over-dumbbell-rear-delt-raise-with-head-on-bench':72,'one-arm-incline-lateral-raise':70,
 'single-dumbbell-raise':70,'reverse-flyes-with-external-rotation':66,'back-flyes-with-bands':72,'alternating-cable-shoulder-press':70,'kettlebell-arnold-press':66,
 'arm-circles':45,
 // biceps
 'barbell-curl':97,'dumbbell-bicep-curl':97,'hammer-curls':95,'dumbbell-alternate-bicep-curl':94,'ez-bar-curl':93,'preacher-curl':91,
 'concentration-curls':91,'alternate-hammer-curl':88,'standing-biceps-cable-curl':89,'incline-dumbbell-curl':87,'cable-hammer-curls-rope-attachment':85,
 'machine-bicep-curl':84,'machine-preacher-curls':82,'dumbbell-preacher-curls':83,'reverse-barbell-curl':84,'cross-body-hammer-curl':82,
 'standing-dumbbell-reverse-curl':80,'alternate-incline-dumbbell-curl':82,'seated-dumbbell-curl':82,'cable-preacher-curl':80,'close-grip-ez-bar-curl':82,
 'spider-curl':76,'zottman-curl':76,'overhead-cable-curl':74,'high-cable-curls':74,'standing-one-arm-cable-curl':76,'incline-hammer-curls':76,
 'one-arm-dumbbell-preacher-curl':74,'two-arm-dumbbell-preacher-curl':72,'reverse-cable-curl':72,'standing-concentration-curl':72,'close-grip-standing-barbell-curl':78,
 'wide-grip-standing-barbell-curl':78,'drag-curl':68,'preacher-hammer-dumbbell-curl':70,'reverse-barbell-preacher-curls':66,'lying-cable-curl':62,
 'dumbbell-prone-incline-curl':64,'incline-inner-biceps-curl':62,'seated-dumbbell-inner-biceps-curl':62,'standing-inner-biceps-curl':64,
 'zottman-preacher-curl':58,'seated-close-grip-concentration-barbell-curl':60,'barbell-curls-lying-against-an-incline':56,'lying-high-bench-barbell-curl':56,
 'lying-supine-dumbbell-curl':56,'lying-close-grip-bar-curl-on-high-pulley':56,'flexor-incline-dumbbell-curls':56,'standing-one-arm-dumbbell-curl-over-incline-bench':58,
 'close-grip-ez-bar-curl-with-band':58,'reverse-plate-curls':52,
 // triceps
 'triceps-pushdown':96,'triceps-pushdown-rope-attachment':94,'parallel-bar-dip':92,'dips-triceps-version':91,'bench-dips':91,'ez-bar-skullcrusher':91,
 'overhead-triceps-extension':90,'triceps-overhead-extension-with-rope':90,'tricep-dumbbell-kickback':90,'close-grip-barbell-bench-press':90,
 'lying-triceps-press':88,'triceps-pushdown-v-bar-attachment':86,'standing-dumbbell-triceps-extension':86,'push-ups-close-triceps-position':84,
 'reverse-grip-triceps-pushdown':82,'dumbbell-one-arm-triceps-extension':82,'dip-machine':82,'dumbbell-skullcrusher':82,'cable-one-arm-tricep-extension':80,
 'machine-triceps-extension':80,'close-grip-dumbbell-press':78,'seated-triceps-press':80,'standing-one-arm-dumbbell-triceps-extension':80,
 'lying-dumbbell-tricep-extension':78,'weighted-bench-dip':76,'close-grip-ez-bar-press':74,'smith-machine-close-grip-bench-press':76,'standing-overhead-barbell-triceps-extension':76,
 'incline-push-up-close-grip':74,'ring-dips':72,'press-triceps-machine':76,'cable-lying-triceps-extension':70,'decline-ez-bar-triceps-extension':68,
 'incline-barbell-triceps-extension':66,'jm-press':62,'tate-press':58,'floor-press':72,'dumbbell-floor-press':72,'tr-ceps-push-up':74,'body-tricep-press':62,
 'kneeling-cable-triceps-extension':66,'low-cable-triceps-extension':64,'cable-incline-triceps-extension':62,'standing-low-pulley-one-arm-triceps-extension':64,
 'band-skull-crusher':62,
 // legs
 'barbell-squat':100,'squat':94,'bodyweight-squat':93,'leg-press':97,'goblet-squat':95,'romanian-deadlift':96,'dumbbell-lunges':96,'leg-extensions':95,
 'lying-leg-curls':92,'seated-leg-curl':91,'standing-leg-curl':84,'hip-thrust':95,'glute-bridge':93,'dumbbell-hip-thrust':88,'butt-lift-bridge':87,
 'single-leg-glute-bridge':86,'standing-calf-raises':93,'seated-calf-raise':91,'calf-press-on-the-leg-press-machine':86,'standing-dumbbell-calf-raise':86,
 'standing-barbell-calf-raise':84,'smith-machine-calf-raise':84,'calf-press':84,'donkey-calf-raises':76,'calf-raise-on-a-dumbbell':72,'barbell-seated-calf-raise':74,
 'dumbbell-seated-one-leg-calf-raise':70,'calf-raises-with-bands':66,'front-barbell-squat':91,'hack-squat':89,'barbell-hack-squat':74,
 'split-squat-with-dumbbells':90,'split-squats':88,'dumbbell-step-ups':88,'barbell-step-ups':80,'barbell-lunge':90,'bodyweight-walking-lunge':90,
 'barbell-walking-lunge':88,'dumbbell-rear-lunge':88,'stiff-legged-barbell-deadlift':88,'stiff-legged-dumbbell-deadlift':87,'dumbbell-squat':86,
 'plie-dumbbell-squat':84,'smith-machine-squat':87,'smith-machine-leg-press':78,'narrow-stance-leg-press':78,'single-leg-leg-extension':80,'ball-leg-curl':78,
 'kettlebell-one-legged-deadlift':80,'pull-through':80,'thigh-abductor':89,'thigh-adductor':88,'glute-kickback':88,'one-legged-cable-kickback':87,
 'cable-hip-extension':80,'monster-walk':80,'hip-lift-with-band':72,'hip-extension-with-bands':72,'physioball-hip-bridge':74,'box-squat':78,
 'wide-stance-barbell-squat':78,'barbell-full-squat':84,'barbell-squat-to-a-bench':76,'dumbbell-squat-to-a-bench':74,'chair-squat':72,'sit-squats':66,
 'front-squats-with-two-kettlebells':72,'overhead-squat':72,'zercher-squats':64,'kettlebell-pistol-squat':66,'smith-machine-pistol-squat':60,
 'freehand-jump-squat':84,'weighted-jump-squat':70,'elevated-back-lunge':76,'crossover-reverse-lunge':72,'smith-single-leg-split-squat':72,
 'barbell-side-split-squat':66,'one-leg-barbell-squat':66,'narrow-stance-squats':72,'narrow-stance-hack-squats':72,'leverage-deadlift':70,'cable-deadlifts':70,
 'step-up-with-knee-raise':76,'glute-ham-raise':72,'natural-glute-ham-raise':74,'floor-glute-ham-raise':66,'reverse-hyperextension':70,'side-leg-raises':74,
 'band-hip-adductions':66,'cable-hip-adduction':70,'squats-with-bands':66,'sumo-deadlift-with-bands':52,'weighted-squat':70,'band-good-morning':66,
 'seated-band-hamstring-curl':64,'kettlebell-dead-clean':56,'lying-machine-squat':66,'suspended-split-squat':62,
 // core
 'plank':97,'high-plank':94,'crunches':96,'side-bridge':91,'sit-up':90,'hanging-leg-raise':90,'leg-raise':90,'russian-twist':90,'air-bike':89,'mountain-climbers':92,
 'cable-crunch':88,'abs-wheel-rollout':88,'ab-roller':86,'ab-crunch-machine':86,'dead-bug':88,'reverse-crunch':88,'oblique-crunches':86,
 'flutter-kicks':84,'scissor-kick':80,'flat-bench-lying-leg-raise':82,'knee-hip-raise-on-parallel-bars':84,'cross-body-crunch':82,'decline-crunch':82,
 'exercise-ball-crunch':80,'pallof-press':82,'cable-russian-twists':74,'standing-cable-wood-chop':80,'rope-crunch':76,'cable-reverse-crunch':72,
 'oblique-crunches-on-the-floor':80,'dumbbell-side-bend':82,'jackknife-sit-up':78,'toe-touchers':76,'alternate-heel-touchers':78,'tuck-crunch':74,
 'bent-knee-hip-raise':74,'decline-reverse-crunch':74,'barbell-ab-rollout-on-knees':74,'barbell-ab-rollout':70,'exercise-ball-pull-in':74,'hanging-pike':70,
 'weighted-crunches':76,'leg-pull-in':72,'seated-leg-tucks':72,'flat-bench-leg-pull-in':70,'decline-oblique-crunch':70,'elbow-to-knee':72,'kettlebell-windmill':66,
 'spider-crawl':60,'crunch-hands-overhead':72,'crunch-legs-on-exercise-ball':72,'3-4-sit-up':66,'pallof-press-with-rotation':72,'standing-cable-lift':70,
 'cable-seated-crunch':66,'standing-rope-crunch':66,'plate-twist':68,'seated-barbell-twist':64,'butt-ups':62,'cocoons':60,'frog-sit-ups':58,'stomach-vacuum':58,
 'barbell-side-bend':66,'one-arm-high-pulley-cable-side-bends':62,'suspended-fallout':60,'suspended-reverse-crunch':60,'landmine-180-s':62,'gorilla-chin-crunch':48,
 // cardio, conditioning, power
 'one-arm-kettlebell-swings':90,'star-jump':86,'rope-jumping':86,'running-treadmill':84,'rowing-stationary':84,'bicycling-stationary':84,'walking-treadmill':82,
 'elliptical-trainer':82,'stairmaster':80,'jogging-treadmill':82,'recumbent-bike':76,'step-mill':72,'front-box-jump':82,'box-jump-multiple-response':80,
 'bear-crawl-sled-drags':56,'sled-push':74,'farmer-s-walk':86,'power-clean':78,'clean':72,'hang-clean':72,'snatch':70,'push-press':80,'inchworm':74,
 'split-jump':74,'knee-tuck-jump':72,'standing-long-jump':72,'tire-flip':62,'bicycling':74,'trail-running-walking':66,'fast-skipping':58,
 // forearms
 'seated-palm-up-barbell-wrist-curl':78,'palms-up-dumbbell-wrist-curl-over-a-bench':76,'palms-down-dumbbell-wrist-curl-over-a-bench':72,
 'palms-up-barbell-wrist-curl-over-a-bench':74,'palms-down-wrist-curl-over-a-bench':70,'seated-dumbbell-palms-up-wrist-curl':74,'seated-dumbbell-palms-down-wrist-curl':70,
 'seated-palms-down-barbell-wrist-curl':70,'wrist-roller':72,'cable-wrist-curl':66,'plate-pinch':62,'finger-curls':56,
 // neck
 'isometric-neck-exercise-front-and-back':38,'isometric-neck-exercise-sides':36,'lying-face-down-plate-neck-resistance':50,'lying-face-up-plate-neck-resistance':50,
 'seated-head-harness-neck-resistance':46,
};
// Rules for everything not in the hand-picked list. First match wins.
const RULES=[
 [/(^|-)smr$|foam|release/,12],                                   // foam rolling
 [/stretch|child-s-pose|cat-stretch|^the-straddle$|^pyramid$|^hug-|^upward-|^overhead-stretch|world-s-greatest|^90-90|chin-to-chest|ankle-on-the-knee|knee-across|one-knee-to-chest|looking-at-ceiling|^iron-crosses|runner-s|^lying-(glute|hamstring|prone-quadriceps)$|^seated-(glute|hamstring|biceps|front-deltoid)$|^adductor(-groin)?$|lying-bent-leg-groin|kneeling-hip-flexor|standing-hip-flexors|^quad-|on-your-|^all-fours|kneeling-forearm|^overhead-lat$|^elbows-back$|one-arm-against-wall|^shoulder-raise$|side-wrist-pull|london-bridges|upper-back-leg-grab|moving-claw|prone-manual|chair-|round-the-world|^spinal|^dancer|^seated-overhead|torso-rotation|standing-lateral|groiners|standing-toe-touches|platform-hamstring/,20],
 [/throw|chest-push|-pass|toss|slam|return-push|heavy-bag|scoop|catch-and/,12],  // throws and medicine-ball drills
 [/isometric|squeeze|static|hand-squeeze/,18],                                   // static holds
 [/circles|wrist-rotations|ankle|balance-board|knee-circles|shoulder-circles|elbow-circles/,24],   // mobility
 [/atlas|keg|log-lift|yoke|car-|conan|circus|rickshaw|sandbag|axle|sled|prowler|tire|power-stairs|backward-drag|forward-drag/,32],  // strongman
 [/chains|with-bands|reverse-band|board-press|pin-press|speed-|power-partials|off-pins|from-blocks|anti-gravity|bradford|rocky|jammer|car-drivers|neck-press|guillotine|gironda|otis|janda|spell-caster|judo|pirate|bottoms-up|seesaw|para-press|frankenstein|jefferson|heaving|plate-movers|stomach|cocoons/,34], // powerlifting extras, odd names
 [/snatch|jerk|clean|hang-|muscle-snatch|split-clean|power-jerk/,42],             // Olympic lifting
 [/hop|bound|leap|drill|sprint|skip|shuffle|depth-jump|jump|push-off|technique|carioca|skating|butt-kick|rocket|wind-sprints/,38], // plyometrics, speed drills
];
const BY_GEAR={'Barbell':58,'Dumbbell':58,'Cable':56,'Machine':56,'E-z Curl Bar':56,'Body Only':52,'Kettlebells':48,'Bands':48,'Exercise Ball':44,'Other':40,'Medicine Ball':34,'Foam Roll':12};

const out={},why={};
for(const e of C){
 let s=HAND[e.slug];
 if(s==null){const r=RULES.find(([re])=>re.test(e.slug));s=r?r[1]:BY_GEAR[e.equipment]??40;why[e.slug]=r?String(r[0]).slice(1,25):'gear';}
 out[e.slug]=s;
}
const unknown=Object.keys(HAND).filter(s=>!(s in out));
if(unknown.length)throw new Error('Onbekende slugs in HAND: '+unknown.join(', '));
const body=C.map(e=>JSON.stringify(e.slug)+':'+out[e.slug]).join(',\n');
// Only the part between the markers in bekendheid.js is rewritten; the code around it is kept.
const target=path.join(__dirname,'..','bekendheid.js'),old=fs.readFileSync(target,'utf8');
const a=old.indexOf('/*SCORES-BEGIN*/'),b=old.indexOf('/*SCORES-END*/');
if(a<0||b<a)throw new Error('markers missing in bekendheid.js');
fs.writeFileSync(target,old.slice(0,a+16)+'\n'+body+'\n'+old.slice(b));
if(process.argv.includes('--why'))for(const e of C)if(why[e.slug])console.log(out[e.slug],e.primary,e.slug,why[e.slug]);
console.log('bekendheid.js: '+C.length+' oefeningen, '+Object.keys(HAND).length+' met de hand');
