'use strict';
// owner_v1 fase 10: Youri AI-inbox — meldingen over PT-klanten met de cijfers en een voorstel dat
// Youri aanpast en goedkeurt. Rendered by owner_v1/ui.js; the server (coach_v1 coach_inbox*)
// checks everything again. All text through textContent. Clients never see this page.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZOwnerInbox=api;})(globalThis,()=>{
 const T={
  title:'Youri AI',lead:'Youri AI kijkt mee naar je PT-klanten en zegt wie aandacht nodig heeft, met een voorstel. Niets gaat naar een klant zonder jouw akkoord. Je klanten zien deze pagina nooit.',
  all:n=>`Alle (${n})`,filter:'Toon meldingen van',empty:'Niets te melden. Al je PT-klanten zijn op koers.',emptyFor:n=>`Niets te melden over ${n}.`,
  why:'Waarom',proposal:'Voorstel',later:'Later',dismiss:'Niet nodig',dossier:'Dossier',
  laterDone:'Je ziet deze melding morgen weer.',dismissDone:'Melding weggehaald.',
  count:(a,b)=>`${a} van ${b} tekens`,tooLong:'Maximaal 400 tekens.',empty1:'Schrijf eerst een bericht.',
  messageHint:n=>`${n} krijgt dit als melding in de app, van jou.`,noteHint:'Alleen voor jou, in de notities van het dossier.',
  planHint:'Na goedkeuren staat dit als concept in de schema-bouwer. Je klant ziet niets tot jij publiceert.',
  agendaHint:'Je kiest de tijd zelf in de agenda. Je klant krijgt pas een melding als je de afspraak opslaat.',
  sent:n=>`Verstuurd. ${n} ziet het bericht in de app.`,noteSaved:'Notitie opgeslagen in het dossier.',planSaved:'Concept staat in de schema-bouwer. Controleer het en publiceer als je tevreden bent.',
  failed:'Dat lukte niet. Probeer het opnieuw.',draftExists:'Je hebt al een eigen concept in de schema-bouwer. Dat laat Youri AI staan: pas het daar aan, of publiceer of verwijder het eerst.',gone:'Deze melding is er niet meer. De lijst is bijgewerkt.'};
 const KIND={health:'Blessure',ending:'Stopt binnenkort',idle:'Niet getraind',noshow:'Niet gekomen',recovery:'Herstel',fewer:'Schema',food:'Voeding',
  plan:'Schema',checkin:'Check-in',photos:'Foto’s',praise:'Compliment'};
 const SHORT=['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'],WD=['zo','ma','di','wo','do','vr','za'];
 const dayText=d=>`${WD[new Date(Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10))).getUTCDay()]} ${+d.slice(8,10)} ${SHORT[+d.slice(5,7)-1]}`;
 const first=n=>{const w=String(n).split('@')[0].trim().split(/[\s._-]/)[0]||'je klant';return w.charAt(0).toUpperCase()+w.slice(1);};
 // Pure helpers (tested in node).
 function approveLabel(it){
  const p=it.proposal;
  return {message:'Versturen naar '+first(it.name),plan:'Zet als concept',note:'Notitie opslaan',agenda:'Inplannen in de agenda',open:p.label}[p.type]||'Goedkeuren';
 }
 function planLines(plan){
  const days=plan?.training?.days||[];
  return days.length?days.map(d=>`${d.name}: ${d.exercises.map(e=>`${e.name} ${e.sets}×${e.reps||'–'}`).join(', ')}`):['Nog geen trainingsdagen.'];
 }
 const kindText=k=>KIND[k]||'Melding';
 // The card shows the name above the title, so the title drops its 'Name: ' prefix.
 const shortTitle=it=>{const t=it.title.startsWith(it.name+': ')?it.title.slice(it.name.length+2):it.title;return t.charAt(0).toUpperCase()+t.slice(1);};

 function create({doc,call,errText,href,head,go,setAgenda}){
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  let alive=true,filter=null;
  async function page(host){
   head(host,T.title,T.lead);
   const msg=el('p',null,'ow-flash yi-flash',host);msg.setAttribute('role','status');msg.hidden=true;
   const say=t=>{msg.textContent=t;msg.hidden=!t;};
   const bar=el('div',null,'ow-chips yi-filter',host);bar.setAttribute('role','group');bar.setAttribute('aria-label',T.filter);
   const ai=el('section',null,'yi-ai',host);ai.hidden=true;
   const list=el('div',null,'yi-list',host);
   let data=null;
   // Youri AI proposed a new schema to a PT client: it waits for Youri's yes.
   async function loadAi(){
    let w,pts;try{[w,pts]=await Promise.all([call('owner_coach_waiting'),call('coach_pt_list').catch(()=>({clients:[]}))]);}catch{return;}
    if(!alive)return;const names=new Map((pts?.clients||[]).map(c=>[c.member,c.name]));
    ai.replaceChildren();ai.hidden=!w?.items?.length;if(ai.hidden)return;
    el('h2','Nieuwe schema\'s van Youri AI voor je klanten',null,ai);
    el('p','Youri AI stelde een nieuw of aangepast schema voor. Het gaat pas in als jij het goedkeurt.','ow-sub',ai);
    for(const it of w.items){
     const name=names.get(it.member)||'PT-klant';
     const c=el('article',null,'ow-card yi-card',ai);
     const top=el('div',null,'yi-top',c);el('span',(it.kind.startsWith('adjust_')?'Aanpassing ':'')+(it.kind.includes('training')?'trainingsschema':'voedingsschema'),'yi-kind',top);
     const who=el('a',name,'yi-who',top);who.href=href('pt',it.member,'overzicht');
     el('h3',it.plan?.name||'',null,c);if(it.explanation)el('p',it.explanation,'ow-sub',c);
     const ul=el('ul',null,'yi-plan',c);
     if(it.plan?.days)for(const d of it.plan.days)el('li',({mon:'maandag',tue:'dinsdag',wed:'woensdag',thu:'donderdag',fri:'vrijdag',sat:'zaterdag',sun:'zondag'}[d.day]||d.day)+': '+d.exercises.map(e=>e.slug.replace(/-/g,' ')+' '+e.sets+'×'+e.reps.min+(e.reps.max!==e.reps.min?'–'+e.reps.max:'')).join(', '),null,ul);
     if(it.plan?.meals){el('li',it.plan.kcal+' kcal per dag',null,ul);for(const m of it.plan.meals)el('li',m.moment+' '+m.name+': '+m.items.map(i=>i.name+' '+Math.round(i.grams)+' g').join(', '),null,ul);}
     const acts=el('div',null,'yi-acts',c);
     const ok=el('button','Goedkeuren','ow-primary',acts);ok.type='button';
     const no=el('button','Afwijzen','ow-quiet',acts);no.type='button';
     const decide=async yes=>{ok.disabled=no.disabled=true;
      try{await call('owner_coach_decide',{member:it.member,id:it.id,yes});if(!alive)return;say(yes?'Goedgekeurd. '+name+' ziet het nieuwe schema nu in de app.':'Afgewezen.');await loadAi();}
      catch(e){if(!alive)return;ok.disabled=no.disabled=false;say(errText(e)||T.failed);}};
     ok.addEventListener('click',()=>void decide(true));no.addEventListener('click',()=>void decide(false));
    }
   }
   async function load(){data=await call('coach_inbox');if(alive)draw();}
   function draw(){
    bar.replaceChildren();list.replaceChildren();
    if(filter&&!data.clients.some(c=>c.member===filter))filter=null;
    if(data.items.length){
     const chip=(label,value)=>{const b=el('button',label,'ow-chip',bar);b.type='button';b.setAttribute('aria-pressed',String(filter===value));
      b.addEventListener('click',()=>{filter=value;draw();});};
     chip(T.all(data.items.length),null);
     for(const c of data.clients)chip(`${c.name} (${data.items.filter(x=>x.member===c.member).length})`,c.member);}
    bar.hidden=!data.items.length;
    const items=data.items.filter(x=>!filter||x.member===filter);
    if(!items.length){el('p',filter?T.emptyFor(data.clients.find(c=>c.member===filter)?.name||''):T.empty,'ow-empty yi-empty',list);return;}
    for(const it of items)card(list,it);
   }
   function remove(it,text){data.items=data.items.filter(x=>x.key!==it.key);
    data.clients=data.clients.filter(c=>data.items.some(x=>x.member===c.member));say(text);draw();}
   function card(parent,it){
    const c=el('article',null,'ow-card yi-card yi-'+it.kind,parent);c.setAttribute('aria-labelledby','yi-'+it.key);
    const top=el('div',null,'yi-top',c);
    el('span',kindText(it.kind),'yi-kind',top);
    const who=el('a',it.name,'yi-who',top);who.href=href('pt',it.member,'overzicht');who.setAttribute('aria-label',T.dossier+' '+it.name);
    const h=el('h2',shortTitle(it),'yi-title',c);h.id='yi-'+it.key;h.setAttribute('aria-label',it.title);
    const w=el('div',null,'yi-why',c);el('h3',T.why,null,w);const ul=el('ul',null,null,w);for(const line of it.why)el('li',line,null,ul);
    const p=it.proposal,box=el('div',null,'yi-proposal',p.type==='open'?null:c); // 'open' has nothing to show: just the button
    el('h3',T.proposal+': '+p.label,null,box);
    let text=null,count=null;
    if(p.type==='message'||p.type==='note'){
     const lab=el('label',null,'yi-field',box);el('span',p.type==='message'?'Bericht (pas aan wat je wilt)':'Notitie (pas aan wat je wilt)','ow-sr',lab);
     text=el('textarea',null,null,lab);text.value=p.text;text.rows=p.type==='note'?7:4;text.maxLength=p.type==='message'?400:4000;
     if(p.type==='message'){count=el('small',T.count(text.value.length,400),'yi-count',box);text.addEventListener('input',()=>{count.textContent=T.count(text.value.length,400);});}
     el('p',p.type==='message'?T.messageHint(first(it.name)):T.noteHint,'ow-sub',box);}
    else if(p.type==='plan'){const pl=el('ul',null,'yi-plan',box);for(const line of planLines(p.plan))el('li',line,null,pl);
     if(p.plan.note)el('p',p.plan.note,'yi-plannote',box);el('p',T.planHint,'ow-sub',box);}
    else if(p.type==='agenda'){el('p',`${p.agenda.type} met ${it.name}, ${dayText(p.agenda.date)}`,'yi-appt',box);el('p',T.agendaHint,'ow-sub',box);}
    const err=el('p',null,'yi-err',c);err.setAttribute('role','alert');err.hidden=true;
    const acts=el('div',null,'yi-acts',c);
    const ok=el('button',approveLabel(it),'ow-primary',acts);ok.type='button';
    const later=el('button',T.later,'ow-quiet',acts);later.type='button';later.setAttribute('aria-label',T.later+': '+it.title);
    const no=el('button',T.dismiss,'ow-quiet',acts);no.type='button';no.setAttribute('aria-label',T.dismiss+': '+it.title);
    const busy=on=>{for(const b of [ok,later,no])b.disabled=on;};
    async function act(action){
     err.hidden=true;const input={key:it.key,action};
     if(action==='approve'&&text){const v=text.value.trim();
      if(!v){err.textContent=T.empty1;err.hidden=false;text.focus();return;}
      if(p.type==='message'&&v.length>400){err.textContent=T.tooLong;err.hidden=false;text.focus();return;}
      input.text=v;}
     busy(true);
     try{const r=await call('coach_inbox_act',input);if(!alive)return;
      if(action==='later')return remove(it,T.laterDone);
      if(action==='dismiss')return remove(it,T.dismissDone);
      if(r.done==='message')return remove(it,T.sent(first(it.name)));
      if(r.done==='note')return remove(it,T.noteSaved);
      if(r.done==='plan')return go('pt',it.member,'schema',T.planSaved);
      if(r.done==='agenda'){setAgenda(r.agenda);return go('agenda',null,null,null);}
      return go('pt',it.member,r.tab||'overzicht',null);
     }catch(e){if(!alive)return;busy(false);
      if(e.code==='not_found'){try{await load();say(T.gone);}catch{say(T.failed);}return;}
      err.textContent=e.code==='draft_exists'?T.draftExists:(errText(e)||T.failed);err.hidden=false;}
    }
    ok.addEventListener('click',()=>void act('approve'));later.addEventListener('click',()=>void act('later'));no.addEventListener('click',()=>void act('dismiss'));
   }
   await Promise.all([load(),loadAi()]);
  }
  return {page,destroy(){alive=false;}};
 }
 return Object.freeze({T,KIND,approveLabel,planLines,kindText,shortTitle,create});
});
