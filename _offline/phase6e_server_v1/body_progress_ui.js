(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.FMZBodyProgressUI=factory();})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const fields=['waist_cm','chest_cm','hips_cm','upper_arm_left_cm','upper_arm_right_cm','thigh_left_cm','thigh_right_cm'];
const W={
 title:['Gewicht en lichaamsmetingen','Weight and body measurements','Gewicht und Körpermaße'],
 boundary:['Afzonderlijke synthetische bron · alleen lezen. Dit zijn registraties, geen gezondheidsbeoordeling.','Separate synthetic source · read only. These are records, not a health assessment.','Separate synthetische Quelle · schreibgeschützt. Dies sind Einträge, keine Gesundheitsbewertung.'],
 units:['Eenheden voor deze weergave','Units for this view','Einheiten für diese Ansicht'],metric:['kg en cm','kg and cm','kg und cm'],imperial:['lb en in','lb and in','lb und in'],
 loading:['Registraties laden…','Loading records…','Einträge werden geladen…'],ready:['Actieve registraties uit de gelezen bron.','Active records from the read source.','Aktive Einträge aus der gelesenen Quelle.'],
 unavailable:['De bron ontbreekt of past niet bij je huidige toegang. Er worden geen waarden getoond.','The source is unavailable or does not match your current access. No values are displayed.','Die Quelle ist nicht verfügbar oder passt nicht zum aktuellen Zugriff. Es werden keine Werte angezeigt.'],
 failed:['Lezen is niet gelukt. Je gekozen weergave blijft behouden. Probeer opnieuw.','Reading failed. Your selected view is retained. Try again.','Lesen fehlgeschlagen. Die gewählte Ansicht bleibt erhalten. Erneut versuchen.'],
 retry:['Opnieuw lezen','Read again','Erneut lesen'],weight:['Gewicht','Weight','Gewicht'],measure:['Lichaamsmetingen','Body measurements','Körpermaße'],
 missing:['Niet vastgelegd','Not recorded','Nicht erfasst'],empty:['Geen registraties in dit bronvenster.','No records in this source window.','Keine Einträge in diesem Quellzeitraum.'],
 raw:['Oorspronkelijke eenheden en bron','Original units and source','Originaleinheiten und Quelle'],version:['Bronversie','Source version','Quellversion'],updated:['Bijgewerkt','Updated','Aktualisiert'],
 history:['Dit overzicht bevat actieve rijen, niet de volledige correctiehistorie.','This overview contains active rows, not the complete correction history.','Diese Übersicht enthält aktive Zeilen, nicht den vollständigen Korrekturverlauf.'],
 waist_cm:['Taille','Waist','Taille'],chest_cm:['Borst','Chest','Brust'],hips_cm:['Heupen','Hips','Hüfte'],upper_arm_left_cm:['Bovenarm links','Left upper arm','Linker Oberarm'],upper_arm_right_cm:['Bovenarm rechts','Right upper arm','Rechter Oberarm'],thigh_left_cm:['Bovenbeen links','Left thigh','Linker Oberschenkel'],thigh_right_cm:['Bovenbeen rechts','Right thigh','Rechter Oberschenkel']
};
const locale=i=>['nl-NL','en-GB','de-DE'][i],li=x=>[0,1,2].includes(x)?x:0,esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const same=(a,b)=>a&&b&&['actor','workspace','session','version'].every(k=>a[k]===b[k]);
const number=x=>typeof x==='number'&&Number.isFinite(x),text=x=>typeof x==='string'&&x.length>0&&x.length<=160;
const validContext=c=>c&&text(c.actor)&&text(c.workspace)&&Number.isSafeInteger(c.version)&&c.version>=0&&(text(c.session)||(Number.isSafeInteger(c.session)&&c.session>=0));
function render(value,context,language=0){
 const l=li(language),w=k=>W[k][l],num=x=>new Intl.NumberFormat(locale(l),{maximumFractionDigits:2}).format(x);
 const bad=()=>'<p data-bp-state="unavailable">'+w('unavailable')+'</p>';
 if(value?.ok!==true||value.synthetic_only!==true||value.read_only!==true||value.active_rows_only!==true||value.revision_history_available!==false||
 !validContext(context)||!value.binding||value.binding.actor!==context.actor||value.binding.workspace!==context.workspace||value.binding.viewVersion!==context.version||
 !['metric','imperial'].includes(value.unitSystem)||!Number.isSafeInteger(value.source?.version)||value.source.version<1||value.binding.sourceVersion!==value.source.version||value.source.history_locked!==false)return bad();
 const units={weight_kg:value.unitSystem==='metric'?'kg':'lb',measure:value.unitSystem==='metric'?'cm':'in'};
 const validRows=(rows,keys)=>Array.isArray(rows)&&rows.length<=366&&new Set(rows.map(r=>r?.id)).size===rows.length&&rows.every(r=>
 text(r?.id)&&/^\d{4}-\d{2}-\d{2}$/.test(r.log_date)&&text(r.updated_at)&&r.source_version===value.source.version&&keys.every(k=>{
 const raw=r.raw?.[k],v=r.projected?.[k];return (raw===null||number(raw))&&v&&(v.value===null||number(v.value))&&(raw===null)===(v.value===null)&&v.unit===units[k==='weight_kg'?'weight_kg':'measure'];}));
 if(!validRows(value.weightRows,['weight_kg'])||!validRows(value.measurementRows,fields))return bad();
 const shown=(row,key)=>row.projected[key].value===null?w('missing'):num(row.projected[key].value)+' '+row.projected[key].unit;
 const raw=(r,keys)=>'<details><summary>'+w('raw')+'</summary><p>'+w('version')+': '+value.source.version+' · '+w('updated')+': '+esc(r.updated_at)+'</p><dl>'+keys.map(k=>'<div><dt>'+esc(k==='weight_kg'?w('weight'):w(k))+'</dt><dd>'+esc(r.raw[k]===null?w('missing'):String(r.raw[k])+' '+(k==='weight_kg'?'kg':'cm'))+'</dd></div>').join('')+'</dl></details>';
 const group=(rows,keys,title)=>'<section><h4>'+title+'</h4>'+(rows.length?rows.map(r=>'<article class="bp-record"><h5>'+esc(r.log_date)+'</h5><dl>'+keys.map(k=>'<div><dt>'+esc(k==='weight_kg'?w('weight'):w(k))+'</dt><dd>'+esc(shown(r,k))+'</dd></div>').join('')+'</dl>'+raw(r,keys)+'</article>').join(''):'<p>'+w('empty')+'</p>')+'</section>';
 return '<div data-bp-state="ready"><p>'+w('ready')+'</p>'+group(value.weightRows,['weight_kg'],w('weight'))+group(value.measurementRows,fields,w('measure'))+'<p class="bp-boundary">'+w('history')+'</p></div>';
}
function create({document,host,context,read,language=()=>0,units=()=> 'metric'}){
 let dead=false,sequence=0,pending=false,selected=units()==='imperial'?'imperial':'metric';const l=li(language()),w=k=>W[k][l];
 host.classList.add('fmz-body-progress');
 host.innerHTML='<h3>'+w('title')+'</h3><p class="bp-boundary">'+w('boundary')+'</p><label>'+w('units')+' <select data-bp-units><option value="metric">'+w('metric')+'</option><option value="imperial">'+w('imperial')+'</option></select></label><button type="button" data-bp-reload>'+w('retry')+'</button><p data-bp-status role="status" aria-live="polite"></p><div data-bp-result></div>';
 const select=host.querySelector('[data-bp-units]'),button=host.querySelector('[data-bp-reload]'),status=host.querySelector('[data-bp-status]'),result=host.querySelector('[data-bp-result]');
 select.value=selected;
 async function load(){
  if(dead||pending)return;const current=context();
  if(!validContext(current)){result.innerHTML='';status.textContent=w('unavailable');return;}
  const captured={...current},ticket=++sequence;pending=true;select.disabled=true;button.disabled=true;status.textContent=w('loading');result.innerHTML='';
  try{const response=await read({unitSystem:selected,language:['nl','en','de'][l]});
   if(dead||ticket!==sequence)return;
   if(!same(captured,context())){status.textContent=w('unavailable');return;}
   if(response?.ok===true&&response.unitSystem!==selected)throw Error('projection_units');
   const html=render(response,captured,l);result.innerHTML=html;status.textContent=html.includes('data-bp-state="ready"')?w('ready'):w('unavailable');
  }catch{if(!dead&&ticket===sequence){result.innerHTML='';status.textContent=w('failed');}}
  finally{if(!dead&&ticket===sequence){pending=false;select.disabled=false;button.disabled=false;}}
 }
 const change=()=>{if(dead||pending)return;if(!['metric','imperial'].includes(select.value)){select.value=selected;return;}selected=select.value;void load();},reload=()=>void load();
 select.addEventListener('change',change);button.addEventListener('click',reload);void load();
 return {destroy(){dead=true;sequence++;select.removeEventListener('change',change);button.removeEventListener('click',reload);host.replaceChildren();}};
}
return Object.freeze({render,create});
});

