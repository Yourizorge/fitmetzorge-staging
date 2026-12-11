'use strict';
// Read-only handoff inside the existing candidate. The views must already have
// been returned for the logged-in account; this is not browser authorization.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZWorkoutHandoff=api;})(globalThis,()=>{
 const words={
  title:['Mijn trainingssessie','My workout session','Meine Trainingseinheit'],
  note:['Dit is je bestaande sessie met de oorspronkelijke opdracht. Dit bewijst niet dat dit je huidige plan of de training van vandaag is.','This is your existing session with its original instructions. It is not proof of your current plan or today’s scheduled workout.','Dies ist deine bestehende Einheit mit dem ursprünglichen Auftrag. Sie belegt nicht deinen aktuellen Plan oder das heutige Training.'],
  open:['Trainingssessie bekijken','View workout session','Trainingseinheit ansehen'],
  back:['Terug naar Vandaag','Back to Today','Zurück zu Heute'],
  unavailable:['De sessie kan niet betrouwbaar worden gekoppeld. Er wordt niets gewijzigd.','The session cannot be reliably linked. Nothing is changed.','Die Einheit lässt sich nicht zuverlässig zuordnen. Nichts wird geändert.'],
  missing:['Geen opgeslagen registratie','No saved registration','Keine gespeicherte Aufzeichnung'],
  saved:['Opgeslagen in de simulatie','Saved in the simulation','In der Simulation gespeichert'],
  ready:['Nog niet gestart','Not started','Noch nicht begonnen'],started:['Gestart; nog niet afgerond','Started; not yet finished','Begonnen; noch nicht abgeschlossen'],finished:['Expliciet afgerond','Explicitly finished','Ausdrücklich abgeschlossen'],
  planned:['Geplande sets','Planned sets','Geplante Sätze'],recorded:['Als uitgevoerd geregistreerd','Recorded as performed','Als ausgeführt erfasst'],
  version:['Registratieversie','Registration version','Aufzeichnungsversion'],source:['Oorspronkelijk schema','Original plan','Ursprünglicher Plan'],
  privacy:['De bestaande registratie blijft leesbaar. Nieuwe verwerking is geblokkeerd in deze sessie.','The existing record remains readable. New processing is blocked in this session.','Die bestehende Aufzeichnung bleibt lesbar. Neue Verarbeitung ist in dieser Einheit gesperrt.'],
  changed:['De bron of sessie is veranderd. Open het overzicht opnieuw.','The source or session changed. Open the overview again.','Quelle oder Sitzung geändert. Öffne die Übersicht erneut.']
 };
 const text=(key,lang)=>words[key][[0,1,2].includes(lang)?lang:0];
 const id=x=>typeof x==='string'&&x.length>0&&x.length<=160;
 const integer=x=>Number.isSafeInteger(x)&&x>=0;
 function project(current,views){
  const no=reason=>({ok:false,reason});
  if(!current||!Array.isArray(views)||!views.includes(current)||current.role!=='member'||!id(current.actor))return no('unavailable');
  const own=views.filter(v=>v?.actor===current.actor&&v.role==='member');
  const homes=own.filter(v=>v.capabilities?.registration12===false),sessions=own.filter(v=>v.capabilities?.registration12===true&&v.capabilities?.journey12===true);
  if(homes.length!==1||sessions.length!==1)return no('unavailable');
  const home=homes[0],workout=sessions[0],s=workout.state,p=s?.snapshot;
  if(![home,workout].includes(current)||home.workspace===workout.workspace||!id(home.workspace)||!id(workout.workspace)||!integer(home.version)||!integer(workout.version)||s?.revision!==workout.version||!id(s.source)||!p||!id(p.id)||!id(p.session_id)||!id(p.subject_id)||!id(p.plan_ref?.id)||!integer(p.plan_ref?.revision)||!Array.isArray(p.exercises)||!Array.isArray(s.registrations)||!['ready','started','finished'].includes(s.session12?.status))return no('unavailable');
  const keys=new Set();let total=0;
  for(const exercise of p.exercises){
   if(!exercise||!id(exercise.exercise_id)||!Array.isArray(exercise.sets))return no('unavailable');
   for(const set of exercise.sets){if(!set)return no('unavailable');const key=exercise.exercise_id+':'+set.index;if(!Number.isSafeInteger(set.index)||set.index<1||keys.has(key))return no('unavailable');keys.add(key);total++;}
  }
  if(!total)return no('unavailable');
  const latest=s.registrations.at(-1);let completed=0;
  if(s.registrations.length&&(!latest||typeof latest!=='object'))return no('unavailable');
  if(latest){
   if(latest.snapshot_id!==p.id||latest.session_id!==p.session_id||latest.subject_id!==p.subject_id||latest.source_hash!==s.source||!integer(latest.revision)||!Array.isArray(latest.sets)||latest.sets.length!==total)return no('unavailable');
   const seen=new Set(),rowIds=new Set();
   for(const row of latest.sets){if(!row)return no('unavailable');const key=row.exercise_id+':'+row.set_index;if(!keys.has(key)||seen.has(key)||!id(row.id)||rowIds.has(row.id)||row.subject_id!==p.subject_id||row.snapshot_id!==p.id||row.session_id!==p.session_id||typeof row.completed!=='boolean')return no('unavailable');seen.add(key);rowIds.add(row.id);if(row.completed)completed++;}
  }
  return {ok:true,home,workout,target:current===home?workout:home,fromHome:current===home,total,completed,revision:latest?.revision??null,status:s.session12.status,consent:s.consent===true,plan:p.plan_ref};
 }
 function create({document,host,getView,getViews,epoch,language,navigate,isBusy}){
  const view=getView(),views=getViews(),boundEpoch=epoch(),binding=project(view,views);let alive=true;
  const signature=JSON.stringify(binding),lang=language(),root=document.createElement('section');root.className='fmz-workout-handoff';host.append(root);
  function line(tag,content,cls){const node=document.createElement(tag);node.textContent=content;if(cls)node.className=cls;root.append(node);return node;}
  line('h2',text('title',lang));
  if(!binding.ok){line('p',text('unavailable',lang));return {destroy(){alive=false;host.replaceChildren();}};}
  line('p',text('note',lang),'wh-note');
  line('p',text(binding.status,lang),'wh-status');
  const counts=line('dl','','wh-counts');
  for(const [label,value] of [['planned',binding.total],['recorded',binding.completed]]){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=text(label,lang);dd.textContent=String(value);counts.append(dt,dd);}
  line('p',binding.revision===null?text('missing',lang):text('saved',lang)+' · '+text('version',lang)+' '+binding.revision,'wh-registration');
  line('p',text('source',lang)+': '+binding.plan.id+' · v'+binding.plan.revision,'wh-source');
  if(!binding.consent)line('p',text('privacy',lang));
  const feedback=line('p','','wh-feedback');feedback.setAttribute('role','status');
  const button=line('button',text(binding.fromHome?'open':'back',lang));button.type='button';button.dataset.workoutHandoff=binding.fromHome?'open':'back';
  const valid=()=>{
   const valid=alive&&host.isConnected&&getView()===view&&epoch()===boundEpoch&&getViews().includes(binding.home)&&getViews().includes(binding.workout)&&JSON.stringify(project(view,getViews()))===signature;
   if(!valid&&alive&&host.isConnected&&getView()===view&&epoch()===boundEpoch){feedback.textContent=text('changed',lang);button.disabled=true;}
   return valid;
  };
  button.onclick=()=>{
   if(isBusy())return;
   if(!valid()){feedback.textContent=text('changed',lang);button.disabled=true;return;}
   // The existing navigation review decides whether unsaved input may be left.
   navigate(binding.target,binding.fromHome?'training':'today',button,valid);
  };
  return {destroy(){alive=false;button.onclick=null;host.replaceChildren();}};
 }
 return {project,create,text};
});
