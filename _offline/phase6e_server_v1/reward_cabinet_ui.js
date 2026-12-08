(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else if(typeof define==='function'&&define.amd)define([],factory);
  else root.FMZRewardCabinetUI=factory();
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  // Presentation only. Server ledger owns counts, awards, corrections and local days.
  const RULES={meals:[1,10,50],own_workouts:[1,5],workouts:[1,10,25],checkins:[1,7,30]};
  const ZONES=['Europe/Amsterdam','Europe/Berlin','Europe/London','UTC'];
  const mounts=new WeakMap();let serial=0;
  const COPY={
    title:['Mijn prestaties','My achievements','Meine Erfolge'],cabinet:['Trofeeënkast','Trophy cabinet','Trophäensammlung'],
    badges:['badges behaald','badges earned','Abzeichen erhalten'],
    meals:['Maaltijden vastgelegd','Meals logged','Erfasste Mahlzeiten'],own_workouts:['Eigen workouts gemaakt','Own workouts created','Eigene Trainings erstellt'],
    workouts:['Workouts afgerond','Workouts completed','Abgeschlossene Trainings'],checkins:['Check-ins vastgelegd','Check-ins saved','Gespeicherte Check-ins'],
    mealBadge:['maaltijden vastgelegd','meals logged','Mahlzeiten erfasst'],ownBadge:['eigen workouts gemaakt','own workouts created','eigene Trainings erstellt'],
    workoutBadge:['workouts afgerond','workouts completed','Trainings abgeschlossen'],checkinBadge:['check-ins vastgelegd','check-ins saved','Check-ins gespeichert'],
    firstMeal:['Eerste maaltijd vastgelegd','First meal logged','Erste Mahlzeit erfasst'],firstOwn:['Eerste eigen workout gemaakt','First own workout created','Erstes eigenes Training erstellt'],
    firstWorkout:['Eerste workout afgerond','First workout completed','Erstes Training abgeschlossen'],firstCheckin:['Eerste check-in vastgelegd','First check-in saved','Erster Check-in gespeichert'],
    locked:['Nog te behalen','Not earned yet','Noch nicht erreicht'],earned:['Behaald','Earned','Erhalten'],
    changed:['Behaald · bron gewijzigd','Earned · source changed','Erhalten · Quelle geändert'],
    changedNote:['Deze badge blijft als eerder behaalde prestatie zichtbaar. De oorspronkelijke bron is gewijzigd.','This badge remains visible as a previously earned achievement. Its original source has changed.','Dieses Abzeichen bleibt als früherer Erfolg sichtbar. Seine ursprüngliche Quelle wurde geändert.'],
    disconnected:['Registratie nog niet gekoppeld','Recording not connected yet','Erfassung noch nicht verbunden'],
    unavailable:['Actuele voortgang niet beschikbaar','Current progress unavailable','Aktueller Fortschritt nicht verfügbar'],
    count:['Geregistreerd','Recorded','Erfasst'],toward:['Voortgang naar','Progress toward','Fortschritt bis'],
    daily:['Dagelijks openen','Daily opening','Tägliches Öffnen'],current:['Huidige reeks','Current streak','Aktuelle Serie'],
    best:['Langste reeks','Best streak','Längste Serie'],singleDay:['dag','day','Tag'],days:['dagen','days','Tage'],
    zone:['Tijdzone','Time zone','Zeitzone'],day:['Laatst geregistreerde dag','Last recorded day','Zuletzt erfasster Tag'],
    noDay:['Nog geen openingsdag geregistreerd','No opening day recorded yet','Noch kein Öffnungstag erfasst'],
    selectZone:['Kies zelf een tijdzone','Choose a time zone','Zeitzone auswählen'],
    zoneNote:['Kies je tijdzone om openingsdagen te kunnen tellen. Deze keuze staat daarna vast in deze versie.','Choose your time zone to count opening days. This choice is then fixed in this version.','Wähle deine Zeitzone, um Öffnungstage zu zählen. Diese Auswahl ist danach in dieser Version festgelegt.'],
    zoneFixed:['Tijdzone vastgelegd','Time zone set','Zeitzone festgelegt'],saveZone:['Tijdzone vastleggen','Set time zone','Zeitzone festlegen'],
    loading:['Prestaties laden…','Loading achievements…','Erfolge werden geladen…'],saving:['Tijdzone controleren…','Checking time zone…','Zeitzone wird geprüft…'],
    ready:['Prestaties geladen','Achievements loaded','Erfolge geladen'],
    error:['Prestaties konden niet worden geladen. Probeer opnieuw.','Achievements could not be loaded. Try again.','Erfolge konnten nicht geladen werden. Versuche es erneut.'],
    pending:['De prestaties zijn nog niet bevestigd.','Achievements have not been confirmed yet.','Die Erfolge sind noch nicht bestätigt.'],
    missing:['De bron voor prestaties is niet beschikbaar.','The achievement source is unavailable.','Die Quelle für Erfolge ist nicht verfügbar.'],
    stale:['De sessie of bron is veranderd. Laad de actuele prestaties opnieuw.','The session or source changed. Reload the current achievements.','Sitzung oder Quelle hat sich geändert. Lade die aktuellen Erfolge erneut.'],
    uncertain:['De tijdzonekeuze is nog niet bevestigd. Lees eerst de actuele bron opnieuw.','The time zone choice is not confirmed yet. Reload the current source first.','Die Zeitzonenauswahl ist noch nicht bestätigt. Lade zuerst die aktuelle Quelle erneut.'],
    retry:['Opnieuw laden','Reload','Neu laden'],invalidZone:['Kies een tijdzone uit de lijst.','Choose a time zone from the list.','Wähle eine Zeitzone aus der Liste.'],
    testStorage:['Testomgeving: prestaties worden alleen voor deze serverrun bewaard.','Test environment: achievements are retained only for this server run.','Testumgebung: Erfolge werden nur für diesen Serverlauf gespeichert.']
  };
  const lang=x=>typeof x==='number'&&Number.isInteger(x)&&x>=0&&x<3?x:Math.max(0,['nl','en','de'].indexOf(x));
  const word=(key,language)=>COPY[key][lang(language)];
  const dayCount=(value,language)=>value+' '+word(value===1?'singleDay':'days',language);
  const string=x=>typeof x==='string'&&x.length>0&&x.length<=160;
  const count=x=>Number.isSafeInteger(x)&&x>=0;
  const fail=reason=>{throw Error(reason);};
  const escape=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function date(value){
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
    const [y,m,d]=value.split('-').map(Number);
    return y>=2000&&y<=2100&&m>=1&&m<=12&&d>=1&&d<=[31,(y%4===0&&(y%100!==0||y%400===0))?29:28,31,30,31,30,31,31,30,31,30,31][m-1];
  }
  function zone(value){
    if(!string(value)||!/^[A-Za-z_]+(?:\/[A-Za-z0-9_+.-]+)*$/.test(value))return false;
    try{new Intl.DateTimeFormat('en',{timeZone:value});return true;}catch{return false;}
  }
  function project(raw){
    if(raw?.ok===false){fail(({pending:'pending',stale:'stale',actor:'stale',source_missing:'missing'})[raw.reason]||'missing');}
    if(raw?.synthetic_only!==true||raw.external_actions_allowed!==false||!string(raw.actor)||!count(raw.evaluated_at)||!raw.counts||!Array.isArray(raw.badges)||raw.badges.length!==11)fail('missing');
    if(raw.availability!==undefined&&(!raw.availability||typeof raw.availability!=='object'||Array.isArray(raw.availability)))fail('missing');
    const seen=new Set(),categories=Object.entries(RULES).map(([id,thresholds])=>{
      const available=raw.availability===undefined?true:raw.availability[id];
      if(typeof available!=='boolean'||(!count(raw.counts[id])&&!(available===false&&raw.counts[id]===null)))fail('missing');
      const badges=thresholds.map(threshold=>{
        const key=id+':'+threshold,b=raw.badges.find(b=>b?.id===key);
        if(!b||seen.has(b.id)||b.category!==id||b.threshold!==threshold||!['locked','earned','earned_source_changed'].includes(b.status)||
          typeof b.earned!=='boolean'||typeof b.sourceChanged!=='boolean'||typeof b.currentlySatisfied!=='boolean'||!count(b.currentProgress)||
          (count(raw.counts[id])&&b.currentProgress!==raw.counts[id])||b.earned!==(b.status!=='locked')||b.sourceChanged!==(b.status==='earned_source_changed')||
          (b.earned?!count(b.earnedAt):b.earnedAt!==null))fail('missing');
        seen.add(key);return {id:key,threshold,status:b.status};
      });
      return {id,count:raw.counts[id],available,max:thresholds.at(-1),badges};
    });
    const s=raw.streak;
    if(!s||!['zone_missing','not_started','active','broken'].includes(s.status)||!Array.isArray(s.days)||s.days.length>10000)fail('missing');
    if(raw.zone===null){if(s.status!=='zone_missing'||s.current!==null||s.best!==null||s.days.length)fail('missing');}
    else if(!zone(raw.zone)||s.status==='zone_missing'||!count(s.current)||!count(s.best)||s.current>s.best)fail('missing');
    if(s.days.some(d=>!date(d?.date)))fail('missing');
    // Whitelist only aggregate public display fields. Never render earnedHistory,
    // source IDs, event/request IDs, raw errors, actor or arbitrary server labels.
    return {actor:raw.actor,evaluatedAt:raw.evaluated_at,zone:raw.zone,categories,earned:categories.flatMap(c=>c.badges).filter(b=>b.status!=='locked').length,
      streak:{current:s.current,best:s.best,lastDay:s.days.at(-1)?.date??null},temporary:raw.storage==='process_memory'};
  }
  function summaryParts(data,language){
    const w=k=>word(k,language),parts=[w('title'),data.earned+'/11 '+w('badges')];
    if(data.zone===null)parts.push(w('selectZone'));
    else parts.push(w('current')+': '+dayCount(data.streak.current,language),w('best')+': '+dayCount(data.streak.best,language),
      w('zone')+': '+data.zone,w('day')+': '+(data.streak.lastDay??w('noDay')));
    return parts;
  }
  function renderCompact(raw,language=0){
    try{return '<span class="rc-compact">'+summaryParts(project(raw),language).map((text,i)=>'<span class="'+(i?'rc-pill':'rc-compact-title')+'">'+escape(text)+'</span>').join('')+'</span>';}
    catch(e){return '<span class="rc-compact">'+escape(word(Object.hasOwn(COPY,e.message)?e.message:'missing',language))+'</span>';}
  }
  function create({document:doc,host,context,read,configure,language,expanded=false}={}){
    if(!doc?.createElement||!host?.appendChild||![context,read].every(f=>typeof f==='function')||(configure!==undefined&&typeof configure!=='function'))throw Error('reward_cabinet_host');
    mounts.get(host)?.destroy();
    let dead=false,seq=0,busy=false,data=null,ctx=null,key='',lockedZone=null,lastEvaluation=null,zoneDraft='',uncertain=false,status='loading';
    const listeners=[],id='reward-cabinet-'+(++serial),locale=()=>{try{return lang(typeof language==='function'?language():language);}catch{return 0;}},w=k=>word(k,locale());
    const node=(tag,attrs={},text)=>{const n=doc.createElement(tag);for(const [k,v]of Object.entries(attrs))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;return n;};
    const on=(n,t,f)=>{n.addEventListener(t,f);listeners.push([n,t,f]);};
    const section=node('section',{class:'fmz-reward-cabinet','aria-label':w('cabinet')}),details=node('details'),summary=node('summary'),compact=node('span',{class:'rc-compact'});
    details.open=expanded===true;summary.appendChild(compact);details.appendChild(summary);
    const body=node('div',{class:'rc-body'}),heading=node('h3',{id:id+'-heading'},w('cabinet'));body.appendChild(heading);
    const content=node('div');body.appendChild(content);
    const configForm=node('form',{class:'rc-zone-form'}),label=node('label',{},w('zone')),select=node('select',{'aria-label':w('zone')});
    select.appendChild(node('option',{value:''},w('selectZone')));for(const value of ZONES)select.appendChild(node('option',{value},value));select.value='';
    label.appendChild(select);configForm.appendChild(label);const save=node('button',{type:'submit'},w('saveZone'));configForm.appendChild(save);body.appendChild(configForm);
    details.appendChild(body);section.appendChild(details);
    const message=node('p',{class:'rc-status',role:'status','aria-live':'polite','aria-atomic':'true'}),reload=node('button',{class:'rc-reload',type:'button'},w('retry'));
    section.appendChild(message);body.appendChild(reload);host.appendChild(section);
    function snapshot(){try{const c=context();return c?{actor:c.actor,workspace:c.workspace,session:c.session,version:c.version}:null;}catch{return null;}}
    function valid(c){return c&&string(c.actor)&&string(c.workspace)&&(string(c.session)||count(c.session))&&count(c.version);}
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    function sync(){
      const next=snapshot(),nextKey=JSON.stringify(next);
      if(key!==nextKey){
        const sameOwner=ctx&&next&&ctx.actor===next.actor&&ctx.workspace===next.workspace;
        seq++;busy=false;data=null;uncertain=false;ctx=next;key=nextKey;status=valid(ctx)?'stale':'missing';
        if(!sameOwner){lockedZone=null;lastEvaluation=null;zoneDraft='';select.value='';}
      }
      return valid(ctx);
    }
    function render(){
      if(dead)return;
      section.setAttribute('aria-busy',String(busy));compact.replaceChildren();
      const parts=data?summaryParts(data,locale()):[w('title'),w(status)];
      parts.forEach((text,i)=>compact.appendChild(node('span',{class:i?'rc-pill':'rc-compact-title'},text)));
      content.replaceChildren();
      if(data){
        for(const c of data.categories){
          const group=node('section',{class:'rc-category','aria-label':w(c.id)});group.appendChild(node('h4',{},w(c.id)));
          group.appendChild(node('p',{class:'rc-meta'},c.available?w('count')+': '+c.count:w('disconnected')));
          if(c.available){const progress=node('progress',{class:'rc-progress',max:c.max,value:Math.min(c.count,c.max),'aria-label':w(c.id)+' · '+w('toward')+' '+c.max+' · '+c.count});group.appendChild(progress);}
          const badges=node('ul',{class:'rc-badges'});
          for(const badge of c.badges){
            const card=node('li',{class:'rc-badge','data-state':badge.status});card.appendChild(node('span',{class:'rc-icon','aria-hidden':'true'},badge.status==='locked'?'○':'🏆'));
            const [first,plural]=({meals:['firstMeal','mealBadge'],own_workouts:['firstOwn','ownBadge'],workouts:['firstWorkout','workoutBadge'],checkins:['firstCheckin','checkinBadge']})[c.id];
            card.appendChild(node('span',{class:'rc-badge-name'},badge.threshold===1?w(first):badge.threshold+' '+w(plural)));
            card.appendChild(node('p',{class:'rc-badge-state'},w(badge.status==='earned_source_changed'?'changed':badge.status)));
            if(badge.status==='earned_source_changed')card.appendChild(node('p',{class:'rc-note'},w('changedNote')));
            badges.appendChild(card);
          }
          group.appendChild(badges);content.appendChild(group);
        }
        const streak=node('section',{class:'rc-streak','aria-label':w('daily')});streak.appendChild(node('h4',{},w('daily')));
        if(data.zone===null)streak.appendChild(node('p',{},w(lockedZone?'uncertain':'zoneNote')));
        else{
          const counts=node('dl',{class:'rc-streak-counts'});
          for(const [term,value]of [['current',data.streak.current],['best',data.streak.best]]){const pair=node('div');pair.appendChild(node('dt',{},w(term)));pair.appendChild(node('dd',{},dayCount(value,locale())));counts.appendChild(pair);}
          streak.appendChild(counts);streak.appendChild(node('p',{class:'rc-meta'},w('zoneFixed')+': '+data.zone));
          streak.appendChild(node('p',{class:'rc-meta'},w('day')+': '+(data.streak.lastDay??w('noDay'))));
        }
        content.appendChild(streak);if(data.temporary)content.appendChild(node('p',{class:'rc-note'},w('testStorage')));
      }
      configForm.hidden=!data||data.zone!==null||lockedZone!==null||typeof configure!=='function';
      select.disabled=busy||uncertain;save.disabled=busy||uncertain||!ZONES.includes(zoneDraft);reload.disabled=busy||!valid(ctx);
      message.textContent=w(status);message.setAttribute('data-error',String(['error','stale','uncertain','missing'].includes(status)));
    }
    async function load(selectedZone){
      if(dead||busy)return;
      if(!sync()){render();return;}
      const configuring=selectedZone!==undefined;
      if(configuring&&(!data||data.zone!==null||lockedZone||uncertain||!ZONES.includes(selectedZone)||typeof configure!=='function')){status='invalidZone';render();return;}
      const captured={...ctx},ticket=++seq;busy=true;status=configuring?'saving':'loading';render();
      try{
        const raw=await(configuring?configure(selectedZone):read());
        if(dead)return;if(!same(snapshot(),captured)){sync();render();return;}if(ticket!==seq)return;
        const projected=project(raw);
        if(projected.actor!==captured.actor)fail('stale');
        if(lastEvaluation!==null&&projected.evaluatedAt<lastEvaluation)fail('stale');
        if((lockedZone!==null&&projected.zone!==lockedZone)||(configuring&&projected.zone!==selectedZone))fail('stale');
        const returnFocus=configuring&&(doc.activeElement===save||doc.activeElement===select);
        data=projected;lastEvaluation=data.evaluatedAt;if(data.zone!==null)lockedZone=data.zone;
        busy=false;uncertain=false;status='ready';render();
        if(returnFocus)summary.focus();
      }catch(error){
        if(dead)return;if(!same(snapshot(),captured)){sync();render();return;}if(ticket!==seq)return;
        busy=false;data=null;if(configuring)uncertain=true;
        status=configuring?'uncertain':['pending','stale','missing'].includes(error?.message)?error.message:'error';render();
      }
    }
    on(select,'change',()=>{if(dead)return;const intact=same(snapshot(),ctx);sync();if(!intact){render();return;}zoneDraft=select.value;status='ready';render();});
    on(configForm,'submit',event=>{event.preventDefault();void load(zoneDraft);});
    on(reload,'click',()=>{void load();});
    const api={destroy(){if(dead)return;dead=true;seq++;data=null;ctx=null;for(const [n,t,f]of listeners)n.removeEventListener(t,f);section.remove();if(mounts.get(host)===api)mounts.delete(host);}};
    mounts.set(host,api);sync();render();void load();return Object.freeze(api);
  }
  return Object.freeze({create,renderCompact});
});
