'use strict';
// member_v1: los trainen (Youri 2027-01-02): tap a day on Training and fill in the exercises you did, without a schema.
// Saved as ordinary sets (member_set) with key los:<day>:<exercise no>:<set no> and the exercise, so history, records,
// "vorige keer" and the week streak work as for a schema. Lines not ticked yet live in page memory only.
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberLos=api;})(globalThis,root=>{
 const BACK=7,MAX_EX=30,MAX_ROWS=20;
 const T={
  title:['Losse training','Single workout','Einzelnes Training'],
  hint:['Tik op een dag om die dag te bekijken of zelf oefeningen in te vullen.','Tap a day to see that day or to fill in exercises yourself.','Tippe auf einen Tag, um ihn anzusehen oder selbst Übungen einzutragen.'],
  empty:['Vul hier in wat je gedaan hebt. Een schema is niet nodig.','Fill in what you did. You do not need a plan.','Trag hier ein, was du gemacht hast. Ein Plan ist nicht nötig.'],
  extra:['Iets extra\'s gedaan? Vul het hier in.','Did something extra? Fill it in here.','Etwas extra gemacht? Trag es hier ein.'],
  did:['Al gedaan op deze dag','Already done on this day','An diesem Tag schon gemacht'],
  future:['Deze dag komt nog. Vul je training in op de dag zelf of erna.','This day is still to come. Fill in your workout on the day itself or after it.','Dieser Tag kommt noch. Trag dein Training am Tag selbst oder danach ein.'],
  old:['Invullen kan tot 7 dagen terug. Wat je eerder deed, staat bij je trainingshistorie.','You can fill in up to 7 days back. What you did before is in your training history.','Eintragen geht bis zu 7 Tage zurück. Was du davor gemacht hast, steht in deinem Trainingsverlauf.'],
  history:['Trainingshistorie bekijken','See training history','Trainingsverlauf ansehen'],
  add:['Oefening toevoegen','Add exercise','Übung hinzufügen'],addSet:['Set erbij','Add set','Satz hinzufügen'],
  remove:['Oefening weghalen','Remove exercise','Übung entfernen'],
  removeQ:['Deze oefening en de ingevulde sets weghalen?','Remove this exercise and its sets?','Diese Übung und die eingetragenen Sätze entfernen?'],
  already:['Deze oefening staat er al. Er is een set bij gezet.','This exercise is already there. A set was added.','Diese Übung ist schon da. Ein Satz wurde hinzugefügt.'],
  full:['Er passen niet meer oefeningen op deze dag.','No more exercises fit on this day.','An diesem Tag passen keine weiteren Übungen.'],
  tick:['Tik op het vinkje om een set op te slaan.','Tap the tick to save a set.','Tippe auf das Häkchen, um einen Satz zu speichern.'],
  prev:['Vorige week','Last week','Letzte Woche'],now:['Deze week','This week','Diese Woche'],
  quick:['Zonder schema','Without a plan','Ohne Plan'],home:['15 minuten thuis','15 minutes at home','15 Minuten zu Hause'],homeSub:['Zonder spullen','No equipment','Ohne Geräte'],
  all:['Alle trainingen','All workouts','Alle Trainings']};
 const tx=(c,k)=>T[k][c.lang]||T[k][0];
 const id=day=>'los:'+day,key=(day,n,i)=>id(day)+':'+n+':'+i;
 const vandaag=c=>c.d.member?.today||c.K.amsDay(Date.now());
 const mag=(c,day)=>day<=vandaag(c)&&day>=c.K.addDays(vandaag(c),-BACK);
 const dagLog=(c,day)=>(c.d.member?.log||{})[day]||{};
 const sets=(c,day)=>Object.entries(dagLog(c,day).sets||{}).map(([k,v])=>{const m=/^los:(\d{4}-\d\d-\d\d):(\d+):(\d+)$/.exec(k);return m&&m[1]===day&&v?.exercise?{n:Number(m[2]),i:Number(m[3]),v}:null;}).filter(Boolean);
 const heeft=(c,day)=>sets(c,day).length>0;
 const klaar=(c,day)=>(dagLog(c,day).done||[]).includes(id(day));
 const concept=(c,day)=>{const m=c.mem('los');m.dagen=m.dagen||{};return m.dagen[day]=m.dagen[day]||[];};
 // The exercises of one day: what is saved plus the lines still open on this page.
 function lijst(c,day){
  const by=new Map();
  for(const {n,i,v} of sets(c,day)){if(!by.has(n))by.set(n,{n,slug:v.exercise,rows:0,sets:{}});const e=by.get(n);e.sets[i]=v;e.rows=Math.max(e.rows,i);}
  for(const x of concept(c,day)){const e=by.get(x.n);if(e)e.rows=Math.max(e.rows,x.rows);else by.set(x.n,{n:x.n,slug:x.slug,rows:x.rows,sets:{}});}
  return [...by.values()].sort((a,b)=>a.n-b.n);
 }
 // Keep the lines of an exercise on the page (rows), also when none of its sets is saved any more.
 function houd(c,day,e,rows){const d=concept(c,day),x=d.find(y=>y.n===e.n);if(x)x.rows=rows;else d.push({n:e.n,slug:e.slug,rows});}
 const vorige=(c,slug,day)=>c.K.lastTime(c.d.member?.log,slug,day);
 function voeg(c,day,slug){
  const list=lijst(c,day),old=list.find(e=>e.slug===slug);
  if(old){houd(c,day,old,Math.min(MAX_ROWS,old.rows+1));return 'bestaat';}
  if(list.length>=MAX_EX)return 'vol';
  const e={n:Math.max(0,...list.map(x=>x.n))+1,slug};
  houd(c,day,e,Math.min(MAX_ROWS,vorige(c,slug,day)?.sets.length||3));return 'nieuw';
 }
 const vergeet=(c,day,n,i)=>{for(const f of [':load',':reps'])delete c.input[key(day,n,i)+f];};
 async function weg(c,day,e){
  for(const i of Object.keys(e.sets))if(!await c.bewaar('member_set_remove',{day,key:key(day,e.n,i)}))return false;
  const m=c.mem('los');m.dagen[day]=concept(c,day).filter(x=>x.n!==e.n);for(let i=1;i<=e.rows;i++)vergeet(c,day,e.n,i);
  return true;
 }
 // The day as a workout (K.workouts shape) for the summary after finishing.
 const training=(c,day)=>({id:id(day),exercises:lijst(c,day).map(e=>({exercise:e.slug,sets:Object.entries(e.sets).map(([i,v])=>({id:key(day,e.n,i),actual:{load:v.load,reps:v.reps}}))})).filter(e=>e.sets.length)});
 const naam=(c,slug)=>root.FMZOefNaam?root.FMZOefNaam.naam(slug,c.lang,slug.replace(/-/g,' ')):slug.replace(/-/g,' ');

 function oefening(c,day,e,t){
  const {h,K}=c,O=root.FMZMemberOefening,L=c.lang,nm=naam(c,e.slug),hold=!!O?.timed?.(e.slug),prev=vorige(c,e.slug,day);
  // No kg field for bodyweight, unless the member does it with extra weight (now or last time).
  const bw=!!O?.bodyweight?.(e.slug)&&!O?.extraWeight?.(e.slug)&&![...(prev?.sets||[]),...Object.values(e.sets)].some(x=>x.load);
  const cols=(bw?' geen-kg':'')+(prev?' met-vorig':''),typ=x=>String(x).replace('.',L===1?'.':','),unit=hold?K.W.sec[L]:t(c,'reps').toLowerCase();
  const rows=[];let kgVoor='';
  for(let i=1;i<=e.rows;i++){
   const s=e.sets[i],done=!!s,k=key(day,e.n,i),kL=k+':load',kR=k+':reps',lab=nm+' · '+t(c,'set')+' '+i+' ';
   // The next set starts with the weight of the set before it: visible in the field, so the member can change it.
   const lv=done?typ(s.load??''):c.input[kL]??kgVoor,rv=done?String(s.reps??''):c.input[kR]??'';if(lv!=='')kgVoor=lv;
   const kg=bw?null:h('input',{class:'vak',type:'text',inputmode:'decimal',autocomplete:'off',maxlength:'9',value:lv,placeholder:'—','aria-label':lab+'kg',readonly:done||null,on:{input:ev=>{c.input[kL]=ev.target.value;}}});
   const reps=h('input',{class:'vak',type:'number',inputmode:'numeric',min:'1',value:rv,placeholder:'—','aria-label':lab+unit,readonly:done||null,on:{input:ev=>{c.input[kR]=ev.target.value;}}});
   const vink=h('button',{type:'button',class:done?'vink ja':'vink','aria-label':t(c,'recordSet')+' '+i+' · '+nm,'aria-pressed':String(done),on:{click:async()=>{
    if(done){vink.disabled=true;if(await c.bewaar('member_set_remove',{day,key:k})){houd(c,day,e,e.rows);c.input[kL]=lv;c.input[kR]=rv;c.rerender();}else{vink.disabled=false;c.toast(t(c,'notSaved'),true);}return;}
    const load=kg?K.kiloIn(kg.value):null,r=String(reps.value).trim(),n=/^\d{1,4}$/.test(r)?Number(r):NaN;
    if(r===''){c.toast(t(c,'fillReps'),true);try{reps.focus();}catch{}return;}
    if(Number.isNaN(load)||load>1000||!(n>=1&&n<=1000)){c.toast(t(c,'notSaved'),true);return;}
    vink.disabled=true;houd(c,day,e,e.rows);
    if(await c.bewaar('member_set',{day,key:k,load,reps:n,rpe:null,exercise:e.slug})){vergeet(c,day,e.n,i);c.rerender();}else{vink.disabled=false;c.toast(t(c,'notSaved'),true);}
   }}},c.icon('vink'));
   const last=prev?.sets[i-1],hasKg=last&&last.load!==null&&last.load!==undefined,txt=last?(hasKg?K.kilo(last.load,L)+' kg × ':'')+(last.reps??'—')+(hold||!hasKg?' '+unit:''):'';
   const old=!prev?null:!last?h('span'):h('button',{type:'button',class:'vorig',disabled:done||null,'aria-label':t(c,'prevCopy',{v:txt}),on:{click:()=>{
    if(kg&&hasKg){kg.value=typ(last.load);c.input[kL]=kg.value;}if(last.reps!==null&&last.reps!==undefined){reps.value=String(last.reps);c.input[kR]=reps.value;}}}},
    h('b',null,hasKg?K.kilo(last.load,L)+' kg':String(last.reps??'—')),h('span',null,hasKg?'× '+(last.reps??'—')+(hold?' '+unit:''):hold?unit:t(c,'prevReps')));
   rows.push(h('div',(done?'set klaar':'set')+cols,h('span','n',String(i)),old,kg,reps,vink));
  }
  return h('div',{class:'los-oef',role:'group','aria-label':nm},
   h('div','los-kop',O?.thumb?.(c,{exercise:e.slug,label:nm},{})||null,h('b',null,nm),
    h('button',{type:'button',class:'los-weg','aria-label':tx(c,'remove')+' · '+nm,on:{click:async ev=>{const b=ev.currentTarget;
     if(Object.keys(e.sets).length&&root.confirm&&!root.confirm(tx(c,'removeQ')))return;b.disabled=true;
     if(!await weg(c,day,e)){b.disabled=false;c.toast(t(c,'notSaved'),true);}c.rerender();}}},c.icon('kruis'))),
   h('div','setkop'+cols,h('span',{style:'text-align:center'},t(c,'set')),prev?h('span',{style:'text-align:center'},t(c,'prevHead')):null,bw?null:h('span',null,'kg'),h('span',null,hold?t(c,'secHead'):t(c,'reps')),h('span')),
   ...rows,e.rows<MAX_ROWS?h('button',{type:'button',class:'link los-set',on:{click:()=>{houd(c,day,e,e.rows+1);c.rerender();}}},c.icon('plus'),tx(c,'addSet')):null);
 }
 // What was logged that day with a schema (or the home workout): read only, so nobody fills it in twice.
 function gedaan(c,day,t){
  const {h,K}=c,e=dagLog(c,day),by=new Map(),H=root.FMZMemberHistorie;
  for(const [k,v] of Object.entries(e.sets||{}).sort(([a],[b])=>a.localeCompare(b,'en',{numeric:true})))if(!k.startsWith('los:')&&v?.exercise){if(!by.has(v.exercise))by.set(v.exercise,[]);by.get(v.exercise).push(v);}
  const done=(e.done||[]).some(w=>!/^los:/.test(w));if(!by.size&&!done)return null;
  return h('section',{class:'kaart','aria-label':tx(c,'did')},h('div','los-titel',h('h2',{style:'font-size:20px;margin:0'},tx(c,'did')),done?h('span','pil',c.icon('vink'),t(c,'done')):null),
   ...[...by].map(([slug,list])=>h('div','hist',h('b',null,naam(c,slug)),h('span','label',H?H.setsText(c,list,!!root.FMZMemberOefening?.timed?.(slug)):list.map(s=>(s.load?K.kilo(s.load,c.lang)+' kg × ':'')+(s.reps??'—')).join(', ')))));
 }
 // The card for one day. t = the word function of screens.js; naast = a schema workout is shown above it.
 function kaart(c,day,t,naast=false){
  const {h,K}=c,box=(...kids)=>h('section',{class:'kaart los','aria-label':tx(c,'title')},h('div','los-titel',h('div',null,h('h2',{style:'font-size:20px;margin:0'},tx(c,'title')),h('p','label',K.dateText(day,c.lang))),klaar(c,day)?h('span','pil',c.icon('vink'),t(c,'done')):null),...kids);
  if(day>vandaag(c))return box(h('p','leeg',tx(c,'future')));
  if(!mag(c,day))return box(h('p','leeg',tx(c,'old')),h('a',{class:'knop rand',href:K.href('historie')},tx(c,'history')));
  const list=lijst(c,day),m=c.mem('los');
  return box(list.length?h('p','label',tx(c,'tick')):h('p','leeg',tx(c,naast?'extra':'empty')),...list.map(e=>oefening(c,day,e,t)),
   h('button',{type:'button',class:'knop '+(list.length||naast?'rand':'vol'),style:'margin-top:12px',on:{click:()=>{m.pick={day,q:'',g:null,n:30};c.rerender();}}},c.icon('plus'),tx(c,'add')),
   heeft(c,day)&&!klaar(c,day)?h('button',{type:'button',class:'knop vol',style:'margin-top:10px',on:{click:async ev=>{const b=ev.currentTarget;b.disabled=true;
    if(await c.finish(id(day),{day,w:training(c,day)})){if(!root.FMZMemberRecords?.open?.())c.toast(t(c,'finished'));c.rerender();}else{b.disabled=false;c.toast(t(c,'notSaved'),true);}}}},c.icon('vink'),t(c,'finish')):null);
 }
 // Training, under the schema cards: two equal buttons. Losse training opens today and brings its card into view.
 function snel(c){
  const {h,K}=c,inhoud=(icon,a,b)=>[h('span','ico',c.icon(icon)),h('span','t',h('b',null,tx(c,a)),h('span',null,tx(c,b)))];
  return h('div','snel',h('button',{type:'button',class:'snel-knop',on:{click:()=>{const m=c.mem('training');m.week=0;m.dag=vandaag(c);c.rerender();
    root.setTimeout(()=>{const calm=root.matchMedia?.('(prefers-reduced-motion:reduce)').matches;root.document?.querySelector('.lm .week-kop')?.scrollIntoView({block:'start',behavior:calm?'auto':'smooth'});},60);}}},...inhoud('plus','title','quick')),
   h('a',{class:'snel-knop',href:K.href('thuis')},...inhoud('huis','home','homeSub')));
 }
 // The exercise picker of the schema editor (coach.js), now adding to this day.
 function kiezer(c){
  const m=c.mem('los'),pk=m.pick,C=root.FMZMemberCoach;if(!pk||!C?.kiezer)return null;
  return C.kiezer(c,{pk,title:tx(c,'add')+' · '+c.K.dateText(pk.day,c.lang),close:()=>{m.pick=null;c.rerender();},pick:x=>{const r=voeg(c,pk.day,x.slug);m.pick=null;
   if(r==='bestaat')c.toast(tx(c,'already'));else if(r==='vol')c.toast(tx(c,'full'),true);c.rerender();}});
 }
 return Object.freeze({T,tx,id,mag,lijst,voeg,weg,heeft,klaar,snel,kaart,gedaan,kiezer,training});
});
