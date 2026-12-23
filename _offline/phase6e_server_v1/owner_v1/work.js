'use strict';
// owner_v1 fase 9B: dossier work tabs — schema builder (training + voeding), private
// sparring with Youri AI, and progress photos to review. Rendered by owner_v1/ui.js.
// All text through textContent; photos shown as blob URLs (CSP img-src blob:).
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZOwnerWork=api;})(globalThis,root=>{
 const T={
  inLibrary:'In de bibliotheek: met animatie en uitleg',ownExercise:'Eigen oefening: zonder animatie',
  suggest:'Oefeningen uit de bibliotheek',searchEx:'Zoek, bijv. bankdrukken, roeien of borst',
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
 // An exercise that is in the library twice shows once (oefeningen_v1/dubbel.js, testronde 5); old schemas keep working via aliases.js.
 const dubbel=()=>root.FMZOefDubbel||(typeof require==='function'?require('../oefeningen_v1/dubbel.js'):null);
 const zichtbaar=([slug])=>{const D=dubbel();return !(D&&D.verborgen(slug));};
 let LIST=null;const exercises=()=>{if(!LIST||!LIST.length)LIST=Object.entries(lib().names).filter(zichtbaar).map(([,v])=>v[0]).sort((a,b)=>a.localeCompare(b,'en'));return LIST;};
 const fixName=v=>{const A=lib().al;return (A&&A.libraryName(v))||v;};
 const known=v=>{const A=lib().al;return !!(A&&A.libraryName(v)===String(v).trim());};
 // Testronde 3: Youri zoekt en leest Nederlands. The field shows the Dutch name (oefeningen_v1/namen_nl_de.js) and
 // finds Dutch, English and German names plus muscle-group words ("borst", "buik") and gym words ("hurk" = squat).
 // What is saved stays the English library name, so animations and the member app keep working.
 const nlNames=()=>root.FMZOefNamenNlDe||(typeof require==='function'?require('../oefeningen_v1/namen_nl_de.js'):{});
 const plain=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,' ').trim();
 const SPIER={abductors:'heup heupen buitenkant abductoren',adductors:'binnenkant dij dijen liezen adductoren',back:'rug rugspieren lats',biceps:'biceps arm armen',
  calves:'kuit kuiten',chest:'borst borstspieren',core:'buik buikspieren core romp',forearms:'onderarm onderarmen grip',glutes:'bil billen',
  hamstrings:'hamstrings achterkant bovenbeen benen',"lower-back":'onderrug rug',neck:'nek',quadriceps:'bovenbeen dijen quadriceps benen',
  shoulders:'schouder schouders',trapezius:'trapezius nek schouders',triceps:'triceps arm armen'};
 const SYN=[[/squat/i,'hurk hurken kniebuiging'],[/\brow\b|rowing/i,'roeien'],[/bench press/i,'bankdrukken'],[/push ?-?ups?\b/i,'opdrukken'],
  [/lunge/i,'uitvalspas'],[/crunch|sit ?-?up/i,'buik'],[/pull ?-?ups?|chin ?-?ups?/i,'optrekken'],[/deadlift/i,'deadlift']];
 let INDEX=null;
 function index(){
  if(INDEX&&INDEX.length)return INDEX;
  const N=lib().names,V=nlNames();
  INDEX=Object.entries(N).filter(zichtbaar).map(([slug,[en,,groep]])=>{const nl=V[slug]?.[0]||en;
   const extra=SYN.filter(([re])=>re.test(en)).map(([,w])=>w).join(' ');
   return {slug,en,nl,groep:groep||null,pnl:plain(nl),pen:plain(en),words:plain([nl,en,V[slug]?.[1]||'',slug].join(' ')),more:plain((SPIER[groep]||'')+' '+extra)};});
  return INDEX;
 }
 // How well known each exercise is (oefeningen_v1/bekendheid.js, shared with the member app): the classics first.
 const bekend=()=>root.FMZOefBekendheid||(typeof require==='function'?require('../oefeningen_v1/bekendheid.js'):null);
 // Up to max exercises for what Youri typed (2+ letters), best first: the exact Dutch name, then by how well known it is
 // (classics, variants, specialist, rare/stretches/throws), within that by how well it matches (Dutch name starts with it or
 // its muscle group or gym word was typed, a word of the Dutch name, a word in the English or German name, last only
 // inside a word: "rug" in "brug"), then by score, then A-Z.
 function zoek(q,max=10){
  const w=plain(q).split(' ').filter(Boolean);if(plain(q).length<2)return [];
  const starts=(text,x)=>text.startsWith(x)||text.includes(' '+x),B=bekend();
  const out=[];
  for(const e of index()){let rel=9;
   if(w.every(x=>starts(e.words,x)||e.words.includes(x))){
    rel=e.pnl===w.join(' ')?0:e.pnl.startsWith(w.join(' '))?1:(w.every(x=>starts(e.pnl,x))||(B&&B.relevantie(e.nl,q)<=2))?2:w.every(x=>starts(e.words,x))?3:5;}
   // typed the muscle group or a gym word ("benen", "hurk"): as good as the start of the name
   if(rel>1&&w.every(x=>starts(e.words,x)||e.words.includes(x)||starts(e.more,x))&&w.some(x=>starts(e.more,x)))rel=1;
   if(rel<9)out.push({e,slug:e.slug,naam:e.nl,rel});}
  const sorted=B?out.sort(B.vergelijk):out.sort((a,b)=>a.rel-b.rel||a.naam.localeCompare(b.naam,'nl'));
  return sorted.slice(0,max).map(({e})=>({slug:e.slug,nl:e.nl,en:e.en,groep:e.groep}));
 }
 // Shown in the field: the Dutch name of a library exercise; Youri's own text stays as it is.
 // An old schema line with the English name of a hidden twin ("Pushups") shows the visible one ("Opdrukken").
 function toonNaam(name){const s=String(name??'');let e=index().find(x=>x.en===s.trim());
  if(!e&&s.trim()){const D=dubbel(),hit=Object.entries(lib().names).find(([,v])=>v[0]===s.trim());if(hit&&D)e=index().find(x=>x.slug===D.canon(hit[0]));}
  return e?e.nl:s;}
 // What is saved for what Youri typed or picked: the English library name, or null for an own exercise.
 function bibNaam(text){const p=plain(text);if(!p)return null;
  const e=index().find(x=>x.pnl===p||x.pen===p);if(e)return e.en;
  // the old name of a hidden twin ("Opdrukken (push-ups)") saves the visible one
  const D=dubbel(),N=lib().names,V=nlNames(),twin=D&&Object.keys(N).find(k=>D.verborgen(k)&&(plain(N[k][0])===p||plain(V[k]?.[0])===p));
  if(twin)return N[D.canon(twin)][0];
  const A=lib().al;return (A&&A.libraryName(text))||null;}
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
  // Unsaved work = the plan differs from what was loaded or last saved (testronde 3: add a day and remove it again is not a change).
  const blobs=[];let changed=()=>false;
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
      // The field shows the Dutch name and suggests while typing; x.name keeps the English library name (own text stays own).
      const nm=field(li,T.exCols[0],toonNaam(x.name),{max:60,cls:'ow-c-name'});
      const sug=el('div',null,'ow-sugg',nm.parentNode);sug.hidden=true; /* a dropdown under the field */const sid='ow-sugg-'+di+'-'+xi;sug.id=sid;sug.setAttribute('aria-label',T.suggest);
      nm.setAttribute('aria-controls',sid);nm.setAttribute('aria-expanded','false');nm.autocomplete='off';nm.placeholder=T.searchEx;
      const hint=el('span','',known(x.name)?'ow-libhint ow-ok':'ow-libhint',li);const tag=()=>{const ok=known(x.name);hint.className=ok?'ow-libhint ow-ok':'ow-libhint';hint.textContent=nm.value.trim()?(ok?T.inLibrary:T.ownExercise):'';};tag();
      const pickEx=h=>{x.name=h.en;nm.value=h.nl;sug.replaceChildren();sug.hidden=true;nm.setAttribute('aria-expanded','false');tag();nm.focus();};
      const suggest=()=>{sug.replaceChildren();const hits=zoek(nm.value,8);sug.hidden=!hits.length;nm.setAttribute('aria-expanded',String(!!hits.length));
       for(const h of hits){const b=btn(sug,null,'ow-sugg-item',e=>{e.preventDefault();pickEx(h);});el('span',h.nl,'ow-sugg-nl',b);if(h.en!==h.nl)el('span',h.en,'ow-sugg-en',b);}};
      nm.addEventListener('input',()=>{x.name=bibNaam(nm.value)||nm.value;tag();suggest();});
      nm.addEventListener('keydown',e=>{if(e.key==='ArrowDown'&&!sug.hidden){e.preventDefault();sug.querySelector('button')?.focus();}else if(e.key==='Escape'&&!sug.hidden){e.stopPropagation();sug.hidden=true;nm.setAttribute('aria-expanded','false');}});
      sug.addEventListener('keydown',e=>{const all=[...sug.querySelectorAll('button')],i=all.indexOf(doc.activeElement);
       if(e.key==='ArrowDown'&&i<all.length-1){e.preventDefault();all[i+1].focus();}else if(e.key==='ArrowUp'){e.preventDefault();(i>0?all[i-1]:nm).focus();}else if(e.key==='Escape'){e.stopPropagation();sug.hidden=true;nm.focus();}});
      nm.addEventListener('change',()=>{const f=bibNaam(nm.value)||fixName(nm.value);if(f!==x.name)x.name=f;if(known(f))nm.value=toonNaam(f);tag();});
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
     changed=()=>false;rerender(publish?T.publishedNow(name):T.saved);}
    catch(e){msg.textContent=e.code==='plan_invalid'?T.invalid:errText(e);save.disabled=pub.disabled=false;}
   }
   form.addEventListener('submit',e=>{e.preventDefault();});
   const base=JSON.stringify(plan);changed=()=>JSON.stringify(plan)!==base;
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
  return {schema,youri:spar,fotos,destroy,dirty:()=>changed()};
 }
 return Object.freeze({create,emptyPlan,totals,num,get EXERCISES(){return exercises();},T,fixName,known,zoek,toonNaam,bibNaam});
});
