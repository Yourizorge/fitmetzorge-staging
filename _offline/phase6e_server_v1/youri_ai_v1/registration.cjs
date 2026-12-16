'use strict';
// Youri AI day registration (owner decision OB-10, V9).
//
// A confirmed adapted workout (short / light / substituted) is saved as its own
// entry under that day and that training, marked "aangepast door Youri AI", with
// ONLY the adapted exercises and sets. It is stored next to the frozen
// registratie12 records in the SAME workout12 workspace state, so it reuses the
// existing registration store transaction path unchanged (durable: one
// RegistrationStore.execute transaction = head + revision + request receipt +
// audit in PostgreSQL; preview: the in-memory workout12 state). No new table and
// no migration. The frozen records[], the original snapshot and the accepted
// plan are never touched: the original plan stays as it was for next time.
const MARKER='aangepast_door_youri_ai';
const KINDS=Object.freeze(['short','light','substitute']);
const MAX_ENTRIES=100;
const fail=code=>{throw new Error(code);};
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const str=(x,max=160)=>typeof x==='string'&&x.length>0&&x.length<=max;
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;

function validateSet(s){
 if(!exact(s,['index','reps','load','rir','rpe','completed']))fail('youri_set');
 if(!int(s.index,1,20)||typeof s.completed!=='boolean')fail('youri_set');
 if(s.reps!==null&&!int(s.reps,0,1000))fail('youri_set_value');
 if(s.load!==null&&(!exact(s.load,['value','unit'])||!['kg','lb'].includes(s.load.unit)||s.load.value!==null&&!(Number.isFinite(s.load.value)&&s.load.value>=0&&s.load.value<=10000)))fail('youri_set_value');
 if(s.rir!==null&&!int(s.rir,0,10))fail('youri_set_value');
 if(s.rpe!==null&&!(Number.isFinite(s.rpe)&&s.rpe>=1&&s.rpe<=10&&Number.isInteger(s.rpe*2)))fail('youri_set_value');
}
function validateEntry(e){
 if(!exact(e,['id','marker','kind','date','weekday','language','session','plan_version','plan_unchanged','exercises']))fail('youri_entry');
 if(typeof e.id!=='string'||!/^[a-f0-9]{64}$/.test(e.id)||e.marker!==MARKER||!KINDS.includes(e.kind)||e.plan_unchanged!==true)fail('youri_entry');
 if(typeof e.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(e.date)||!['mon','tue','wed','thu','fri','sat','sun'].includes(e.weekday)||!['nl','en','de'].includes(e.language))fail('youri_entry');
 if(!exact(e.session,['key','source','title'])||!str(e.session.key,64)||!['plan','synthetic_demo'].includes(e.session.source)||!str(e.session.title))fail('youri_entry_session');
 if(e.plan_version!==null&&!int(e.plan_version,0,100000))fail('youri_entry');
 if(!Array.isArray(e.exercises)||e.exercises.length<1||e.exercises.length>30)fail('youri_entry_exercises');
 const ids=new Set();let completed=0;
 for(const x of e.exercises){
  if(!exact(x,['id','label','substitute','sets'])||!str(x.id,128)||ids.has(x.id)||!str(x.label))fail('youri_entry_exercise');ids.add(x.id);
  if(x.substitute!==null&&(!exact(x.substitute,['id','label'])||!str(x.substitute.id,128)||!str(x.substitute.label)))fail('youri_entry_exercise');
  if(!Array.isArray(x.sets)||x.sets.length<1||x.sets.length>20)fail('youri_entry_sets');
  x.sets.forEach((s,i)=>{validateSet(s);if(s.index!==i+1)fail('youri_set');if(s.completed)completed++;});
 }
 if(!completed)fail('missing');
}
function transition(s,request){
 if(!s||s.slice!=='registration12')fail('registration_source');
 if(!s.consent)fail('consent');
 if(!exact(request,['action','data'])||request.action!=='youri_day_register'||!exact(request.data,['entry']))fail('payload');
 const entry=request.data.entry;validateEntry(entry);
 const days=Array.isArray(s.youri_days)?s.youri_days:[];
 if(days.some(d=>d.id===entry.id))fail('youri_already_registered');
 if(days.length>=MAX_ENTRIES)fail('synthetic_capacity');
 if(s.revision>=250)fail('synthetic_capacity');
 const next=structuredClone(s);
 next.youri_days=[...structuredClone(days),structuredClone(entry)];
 next.revision++;next.events.push({revision:next.revision,action:'youri_day_register',source:s.source});
 return next;
}
// View addition: only present once something was registered, so the frozen
// registratie12/workout12 view shape is unchanged for everyone else.
function view(s){return Array.isArray(s?.youri_days)?{youri_days:structuredClone(s.youri_days)}:{};}
module.exports=Object.freeze({transition,view,validateEntry,MARKER,KINDS,MAX_ENTRIES});
