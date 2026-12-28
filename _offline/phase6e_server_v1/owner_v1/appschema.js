'use strict';
// owner_v1: the "Youri AI" tab of a PT client. Two parts, both for Youri only:
// 1. The schema in the client's app (training + voeding): Youri can always read and change it, also one
//    the client accepted from Youri AI or made themselves. Saving puts it straight into the client's app.
// 2. Private sparring with Youri AI: Youri says what he wants, Youri AI proposes a schema,
//    Youri puts it in the app (or edits it first). The conversation is not stored and the client never sees it.
// All text through textContent.
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZOwnerAppSchema=api;})(globalThis,root=>{
 const T={
  appTitle:'Schema in de app van je klant',
  appLead:n=>`Wat ${n} nu in de app ziet. Je kunt het altijd aanpassen, ook als ${n} het zelf heeft gemaakt of van Youri AI heeft geaccepteerd.`,
  training:'Training',nutrition:'Voeding',none:'Nog geen schema in de app.',make:'Zelf maken',edit:'Aanpassen',save:n=>`Opslaan in de app van ${n}`,cancel:'Annuleren',
  src:{zelf:'Door je klant zelf gemaakt',ai:'Van Youri AI, door je klant geaccepteerd',trainer:'Door jou aangepast',standaard:'Standaard'},
  saved:n=>`Opgeslagen. ${n} ziet het nu in de app en krijgt een melding van jou.`,
  cardio:'Cardio en extra (tekst, mag leeg)',name:'Naam',day:'Dag',addDay:'Dag toevoegen',removeDay:'Dag weg',sets:'Sets',reps:'Herhalingen',secs:'Seconden',kg:'Gewicht (kg)',rest:'Rust (s)',remove:'Weg',
  search:'Oefening zoeken (bijv. squat)',kcal:'kcal per dag',meal:'Maaltijd',time:'Tijd',addMeal:'Maaltijd toevoegen',
  item:'Onderdeel',grams:'Gram',protein:'Eiwit (g)',addItem:'Onderdeel toevoegen',needOne:'Voeg minstens één oefening of onderdeel toe.',
  invalid:'Niet opgeslagen. Controleer: ',problems:{days:'aantal dagen',deficit:'te weinig kcal voor deze persoon',kcal_total:'totaal kcal klopt niet met het dagdoel',shape:'vorm van het schema',floor:'te weinig kcal',body_unknown:'leeftijd, lengte of gewicht van je klant ontbreekt (nodig om kcal veilig te checken)',excluded:'bevat iets waar je klant allergisch voor is of niet eet',reps:'herhalingen kloppen niet',sets:'sets kloppen niet',rest:'rust klopt niet',unknown_exercise:'onbekende oefening',exercises:'te veel oefeningen op een dag'},
  sparTitle:'Sparren met Youri AI',
  sparLead:n=>`Privé: alleen jij ziet dit gesprek en het wordt niet bewaard. Zeg precies wat je wilt, dan maakt Youri AI het schema. ${n} ziet pas iets als jij het in de app zet.`,
  ask:'Vraag of opdracht aan Youri AI',askEx:'Bijv. maak 3 dagen: ma squat 4x6-8, bankdrukken 4x8, roeien 3x10; wo ...',send:'Versturen',busy:'Youri AI denkt na…',
  you:'Jij',yai:'Youri AI',put:n=>`Zet in de app van ${n}`,editFirst:'Eerst aanpassen',off:'Youri AI staat uit in deze omgeving.',
  fail:'Dat lukte niet. Probeer het opnieuw.',noConsent:n=>`${n} heeft Youri AI nog geen toestemming gegeven. Youri AI ziet daarom alleen wat jij typt, niet de gegevens uit de app.`,
  noSharing:n=>`${n} deelt zijn of haar gegevens nu niet met je. Youri AI ziet daarom alleen wat jij typt.`,clear:'Gesprek wissen',
  quick:['Wat vind je van het huidige schema?','Maak een trainingsschema van 3 dagen voor spieropbouw','Maak een voedingsschema op basis van zijn of haar doel'],
  goals:'Dagdoelen',goalsNone:'Nog geen eigen dagdoelen.',goalsEdit:'Dagdoelen aanpassen',goalsUse:'Voorstel van de app invullen',goalsAdvice:'Voorstel van de app: ',goalsSaved:n=>`Dagdoelen opgeslagen. ${n} ziet ze nu in de app en krijgt een melding van jou.`,
  steps:'Stappen per dag',water:'Water (ml per dag)',sleepH:'Slaap (uren per nacht)',bed:'Naar bed rond (mag leeg)',rhythm:'Dag en slaap: ',
  kinds:{training:'Trainingsschema',nutrition:'Voedingsschema',adjust_training:'Aangepast trainingsschema',adjust_nutrition:'Aangepast voedingsschema'}
 };
 const DAYS=['mon','tue','wed','thu','fri','sat','sun'],DAY_NL=['maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag','zondag'];
 const names=()=>root.FMZOefNames||null;
 // Youri reads Dutch names (oefeningen_v1/naam.js); without it the English library name.
 const exName=slug=>root.FMZOefNaam?root.FMZOefNaam.naam(slug,'nl',slug):names()?.[slug]?.[0]||slug;
 // The client does not share data with Youri (review 2026-12-22): no app schema, sparring only with what Youri types.
 const NO_SHARING='Deze klant deelt zijn of haar gegevens nu niet met je. Pas als de klant in Profiel "Youri mag je gegevens zien" aanzet, zie je het schema hier.';
 // The explanation and the cardio stay with a training schema that Youri changes (2026-12-27).
 const extra=p=>Object.fromEntries(['about','cardio'].map(k=>[k,String(p[k]||'').trim()]).filter(([,v])=>v));
 const talks=new Map(); // per member, in memory only (page session)
 function lines(p){
  if(p.days)return p.days.map(d=>DAY_NL[DAYS.indexOf(d.day)]+': '+d.exercises.map(e=>exName(e.slug)+' '+e.sets+'×'+(e.reps.min===e.reps.max?e.reps.min:e.reps.min+'–'+e.reps.max)+(e.sec?' sec':'')+(e.load?' · '+String(e.load).replace('.',',')+' kg':'')).join(', ')).concat(p.cardio?['Cardio en extra: '+p.cardio]:[]);
  return [p.kcal+' kcal per dag'].concat(p.meals.map(m=>m.moment+' '+m.name+': '+m.items.map(i=>i.name+' '+Math.round(i.grams)+' g').join(', ')));
 }
 function mount(panel,{call,member,name,errText=()=>T.fail}){
  const doc=panel.ownerDocument;
  const mk=(tag,props,...kids)=>{const n=doc.createElement(tag);
   for(const [k,v] of Object.entries(props||{})){if(v==null)continue;if(k==='cls')n.className=v;else if(k==='on')for(const [e,f] of Object.entries(v))n.addEventListener(e,f);else if(k in n&&k!=='list')n[k]=v;else n.setAttribute(k,v);}
   for(const c of kids.flat()){if(c==null||c===false)continue;n.append(typeof c==='string'?doc.createTextNode(c):c);}return n;};
  const app=mk('section',{cls:'ow-appschema'}),spar=mk('section',{cls:'ow-spar'});
  panel.append(app,spar);
  let data=null,edit=null,goalsEdit=null,msg='';
  // ---------- 1. App schema ----------
  async function load(){try{data=await call('owner_coach_plans',{member});}catch(e){data={error:e?.code==='no_sharing'?NO_SHARING:errText(e)};}drawApp();drawSpar();}
  const num=(v,min,max)=>{const n=Number(String(v).replace(',','.'));return Number.isFinite(n)?Math.min(max,Math.max(min,Math.round(n))):min;};
  function drawApp(){
   app.replaceChildren(mk('h2',null,T.appTitle),mk('p',{cls:'ow-sub'},T.appLead(name)));
   if(msg)app.append(mk('p',{cls:'ow-msg',role:'status'},msg));
   if(!data)return app.append(mk('p',{cls:'ow-empty'},'…'));
   if(data.error)return app.append(mk('p',{cls:'ow-error'},data.error));
   if(edit)return app.append(editor());
   for(const kind of ['training','nutrition']){
    const p=data.plans[kind],box=mk('div',{cls:'ow-draftbox'},mk('h3',null,T[kind]));
    if(p){box.append(mk('p',null,mk('strong',null,p.name)),mk('p',{cls:'ow-sub'},T.src[p.source]||p.source||''),mk('ul',{cls:'ow-plain'},...lines(p).map(l=>mk('li',null,l))),
     mk('button',{type:'button',cls:'ow-ghost ow-small',on:{click:()=>{edit={kind,plan:structuredClone(p)};msg='';drawApp();}}},T.edit));}
    else box.append(mk('p',{cls:'ow-empty'},T.none),mk('button',{type:'button',cls:'ow-ghost ow-small',on:{click:()=>{edit={kind,plan:kind==='training'?{name:'Schema van Youri',days:[{day:'mon',exercises:[]}]}:{name:'Voeding van Youri',kcal:2000,meals:[{name:'Ontbijt',moment:'08:00',items:[]}]}};msg='';drawApp();}}},T.make));
    app.append(box);
   }
   if(data.goals)app.append(goalsBox());
  }
  // Dagdoelen (Youri 2026-12-27): what the client has, the app's proposal, and Youri's own numbers.
  function goalsBox(){
   const D=root.FMZMemberDoelen,g=data.goals,a=data.goalsAdvice,box=mk('div',{cls:'ow-draftbox'},mk('h3',null,T.goals));
   if(data.ritme)box.append(mk('p',{cls:'ow-sub'},T.rhythm+D.dagRegel(data.ritme,0)+'; '+D.slaapRegel(data.ritme,0)));
   if(!goalsEdit){
    box.append(g.at?mk('ul',{cls:'ow-plain'},...D.regels(g,0).map(([,n,v])=>mk('li',null,n+': '+v))):mk('p',{cls:'ow-empty'},T.goalsNone));
    if(a)box.append(mk('p',{cls:'ow-sub'},T.goalsAdvice+D.kort(a.doelen,0)+(a.text?'. '+a.text:'')));
    box.append(mk('button',{type:'button',cls:'ow-ghost ow-small',on:{click:()=>{goalsEdit={water:g.water,steps:g.steps,sleep:g.sleep||450,bed:g.bed||''};msg='';drawApp();}}},T.goalsEdit));
    return box;
   }
   const e=goalsEdit,f=(label,attrs,set)=>mk('label',{cls:'ow-field'},mk('span',null,label),mk('input',{...attrs,on:{input:x=>set(x.target.value)}}));
   box.append(f(T.steps,{type:'number',min:'500',max:'100000',step:'500',value:String(e.steps),cls:'ow-num'},v=>{e.steps=num(v,500,100000);}),
    f(T.water,{type:'number',min:'250',max:'10000',step:'250',value:String(e.water),cls:'ow-num'},v=>{e.water=num(v,250,10000);}),
    f(T.sleepH,{type:'text',inputMode:'decimal',maxLength:5,value:String(e.sleep/60).replace('.',','),cls:'ow-num'},v=>{const n=Number(String(v).replace(',','.'));if(Number.isFinite(n)&&n>=5&&n<=12)e.sleep=Math.round(n*60);}),
    f(T.bed,{type:'time',value:e.bed},v=>{e.bed=v;}));
   if(a)box.append(mk('button',{type:'button',cls:'ow-quiet',on:{click:()=>{Object.assign(e,{water:a.doelen.water,steps:a.doelen.steps,sleep:a.doelen.sleep||e.sleep,bed:a.doelen.bed||e.bed});drawApp();}}},T.goalsUse));
   box.append(mk('button',{type:'button',cls:'ow-primary',on:{click:async ev=>{ev.currentTarget.disabled=true;
     try{data=await call('owner_coach_goals_save',{member,goals:{water:e.water,steps:e.steps,sleep:e.sleep,bed:e.bed||null}});goalsEdit=null;msg=T.goalsSaved(name);}catch(x){msg=errText(x);}drawApp();}}},T.save(name)),
    mk('button',{type:'button',cls:'ow-quiet',on:{click:()=>{goalsEdit=null;drawApp();}}},T.cancel));
   return box;
  }
  function editor(){
   const p=edit.plan,box=mk('div',{cls:'ow-draftbox ow-editor'},mk('h3',null,T[edit.kind]));
   const field=(label,input)=>mk('label',{cls:'ow-field'},mk('span',null,label),input);
   box.append(field(T.name,mk('input',{type:'text',maxLength:80,value:p.name,on:{input:e=>{p.name=e.target.value;}}})));
   if(edit.kind==='training'){
    p.days.forEach((d,di)=>{
     const daySel=mk('select',{on:{change:e=>{d.day=e.target.value;}}},...DAYS.map((x,i)=>mk('option',{value:x},DAY_NL[i])));daySel.value=d.day;
     const sec=mk('fieldset',{cls:'ow-day'},mk('legend',null,T.day+' '+(di+1)),field(T.day,daySel));
     d.exercises.forEach((x,i)=>{
      const n=(label,v,min,max,set)=>field(label,mk('input',{type:'number',min:String(min),max:String(max),value:String(v),cls:'ow-num',on:{input:e=>set(num(e.target.value,min,max))}}));
      sec.append(mk('div',{cls:'ow-exrow'},mk('strong',null,exName(x.slug)),
       n(T.sets,x.sets,1,10,v=>{x.sets=v;}),n((x.sec?T.secs:T.reps)+' min',x.reps.min,1,x.sec?120:50,v=>{x.reps.min=v;}),n((x.sec?T.secs:T.reps)+' max',x.reps.max,1,x.sec?120:50,v=>{x.reps.max=v;}),n(T.rest,x.rest,0,600,v=>{x.rest=v;}),
       field(T.kg,mk('input',{type:'text',inputMode:'decimal',maxLength:9,placeholder:'geen',value:x.load===null||x.load===undefined?'':String(x.load).replace('.',','),cls:'ow-num',
        on:{input:e=>{const v=Number(String(e.target.value).trim().replace(',','.'));x.load=Number.isFinite(v)&&v>0&&v<=1000?Math.round(v*1000)/1000:null;}}})),
       mk('button',{type:'button',cls:'ow-quiet',on:{click:()=>{d.exercises.splice(i,1);drawApp();}}},T.remove)));
     });
     const hits=mk('div',{cls:'ow-chips'});
     const q=mk('input',{type:'search',placeholder:T.search,'aria-label':T.search,on:{input:e=>{
      hits.replaceChildren();const NM=root.FMZOefNaam,low=v=>NM?NM.plain(v):String(v).toLowerCase(),w=low(e.target.value).split(/\s+/).filter(Boolean);if(!names()||e.target.value.trim().length<2)return;
      // Best match on the Dutch name first, then the best-known exercises (oefeningen_v1/bekendheid.js), then A-Z.
      const found=Object.entries(names()).filter(([s,[nm]])=>w.every(x=>((NM?NM.zoekTekst(s):'')+' '+low(s+' '+nm)).includes(x))),B=root.FMZOefBekendheid;
      for(const [slug,[nm,gear]] of (B?B.sorteer(found,e.target.value,{slug:([s])=>s,naam:([s])=>exName(s)}):found).slice(0,8))
       hits.append(mk('button',{type:'button',cls:'ow-chip',on:{click:()=>{d.exercises.push({slug,sets:3,reps:{min:8,max:12},rest:90,load:null});drawApp();}}},exName(slug)+(gear?' · '+gear:'')));}}});
     sec.append(q,hits,mk('button',{type:'button',cls:'ow-quiet',on:{click:()=>{p.days.splice(di,1);drawApp();}}},T.removeDay));
     box.append(sec);
    });
    if(p.days.length<7)box.append(mk('button',{type:'button',cls:'ow-ghost ow-small',on:{click:()=>{const free=DAYS.find(x=>!p.days.some(d=>d.day===x));p.days.push({day:free,exercises:[]});drawApp();}}},T.addDay));
    box.append(field(T.cardio,mk('textarea',{rows:4,maxLength:900,value:p.cardio||'',on:{input:e=>{p.cardio=e.target.value;}}})));
   }else{
    box.append(field(T.kcal,mk('input',{type:'number',min:'800',max:'6000',value:String(p.kcal),cls:'ow-num',on:{input:e=>{p.kcal=num(e.target.value,0,6000);}}})));
    p.meals.forEach((m,mi)=>{
     const sec=mk('fieldset',{cls:'ow-day'},mk('legend',null,m.name||T.meal),
      field(T.meal,mk('input',{type:'text',maxLength:80,value:m.name,on:{input:e=>{m.name=e.target.value;}}})),
      field(T.time,mk('input',{type:'time',value:m.moment,on:{input:e=>{m.moment=e.target.value;}}})));
     m.items.forEach((it,i)=>{
      const n=(label,key,max)=>field(label,mk('input',{type:'number',min:'0',max:String(max),value:String(Math.round(it[key]||0)),cls:'ow-num',on:{input:e=>{it[key]=num(e.target.value,0,max);}}}));
      sec.append(mk('div',{cls:'ow-exrow'},field(T.item,mk('input',{type:'text',maxLength:80,value:it.name,on:{input:e=>{it.name=e.target.value;}}})),
       n(T.grams,'grams',2000),n('kcal','kcal',3000),n(T.protein,'protein',300),mk('button',{type:'button',cls:'ow-quiet',on:{click:()=>{m.items.splice(i,1);drawApp();}}},T.remove)));
     });
     sec.append(mk('button',{type:'button',cls:'ow-quiet',on:{click:()=>{m.items.push({name:'',grams:100,kcal:100,protein:0,carbs:0,fat:0});drawApp();}}},T.addItem),
      mk('button',{type:'button',cls:'ow-quiet',on:{click:()=>{p.meals.splice(mi,1);drawApp();}}},T.remove));
     box.append(sec);
    });
    box.append(mk('button',{type:'button',cls:'ow-ghost ow-small',on:{click:()=>{p.meals.push({name:T.meal,moment:'12:00',items:[]});drawApp();}}},T.addMeal));
   }
   const out=mk('p',{cls:'ow-msg',role:'status'});
   const save=mk('button',{type:'button',cls:'ow-primary',on:{click:async()=>{
    const plan=edit.kind==='training'?{name:p.name.trim()||'Schema van Youri',days:p.days.filter(d=>d.exercises.length),...extra(p)}
     :{name:p.name.trim()||'Voeding van Youri',kcal:p.kcal,meals:p.meals.filter(m=>m.items.length&&m.name.trim()&&/^\d\d:\d\d$/.test(m.moment)).map(m=>({...m,items:m.items.filter(i=>i.name.trim())}))};
    if(edit.kind==='training'?!plan.days.length:!plan.meals.length){out.textContent=T.needOne;return;}
    save.disabled=true;
    try{data=await call('owner_coach_plan_save',{member,kind:edit.kind,plan});edit=null;msg=T.saved(name);drawApp();}
    catch(e){save.disabled=false;const pr=e?.problems||e?.body?.problems;out.textContent=pr?.length?T.invalid+[...new Set(pr.map(x=>T.problems[x.split(':')[0]]||x))].join(', '):errText(e);}}}},T.save(name));
   box.append(mk('div',{cls:'ow-actions'},save,mk('button',{type:'button',cls:'ow-ghost',on:{click:()=>{edit=null;drawApp();}}},T.cancel)),out);
   return box;
  }
  // ---------- 2. Sparring ----------
  const talk=talks.get(member)||[];talks.set(member,talk);
  function drawSpar(){
   spar.replaceChildren(mk('h2',null,T.sparTitle),mk('p',{cls:'ow-sub'},T.sparLead(name)));
   if(data?.error===NO_SHARING)spar.append(mk('p',{cls:'ow-consent'},T.noSharing(name)));
   else if(data&&!data.error&&!data.consent)spar.append(mk('p',{cls:'ow-consent'},T.noConsent(name)));
   const log=mk('ol',{cls:'ow-chat','aria-live':'polite'});spar.append(log);
   for(const m of talk){
    const li=mk('li',{cls:'ow-msg-'+(m.from==='youri'?'trainer':'youri')},mk('span',{cls:'ow-who'},m.from==='youri'?T.you:T.yai),...m.text.split('\n').map(l=>mk('p',null,l)));
    for(const q of m.proposals||[]){
     const plan=q.data.plan,kind=q.kind.replace('adjust_','');
     li.append(mk('div',{cls:'ow-draftbox'},mk('p',null,mk('strong',null,(T.kinds[q.kind]||q.kind)+': '+plan.name)),
      q.data.explanation?mk('p',{cls:'ow-sub'},q.data.explanation):null,mk('ul',{cls:'ow-plain'},...lines(plan).map(l=>mk('li',null,l))),
      mk('div',{cls:'ow-actions'},
       mk('button',{type:'button',cls:'ow-primary ow-small',on:{click:async e=>{const btn=e.currentTarget;btn.disabled=true;
        try{const {name:nm,days,kcal,meals}=plan;data=await call('owner_coach_plan_save',{member,kind,plan:kind==='training'?{name:nm,days,...extra(plan)}:{name:nm,kcal,meals}});msg=T.saved(name);edit=null;drawApp();app.scrollIntoView?.({block:'start'});}
        catch(err){btn.disabled=false;status.textContent=err?.problems?.length?T.invalid+[...new Set(err.problems.map(x=>T.problems[x.split(':')[0]]||x))].join(', '):errText(err);}}}},T.put(name)),
       mk('button',{type:'button',cls:'ow-ghost ow-small',on:{click:()=>{edit={kind,plan:structuredClone(plan)};msg='';drawApp();app.scrollIntoView?.({block:'start'});}}},T.editFirst))));
    }
    log.append(li);
   }
   const chips=mk('div',{cls:'ow-chips ow-quick'},...T.quick.map(q=>mk('button',{type:'button',cls:'ow-chip',on:{click:()=>ask(q)}},q)));
   const ta=mk('textarea',{rows:4,maxLength:2000,placeholder:T.askEx});
   const b=mk('button',{type:'submit',cls:'ow-primary'},T.send);
   var status=mk('p',{cls:'ow-msg','aria-live':'polite'});
   const form=mk('form',{cls:'ow-askform',on:{submit:e=>{e.preventDefault();ask(ta.value);}}},mk('label',{cls:'ow-field ow-wide-field'},mk('span',null,T.ask),ta),
    mk('div',{cls:'ow-actions'},b,talk.length?mk('button',{type:'button',cls:'ow-ghost',on:{click:()=>{talk.length=0;drawSpar();}}},T.clear):null),status);
   spar.append(chips,form);
   async function ask(text){
    if(!text.trim())return;b.disabled=true;status.textContent=T.busy;
    try{const r=await call('owner_coach_spar',{member,text:text.trim(),history:talk.map(m=>({from:m.from,text:m.text.slice(0,3000)})).slice(-30)});
     talk.push({from:'youri',text:text.trim()},{from:'ai',text:r.text||'',proposals:r.proposals||[]});drawSpar();}
    catch(e){b.disabled=false;status.textContent=e?.code==='ai_off'?T.off:errText(e);}
   }
  }
  load();drawSpar();
 }
 return Object.freeze({mount,lines,T});
});
