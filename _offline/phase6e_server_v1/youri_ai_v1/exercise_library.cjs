'use strict';
// Youri AI exercise data for day coaching (supersets and equipment substitution).
//
// STATUS: SYNTHETIC DATA — TER GOEDKEURING DOOR YOURI.
// Every entry below is a clearly synthetic preview value. Youri (owner, personal
// trainer) must approve or change this list before it is used for real members.
// Youri AI never chooses a substitute freely (owner decision OB-6, V8): it may only
// propose an entry from SUBSTITUTIONS, and only when that entry passes the fixed
// checks in approved() (same main muscle group, never heavier, never more technical).
//
// Fields per exercise:
//  muscle     main muscle group that the exercise loads (supersets never pair two
//             exercises with the same main muscle group)
//  region     upper | lower | core
//  pattern    push | pull | squat | hinge | core | isolation
//  technical  1 (simple) .. 3 (technically demanding)
//  load_class 0 bodyweight/none, 1 band, 2 dumbbell/kettlebell, 3 barbell/machine
//  equipment  equipment id as used by little_time.cjs (null = nothing needed)
const STATUS=Object.freeze({code:'ter_goedkeuring_door_youri',label:['ter goedkeuring door Youri','awaiting approval by Youri','wartet auf Freigabe durch Youri'],synthetic_only:true,version:1});

const E=(label,muscle,region,pattern,technical,load_class,equipment)=>({label,muscle,region,pattern,technical,load_class,equipment});
const EXERCISES={
 // Route B catalog / synthetic demo workout ids
 squat:E(['Goblet squat','Goblet squat','Goblet-Kniebeuge'],'legs','lower','squat',2,2,'dumbbell'),
 bridge:E(['Heupbrug','Hip bridge','Hüftbrücke'],'legs','lower','hinge',1,0,'mat'),
 press:E(['Vloerdrukken','Floor press','Bodendrücken'],'chest','upper','push',2,2,'dumbbell'),
 // A wall push-up needs only a wall (no mat), so nothing is needed. The shared
 // training catalogue (training-rules-demo) still lists 'mat'; onboarding_ui.js
 // maps that for display only.
 wallpress:E(['Muurdrukken','Wall push-up','Wandliegestütz'],'chest','upper','push',1,0,null),
 row:E(['Dumbbell roeien','Dumbbell row','Kurzhantelrudern'],'back','upper','pull',2,2,'dumbbell'),
 bandrow:E(['Elastiek roeien','Band row','Bandrudern'],'back','upper','pull',1,1,'band'),
 overhead:E(['Schouderdrukken','Shoulder press','Schulterdrücken'],'shoulders','upper','push',2,2,'dumbbell'),
 raise:E(['Zijwaarts heffen','Lateral raise','Seitheben'],'shoulders','upper','isolation',1,2,'dumbbell'),
 bandpull:E(['Elastiek uit elkaar','Band pull-apart','Band auseinanderziehen'],'shoulders','upper','pull',1,1,'band'),
 deadbug:E(['Dead bug','Dead bug','Dead Bug'],'core','core','core',1,0,'mat'),
 // Route A synthetic PT plan ids (syn-workout-a)
 'syn-squat':E(['Squat','Squat','Kniebeuge'],'legs','lower','squat',3,3,'barbell'),
 'syn-row':E(['Roeien','Row','Rudern'],'back','upper','pull',2,3,'barbell'),
 'syn-press':E(['Schouderdrukken','Shoulder press','Schulterdrücken'],'shoulders','upper','push',2,2,'dumbbell'),
 // Substitute-only exercises (synthetic, ter goedkeuring)
 bodyweight_squat:E(['Squat zonder gewicht','Bodyweight squat','Kniebeuge ohne Gewicht'],'legs','lower','squat',1,0,null),
 floor_bridge:E(['Heupbrug op de vloer','Floor hip bridge','Hüftbrücke am Boden'],'legs','lower','hinge',1,0,null),
 incline_pushup:E(['Opdrukken tegen een tafel','Incline push-up (table)','Schräge Liegestütze (Tisch)'],'chest','upper','push',1,0,null),
 band_shoulder_press:E(['Schouderdrukken met elastiek','Band shoulder press','Schulterdrücken mit Band'],'shoulders','upper','push',1,1,'band'),
 band_lateral_raise:E(['Zijwaarts heffen met elastiek','Band lateral raise','Seitheben mit Band'],'shoulders','upper','isolation',1,1,'band'),
 prone_y_raise:E(['Y-heffen op de buik','Prone Y raise','Y-Heben in Bauchlage'],'shoulders','upper','pull',1,0,null),
 superman_row:E(['Superman-roeien op de buik','Prone superman row','Superman-Rudern in Bauchlage'],'back','upper','pull',1,0,null),
 floor_deadbug:E(['Dead bug op de vloer','Floor dead bug','Dead Bug am Boden'],'core','core','core',1,0,null)
};

// Fixed, approved-candidate substitution list per exercise, in order of preference.
// Ter goedkeuring door Youri: these are synthetic suggestions, not approved content.
const SUBSTITUTIONS={
 squat:['bodyweight_squat'],
 bridge:['floor_bridge'],
 press:['wallpress','incline_pushup'],
 wallpress:['incline_pushup'],
 row:['bandrow','superman_row'],
 bandrow:['superman_row'],
 overhead:['band_shoulder_press'],
 raise:['band_lateral_raise'],
 bandpull:['prone_y_raise'],
 deadbug:['floor_deadbug'],
 'syn-squat':['squat','bodyweight_squat'],
 'syn-row':['row','bandrow','superman_row'],
 'syn-press':['band_shoulder_press']
};

function freeze(x){if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;}
const baseId=id=>typeof id==='string'?id.split('#')[0]:null;
const info=id=>Object.hasOwn(EXERCISES,baseId(id))?EXERCISES[baseId(id)]:null;

// The fixed safety checks every listed substitute must pass. The list is
// validated once at load time, so an unsafe edit of the data fails loudly.
function passes(originalId,substituteId){
 const o=EXERCISES[originalId],s=EXERCISES[substituteId];
 return Boolean(o&&s&&originalId!==substituteId&&s.muscle===o.muscle&&s.technical<=o.technical&&s.load_class<=o.load_class);
}
for(const [id,list] of Object.entries(SUBSTITUTIONS))for(const sub of list)if(!passes(id,sub))throw Error('substitution_list_invalid:'+id+'>'+sub);

// Approved substitutes for a plan exercise id (Route B ids may carry '#index').
function approved(exerciseId){
 const id=baseId(exerciseId);
 return (Object.hasOwn(SUBSTITUTIONS,id)?SUBSTITUTIONS[id]:[]).filter(sub=>passes(id,sub)).map(sub=>({id:sub,...EXERCISES[sub]}));
}
function isApproved(exerciseId,substituteId){return approved(exerciseId).some(x=>x.id===substituteId);}

// Two exercises may form a superset only when both are known, they load a
// different main muscle group, and they do not interfere: different body region
// (upper + lower, or core with either), or an upper-body push paired with a pull.
function compatible(a,b){
 const x=info(a),y=info(b);
 if(!x||!y||baseId(a)===baseId(b)||x.muscle===y.muscle)return false;
 if(x.region!==y.region)return true;
 return x.region==='upper'&&[x.pattern,y.pattern].sort().join('+')==='pull+push';
}

freeze(EXERCISES);freeze(SUBSTITUTIONS);
module.exports=Object.freeze({STATUS,EXERCISES,SUBSTITUTIONS,approved,isApproved,compatible,info,baseId,passes});
