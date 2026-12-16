'use strict';
// Explicit SYNTHETIC preview fixtures for Youri AI slice 1. Never real member
// data, never a real grant, never a billing/trial action. Only accounts named
// here receive a synthetic entitlement envelope; every other account has NO
// source, which the existing access adapter projects as UNKNOWN (= locked).
const A=require('../parallel_access_v1/adapter.cjs');
const DAY=86400000;

// One longer synthetic session so the shortening is visible in the preview.
// It is labelled as synthetic in the UI and never replaces the member's plan.
const DEMO_WORKOUT=Object.freeze({
 id:'synthetic-demo-strength-a',
 title:['Synthetische voorbeeldtraining (kracht, ca. 43 min)','Synthetic example workout (strength, approx. 43 min)','Synthetisches Beispieltraining (Kraft, ca. 43 Min.)'],
 goal:'strength',overhead_seconds:300,
 exercises:[
  {id:'squat',label:['Goblet squat','Goblet squat','Goblet-Kniebeuge'],role:'main',type:'compound',priority:false,favorite:false,goals:['strength','muscle'],equipment:'dumbbell',sets:4,reps:8,rest:120,rest_min:90,timing:{rep_seconds:3,setup_seconds:45},load:{value:16,unit:'kg'},rir:2,rpe:null},
  {id:'press',label:['Vloerdrukken','Floor press','Bodendrücken'],role:'main',type:'compound',priority:false,favorite:false,goals:['strength','muscle'],equipment:'dumbbell',sets:4,reps:8,rest:120,rest_min:90,timing:{rep_seconds:3,setup_seconds:45},load:{value:12,unit:'kg'},rir:2,rpe:null},
  {id:'row',label:['Dumbbell roeien','Dumbbell row','Kurzhantelrudern'],role:'main',type:'compound',priority:false,favorite:true,goals:['strength','muscle'],equipment:'dumbbell',sets:3,reps:10,rest:90,rest_min:60,timing:{rep_seconds:3,setup_seconds:45},load:{value:14,unit:'kg'},rir:2,rpe:null},
  {id:'bridge',label:['Heupbrug','Hip bridge','Hüftbrücke'],role:'main',type:'compound',priority:false,favorite:false,goals:['consistency','muscle'],equipment:'mat',sets:3,reps:12,rest:60,rest_min:45,timing:{rep_seconds:3,setup_seconds:45},load:null,rir:3,rpe:null},
  {id:'raise',label:['Zijwaarts heffen','Lateral raise','Seitheben'],role:'support',type:'accessory',priority:false,favorite:false,goals:['muscle','strength'],equipment:'dumbbell',sets:3,reps:12,rest:60,rest_min:30,timing:{rep_seconds:3,setup_seconds:45},load:{value:5,unit:'kg'},rir:2,rpe:null},
  {id:'deadbug',label:['Dead bug','Dead bug','Dead Bug'],role:'support',type:'accessory',priority:false,favorite:false,goals:['consistency','strength'],equipment:'mat',sets:3,reps:10,rest:45,rest_min:30,timing:{rep_seconds:3,setup_seconds:45},load:null,rir:null,rpe:null},
  {id:'bandpull',label:['Elastiek uit elkaar','Band pull-apart','Band auseinanderziehen'],role:'support',type:'accessory',priority:false,favorite:false,goals:['consistency','muscle'],equipment:'band',sets:2,reps:15,rest:45,rest_min:30,timing:{rep_seconds:3,setup_seconds:45},load:null,rir:null,rpe:null}
 ]
});
function freeze(x){if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;}
freeze(DEMO_WORKOUT);

// account -> synthetic grant. 'member' deliberately has none (locked demo).
const GRANTS=Object.freeze({
 member2:{id:'syn-ai-trial-member2',kind:'trial',tier:'ai',startOffset:-2*DAY,length:30*DAY},
 routea:{id:'syn-pt-routea',kind:'personal_coaching',tier:'ai',startOffset:-10*DAY,length:90*DAY},
 // Onboarding (claude/youri-intake): two fresh synthetic sign-ups, one AI trial, one Free.
 member3:{id:'syn-ai-trial-member3',kind:'trial',tier:'ai',startOffset:0,length:30*DAY},
 member4:{id:'syn-free-member4',kind:'free_signup',tier:'free',startOffset:0,length:365*DAY}
});

// Returns {envelope, expected, now} bound to the server-selected view, or null.
function entitlementFor(account,view){
 const g=GRANTS[account];
 if(!g||!view||view.role!=='member'||!Number.isSafeInteger(view.state?.clock))return null;
 const now=view.state.clock,start=now+g.startOffset;
 const envelope={scope:{synthetic_only:true,actor:view.actor,workspace:view.workspace},issuedAt:now-DAY,expiresAt:now+DAY,
  source:{id:'syn-youri-source-'+account,version:1,synthetic_only:true,verified:true,
   grants:[{id:g.id,kind:g.kind,tier:g.tier,start,end:start+g.length,revoked:false}]}};
 const expected={actor:view.actor,workspace:view.workspace,sourceId:envelope.source.id,version:1,sha256:A.digest(envelope)};
 return {envelope,expected,now};
}
// Synthetic display name a trainer sees in a Youri AI day-change note (OB-9).
// Never a real person; accounts without an entry get a neutral label.
const CLIENT_NAMES=Object.freeze({routea:'Sanne (synthetisch)'});
function clientName(account){return Object.hasOwn(CLIENT_NAMES,account)?CLIENT_NAMES[account]:null;}
module.exports=Object.freeze({DEMO_WORKOUT,GRANTS,entitlementFor,CLIENT_NAMES,clientName});
