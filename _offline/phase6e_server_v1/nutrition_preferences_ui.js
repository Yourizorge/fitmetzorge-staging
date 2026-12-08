(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.FMZNutritionPreferencesUI=factory();})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const mounts=new WeakMap(),keys=['favorites','excluded'];let serial=0;
const words={
 title:['Voedingsvoorkeuren','Food preferences','Lebensmittelvorlieben'],
 note:['Bewaar voorkeuren afzonderlijk. Je actieve plan blijft gelijk; een nieuw voorstel maken en toepassen blijven aparte stappen.','Save preferences separately. Your active plan stays the same; creating and applying a new proposal remain separate steps.','Vorlieben separat speichern. Dein aktiver Plan bleibt gleich; einen neuen Vorschlag erstellen und anwenden bleiben separate Schritte.'],
 favorites:['Favoriete producten','Preferred foods','Bevorzugte Lebensmittel'],excluded:['Uitgesloten producten','Excluded foods','Ausgeschlossene Lebensmittel'],
 original:['Bewaarde bron','Saved source','Gespeicherte Quelle'],chosen:['Jouw keuze','Your choice','Deine Auswahl'],
 none:['Geen producten gekozen','No foods selected','Keine Lebensmittel ausgewählt'],na:['Niet van toepassing','Not applicable','Nicht zutreffend'],missing:['Niet vastgelegd','Not recorded','Nicht erfasst'],
 explicit:['Bewaren legt beide lijsten vast, ook wanneer een lijst leeg is. Alle bestaande allergie- en voedingsregels blijven gelden.','Saving records both lists, including an empty list. All existing allergy and nutrition rules still apply.','Speichern erfasst beide Listen, auch eine leere Liste. Alle bestehenden Allergie- und Ernährungsregeln gelten weiterhin.'],
 loading:['Bron laden…','Loading source…','Quelle laden…'],retry:['Bron opnieuw laden','Reload source','Quelle erneut laden'],
 unavailable:['De voorkeurenbron ontbreekt of is niet beschikbaar voor deze toegang.','The preference source is missing or unavailable for this access.','Die Quelle für Vorlieben fehlt oder ist für diesen Zugriff nicht verfügbar.'],
 error:['De controle is niet gelukt. Je keuzes blijven staan. Probeer opnieuw.','The check failed. Your choices are retained. Try again.','Die Prüfung ist fehlgeschlagen. Deine Auswahl bleibt erhalten. Erneut versuchen.'],
 changed:['De bron of sessie is veranderd. Open deze pagina opnieuw.','The source or session changed. Open this page again.','Quelle oder Sitzung hat sich geändert. Diese Seite erneut öffnen.'],
 blocked:['Deze keuze past niet bij de bestaande voedingsregels. Pas je keuzes aan; ze zijn niet opgeslagen.','This choice does not fit the existing nutrition rules. Adjust your choices; they have not been saved.','Diese Auswahl passt nicht zu den bestehenden Ernährungsregeln. Passe deine Auswahl an; sie wurde nicht gespeichert.'],
 conflict:['Een favoriet conflicteert met een uitsluiting of bestaande allergieregel. Je keuzes blijven staan.','A preferred food conflicts with an exclusion or existing allergy rule. Your choices are retained.','Ein bevorzugtes Lebensmittel widerspricht einem Ausschluss oder einer bestehenden Allergieregel. Deine Auswahl bleibt erhalten.'],
 unchanged:['Er zijn geen gewijzigde voorkeuren om te bewaren.','There are no changed preferences to save.','Es gibt keine geänderten Vorlieben zum Speichern.'],
 review:['Keuzes controleren','Review choices','Auswahl prüfen'],reviewTitle:['Voedingsvoorkeuren controleren','Review food preferences','Lebensmittelvorlieben prüfen'],
 invalidates:['Een bestaand voorstel vervalt na bewaren. Het actieve plan en de eerdere historie blijven behouden.','Saving invalidates an existing proposal. The active plan and previous history are retained.','Speichern macht einen bestehenden Vorschlag ungültig. Der aktive Plan und der bisherige Verlauf bleiben erhalten.'],
 save:['Voorkeuren bewaren','Save preferences','Vorlieben speichern'],cancel:['Terug · keuzes behouden','Back · keep choices','Zurück · Auswahl behalten'],
 sending:['Voorkeuren bewaren…','Saving preferences…','Vorlieben speichern…'],saved:['Je voedingsvoorkeuren zijn opgeslagen. Je actieve plan is niet gewijzigd.','Your food preferences have been saved. Your active plan has not changed.','Deine Lebensmittelvorlieben wurden gespeichert. Dein aktiver Plan wurde nicht geändert.'],
 failed:['Niet bevestigd. Je keuzes blijven staan. Controleer ook andere onbewaarde invoer voordat je opnieuw beoordeelt.','Not confirmed. Your choices are retained. Check other unsaved input before reviewing again.','Nicht bestätigt. Deine Auswahl bleibt erhalten. Prüfe auch andere ungespeicherte Eingaben vor einer erneuten Prüfung.'],
 uncertain:['De uitkomst is niet bevestigd. Je keuzes blijven staan; er wordt niet opnieuw verstuurd. Controleer de actuele bron voordat je verdergaat.','The outcome is unconfirmed. Your choices are retained; nothing is resent. Check the current source before continuing.','Das Ergebnis ist unbestätigt. Deine Auswahl bleibt erhalten; nichts wird erneut gesendet. Prüfe die aktuelle Quelle, bevor du fortfährst.']
};
const text=x=>typeof x==='string'&&x.length>0&&x.length<=160;
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const validContext=c=>object(c)&&text(c.actor)&&text(c.workspace)&&integer(c.version)&&(text(c.session)||integer(c.session));
const clone=x=>JSON.parse(JSON.stringify(x));
const same=(a,b)=>validContext(a)&&validContext(b)&&['actor','workspace','session','version'].every(k=>a[k]===b[k]);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function create({document:doc,host,context,language=()=>0,read,prepare,onPrepared}){
 if(!doc?.createElement||!host?.appendChild||![context,read,prepare,onPrepared].every(f=>typeof f==='function'))throw Error('nutrition_preferences_host');
 mounts.get(host)?.destroy();
 const index=language(),l=[0,1,2].includes(index)?index:0,w=k=>words[k][l],id='np-'+(++serial),listeners=[];
 let dead=false,sequence=0,pending=false,locked=false,source=null,bound=null,dialog=null,sending=false,prepared=null,preparedSelection=null;
 const controls={favorites:[],excluded:[]};
 const el=(tag,attrs={},content)=>{const n=doc.createElement(tag);for(const [k,v]of Object.entries(attrs))n.setAttribute(k,String(v));if(content!==undefined)n.textContent=content;return n;};
 const on=(n,t,f)=>{n.addEventListener(t,f);listeners.push([n,t,f]);};
 const section=el('section',{class:'nutrition-preferences','aria-labelledby':id+'-title'});
 section.appendChild(el('h3',{id:id+'-title'},w('title')));section.appendChild(el('p',{class:'np-note'},w('note')));
 const status=el('p',{'data-np-status':'',role:'status','aria-live':'polite'}),retry=el('button',{type:'button','data-np-reload':''},w('retry'));
 const form=el('form',{'data-np-form':''}),groups=el('div',{class:'np-groups'}),review=el('button',{type:'submit','data-np-review':''},w('review'));
 form.appendChild(groups);form.appendChild(el('p',{class:'np-note'},w('explicit')));form.appendChild(review);
 section.appendChild(status);section.appendChild(retry);section.appendChild(form);host.appendChild(section);
 const current=()=>{try{return context();}catch{return null;}};
 const selected=()=>Object.fromEntries(keys.map(k=>[k,controls[k].filter(n=>n.checked).map(n=>n.value)]));
 const announce=(key)=>{status.textContent=w(key);status.setAttribute('data-np-state',key);};
 function paint(){review.disabled=!source||pending||locked;retry.hidden=!!source;retry.disabled=pending||locked;form.hidden=!source;
  // Keep enabled unsaved controls discoverable to the existing dirty-navigation check.
  for(const k of keys)for(const n of controls[k])n.disabled=false;
  form.setAttribute('aria-busy',String(pending));
 }
 function closeReview(focus=true){if(dialog){const d=dialog;dialog=null;prepared=null;preparedSelection=null;if(d.open)d.close();d.remove();}if(focus&&!dead)review.focus();}
 function invalidate(){sequence++;pending=false;locked=true;source=null;bound=null;closeReview(false);groups.replaceChildren();keys.forEach(k=>controls[k]=[]);announce('changed');paint();}
 function live(){if(dead)return false;if(!same(bound,current())){invalidate();return false;}return true;}
 function cellValid(cell,ids){return object(cell)&&['known','not_applicable','missing'].includes(cell.status)&&(cell.status==='known'?Array.isArray(cell.value)&&cell.value.length<=64&&new Set(cell.value).size===cell.value.length&&cell.value.every(x=>text(x)&&ids.has(x)):cell.value===null);}
 function bindingValid(b){return object(b)&&b.actor===bound.actor&&b.workspace===bound.workspace&&b.viewVersion===bound.version&&text(b.session)&&text(b.sourceHash)&&text(b.catalogId)&&Number.isSafeInteger(b.catalogVersion)&&b.catalogVersion>0&&text(b.catalogHash);}
 function validSource(r){if(r?.ok!==true||r.synthetic_only!==true||!bindingValid(r.binding)||!Array.isArray(r.foods)||r.foods.length>64)return false;
  const ids=new Set(r.foods.map(f=>f?.id));return ids.size===r.foods.length&&r.foods.every(f=>text(f?.id)&&Number.isSafeInteger(f.version)&&f.version>0&&Array.isArray(f.name)&&f.name.length===3&&f.name.every(text))&&object(r.current)&&keys.every(k=>cellValid(r.current[k],ids));}
 const label=f=>f.name[l];
 const describe=c=>c.status==='missing'?w('missing'):c.status==='not_applicable'?w('na'):c.value.length?c.value.map(value=>label(source.foods.find(f=>f.id===value))).join(', '):w('none');
 function fields(){groups.replaceChildren();for(const k of keys){controls[k]=[];const group=el('fieldset',{'data-np-group':k});group.appendChild(el('legend',{},w(k)));
   group.appendChild(el('p',{'data-np-original':k},w('original')+': '+describe(source.current[k])));
   for(const [i,f]of source.foods.entries()){const labelNode=el('label',{class:'np-choice'}),n=el('input',{type:'checkbox',name:'nutrition-'+k,id:id+'-'+k+'-'+i,'data-np-field':k});
    n.value=f.id;n.defaultValue=f.id;n.defaultChecked=source.current[k].status==='known'&&source.current[k].value.includes(f.id);n.checked=n.defaultChecked;
    labelNode.appendChild(n);labelNode.appendChild(el('span',{},label(f)));group.appendChild(labelNode);controls[k].push(n);
    on(n,'change',()=>{if(!live()||sending)return;sequence++;pending=false;closeReview(false);announce('review');paint();});
   }groups.appendChild(group);
  }}
 function reason(r){return r==='conflict'?'conflict':r==='unchanged'?'unchanged':['stale','actor','consent','expired','scope'].includes(r)?'changed':['blocked','payload','source_invalid'].includes(r)?'blocked':'error';}
 async function load(){if(dead||pending||source||locked)return;const c=current();if(!validContext(c)){announce('unavailable');paint();return;}bound=clone(c);const ticket=++sequence;pending=true;announce('loading');paint();
  try{const r=await read();if(dead||ticket!==sequence||!live())return;if(!validSource(r)){announce('unavailable');return;}source=clone(r);fields();announce('review');}
  catch{if(!dead&&ticket===sequence&&live())announce('error');}
  finally{if(!dead&&ticket===sequence){pending=false;paint();}}
 }
 function validPrepared(r,selection){const ids=new Set(source.foods.map(f=>f.id));return r?.ok===true&&r.synthetic_only===true&&equal(r.binding,source.binding)&&r.request?.action==='intake'&&object(r.request.data?.training)&&object(r.request.data?.nutrition)&&keys.every(k=>cellValid(r.request.data.nutrition[k],ids)&&r.request.data.nutrition[k].status==='known'&&equal(r.request.data.nutrition[k].value,selection[k]));}
 async function check(e){e?.preventDefault();if(!live()||!source||pending||sending||locked||dialog)return;
  const selection=selected(),ticket=++sequence;pending=true;announce('loading');paint();
  try{const r=await prepare({selection:clone(selection)});if(dead||ticket!==sequence||!live()||!equal(selected(),selection))return;
   if(r?.ok!==true){const state=reason(r?.reason);if(state==='changed')invalidate();else announce(state);return;}if(!validPrepared(r,selection)){announce('error');return;}prepared=clone(r);preparedSelection=selection;announce('review');showReview();
  }catch{if(!dead&&ticket===sequence&&live())announce('error');}
  finally{if(!dead&&ticket===sequence){pending=false;paint();}}
 }
 function showReview(){
  const d=el('dialog',{'data-np-dialog':'',class:'np-dialog','aria-labelledby':id+'-review-title'});dialog=d;
  const heading=el('h3',{id:id+'-review-title',tabindex:'-1'},w('reviewTitle'));d.appendChild(heading);d.appendChild(el('p',{},w('invalidates')));
  for(const k of keys){const row=el('section',{'data-np-diff':k}),dl=el('dl');row.appendChild(el('h4',{},w(k)));
   dl.appendChild(el('dt',{},w('original')));dl.appendChild(el('dd',{},describe(source.current[k])));dl.appendChild(el('dt',{},w('chosen')));dl.appendChild(el('dd',{},describe(prepared.request.data.nutrition[k])));row.appendChild(dl);d.appendChild(row);}
  const feedback=el('p',{'data-np-feedback':'',role:'status','aria-live':'polite'}),actions=el('div',{class:'np-actions'}),save=el('button',{type:'button','data-np-save':''},w('save')),cancel=el('button',{type:'button','data-np-cancel':''},w('cancel'));
  d.appendChild(feedback);actions.appendChild(save);actions.appendChild(cancel);d.appendChild(actions);section.appendChild(d);
  on(cancel,'click',()=>{if(!sending)closeReview();});on(d,'cancel',e=>{e.preventDefault();if(!sending)closeReview();});
  on(save,'click',async()=>{
   if(sending||save.disabled||dialog!==d||!live())return;
   if(!equal(selected(),preparedSelection)){closeReview();announce('changed');return;}
   sending=true;pending=true;save.disabled=true;cancel.disabled=true;feedback.textContent=w('sending');paint();let outcome;
   try{outcome=await onPrepared(clone(prepared));}catch{outcome='uncertain';}
   finally{sending=false;if(!dead){pending=false;if(dialog===d)cancel.disabled=false;paint();}}
   if(dead||!live()||dialog!==d)return;
   if(!equal(selected(),preparedSelection)){locked=true;feedback.textContent=w('uncertain');announce('uncertain');paint();return;}
   if(outcome==='confirmed'){source.current=Object.fromEntries(keys.map(k=>[k,clone(prepared.request.data.nutrition[k])]));for(const k of keys)for(const n of controls[k])n.defaultChecked=n.checked;closeReview();announce('saved');return;}
   if(['auth','stale'].includes(outcome)){invalidate();return;}
   locked=!['rejected','blocked'].includes(outcome);feedback.textContent=w(locked?'uncertain':'failed');announce(locked?'uncertain':'failed');paint();
  });d.showModal();heading.focus();
 }
 on(form,'submit',check);on(retry,'click',load);
 const api={destroy(){if(dead)return;dead=true;sequence++;closeReview(false);for(const [n,t,f]of listeners)n.removeEventListener(t,f);section.remove();if(mounts.get(host)===api)mounts.delete(host);}};
 mounts.set(host,api);void load();return Object.freeze(api);
}
return Object.freeze({create,words});
});
