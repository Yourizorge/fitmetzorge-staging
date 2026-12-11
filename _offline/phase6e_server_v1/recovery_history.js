'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZRecoveryHistory=api;})(globalThis,()=>{
 const words={
  title:['Slaap- en herstelhistorie','Sleep and recovery history','Schlaf- und Erholungsverlauf'],
  open:['Opgeslagen waarden en correcties bekijken','View saved values and corrections','Gespeicherte Werte und Korrekturen ansehen'],
  note:['Bekijk alleen je opgeslagen zelfrapportages. Dit wijzigt geen invoer of plan en geeft geen medische vrijgave.','View only your saved self-reports. This changes neither input nor plan and gives no medical clearance.','Hier siehst du nur gespeicherte Selbstangaben. Eingaben und Plan bleiben unverändert; dies ist keine medizinische Freigabe.'],
  select:['Registratie kiezen','Choose a record','Eintrag auswählen'],
  close:['Sluiten · invoer behouden','Close · keep input','Schließen · Eingaben behalten'],
  sleep:['Slaap','Sleep','Schlaf'],recovery:['Herstelgevoel','Recovery feeling','Erholungsgefühl'],
  missing:['Ontbrekend; niet nul','Missing; not zero','Fehlend; nicht Null'],
  version:['Versie','Version','Version'],current:['Huidige opgeslagen versie','Current saved version','Aktuelle gespeicherte Version'],prior:['Eerdere opgeslagen versie','Earlier saved version','Frühere gespeicherte Version'],
  date:['Registratiedatum (UTC-bron)','Record date (UTC source)','Eintragsdatum (UTC-Quelle)'],
  plan:['Oorspronkelijk gekoppeld schema','Originally linked plan','Ursprünglich verknüpfter Plan'],
  self:['Zelfrapportage','Self-report','Selbstangabe'],
  score:['zelf gerapporteerde score (1–10)','self-reported score (1–10)','selbst angegebener Wert (1–10)'],
  source:['Bewaarde bronversie','Saved source version','Gespeicherte Quellenversion'],
  expired:['Deze bron is verlopen of nog niet geldig. Alleen de bewaarde historie wordt getoond; geen actuele vergelijking of advies.','This source has expired or is not valid yet. Only saved history is shown; no current comparison or advice.','Diese Quelle ist abgelaufen oder noch nicht gültig. Nur gespeicherter Verlauf; kein aktueller Vergleich oder Rat.'],
  incomplete:['Eerdere versies ontbreken in deze bron. Ze worden niet gereconstrueerd.','Earlier versions are missing from this source. They are not reconstructed.','Frühere Versionen fehlen in dieser Quelle. Sie werden nicht rekonstruiert.'],
  unavailable:['De historie kan niet betrouwbaar worden gelezen. Je huidige invoer blijft behouden.','History cannot be read reliably. Your current input is retained.','Der Verlauf lässt sich nicht zuverlässig lesen. Deine Eingaben bleiben erhalten.'],
  changed:['De bron of sessie is veranderd. Sluit dit venster en open de historie opnieuw.','The source or session changed. Close this window and reopen history.','Quelle oder Sitzung geändert. Schließe dieses Fenster und öffne den Verlauf erneut.'],
  nohistory:['Er is geen opgeslagen historie beschikbaar.','No saved history is available.','Kein gespeicherter Verlauf verfügbar.']
 };
 const text=(key,lang)=>words[key][[0,1,2].includes(lang)?lang:0];
 const fields=['id','version','subject','metric','day','value','unit','method','coverage','quality','plan','planVersion'];
 const id=x=>typeof x==='string'&&x.length>0&&x.length<=160;
 const integer=x=>Number.isSafeInteger(x)&&x>0;
 const stamp=x=>Number.isSafeInteger(x)&&x>=Date.UTC(2000,0,1)&&x<Date.UTC(2101,0,1);
 const canonical=x=>JSON.stringify(fields.map(k=>x[k]));
 function row(value,subject){
  if(!value||!fields.every(k=>Object.hasOwn(value,k))||!id(value.id)||value.subject!==subject||!integer(value.version)||!stamp(value.day)||!id(value.plan)||!integer(value.planVersion)||!['sleep','recovery'].includes(value.metric)||value.coverage!=='complete'||value.quality!=='confirmed')return null;
  const sleep=value.metric==='sleep';
  if(value.unit!==(sleep?'min':'score_1_10')||value.method!==(sleep?'declared_sleep_minutes_v1':'self_report_1_10_v1')||value.value!==null&&(!Number.isSafeInteger(value.value)||value.value<(sleep?0:1)||value.value>(sleep?1440:10)))return null;
  return Object.fromEntries(fields.map(k=>[k,value[k]]));
 }
 function project(view){
  const no=reason=>({ok:false,reason}),s=view?.state,r=s?.recovery,history=s?.recoveryHistory;
  if(view?.role!=='member'||view.capabilities?.registration12!==false||view.capabilities?.full_day21!==false||!id(view.actor)||!id(view.workspace)||!Number.isSafeInteger(view.version)||view.version<0||s?.revision!==view.version||!id(r?.subject)||!stamp(s?.clock)||!Array.isArray(r?.rows)||!Array.isArray(history))return no('unavailable');
  if(!r.rows.length||!history.length)return no('nohistory');
  if(r.rows.length>256||history.length>251||!integer(r.sources?.version)||!stamp(r.sources.issued)||!stamp(r.sources.expires)||r.sources.issued>=r.sources.expires)return no('unavailable');
  const current=r.rows.map(x=>row(x,r.subject));if(current.some(x=>!x)||new Set(current.map(x=>x.id)).size!==current.length)return no('unavailable');
  const byId=new Map(current.map(x=>[x.id,[]]));
  for(const snapshot of history){
   if(!Array.isArray(snapshot)||snapshot.length!==current.length)return no('unavailable');
   const seen=new Set();
   for(const input of snapshot){
    const item=row(input,r.subject),versions=item&&byId.get(item.id);
    if(!item||!versions||seen.has(item.id))return no('unavailable');seen.add(item.id);
    const previous=versions.at(-1);
    if(previous){
     if(item.version<previous.version)return no('unavailable');
     if(item.version===previous.version){if(canonical(item)!==canonical(previous))return no('unavailable');continue;}
     if(fields.filter(k=>!['version','value'].includes(k)).some(k=>item[k]!==previous[k]))return no('unavailable');
    }
    versions.push(item);
   }
  }
  for(const item of current)if(canonical(item)!==canonical(byId.get(item.id).at(-1)))return no('unavailable');
  return {ok:true,actor:view.actor,workspace:view.workspace,version:view.version,sourceVersion:r.sources.version,
   historicalOnly:s.clock<r.sources.issued||s.clock>=r.sources.expires,
   records:current.map(item=>{const versions=byId.get(item.id);return {id:item.id,metric:item.metric,day:item.day,versions,
    incomplete:versions[0].version!==1||versions.some((v,i)=>i>0&&v.version!==versions[i-1].version+1)};})};
 }
 function date(day,lang){return new Intl.DateTimeFormat(['nl-NL','en-GB','de-DE'][[0,1,2].includes(lang)?lang:0],{timeZone:'UTC',year:'numeric',month:'short',day:'numeric'}).format(day);}
 function create({document,host,getView,isCurrent,epoch,language,isBusy}){
  const view=getView(),boundEpoch=epoch(),data=project(view),raw=JSON.stringify(view),lang=language();let alive=true,dialog=null;
  const node=(tag,value,parent,cls)=>{const e=document.createElement(tag);if(value!==null)e.textContent=value;if(cls)e.className=cls;parent.append(e);return e;};
  const root=node('section',null,host,'fmz-recovery-history');node('h2',text('title',lang),root);node('p',text('note',lang),root);
  const trigger=node('button',text('open',lang),root);trigger.type='button';trigger.dataset.recoveryHistoryOpen='';trigger.disabled=!data.ok;
  if(!data.ok)node('p',text(data.reason,lang),root);
  const valid=()=>alive&&host.isConnected&&getView()===view&&isCurrent(view)&&epoch()===boundEpoch&&JSON.stringify(view)===raw;
  function remove(){if(dialog){const old=dialog;dialog=null;old.close();old.remove();}}
  trigger.onclick=()=>{
   if(isBusy()||dialog)return;
   if(!valid()){trigger.disabled=true;node('p',text('changed',lang),root);return;}
   dialog=node('dialog',null,host,'fmz-recovery-history-dialog');dialog.setAttribute('aria-labelledby','recovery-history-title');
   const title=node('h2',text('title',lang),dialog);title.id='recovery-history-title';title.tabIndex=-1;
   node('p',text('note',lang),dialog);node('p',text('source',lang)+' '+data.sourceVersion,dialog,'rh-source');
   if(data.historicalOnly)node('p',text('expired',lang),dialog,'rh-warning');
   const label=node('label',text('select',lang),dialog);label.htmlFor='recovery-history-record';
   const select=node('select',null,dialog);select.id='recovery-history-record';
   for(const r of data.records){const option=node('option',text(r.metric,lang)+' · '+date(r.day,lang),select);option.value=r.id;}
   const details=node('section',null,dialog,'rh-details'),feedback=node('p','',dialog,'rh-feedback');feedback.setAttribute('role','status');
   const close=node('button',text('close',lang),dialog);close.type='button';close.dataset.recoveryHistoryClose='';close.onclick=()=>dialog?.close();
   dialog.onkeydown=event=>{
    if(event.key!=='Tab')return;
    const first=select.disabled?close:select,last=close,active=document.activeElement;
    if(!event.shiftKey&&active===last){event.preventDefault();first.focus();}
    else if(event.shiftKey&&(active===first||active===title)){event.preventDefault();last.focus();}
   };
   dialog.onclose=()=>{const old=dialog;dialog=null;old?.remove();if(valid())trigger.focus();};
   function paint(){
    details.replaceChildren();if(!valid()){feedback.textContent=text('changed',lang);select.disabled=true;return;}
    const record=data.records.find(r=>r.id===select.value);if(!record){feedback.textContent=text('unavailable',lang);return;}
    feedback.textContent='';node('h3',text(record.metric,lang)+' · '+date(record.day,lang),details);
    node('p',text('date',lang)+': '+date(record.day,lang),details);
    if(record.incomplete)node('p',text('incomplete',lang),details,'rh-warning');
    const list=node('ol',null,details);list.className='rh-versions';
    for(const [index,entry]of record.versions.entries()){
     const item=node('li',null,list);item.dataset.recordVersion=String(entry.version);
     node('h4',text('version',lang)+' '+entry.version+' · '+text(index===record.versions.length-1?'current':'prior',lang),item);
     node('p',entry.value===null?text('missing',lang):String(entry.value)+' '+(entry.unit==='min'?'min':text('score',lang)),item,'rh-value');
     node('p',text('self',lang)+' · '+text('plan',lang)+': '+entry.plan+' v'+entry.planVersion,item,'rh-meta');
    }
   }
   select.onchange=paint;paint();dialog.showModal();title.focus();
  };
  return {destroy(){alive=false;trigger.onclick=null;remove();host.replaceChildren();}};
 }
 return {project,create,text,date};
});
