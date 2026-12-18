'use strict';
// owner_v1 fase 9B: dossier work tabs — schema builder (training + voeding), private
// sparring with Youri AI, and progress photos to review. Rendered by owner_v1/ui.js.
// All text through textContent; photos shown as blob URLs (CSP img-src blob:).
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZOwnerWork=api;})(globalThis,root=>{
 const T={
  inLibrary:'In de bibliotheek: met animatie en uitleg',ownExercise:'Eigen oefening: zonder animatie',
  schemaLead:'Maak of wijzig het schema. Opslaan bewaart een concept dat alleen jij ziet; publiceren zet het in de app van je klant.',
  published:(v,d)=>`Gepubliceerd: versie ${v} op ${d}`,notPublished:'Nog niet gepubliceerd',draftAt:d=>`Concept opgeslagen ${d}`,
  training:'Training',day:'Dag',dayName:'Naam van de dag',addDay:'Dag toevoegen',removeDay:'Dag verwijderen',addEx:'Oefening toevoegen',
  exCols:['Oefening','Sets','Herhalingen','Rust (s)','Gewicht','Notitie'],remove:'Verwijderen',noDays:'Nog geen trainingsdagen. Voeg een dag toe of vraag Youri AI om een voorstel.',
  nutrition:'Voeding',kcal:'Dagdoel kcal',protein:'Dagdoel eiwit (g)',addMeal:'Maaltijd toevoegen',removeMeal:'Maaltijd verwijderen',mealName:'Maaltijd',time:'Tijd',
  addItem:'Onderdeel toevoegen',itemCols:['Onderdeel','Hoeveelheid','kcal','Eiwit (g)'],noMeals:'Nog geen maaltijden.',
  total:(k,p)=>`Totaal ${k} kcal en ${p} g eiwit`,vsGoal:(k,p)=>` (doel ${k??'—'} kcal, ${p??'—'} g)`,
  note:'Toelichting voor je klant',saveDraft:'Concept opslaan',publish:n=>`Publiceren naar ${n}`,saved:'Concept opgeslagen. Je klant ziet het nog niet.',
  publishedNow:n=>`Gepubliceerd. ${n} ziet het nieuwe schema in de app.`,invalid:'Controleer het schema: elke dag, oefening, maaltijd en onderdeel heeft een naam; sets 1 tot 10; rust 0 tot 600 seconden.',
  failed:'Dat lukte niet. Probeer het opnieuw.',
  sparLead:'Privé: alleen jij ziet dit gesprek. Youri AI is hier een testversie met vaste regels, geen echte AI.',
  sparNoConsent:n=>`${n} deelt geen gegevens. Youri AI geeft dan alleen algemene tips.`,
  youri:'Youri AI',you:'Jij',ask:'Vraag Youri AI',askLabel:'Je vraag',asking:'Youri AI denkt mee…',empty:'Stel een vraag over deze klant, of kies hieronder.',
  askExample:'Bijvoorbeeld:\nDag A: squat 3x8-10 60 kg, bankdrukken 3x8 rust 120\nDag B: deadlift 3x5, roeien 3x10\nOntbijt 08:00: 60 g havermout, 250 g kwark, 1 banaan',
  askHint:'Typ zelf de oefeningen (sets x herhalingen, gewicht, rust) of maaltijden met hoeveelheden, dan zet Youri AI het in een schema. Of vraag "maak een schema" en hij verzint het.',
  quick:['Maak een schema van 3 dagen','Maak een voedingsvoorstel','Hoe slaapt deze klant?','Tips voor motivatie'],
  useDraft:'Gebruik als concept',leave:'Je schema heeft wijzigingen die nog niet zijn opgeslagen. Weggaan zonder op te slaan?',replace:'Dit vervangt je huidige concept in de schema-bouwer. Doorgaan?',useDraftHint:'Vervangt je huidige concept. Je klant ziet het pas als je publiceert.',draftSummary:(d,m)=>`Voorstel: ${d} trainingsdagen, ${m} maaltijden`,
  draftUsed:'Staat als concept in de schema-bouwer.',
  photosLead:'Foto’s die je klant stuurde. Je reactie ziet je klant in de app.',noPhotos:'Nog geen foto’s ontvangen.',
  status:{nieuw:'Nieuw',bekeken:'Bekeken'},react:'Je reactie',saveReact:'Reactie opslaan',reacted:'Opgeslagen. Je klant ziet je reactie.',
  photoAlt:(n,d)=>`Foto van ${n}, ${d}`,loading:'Foto laden…'
 };
 // Exercises come from the fixed library (English names, also for Dutch and German members).
 // Looked up when used, not when this file loads: in the browser the exercise list may load after this file.
 const lib=()=>({names:root.FMZOefNames||(typeof require==='function'?require('../oefeningen_v1/names.js'):{}),al:root.FMZOefAliases||(typeof require==='function'?require('../oefeningen_v1/aliases.js'):null)});
 let LIST=null;const exercises=()=>{if(!LIST||!LIST.length)LIST=Object.values(lib().names).map(v=>v[0]).sort((a,b)=>a.localeCompare(b,'en'));return LIST;};
 const fixName=v=>{const A=lib().al;return (A&&A.libraryName(v))||v;};
 const known=v=>{const A=lib().al;return !!(A&&A.libraryName(v)===String(v).trim());};
 const emptyPlan=()=>({training:{days:[]},nutrition:{kcal:null,protein:null,meals:[]},note:''});
 const newDay=n=>({name:'Dag '+'ABCDEFG'[n],exercises:[newEx()]});
 const newEx=()=>({name:'',sets:3,reps:'8-10',rest:90,load:'',note:''});
 const newMeal=()=>({name:'',time:'',items:[newItem()]});
 const newItem=()=>({food:'',amount:'',kcal:null,protein:null});
 // '' -> null; otherwise a whole number (NaN stays NaN so the server refuses it).
 const num=v=>{const s=String(v).trim().replace(',','.');return s===''?null:Math.round(Number(s));};
 function totals(n){let k=0,p=0;for(const m of n.meals)for(const i of m.items){k+=i.kcal||0;p+=i.protein||0;}return {kcal:k,protein:p};}

 function create({doc,call,errText,longDay,member,name,rerender,go}){
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  const field=(parent,label,value,{type='text',max,cls='',list,min,maxv,step}={})=>{const l=el('label',null,'ow-field '+cls,parent);el('span',label,null,l);
   const i=el('input',null,null,l);i.type=type;i.value=value??'';if(max)i.maxLength=max;if(list)i.setAttribute('list',list);
   if(min!==undefined)i.min=String(min);if(maxv!==undefined)i.max=String(maxv);if(step)i.step=String(step);return i;};
  const btn=(parent,text,cls,onClick,label)=>{const b=el('button',text,cls,parent);b.type='button';if(label)b.setAttribute('aria-label',label);b.addEventListener('click',onClick);return b;};
  const blobs=[];let dirty=false;
  const ask=text=>{const w=doc.defaultView;return !w||typeof w.confirm!=='function'||w.confirm(text);};
  function destroy(){for(const u of blobs)URL.revokeObjectURL(u);blobs.length=0;}

  // ---------- Schema builder ----------
  async function schema(panel){
   const d=await call('coach_plan_read',{member});
   const plan=structuredClone(d.draft?.plan||d.published?.plan||emptyPlan());
   el('p',T.schemaLead,'ow-lead-sm',panel);
   const st=el('p',null,'ow-statusline',panel);
   el('span',d.published?T.published(d.published.version,longDay(d.published.at)):T.notPublished,d.published?'ow-pill ow-pill-active':'ow-pill ow-pill-wait',st);
   if(d.draft)el('span',T.draftAt(longDay(d.draft.at)),'ow-sub',st);
   if(!doc.getElementById('ow-exercises')){const dl=el('datalist',null,null,doc.body);dl.id='ow-exercises';for(const x of exercises()){const o=el('option',null,null,dl);o.value=x;}}
   const form=el('form',null,'ow-builder',panel);form.noValidate=true;
   const tr=el('section',null,'ow-build-part',form);el('h3',T.training,'ow-build-h',tr);
   const daysBox=el('div',null,'ow-days',tr);
   const nu=el('section',null,'ow-build-part',form);el('h3',T.nutrition,'ow-build-h',nu);
   const goals=el('div',null,'ow-goals',nu);
   const k=field(goals,T.kcal,plan.nutrition.kcal,{type:'number',min:0,maxv:6000,step:10}),p=field(goals,T.protein,plan.nutrition.protein,{type:'number',min:0,maxv:400});
   const sum=el('p',null,'ow-sum',nu);sum.setAttribute('aria-live','polite');
   const mealsBox=el('div',null,'ow-meals',nu);
   const showSum=()=>{const t=totals(plan.nutrition);sum.textContent=T.total(t.kcal,t.protein)+T.vsGoal(plan.nutrition.kcal,plan.nutrition.protein);};
   k.addEventListener('input',()=>{plan.nutrition.kcal=num(k.value);showSum();});p.addEventListener('input',()=>{plan.nutrition.protein=num(p.value);showSum();});
   const noteL=el('label',null,'ow-field ow-wide-field',form);el('span',T.note,null,noteL);const noteT=el('textarea',null,null,noteL);noteT.value=plan.note;noteT.maxLength=500;noteT.rows=3;
   noteT.addEventListener('input',()=>{plan.note=noteT.value;});
   const acts=el('div',null,'ow-build-acts',form);
   const msg=el('p',null,'ow-msg',form);msg.setAttribute('aria-live','polite');

   function drawDays(focus){
    daysBox.replaceChildren();
    if(!plan.training.days.length)el('p',T.noDays,'ow-empty',daysBox);
    plan.training.days.forEach((day,di)=>{
     const card=el('fieldset',null,'ow-daycard',daysBox);el('legend',T.day+' '+(di+1),'ow-sr',card);
     const top=el('div',null,'ow-daytop',card);const dn=field(top,T.dayName,day.name,{max:40,cls:'ow-dayname'});dn.addEventListener('input',()=>{day.name=dn.value;});
     btn(top,T.removeDay,'ow-quiet ow-danger',()=>{plan.training.days.splice(di,1);drawDays();},T.removeDay+': '+(day.name||T.day+' '+(di+1)));
     const ul=el('ol',null,'ow-exlist',card);
     day.exercises.forEach((x,xi)=>{
      const li=el('li',null,'ow-exrow',ul);
      const nm=field(li,T.exCols[0],x.name,{max:60,list:'ow-exercises',cls:'ow-c-name'});nm.addEventListener('input',()=>{x.name=nm.value;tag();});
      // Picked or typed a known exercise: use its English library name; otherwise it stays the own name (no animation).
      const hint=el('span','',known(x.name)?'ow-libhint ow-ok':'ow-libhint',li);const tag=()=>{const ok=known(nm.value);hint.className=ok?'ow-libhint ow-ok':'ow-libhint';hint.textContent=nm.value.trim()?(ok?T.inLibrary:T.ownExercise):'';};tag();
      nm.addEventListener('change',()=>{const f=fixName(nm.value);if(f!==nm.value){nm.value=f;x.name=f;}tag();});
      const s=field(li,T.exCols[1],x.sets,{type:'number',min:1,maxv:10,cls:'ow-c-num'});s.addEventListener('input',()=>{x.sets=num(s.value);});
      const r=field(li,T.exCols[2],x.reps,{max:20,cls:'ow-c-reps'});r.addEventListener('input',()=>{x.reps=r.value;});
      const rs=field(li,T.exCols[3],x.rest,{type:'number',min:0,maxv:600,step:15,cls:'ow-c-num'});rs.addEventListener('input',()=>{x.rest=num(rs.value)??0;});
      const ld=field(li,T.exCols[4],x.load,{max:30,cls:'ow-c-load'});ld.addEventListener('input',()=>{x.load=ld.value;});
      const nt=field(li,T.exCols[5],x.note,{max:200,cls:'ow-c-note'});nt.addEventListener('input',()=>{x.note=nt.value;});
      btn(li,'×','ow-x',()=>{day.exercises.splice(xi,1);drawDays();},T.remove+': '+(x.name||T.exCols[0]));
      if(focus&&focus[0]===di&&focus[1]===xi)setTimeout(()=>nm.focus(),0);
     });
     if(day.exercises.length<12)btn(card,'+ '+T.addEx,'ow-ghost ow-small',()=>{day.exercises.push(newEx());drawDays([di,day.exercises.length-1]);});
    });
    if(plan.training.days.length<7)btn(daysBox,'+ '+T.addDay,'ow-ghost',()=>{plan.training.days.push(newDay(plan.training.days.length));drawDays([plan.training.days.length-1,0]);});
   }
   function drawMeals(focus){
    mealsBox.replaceChildren();
    if(!plan.nutrition.meals.length)el('p',T.noMeals,'ow-empty',mealsBox);
    plan.nutrition.meals.forEach((m,mi)=>{
     const card=el('fieldset',null,'ow-daycard',mealsBox);el('legend',T.mealName+' '+(mi+1),'ow-sr',card);
     const top=el('div',null,'ow-daytop',card);
     const mn=field(top,T.mealName,m.name,{max:40,cls:'ow-dayname'});mn.addEventListener('input',()=>{m.name=mn.value;});
     const tm=field(top,T.time,m.time,{type:'time',cls:'ow-c-time'});tm.addEventListener('input',()=>{m.time=tm.value;});
     btn(top,T.removeMeal,'ow-quiet ow-danger',()=>{plan.nutrition.meals.splice(mi,1);drawMeals();showSum();},T.removeMeal+': '+(m.name||T.mealName+' '+(mi+1)));
     const ul=el('ol',null,'ow-exlist',card);
     m.items.forEach((it,ii)=>{
      const li=el('li',null,'ow-exrow ow-itemrow',ul);
      const f=field(li,T.itemCols[0],it.food,{max:60,cls:'ow-c-name'});f.addEventListener('input',()=>{it.food=f.value;});
      const a=field(li,T.itemCols[1],it.amount,{max:30,cls:'ow-c-load'});a.addEventListener('input',()=>{it.amount=a.value;});
      const kc=field(li,T.itemCols[2],it.kcal,{type:'number',min:0,maxv:3000,cls:'ow-c-num'});kc.addEventListener('input',()=>{it.kcal=num(kc.value);showSum();});
      const pr=field(li,T.itemCols[3],it.protein,{type:'number',min:0,maxv:300,cls:'ow-c-num'});pr.addEventListener('input',()=>{it.protein=num(pr.value);showSum();});
      btn(li,'×','ow-x',()=>{m.items.splice(ii,1);drawMeals();showSum();},T.remove+': '+(it.food||T.itemCols[0]));
      if(focus&&focus[0]===mi&&focus[1]===ii)setTimeout(()=>f.focus(),0);
     });
     if(m.items.length<12)btn(card,'+ '+T.addItem,'ow-ghost ow-small',()=>{m.items.push(newItem());drawMeals([mi,m.items.length-1]);});
    });
    if(plan.nutrition.meals.length<8)btn(mealsBox,'+ '+T.addMeal,'ow-ghost',()=>{plan.nutrition.meals.push(newMeal());drawMeals([plan.nutrition.meals.length-1,0]);});
   }
   drawDays();drawMeals();showSum();
   const save=btn(acts,T.saveDraft,'ow-ghost',()=>send(false));
   const pub=btn(acts,T.publish(name),'ow-primary',()=>send(true));
   async function send(publish){
    save.disabled=pub.disabled=true;msg.textContent='';
    try{await call('coach_plan_save',{member,plan});if(publish)await call('coach_plan_publish',{member});
     dirty=false;rerender(publish?T.publishedNow(name):T.saved);}
    catch(e){msg.textContent=e.code==='plan_invalid'?T.invalid:errText(e);save.disabled=pub.disabled=false;}
   }
   form.addEventListener('submit',e=>{e.preventDefault();});
   form.addEventListener('input',()=>{dirty=true;});
   form.addEventListener('click',e=>{const b=e.target?.closest?.('button');if(b&&b!==save&&b!==pub)dirty=true;});
  }

  // ---------- Sparring with Youri AI ----------
  async function spar(panel){
   const d=await call('coach_spar_read',{member});
   el('p',T.sparLead,'ow-privacy',panel);
   if(!d.consent)el('p',T.sparNoConsent(name),'ow-consent',panel);
   const log=el('ol',null,'ow-chat',panel);log.setAttribute('aria-live','polite');
   function draw(messages){
    log.replaceChildren();
    if(!messages.length)el('li',T.empty,'ow-empty',log);
    for(const m of messages){
     const li=el('li',null,'ow-msg-'+m.role,log);
     el('span',m.role==='youri'?T.youri:T.you,'ow-who',li);
     for(const line of m.text.split('\n'))el('p',line,null,li);
     if(m.draft){const box=el('div',null,'ow-draftbox',li);
      el('p',T.draftSummary(m.draft.training.days.length,m.draft.nutrition.meals.length),'ow-draftsum',box);
      const b=btn(box,T.useDraft,'ow-primary ow-small',async()=>{if(!ask(T.replace))return;b.disabled=true;try{await call('coach_plan_save',{member,plan:m.draft});go('schema',T.draftUsed);}catch(e){b.disabled=false;note.textContent=errText(e);}});
      const note=el('p',T.useDraftHint,'ow-sub',box);}
    }
    log.lastElementChild?.scrollIntoView?.({block:'nearest'});
   }
   draw(d.messages);
   const chips=el('div',null,'ow-chips ow-quick',panel);
   const form=el('form',null,'ow-askform',panel);const l=el('label',null,'ow-field ow-wide-field',form);el('span',T.askLabel,null,l);
   const ta=el('textarea',null,null,l);ta.rows=4;ta.maxLength=2000;ta.placeholder=T.askExample;
   el('p',T.askHint,'ow-sub ow-askhint',form);
   const b=el('button',T.ask,'ow-primary',form);b.type='submit';const msg=el('p',null,'ow-msg',form);msg.setAttribute('aria-live','polite');
   async function ask(text){if(!text.trim())return;b.disabled=true;msg.textContent=T.asking;
    try{const r=await call('coach_spar_send',{member,text});ta.value='';msg.textContent='';draw(r.messages);}catch(e){msg.textContent=errText(e);}b.disabled=false;}
   for(const q of T.quick)btn(chips,q,'ow-chip',()=>ask(q));
   form.addEventListener('submit',e=>{e.preventDefault();ask(ta.value);});
  }

  // ---------- Photos ----------
  async function fotos(panel){
   const d=await call('coach_photo_list',{member});
   el('p',T.photosLead,'ow-lead-sm',panel);
   if(!d.photos.length){el('p',T.noPhotos,'ow-empty',panel);return;}
   const grid=el('ul',null,'ow-photos',panel);
   for(const ph of d.photos){
    const li=el('li',null,'ow-photo',grid);const fig=el('figure',null,null,li);
    const img=el('img',null,null,fig);img.alt=T.photoAlt(name,longDay(ph.at));img.decoding='async';
    const cap=el('figcaption',null,null,fig);el('span',T.status[ph.status],'ow-pill '+(ph.status==='nieuw'?'ow-pill-attention':'ow-pill-active'),cap);
    el('span',longDay(ph.at),'ow-sub',cap);if(ph.note)el('p',ph.note,'ow-photonote',fig);
    call('coach_photo_get',{member,id:ph.id}).then(g=>{const bin=atob(g.data),bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
     const u=URL.createObjectURL(new Blob([bytes],{type:g.mime}));blobs.push(u);img.src=u;}).catch(()=>{img.alt=T.failed;});
    const f=el('form',null,'ow-react',li);const l=el('label',null,'ow-field ow-wide-field',f);el('span',T.react,null,l);
    const ta=el('textarea',null,null,l);ta.rows=3;ta.maxLength=1000;ta.value=ph.comment;
    const b=el('button',T.saveReact,'ow-ghost ow-small',f);b.type='submit';const msg=el('p',null,'ow-msg',f);msg.setAttribute('aria-live','polite');
    f.addEventListener('submit',async e=>{e.preventDefault();b.disabled=true;try{await call('coach_photo_review',{member,id:ph.id,comment:ta.value});msg.textContent=T.reacted;
     cap.firstChild.textContent=T.status.bekeken;cap.firstChild.className='ow-pill ow-pill-active';}catch(err){msg.textContent=errText(err);}b.disabled=false;});
   }
  }
  return {schema,youri:spar,fotos,destroy,dirty:()=>dirty};
 }
 return Object.freeze({create,emptyPlan,totals,num,get EXERCISES(){return exercises();},T,fixName,known});
});
