'use strict';
// Eten invoeren in gewone woorden of met een foto (Voeding, Youri 2026-12-22). The member describes the meal or takes a
// photo of the plate; Youri AI (Claude, server member_v1/maaltijd_lezen.cjs) makes a proposal with products and grams.
// The member changes it and confirms; only then each product is logged (member_food_add). The cost (1 AI action) shows
// before the member taps "Lees uit". The photo is shrunk to <= 90 KB in the browser (as the fotocheck) and dropped
// after reading. Nothing of it is kept in localStorage.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberMaaltijd=api;})(globalThis,()=>{
 const T={
  title:['Eten invoeren met Youri AI','Log food with Youri AI','Essen eintragen mit Youri AI'],
  lead:['Vertel wat je at of maak een foto van je bord. Je krijgt eerst een voorstel dat je kunt aanpassen.','Tell what you ate or take a photo of your plate. You first get a proposal you can change.','Sag, was du gegessen hast, oder mach ein Foto von deinem Teller. Du bekommst zuerst einen Vorschlag, den du ändern kannst.'],
  describe:['Beschrijf je maaltijd','Describe your meal','Beschreibe deine Mahlzeit'],photo:['Foto van je bord','Photo of your plate','Foto von deinem Teller'],
  textLabel:['Wat heb je gegeten?','What did you eat?','Was hast du gegessen?'],textHint:['Bijvoorbeeld: 2 boterhammen met kaas en een appel','For example: 2 slices of bread with cheese and an apple','Zum Beispiel: 2 Scheiben Brot mit Käse und ein Apfel'],
  pick:['Foto kiezen of maken','Choose or take a photo','Foto wählen oder machen'],other:['Andere foto','Other photo','Anderes Foto'],shrinking:['Foto verkleinen…','Shrinking photo…','Foto wird verkleinert…'],
  cost:['Uitlezen kost 1 AI-actie. Je hebt er nog {n}.','Reading costs 1 AI action. You have {n} left.','Auslesen kostet 1 KI-Aktion. Du hast noch {n}.'],cost0:['Uitlezen kost 1 AI-actie.','Reading costs 1 AI action.','Auslesen kostet 1 KI-Aktion.'],
  read:['Lees uit (1 AI-actie)','Read it (1 AI action)','Auslesen (1 KI-Aktion)'],reading:['Youri AI leest je maaltijd…','Youri AI is reading your meal…','Youri AI liest deine Mahlzeit…'],
  cancel:['Annuleren','Cancel','Abbrechen'],proposal:['Voorstel','Proposal','Vorschlag'],
  check:['Klopt het? Pas de naam of de grammen aan, of haal iets weg. Pas na "Toevoegen" komt het in je dagboek.','Is it right? Change the name or grams, or remove an item. It goes into your diary only after "Add".','Stimmt es? Ändere Name oder Gramm oder entferne etwas. Erst nach „Hinzufügen" kommt es in dein Tagebuch.'],
  name:['Product','Product','Produkt'],grams:['Gram','Grams','Gramm'],remove:['{n} weghalen','Remove {n}','{n} entfernen'],total:['Totaal','Total','Gesamt'],
  addAll:['Toevoegen aan vandaag','Add to today','Zu heute hinzufügen'],added:['Toegevoegd aan vandaag.','Added to today.','Zu heute hinzugefügt.'],
  nothing:['Er is niets meer om toe te voegen.','There is nothing left to add.','Es gibt nichts mehr hinzuzufügen.'],
  badGrams:['Vul bij elk product de grammen in (1 tot 2000).','Fill in the grams for each product (1 to 2000).','Trag bei jedem Produkt die Gramm ein (1 bis 2000).'],
  partly:['Een deel is toegevoegd. Probeer de rest opnieuw.','Part was added. Try the rest again.','Ein Teil wurde hinzugefügt. Versuch den Rest noch einmal.'],
  teaser:['Onderdeel van Youri AI: vertel wat je at of maak een foto, en Youri AI zet het voor je klaar.','Part of Youri AI: tell what you ate or take a photo, and Youri AI gets it ready for you.','Teil von Youri AI: sag, was du gegessen hast, oder mach ein Foto, und Youri AI bereitet es für dich vor.'],
  seeSubs:['Bekijk Youri AI','See Youri AI','Youri AI ansehen'],
  consentNeeded:['Eten uitlezen gebruikt Youri AI (Claude van Anthropic). Zet eerst Youri AI aan en geef daar je toestemming.','Reading food uses Youri AI (Claude by Anthropic). First turn on Youri AI and give your consent there.','Essen auslesen nutzt Youri AI (Claude von Anthropic). Schalte zuerst Youri AI ein und gib dort deine Zustimmung.'],
  toAi:['Naar Youri AI','Go to Youri AI','Zu Youri AI'],
  e_consent_required:['Geef eerst toestemming bij Youri AI.','First give your consent in Youri AI.','Gib zuerst deine Zustimmung bei Youri AI.'],
  off:['Eten uitlezen is nu even niet beschikbaar. Zoeken en scannen werkt gewoon.','Reading food is not available right now. Search and scan still work.','Essen auslesen ist gerade nicht verfügbar. Suchen und Scannen funktionieren weiter.'],
  e_ai_credit_empty:['Je AI-tegoed is op. Kijk bij Profiel → Abonnement.','Your AI credit is used up. See Profile → Subscription.','Dein KI-Guthaben ist aufgebraucht. Sieh unter Profil → Abo nach.'],
  e_ai_no_access:['Dit hoort bij Youri AI.','This is part of Youri AI.','Das gehört zu Youri AI.'],
  e_read_unavailable:['Youri AI kon dit nu niet uitlezen. Er is niets van je tegoed gebruikt. Probeer het zo nog eens.','Youri AI could not read this now. No credit was used. Try again in a moment.','Youri AI konnte das gerade nicht auslesen. Es wurde kein Guthaben verbraucht. Versuch es gleich noch einmal.'],
  e_photo_invalid:['Deze foto lukt niet. Kies een andere (JPG, PNG of WebP).','This photo does not work. Choose another one (JPG, PNG or WebP).','Dieses Foto klappt nicht. Wähle ein anderes (JPG, PNG oder WebP).'],
  e_meal_read_off:['Eten uitlezen is nu even niet beschikbaar.','Reading food is not available right now.','Essen auslesen ist gerade nicht verfügbar.'],
  e_busy:['Even geduld, Youri AI is nog bezig.','One moment, Youri AI is still working.','Einen Moment, Youri AI ist noch dabei.'],
  e_request_invalid:['Schrijf kort wat je at (maximaal 300 tekens).','Write briefly what you ate (300 characters at most).','Schreib kurz, was du gegessen hast (höchstens 300 Zeichen).'],
  tooBig:['Deze foto is te groot, ook na verkleinen. Probeer een andere.','This photo is too large, even after shrinking. Try another one.','Dieses Foto ist auch verkleinert zu groß. Versuch ein anderes.']
 };
 const t=(c,k,vars)=>{let s=(T[k]||[k])[c.lang]||T[k]?.[0]||k;if(vars)for(const [a,b] of Object.entries(vars))s=s.split('{'+a+'}').join(String(b));return s;};
 const errText=(c,code)=>T['e_'+code]?t(c,'e_'+code):t(c,'e_read_unavailable');
 // What the member left in the proposal, ready to log; null when a grams field is not a whole number 1-2000.
 function ready(items){
  const out=[];
  for(const it of items){const g=Number(String(it.grams).replace(',','.'));const name=String(it.name||'').trim().slice(0,80);
   if(!name||!Number.isInteger(g)||g<1||g>2000)return null;out.push({...it,name,grams:g});}
  return out;
 }
 const kcalOf=it=>{const g=Number(String(it.grams).replace(',','.'));return Number.isFinite(g)&&g>0?Math.round(it.kcal*g/100):0;};
 function forget(m){if(m.photo?.url)try{URL.revokeObjectURL(m.photo.url);}catch{}m.photo=null;}
 function card(c){
  const {h}=c,m=c.mem('maaltijd'),st=c.d.maaltijd;
  if(!st)return null;
  const box=h('section',{class:'kaart maaltijd','aria-labelledby':'ml-titel'},h('h2',{class:'vraag',id:'ml-titel',style:'margin:0'},t(c,'title')));
  if(!st.available){box.append(h('p','label',t(c,'off')));return box;}
  if(!st.access){box.append(h('p','label',t(c,'teaser')),h('a',{class:'knop rand klein',href:c.K.href('abonnement'),style:'margin-top:10px'},t(c,'seeSubs')));return box;}
  if(!st.consent){box.append(h('p','label',t(c,'consentNeeded')),h('a',{class:'knop rand klein',href:c.K.href('ai'),style:'margin-top:10px'},t(c,'toAi')));return box;}
  const status=h('p',{class:'label ml-status','aria-live':'polite'},m.busy?t(c,'reading'):'');
  // ---- the proposal: change, remove, confirm ----
  if(m.items){
   box.append(h('h3','rc-sub',t(c,'proposal')),...[m.note?h('p','notitie',c.icon('chat'),m.note):null,h('p','label',t(c,'check')),
    globalThis.FMZMemberMelden?.part(c,{bron:'maaltijd',key:'ml-'+(m.items.map(i=>i.name).join('|').length)+(m.items[0]?.name||''),tekst:[m.note,...m.items.map(i=>i.name+' '+i.grams+' g')].filter(Boolean).join('\n')})].filter(Boolean));
   const rows=m.items.map((it,i)=>h('div','ml-rij',
    h('label','veldlabel ml-naam',h('span','label',t(c,'name')),h('input',{class:'veld',type:'text',maxlength:'80',value:it.name,on:{input:ev=>{it.name=ev.target.value;}}})),
    h('label','veldlabel ml-gram',h('span','label',t(c,'grams')),h('input',{class:'veld',type:'number',inputmode:'numeric',min:'1',max:'2000',value:String(it.grams),
     on:{input:ev=>{it.grams=ev.target.value;const k=ev.target.closest('.ml-rij')?.querySelector('.ml-kcal');if(k)k.textContent=kcalOf(it)+' kcal';}}})),
    h('span','ml-kcal',kcalOf(it)+' kcal'),
    h('button',{type:'button',class:'weg','aria-label':t(c,'remove',{n:it.name}),on:{click:()=>{m.items.splice(i,1);c.rerender();}}},c.icon('kruis'))));
   box.append(...rows,h('div','gegeten totaal',h('b',null,t(c,'total')),h('b','waarde',m.items.reduce((a,x)=>a+kcalOf(x),0)+' kcal')));
   box.append(h('button',{type:'button',class:'knop vol',style:'margin-top:12px',disabled:m.saving?'':null,on:{click:async()=>{
    if(!m.items.length)return c.toast(t(c,'nothing'),true);
    const list=ready(m.items);if(!list)return c.toast(t(c,'badGrams'),true);
    m.saving=true;c.rerender();
    while(m.items.length){const it=list[0];if(!await c.food.add(it,it.grams)){m.saving=false;c.toast(t(c,'partly'),true);c.rerender();return;}list.shift();m.items.shift();}
    m.items=null;m.note=null;m.saving=false;m.mode=null;c.toast(t(c,'added'));c.rerender();}}},c.icon('plus'),t(c,'addAll')),
    h('button',{type:'button',class:'link',on:{click:()=>{m.items=null;m.note=null;c.rerender();}}},t(c,'cancel')));
   return box;
  }
  box.append(h('p','label',t(c,'lead')));
  box.append(h('div',{class:'ml-keuze',role:'group','aria-label':t(c,'title')},
   h('button',{type:'button',class:'knop '+(m.mode==='text'?'vol':'rand'),'aria-pressed':String(m.mode==='text'),on:{click:()=>{m.mode=m.mode==='text'?null:'text';forget(m);c.rerender();}}},c.icon('chat'),t(c,'describe')),
   h('button',{type:'button',class:'knop '+(m.mode==='photo'?'vol':'rand'),'aria-pressed':String(m.mode==='photo'),on:{click:()=>{m.mode=m.mode==='photo'?null:'photo';c.rerender();}}},c.icon('camera'),t(c,'photo'))));
  if(!m.mode)return box;
  const left=c.d.billing?.aiCredit?.total;
  const costLine=h('p','label ml-kosten',Number.isInteger(left)?t(c,'cost',{n:left}):t(c,'cost0'));
  const send=async input=>{
   if(m.busy)return;m.busy=true;c.rerender();let r=null;
   try{r=await c.req('meal_read',{...input,lang:['nl','en','de'][c.lang]});}catch{}
   m.busy=false;
   if(r?.ok){forget(m);m.text='';m.items=r.items.map(x=>({...x}));m.note=r.note||'';if(!r.items.length)m.items=null;if(!r.items.length&&r.note)c.toast(r.note,true);
    c.load(['billing']);}
   else c.toast(errText(c,r?.code),true);
   c.rerender();};
  if(m.mode==='text'){
   const area=h('textarea',{class:'veld',id:'ml-tekst',rows:'3',maxlength:'300',placeholder:t(c,'textHint'),on:{input:ev=>{m.text=ev.target.value;}}});area.value=m.text||'';
   box.append(h('label',{class:'veldlabel',for:'ml-tekst',style:'margin-top:12px'},h('span','label',t(c,'textLabel'))),area,costLine,
    h('button',{type:'button',class:'knop vol',disabled:m.busy?'':null,on:{click:()=>{const v=String(m.text||'').trim();if(!v)return c.toast(t(c,'e_request_invalid'),true);send({kind:'text',text:v});}}},m.busy?t(c,'reading'):t(c,'read')),status);
   return box;
  }
  const FC=globalThis.FMZMemberFotocheck;
  box.append(h('label',{class:'fc-vak ml-foto'+(m.photo?' gekozen':'')},m.photo?h('img',{src:m.photo.url,alt:''}):c.icon('camera'),
   h('span','pil',m.shrinking?t(c,'shrinking'):m.photo?t(c,'other'):t(c,'pick')),
   h('input',{type:'file',accept:'image/jpeg,image/png,image/webp',capture:'environment',class:'sr','aria-label':t(c,'pick'),on:{change:async ev=>{
    const f=ev.target.files?.[0];if(!f||!FC?.shrink)return;m.shrinking=true;c.rerender();
    try{const s=await FC.shrink(c.h('div').ownerDocument,f);if(!s)c.toast(t(c,'tooBig'),true);else{forget(m);m.photo=s;}}catch{c.toast(t(c,'e_photo_invalid'),true);}
    m.shrinking=false;c.rerender();}}})),
   costLine,
   h('button',{type:'button',class:'knop vol',disabled:m.busy||!m.photo?'':null,on:{click:()=>{if(m.photo)send({kind:'photo',mime:m.photo.mime,data:m.photo.data});}}},m.busy?t(c,'reading'):t(c,'read')),status);
  return box;
 }
 return Object.freeze({T,ready,kcalOf,card});
});
