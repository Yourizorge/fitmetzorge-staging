'use strict';
// Fotocheck door Youri AI (member card on Voortgang). Youri AI members only, not PT clients:
// Youri judges PT clients himself. Spec docs/superpowers/specs/2026-12-18-fotocheck-youri-ai-design.md
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberFotocheck=api;})(globalThis,()=>{
 const POSES=['front','side','back'];
 const T={
  title:['Fotocheck door Youri AI','Photo check by Youri AI','Fotocheck von Youri AI'],
  lead:['Elke twee weken vergelijkt Youri AI je foto’s: wat is gegroeid, wat loopt achter en wat je eraan doet.','Every two weeks Youri AI compares your photos: what grew, what lags behind and what to do about it.','Alle zwei Wochen vergleicht Youri AI deine Fotos: was gewachsen ist, was hinterherhinkt und was du tun kannst.'],
  teaser:['Onderdeel van Youri AI. Met Youri AI vergelijkt hij je voortgangsfoto’s en geeft hij tips.','Part of Youri AI. With Youri AI it compares your progress photos and gives tips.','Teil von Youri AI. Mit Youri AI vergleicht er deine Fortschrittsfotos und gibt Tipps.'],
  // Testronde 4: a clear explanation instead of a bare "not available" (no photo key in this version of the app).
  off:['De fotocheck staat in deze versie van de app nog niet aan. Je trainingen, metingen en records werken gewoon.','The photo check is not switched on in this version of the app yet. Your workouts, measurements and records work as usual.','Der Fotocheck ist in dieser Version der App noch nicht eingeschaltet. Training, Messwerte und Rekorde funktionieren wie gewohnt.'],
  consentTitle:['Eerst even toestemming','Your permission first','Zuerst deine Zustimmung'],
  consentPoints:[['Je foto’s worden alleen gebruikt om je voortgang te beoordelen.','Alleen jij ziet ze. Youri en andere mensen niet.','Ze worden versleuteld bewaard en nooit gebruikt om AI te trainen. Alleen als je bij Youri AI apart aanzet dat je foto’s beoordeeld mogen worden, bekijkt Claude van Anthropic (VS) ze. Verder delen we ze met niemand.','Je kunt ze altijd wissen. Trek je de toestemming in, dan wissen we alles direct.'],
   ['Your photos are only used to assess your progress.','Only you can see them. Not Youri, not anyone else.','They are stored encrypted and never used to train AI. Only if you separately allow photo reviews at Youri AI does Claude by Anthropic (US) look at them. We share them with no one else.','You can delete them any time. Withdraw your permission and we delete everything at once.'],
   ['Deine Fotos werden nur genutzt, um deinen Fortschritt zu beurteilen.','Nur du siehst sie. Weder Youri noch andere.','Sie werden verschlüsselt gespeichert und nie zum Trainieren von KI genutzt. Nur wenn du bei Youri AI die Fotobewertung extra einschaltest, sieht Claude von Anthropic (USA) sie an. Sonst teilen wir sie mit niemandem.','Du kannst sie jederzeit löschen. Ziehst du die Zustimmung zurück, löschen wir sofort alles.']],
  agree:['Ik geef toestemming','I give permission','Ich stimme zu'],notNow:['Niet nu','Not now','Nicht jetzt'],
  later:['De fotocheck staat uit.','The photo check is off.','Der Fotocheck ist aus.'],showMore:['Meer over de fotocheck','More about the photo check','Mehr zum Fotocheck'],
  newSet:['Nieuwe fotoset','New photo set','Neues Fotoset'],
  guide:['Zelfde plek en licht als vorige keer, strakke kleding, ontspannen staan, camera op borsthoogte.','Same place and light as last time, fitted clothes, stand relaxed, camera at chest height.','Gleicher Ort und gleiches Licht wie beim letzten Mal, enge Kleidung, locker stehen, Kamera auf Brusthöhe.'],
  pose_front:['Voor','Front','Vorne'],pose_side:['Zij','Side','Seite'],pose_back:['Achter','Back','Hinten'],
  tip_front:['Recht vooruit, armen los langs je lichaam.','Face the camera, arms relaxed at your sides.','Gerade nach vorne, Arme locker an der Seite.'],
  tip_side:['Linkerkant naar de camera, recht staan.','Left side to the camera, stand straight.','Linke Seite zur Kamera, gerade stehen.'],
  tip_back:['Rug naar de camera, armen los.','Back to the camera, arms relaxed.','Rücken zur Kamera, Arme locker.'],
  example:['Voorbeeld','Example','Beispiel'],
  pick:['Kies foto','Choose photo','Foto wählen'],change:['Andere foto','Other photo','Anderes Foto'],
  saveSet:['Fotoset opslaan','Save photo set','Fotoset speichern'],saving:['Foto’s verkleinen en opslaan…','Shrinking and saving photos…','Fotos verkleinern und speichern…'],
  saved:['Fotoset opgeslagen.','Photo set saved.','Fotoset gespeichert.'],
  compare:['Laat Youri AI vergelijken','Let Youri AI compare','Youri AI vergleichen lassen'],comparing:['Youri AI kijkt…','Youri AI is looking…','Youri AI schaut…'],
  nextAt:['Volgende vergelijking vanaf {d}.','Next comparison from {d}.','Nächster Vergleich ab {d}.'],
  needSet:['Maak eerst een nieuwe fotoset.','Take a new photo set first.','Mach zuerst ein neues Fotoset.'],
  before:['Vorige keer','Last time','Letztes Mal'],now:['Nu','Now','Jetzt'],
  grown:['Gegroeid of verbeterd','Grown or improved','Gewachsen oder verbessert'],behind:['Loopt achter','Lagging behind','Hinkt hinterher'],
  tips:['Zo pak je het aan','How to work on it','So gehst du es an'],
  comp_drier:['Je bent wat droger geworden: er is minder vet zichtbaar dan vorige keer.','You have become a bit leaner: less fat is visible than last time.','Du bist etwas trockener geworden: weniger Fett sichtbar als beim letzten Mal.'],
  comp_same:['Qua vet zie ik weinig verschil met vorige keer.','Fat-wise I see little difference from last time.','Beim Fett sehe ich kaum Unterschied zum letzten Mal.'],
  comp_more_fat:['Je hebt wat meer vet opgebouwd. Geen ramp: met je voeding en je stappen stuur je dat bij.','You have built up a bit more fat. No drama: your food and daily steps steer that.','Du hast etwas mehr Fett aufgebaut. Kein Drama: mit Ernährung und Schritten steuerst du gegen.'],
  comp_unclear:['Over vet zeg ik nu nog niets: daarvoor vergelijk ik twee sets met hetzelfde licht.','I won’t say anything about fat yet: for that I compare two sets in the same light.','Zum Fett sage ich noch nichts: dafür vergleiche ich zwei Sets im gleichen Licht.'],
  muscle_chest:['Borst','Chest','Brust'],muscle_back:['Rug','Back','Rücken'],muscle_shoulders:['Schouders','Shoulders','Schultern'],muscle_arms:['Armen','Arms','Arme'],
  muscle_core:['Buik en romp','Core','Bauch und Rumpf'],muscle_legs:['Benen','Legs','Beine'],muscle_glutes:['Billen','Glutes','Gesäß'],muscle_posture:['Houding','Posture','Haltung'],
  wipe:['Alle foto’s wissen','Delete all photos','Alle Fotos löschen'],wipeAsk:['Al je foto’s en vergelijkingen wissen? Dit kan niet ongedaan.','Delete all your photos and comparisons? This cannot be undone.','Alle Fotos und Vergleiche löschen? Das lässt sich nicht rückgängig machen.'],
  withdraw:['Toestemming intrekken','Withdraw permission','Zustimmung zurückziehen'],withdrawAsk:['Toestemming intrekken? Al je foto’s en vergelijkingen worden direct gewist.','Withdraw permission? All your photos and comparisons are deleted at once.','Zustimmung zurückziehen? Alle Fotos und Vergleiche werden sofort gelöscht.'],
  wiped:['Alles gewist.','Everything deleted.','Alles gelöscht.'],
  tooBig:['Deze foto is te groot, ook na verkleinen. Probeer een andere.','This photo is too large, even after shrinking. Try another one.','Dieses Foto ist auch verkleinert zu groß. Versuch ein anderes.'],
  leftover:['Je hebt nog foto’s in de fotocheck. Je kunt ze hier wissen.','You still have photos in the photo check. You can delete them here.','Du hast noch Fotos im Fotocheck. Du kannst sie hier löschen.'],
  failed:['Dat lukte niet. Probeer het opnieuw.','That did not work. Please try again.','Das hat nicht geklappt. Bitte versuch es noch einmal.'],
  medical:['Pijn of klachten? Ga naar je huisarts of fysio.','Pain or complaints? See your doctor or physio.','Schmerzen oder Beschwerden? Geh zu deinem Arzt oder Physio.']
 };
 // loading | hidden (PT client: Youri judges) | teaser | off | consent | ready
 function state(d){
  if(!d||d.ok===false)return 'loading';
  if(!d.eligible?.ok)return d.hasData?'leftover':d.eligible?.code==='not_ai'?'teaser':'hidden';
  if(!d.available)return 'off';
  return d.consent?'ready':'consent';
 }
 function canReview(d,now){
  if(Number.isSafeInteger(d.now))now=d.now; // server clock (owner time travel)
  const done=new Set((d.reviews||[]).map(r=>r.set));
  if(d.nextReviewAt!==null&&d.nextReviewAt!==undefined&&now<d.nextReviewAt)return {ok:false,why:'wait',at:d.nextReviewAt};
  if(!(d.sets||[]).some(s=>!done.has(s.id)))return {ok:false,why:'noSet'};
  return {ok:true};
 }
 // Shrink in the browser (server limit 90 KB); re-encoding drops location and camera data.
 const MAX=90*1024;
 async function encode(cv,q){const w=await new Promise(r=>cv.toBlob(r,'image/webp',q));return w&&w.type==='image/webp'?w:await new Promise(r=>cv.toBlob(r,'image/jpeg',q));}
 async function shrink(doc,file){
  const img=await createImageBitmap(file);
  try{
  for(const side of [1280,1080,900,720,560])for(const q of [0.82,0.68,0.55]){
   const s=Math.min(1,side/Math.max(img.width,img.height)),cv=Object.assign(doc.createElement('canvas'),{width:Math.round(img.width*s),height:Math.round(img.height*s)});
   cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
   const blob=await encode(cv,q);
   if(blob&&blob.size<=MAX){const buf=new Uint8Array(await blob.arrayBuffer());let bin='';for(let i=0;i<buf.length;i+=0x8000)bin+=String.fromCharCode(...buf.subarray(i,i+0x8000));
    return {mime:blob.type,data:btoa(bin),url:URL.createObjectURL(blob)};}
  }
  return null;
  }finally{img.close?.();}
 }
 // Decrypted photos live only in memory; drop them after a wipe or withdraw.
 const forget=()=>{for(const u of urls.values())URL.revokeObjectURL(u);urls.clear();};
 const urls=new Map();
 function photo(c,set,pose){
  const img=c.h('img',{alt:'',loading:'lazy'}),k=set+'/'+pose;
  if(urls.has(k))img.src=urls.get(k);
  else c.req('fotocheck_photo',{set,pose}).then(g=>{if(!g?.ok)return;const bin=atob(g.data),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);
   const u=URL.createObjectURL(new Blob([a],{type:g.mime}));urls.set(k,u);img.src=u;}).catch(()=>{});
  return img;
 }
 function card(c){
  const {h}=c,l=c.lang,t=k=>T[k][l],d=c.d.fotocheck,st=state(d),m=c.mem('fotocheck');
  if(st==='loading'||st==='hidden')return null;
  const box=h('section',{class:'kaart fc','aria-labelledby':'fc-titel'},h('h2',{class:'vraag',id:'fc-titel',style:'margin:0'},t('title')));
  const refresh=async()=>{await c.load(['fotocheck']);c.rerender();};
  const run=async(f)=>{if(m.busy)return;m.busy=true;c.rerender();try{await f();}catch{c.toast(t('failed'),true);}finally{m.busy=false;await refresh();}};
  const ask=(k,f)=>()=>{if(globalThis.confirm(t(k)))run(async()=>{const r=await f();if(!r?.ok)throw Error();forget();c.toast(t('wiped'));});};
  const remove=()=>h('div','fc-knoppen',h('button',{type:'button',class:'knop rand klein',on:{click:ask('wipeAsk',()=>c.req('fotocheck_wipe',{}))}},t('wipe')),
   h('button',{type:'button',class:'knop rand klein',on:{click:ask('withdrawAsk',()=>c.req('fotocheck_consent',{give:false}))}},t('withdraw')));
  if(st==='leftover'){box.append(h('p','label',t('leftover')),remove());return box;}
  if(st==='teaser'){box.append(h('p','label',t('teaser')));return box;}
  if(st==='off'){box.append(h('p','label',t('off')));return box;}
  if(st==='consent'){
   if(m.later){box.append(h('p','label',t('later')),h('button',{type:'button',class:'knop rand',on:{click:()=>{m.later=false;c.rerender();}}},t('showMore')));return box;}
   box.append(h('p','label',t('lead')),h('h3',{class:'fc-kop'},t('consentTitle')),h('ul',{class:'fc-punten'},...T.consentPoints[l].map(p=>h('li',null,p))),
    h('div','fc-knoppen',h('button',{type:'button',class:'knop vol',disabled:m.busy?'':null,on:{click:()=>run(async()=>{const r=await c.req('fotocheck_consent',{give:true});if(!r?.ok)throw Error();})}},t('agree')),
     h('button',{type:'button',class:'knop rand',on:{click:()=>{m.later=true;c.rerender();}}},t('notNow'))));
   return box;
  }
  box.append(h('p','label',t('lead')));
  // latest comparison
  const rv=(d.reviews||[])[0];
  if(rv){
   const r=rv.review,res=h('div',{class:'fc-uitslag','aria-live':'polite'});
   res.append(h('div','fc-naast',...POSES.map(p=>h('figure',null,h('figcaption',null,t('pose_'+p)),
    h('div','fc-paar',rv.prev?h('div',null,photo(c,rv.prev,p),h('span','label',t('before'))):null,h('div',null,photo(c,rv.set,p),h('span','label',t('now'))))))));
   const list=(k,items)=>items.length?h('div','fc-blok',h('h3',{class:'fc-kop'},t(k)),h('ul',{class:'fc-punten'},...items.map(x=>h('li',null,h('b',null,t('muscle_'+x.muscle)+': '),x.text)))):null;
   res.append(...[list('grown',r.grown),list('behind',r.behind)].filter(Boolean),h('p','notitie',t('comp_'+r.composition)),
    h('div','fc-blok',h('h3',{class:'fc-kop'},t('tips')),h('ul',{class:'fc-punten'},...r.tips.map(x=>h('li',null,x.text)))),
    h('p','notitie',c.icon('chat'),r.note),h('p',{class:'label',style:'margin-bottom:12px'},t('medical')),...[globalThis.FMZMemberMelden?.part(c,{bron:'fotocheck',key:'fc-'+(rv.id||rv.at||'laatste'),tekst:[...r.grown,...r.behind,...r.tips].map(x=>x.text).concat(r.note).filter(Boolean).join('\n')})].filter(Boolean));
   box.append(res);
  }
  const cr=canReview(d,Date.now());
  box.append(cr.ok?h('button',{type:'button',class:'knop vol',disabled:m.busy?'':null,on:{click:()=>run(async()=>{const r=await c.req('fotocheck_review',{lang:['nl','en','de'][l]});
    if(!r?.ok&&r?.code!=='too_soon')throw Error();})}},m.busy?t('comparing'):t('compare'))
   :h('p','label',cr.why==='wait'?T.nextAt[l].replace('{d}',new Date(cr.at).toLocaleDateString(['nl-NL','en-GB','de-DE'][l],{day:'numeric',month:'long'})):t('needSet')));
  // new set
  m.picked=m.picked||{};
  const slots=POSES.map(p=>{const got=m.picked[p];
   return h('label',{class:'fc-vak'+(got?' gekozen':'')},// Youri 2026-12-28: an example picture by Youri AI instead of a written pose; the words stay as its alt text.
    got?h('img',{src:got.url,alt:''}):h('span','fc-voorbeeld',h('img',{src:'/member_v1/img/houding-'+p+'.webp',alt:t('example')+': '+t('tip_'+p),width:'360',height:'480'}),h('i',null,t('example'))),h('b',null,t('pose_'+p)),
    h('span','pil',got?t('change'):t('pick')),
    h('input',{type:'file',accept:'image/jpeg,image/png,image/webp',class:'sr','aria-label':t('pick')+': '+t('pose_'+p),on:{change:async ev=>{
     const f=ev.target.files?.[0];if(!f)return;try{const s=await shrink(c.h('div').ownerDocument,f);if(!s)return c.toast(t('tooBig'),true);m.picked[p]=s;c.rerender();}catch{c.toast(t('failed'),true);}}}}));});
  const all=POSES.every(p=>m.picked[p]);
  box.append(h('h3',{class:'fc-kop'},t('newSet')),h('p','label',t('guide')),h('div','fc-vakken',...slots),
   h('button',{type:'button',class:'knop vol',disabled:!all||m.busy?'':null,on:{click:()=>run(async()=>{
    const r=await c.req('fotocheck_put',{photos:POSES.map(p=>({pose:p,mime:m.picked[p].mime,data:m.picked[p].data}))});if(!r?.ok)throw Error();
    for(const p of POSES)URL.revokeObjectURL(m.picked[p].url);m.picked={};c.toast(t('saved'));})}},m.busy?t('saving'):t('saveSet')));
  box.append(remove());
  return box;
 }
 return Object.freeze({T,POSES,state,canReview,card,shrink}); // shrink: also for the photo of a plate (member_v1/maaltijd.js)
});
