'use strict';
// Historie (wat je getraind hebt) en Afspraken met Youri, in de app zelf. Ze vervangen de oude schermen (2026-12-26). Alleen tonen.
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberHistorie=api;})(globalThis,root=>{
 const T={title:['Trainingshistorie','Training history','Trainingsverlauf'],empty:['Nog geen trainingen. Na je eerste training zie je hier wat je deed.','No workouts yet. After your first workout you will see here what you did.','Noch keine Trainings. Nach deinem ersten Training siehst du hier, was du gemacht hast.'],
  loading:['Laden…','Loading…','Wird geladen…'],failed:['Laden lukte niet. Controleer je internet en probeer het opnieuw.','Loading failed. Check your connection and try again.','Laden fehlgeschlagen. Prüfe deine Verbindung und versuche es erneut.'],again:['Opnieuw proberen','Try again','Erneut versuchen'],
  sets:['{n} sets','{n} sets','{n} Sätze'],set1:['1 set','1 set','1 Satz'],done:['Training afgerond','Workout finished','Training abgeschlossen'],part:['Niet afgerond','Not finished','Nicht abgeschlossen'],reps:['{n} herhalingen','{n} reps','{n} Wdh.'],
  appts:['Afspraken met Youri','Appointments with Youri','Termine mit Youri'],noAppts:['Er staan geen afspraken gepland.','There are no appointments planned.','Es sind keine Termine geplant.']};
 const setText=(c,s,secs)=>s.load?c.K.decimal(s.load,Number.isInteger(s.load)?0:1,c.lang)+' kg × '+(s.reps??'–')+(secs?' '+c.K.W.sec[c.lang]:''):secs?(s.reps??'–')+' '+c.K.W.sec[c.lang]:T.reps[c.lang].replace('{n}',s.reps??'–');
 // Gelijke sets achter elkaar samen: "3 × 10 herhalingen", "60 kg × 8 (3 sets)".
 const setsText=(c,sets,secs)=>{const out=[];for(const s of sets){const x=setText(c,s,secs),l=out.at(-1);if(l&&l.x===x)l.n++;else out.push({x,n:1,kg:!!s.load});}
  return out.map(o=>o.n===1?o.x:o.kg?o.x+' ('+T.sets[c.lang].replace('{n}',o.n)+')':o.n+' × '+o.x).join(', ');};
 const nameOf=(c,x)=>root.FMZOefNaam?root.FMZOefNaam.naam(x,c.lang,x):x.replace(/-/g,' ');
 function historie(c,{kop}){
  const {h}=c,l=c.lang,m=c.mem('historie'),out=[kop(c,{title:T.title[l],back:c.K.href('profiel')})],wrap=h('div','wrap');out.push(wrap);
  const load=()=>{m.busy=true;m.fail=false;c.req('member_history',{}).then(r=>{m.busy=false;if(r?.ok){m.days=r.days;m.at=Date.now();}else m.fail=true;c.rerender();},()=>{m.busy=false;m.fail=true;c.rerender();});};
  if(!m.busy&&!m.fail&&(!m.days||Date.now()-m.at>60000))load();
  if(m.fail)wrap.append(h('section','kaart',h('p','label',T.failed[l]),h('button',{type:'button',class:'knop rand',on:{click:()=>{load();c.rerender();}}},T.again[l])));
  else if(!m.days)wrap.append(h('p','label',T.loading[l]));
  else if(!m.days.length)wrap.append(h('section','kaart',h('p','leeg',T.empty[l])));
  else for(const d of m.days)wrap.append(h('section','kaart',h('h2',{class:'vraag',style:'margin:0'},c.K.dateText(d.day,l)),
   h('p','label',T[d.done?'done':'part'][l]+(d.sets?' · '+(d.sets===1?T.set1[l]:T.sets[l].replace('{n}',d.sets)):'')),
   ...d.exercises.map(e=>h('div','hist',h('b',null,nameOf(c,e.exercise)),h('span','label',setsText(c,e.sets,!!root.FMZMemberOefening?.timed?.(e.exercise)))))));
  return out;
 }
 function afspraken(c,{kop}){
  const {h}=c,l=c.lang,a=c.d.agenda||{},rows=(a.rows||[]).filter(r=>r.status==='planned'&&r.date>=(a.today||'')).sort((x,y)=>(x.date+x.time).localeCompare(y.date+y.time));
  return [kop(c,{title:T.appts[l],back:c.K.href('profiel')}),h('div','wrap',...(rows.length?rows.map(r=>h('section','kaart',h('h2',{class:'vraag',style:'margin:0'},c.K.dateText(r.date,l)+' · '+r.time+'–'+r.end),
   h('p','label',[r.type,r.location].filter(Boolean).join(' · ')),c.d.member?.client&&!c.isOwner?root.FMZMemberVerzetten?.part(c,r):null)):[h('section','kaart',h('p','leeg',T.noAppts[l]))]))];
 }
 return Object.freeze({T,historie,afspraken});
});
