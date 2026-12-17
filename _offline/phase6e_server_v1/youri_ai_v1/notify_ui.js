'use strict';
// Youri AI notifications in the browser (display/controller only).
// - place 'today':   at most ONE Youri card: an unread message, else one help offer
//                    ("Laat zien" / "Niet nu"), else (no AI access) the free tip.
// - place 'account': settings (categories off by default, push opt-in), daily cap,
//                    quiet hours, time zone (the existing reminder preference),
//                    today's plan, the "Youri AI berichten" list and push device setup.
// The server decides access, time, texts and limits. All server calls go through
// the injected request(); this file has no network code of its own.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZYouriNotify=api;})(globalThis,()=>{
 const W={
  title:['Youri AI berichten','Youri AI messages','Youri AI Nachrichten'],
  intro:['Korte, persoonlijke berichten van Youri AI in de app en, als je dat wilt, als pushmelding op je telefoon. Alles staat uit tot jij het aanzet. Geen e-mail.','Short, personal messages from Youri AI in the app and, if you want, as a push notification on your phone. Everything is off until you turn it on. No e-mail.','Kurze, persönliche Nachrichten von Youri AI in der App und, wenn du willst, als Push-Mitteilung auf dem Handy. Alles ist aus, bis du es einschaltest. Keine E-Mail.'],
  cat:{training:['Training-herinnering','Workout reminder','Trainingserinnerung'],checkin:['Check-in','Check-in','Check-in'],mijlpaal:['Mijlpalen','Milestones','Meilensteine'],motivatie:['Motivatie','Motivation','Motivation']},
  catHelp:{training:['Op dagen met een training, een uur van tevoren (of om 17:00 als er geen tijd bekend is).','On workout days, one hour before (or at 17:00 when no time is known).','An Trainingstagen eine Stunde vorher (oder um 17:00, wenn keine Uhrzeit bekannt ist).'],
   checkin:['Om 20:00, alleen als je check-in van vandaag nog niet gedaan is.','At 20:00, only if today\'s check-in is not done yet.','Um 20:00, nur wenn dein Check-in von heute noch fehlt.'],
   mijlpaal:['Als je vandaag een nieuwe mijlpaal haalt.','When you reach a new milestone today.','Wenn du heute einen neuen Meilenstein erreichst.'],
   motivatie:['Eén korte boodschap om 08:30.','One short message at 08:30.','Eine kurze Nachricht um 08:30.']},
  push:['Ook als pushmelding op mijn aangemelde apparaat','Also as a push notification on my registered device','Auch als Push-Mitteilung auf meinem angemeldeten Gerät'],
  save:['Keuzes opslaan','Save choices','Auswahl speichern'],saved:['Opgeslagen.','Saved.','Gespeichert.'],
  limits:['Maximaal {cap} berichten per dag van Youri AI, samen over alle soorten. Stille uren {start}–{end} (jouw tijd): dan komt er niets binnen. Een gemist moment wordt niet ingehaald.','At most {cap} Youri AI messages per day, across all kinds. Quiet hours {start}–{end} (your time): nothing arrives then. A missed moment is not caught up.','Höchstens {cap} Youri-AI-Nachrichten pro Tag, über alle Arten zusammen. Ruhezeit {start}–{end} (deine Zeit): dann kommt nichts. Ein verpasster Moment wird nicht nachgeholt.'],
  zone:['Tijdzone','Time zone','Zeitzone'],zoneNone:['Niet gekozen. Zonder tijdzone plant Youri AI niets in.','Not selected. Without a time zone Youri AI schedules nothing.','Nicht gewählt. Ohne Zeitzone plant Youri AI nichts ein.'],
  zoneHelp:['Dit is dezelfde tijdzone als bij je herinneringen. Je apparaat kiest hem niet voor je.','This is the same time zone as for your reminders. Your device does not choose it for you.','Das ist dieselbe Zeitzone wie bei deinen Erinnerungen. Dein Gerät wählt sie nicht für dich.'],
  zoneSave:['Tijdzone kiezen (controleren bij Herinneringen)','Choose time zone (review under Reminders)','Zeitzone wählen (bei Erinnerungen prüfen)'],zoneUnset:['— geen —','— none —','— keine —'],
  todayPlan:['Vandaag','Today','Heute'],noPlan:['Vandaag staat er niets gepland.','Nothing is planned for today.','Für heute ist nichts geplant.'],
  list:['Berichten (laatste 7 dagen)','Messages (last 7 days)','Nachrichten (letzte 7 Tage)'],noMessages:['Nog geen berichten.','No messages yet.','Noch keine Nachrichten.'],
  seen:['Gelezen','Mark as read','Gelesen'],unread:['Nieuw','New','Neu'],
  status:{planned:['gepland','planned','geplant'],delivered:['bezorgd in de app','delivered in the app','in der App zugestellt'],seen:['gelezen','read','gelesen'],cancelled:['geannuleerd','cancelled','abgesagt'],missed:['niet verstuurd (moment voorbij)','not sent (moment passed)','nicht gesendet (Moment vorbei)'],skipped:['overgeslagen','skipped','übersprungen']},
  reason:{quiet_hours:['valt in de stille uren','falls in quiet hours','fällt in die Ruhezeit'],daily_cap:['daglimiet bereikt','daily limit reached','Tageslimit erreicht'],time_passed:['tijdstip was al voorbij','time had already passed','Zeitpunkt war schon vorbei'],
   dst_nonexistent_local_time:['tijdstip bestaat niet door de klokwissel; niet verschoven','time does not exist due to the clock change; not shifted','Uhrzeit existiert wegen der Zeitumstellung nicht; nicht verschoben'],
   dst_ambiguous_local_time:['tijdstip komt twee keer voor door de klokwissel; niet gekozen','time occurs twice due to the clock change; not chosen','Uhrzeit kommt wegen der Zeitumstellung zweimal vor; nicht gewählt'],
   category_disabled:['soort staat uit','kind is off','Art ist aus'],already_done:['al gedaan','already done','schon erledigt'],zone_changed:['tijdzone gewijzigd','time zone changed','Zeitzone geändert'],in_app_and_push_queued:['ook push klaargezet','push queued too','Push ebenfalls vorbereitet']},
  device:['Pushmeldingen op dit apparaat','Push notifications on this device','Push-Mitteilungen auf diesem Gerät'],
  deviceNote:['Lokale simulatie: er wordt niets naar een pushdienst verstuurd. Voor echte meldingen op een iPhone moet de app eerst op het beginscherm staan (iOS 16.4+).','Local simulation: nothing is sent to a push service. For real notifications on an iPhone the app must first be added to the home screen (iOS 16.4+).','Lokale Simulation: Es wird nichts an einen Push-Dienst gesendet. Für echte Mitteilungen auf dem iPhone muss die App zuerst auf dem Home-Bildschirm sein (iOS 16.4+).'],
  permission:['Toestemming van deze browser','Permission in this browser','Erlaubnis in diesem Browser'],
  perm:{granted:['toegestaan','allowed','erlaubt'],denied:['geweigerd (wijzig dit in de browserinstellingen)','denied (change this in the browser settings)','verweigert (in den Browsereinstellungen ändern)'],default:['nog niet gevraagd','not asked yet','noch nicht gefragt'],unsupported:['niet ondersteund in deze browser','not supported in this browser','in diesem Browser nicht unterstützt']},
  register:['Dit apparaat aanmelden','Register this device','Dieses Gerät anmelden'],registered:['Aangemeld','Registered','Angemeldet'],
  kind:{local_simulated:['lokaal gesimuleerd apparaat','locally simulated device','lokal simuliertes Gerät'],web_push:['web push (test)','web push (test)','Web Push (Test)']},
  remove:['Afmelden','Unregister','Abmelden'],
  test:['Lokale testmelding tonen','Show local test notification','Lokale Testmitteilung anzeigen'],
  shown:[['{n} melding lokaal aan de service worker gegeven; niets extern verstuurd.','{n} meldingen lokaal aan de service worker gegeven; niets extern verstuurd.'],
   ['{n} notification handed to the local service worker; nothing sent externally.','{n} notifications handed to the local service worker; nothing sent externally.'],
   ['{n} Mitteilung lokal an den Service Worker übergeben; nichts extern gesendet.','{n} Mitteilungen lokal an den Service Worker übergeben; nichts extern gesendet.']],
  noShow:['Deze browser toont geen meldingen (geen toestemming). Gesimuleerde inhoud:','This browser shows no notifications (no permission). Simulated content:','Dieser Browser zeigt keine Mitteilungen (keine Erlaubnis). Simulierter Inhalt:'],
  show:['Laat zien','Show me','Zeig mal'],notNow:['Niet nu','Not now','Nicht jetzt'],
  messageTitle:['Bericht van Youri AI','Message from Youri AI','Nachricht von Youri AI'],
  dismiss:['Wegklikken','Dismiss','Ausblenden'],
  trial:['Probeer 30 dagen gratis','Try 30 days free','30 Tage kostenlos testen'],trialTag:['voorbeeld · nog niet actief','example · not active yet','Beispiel · noch nicht aktiv'],
  trialNote:['Dit is een voorbeeld van de knop. De proefperiode is nog niet gekoppeld: er wordt niets gestart, niets betaald en je krijgt geen extra toegang.','This is an example of the button. The trial is not connected yet: nothing is started, nothing is paid and you get no extra access.','Dies ist ein Beispiel für die Schaltfläche. Die Testphase ist noch nicht angebunden: Es wird nichts gestartet, nichts bezahlt und du erhältst keinen zusätzlichen Zugang.'],
  tipNote:['Algemene tip, niet gebaseerd op jouw gegevens.','General tip, not based on your data.','Allgemeiner Tipp, nicht auf deinen Daten basierend.'],
  locked:['Persoonlijke berichten van Youri AI horen bij AI Coach, de proefperiode of begeleiding door een trainer. Je toegang is niet bevestigd, dus ze staan uit.','Personal Youri AI messages are part of AI Coach, the trial or personal coaching. Your access is not confirmed, so they are off.','Persönliche Youri-AI-Nachrichten gehören zu AI Coach, der Testphase oder Personal Coaching. Dein Zugang ist nicht bestätigt, daher sind sie aus.'],
  blocked:{consent:['Je hebt verwerking uitgezet. Youri AI stuurt dan geen berichten.','You turned processing off. Youri AI then sends no messages.','Du hast die Verarbeitung ausgeschaltet. Youri AI sendet dann keine Nachrichten.'],
   safety:['Je hebt een gezondheidsklacht gemeld. Youri AI stuurt dan geen motivatie- of trainingsberichten. Zoek hulp bij ernstige klachten; bel 112 bij nood.','You reported a health complaint. Youri AI then sends no motivation or training messages. Seek help for serious complaints; call 112 in an emergency.','Du hast eine Beschwerde gemeldet. Youri AI sendet dann keine Motivations- oder Trainingsnachrichten. Hol dir bei ernsthaften Beschwerden Hilfe; im Notfall 112.']},
  failed:['Dat lukte niet. Er is niets gewijzigd.','That did not work. Nothing was changed.','Das hat nicht geklappt. Es wurde nichts geändert.'],
  loading:['Youri AI laden…','Loading Youri AI…','Youri AI wird geladen…']
 };
 const ZONES=['Europe/Amsterdam','Europe/Brussels','Europe/Berlin','Europe/Vienna','Europe/Zurich','Europe/London','Europe/Paris','Europe/Madrid','America/New_York','UTC'];
 const SW_URL='/youri-push/sw.js',SW_SCOPE='/youri-push/';
 const L=x=>[0,1,2].includes(x)?x:0;
 const fill=(s,v)=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
 const shownText=(n,lang)=>fill(W.shown[L(lang)][n===1?0:1],{n});
 const b64=s=>{const p='='.repeat((4-s.length%4)%4),raw=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(raw,c=>c.charCodeAt(0));};

 function create({document,host,place,language,request,setZone=null,navigate=()=>{},startTrial=null,avatar='/youri-ai-avatar.webp'}){
  let alive=true,busy=false;const lang=L(language()),t=k=>W[k][lang],nav=globalThis.navigator;
  const el=(tag,text,cls,parent)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  const box=el('section',null,'fmz-youri-notify',host);box.dataset.youriNotify=place;
  const status=()=>{let s=box.querySelector('[data-yn-status]');if(!s){s=el('p','','yn-status',box);s.dataset.ynStatus='';s.setAttribute('role','status');s.setAttribute('aria-live','polite');}return s;};
  async function call(op,input,after){
   if(busy||!alive)return null;busy=true;box.querySelectorAll('button').forEach(b=>b.disabled=true);
   try{const data=await request(op,input);if(!alive)return null;paint(data);if(after)after(data);return data;}
   catch{if(alive){box.querySelectorAll('button').forEach(b=>{if(b.dataset.ynRegistered===undefined)b.disabled=false;});status().textContent=t('failed');}return null;}
   finally{busy=false;}
  }
  function head(parent,title){const h=el('div',null,'yn-head',parent);const img=el('img',null,'yn-avatar',h);img.alt='';img.width=40;img.height=40;img.src=avatar;el('h2',title,null,h);return h;}

  function paintToday(d){
   box.replaceChildren();
   if(d.gate.status==='available'){
    const unread=d.messages.find(m=>m.status==='delivered');
    if(unread){
     const c=el('div',null,'yn-card',box);c.dataset.ynMessage=unread.key;head(c,t('messageTitle'));el('p',unread.body,'yn-body',c);
     const row=el('div',null,'yn-actions',c),b=el('button',t('seen'),'yn-primary',row);b.type='button';b.onclick=()=>call('youri_notify_seen',{key:unread.key});return;
    }
    const o=d.offer;
    if(o){
     const c=el('div',null,'yn-card',box);c.dataset.ynOffer=o.id;head(c,'Youri AI');el('p',o.message.body,'yn-body',c);
     const row=el('div',null,'yn-actions',c),show=el('button',t('show'),'yn-primary',row),later=el('button',t('notNow'),null,row);
     show.type=later.type='button';show.dataset.ynShow=o.action;
     show.onclick=()=>navigate(o.action);later.onclick=()=>call('youri_offer_dismiss',{id:o.id});
    }
    return;
   }
   const tip=d.tip;
   if(tip?.visible){
    const c=el('div',null,'yn-card yn-tip',box);c.dataset.ynTip=tip.id;head(c,tip.tip.title);el('p',tip.tip.body,'yn-body',c);el('p',t('tipNote'),'yn-note',c);
    const row=el('div',null,'yn-actions',c),trial=el('button',t('trial'),'yn-trial',row),close=el('button',t('dismiss'),null,row);
    trial.type=close.type='button';
    const note=el('p','', 'yn-note',c);note.dataset.ynTrialNote='';note.setAttribute('role','status');
    if(startTrial){
     // billing_v1 (durable local app): the server starts the real 30-day trial.
     trial.dataset.ynTrial='start';
     trial.onclick=async()=>{if(busy)return;busy=true;trial.disabled=true;
      try{const r=await startTrial();note.textContent=r.text;if(!r.ok)trial.disabled=false;}catch{note.textContent=t('failed');trial.disabled=false;}finally{busy=false;}};
    }else{
     trial.dataset.ynTrial='placeholder';trial.setAttribute('aria-describedby','yn-trial-tag');
     const tag=el('span',t('trialTag'),'yn-tag',row);tag.id='yn-trial-tag';
     // Placeholder only: no request, no entitlement, no billing (OB-4 / Phase 7).
     trial.onclick=()=>{note.textContent=t('trialNote');};
    }
    close.onclick=()=>call('youri_tip_dismiss',{id:tip.id});
   }
  }

  function permission(){return typeof globalThis.Notification==='function'&&nav?.serviceWorker?globalThis.Notification.permission:'unsupported';}
  async function registration(){if(!nav?.serviceWorker)return null;return await nav.serviceWorker.getRegistration(SW_SCOPE)||await nav.serviceWorker.register(SW_URL,{scope:SW_SCOPE,updateViaCache:'none'});}
  async function registerDevice(d){
   let reg=null;
   try{if(permission()==='default')await globalThis.Notification.requestPermission();reg=await registration();}catch{reg=null;}
   if(d.push.vapid_public_key&&reg?.pushManager&&permission()==='granted'){
    // Only with a locally generated TEST key (FMZ_YOURI_TEST_VAPID=1); nothing sends to it.
    const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(d.push.vapid_public_key)});
    const j=sub.toJSON();return call('youri_push_subscribe',{kind:'web_push',subscription:{endpoint:j.endpoint,keys:{p256dh:j.keys.p256dh,auth:j.keys.auth}}});
   }
   return call('youri_push_subscribe',{kind:'local_simulated',subscription:null});
  }
  async function showLocal(payloads,out){
   let reg=null;try{reg=permission()==='granted'?await registration():null;}catch{reg=null;}
   if(reg){const worker=reg.active||reg.waiting||reg.installing;
    for(const p of payloads){if(worker)worker.postMessage({type:'fmz_youri_local_push',payload:p});else await reg.showNotification(p.title,{body:p.body,tag:p.tag});}
    out.textContent=shownText(payloads.length,lang);return;}
   // "Simulated content:" heading with the simulated messages directly below it.
   out.textContent=t('noShow');out.parentNode.querySelectorAll('[data-yn-simulated]').forEach(x=>x.remove());
   const ul=el('ul',null,'yn-list');ul.dataset.ynSimulated='';out.after(ul);
   for(const p of payloads)el('li',p.title+': '+p.body,null,ul);
  }

  function paintAccount(d){
   box.replaceChildren();head(box,t('title'));
   if(d.gate.status!=='available'){const p=el('p',d.gate.status==='blocked'&&W.blocked[d.gate.reason]?W.blocked[d.gate.reason][lang]:t('locked'),'yn-locked',box);p.dataset.ynGate=d.gate.reason;return;}
   el('p',t('intro'),'yn-intro',box);
   el('p',fill(t('limits'),{cap:d.cap,start:d.quiet.start,end:d.quiet.end}),'yn-note',box).dataset.ynLimits='';
   // Time zone: the existing reminder preference (single source).
   const z=el('div',null,'yn-zone',box);el('h3',t('zone'),null,z);
   el('p',d.zone||t('zoneNone'),d.zone?'yn-zone-value':'yn-warn',z).dataset.ynZone=d.zone||'';
   el('p',t('zoneHelp'),'yn-note',z);
   if(setZone){
    const zf=el('form',null,'yn-zone-form',z),sel=el('select',null,null,zf);sel.name='youri_zone';sel.setAttribute('aria-label',t('zone'));
    const opt=(v,label)=>{const o=el('option',label,null,sel);o.value=v;return o;};opt('',t('zoneUnset'));
    for(const x of new Set([...(d.zone?[d.zone]:[]),...ZONES]))opt(x,x);
    sel.value=d.zone||'';for(const o of sel.options)o.defaultSelected=o.selected;
    const b=el('button',t('zoneSave'),null,zf);b.type='submit';
    zf.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;b.disabled=true;
     const value=sel.value===''?null:sel.value;for(const o of sel.options)o.defaultSelected=o.value===(d.zone||'');sel.value=d.zone||'';try{await setZone(value);}catch{if(alive){status().textContent=t('failed');b.disabled=false;}}finally{busy=false;}};
   }
   const f=el('form',null,'yn-settings',box);f.dataset.ynSettings=String(d.settings.version);
   for(const k of d.categories){
    const lab=el('label',null,'yn-check',f),c=el('input',null,null,lab);c.type='checkbox';c.name='yn_'+k;c.dataset.ynCategory=k;c.checked=d.settings.enabled[k];c.defaultChecked=c.checked;
    const s=el('span',null,null,lab);el('strong',W.cat[k][lang],null,s);el('small',' — '+W.catHelp[k][lang],null,s);
   }
   const pl=el('label',null,'yn-check',f),pc=el('input',null,null,pl);pc.type='checkbox';pc.name='yn_push';pc.dataset.ynPush='';pc.checked=d.settings.push;pc.defaultChecked=pc.checked;el('span',t('push'),null,pl);
   const save=el('button',t('save'),'yn-primary',f);save.type='submit';
   f.onsubmit=e=>{e.preventDefault();const enabled=Object.fromEntries(d.categories.map(k=>[k,f.querySelector('[data-yn-category="'+k+'"]').checked]));
    call('youri_notify_settings',{enabled,push:pc.checked,expectedVersion:d.settings.version},()=>{status().textContent=t('saved');});};
   const tp=el('div',null,'yn-today',box);el('h3',t('todayPlan')+(d.today.date?' · '+d.today.date:''),null,tp);
   if(!d.today.items.length)el('p',t('noPlan'),'yn-note',tp);
   else{const ul=el('ul',null,'yn-list',tp);for(const i of d.today.items){const li=el('li',null,null,ul);li.dataset.ynPlanned=i.category;li.dataset.ynState=i.status;
    el('strong',i.time+' · '+W.cat[i.category][lang],null,li);el('span',' — '+W.status[i.status][lang]+(W.reason[i.reason]?' ('+W.reason[i.reason][lang]+')':''),null,li);}}
   const ml=el('div',null,'yn-messages',box);el('h3',t('list'),null,ml);
   if(!d.messages.length)el('p',t('noMessages'),'yn-note',ml);
   else{const ul=el('ul',null,'yn-list',ml);for(const m of d.messages){const li=el('li',null,null,ul);li.dataset.ynMessage=m.key;
    el('small',m.date+' '+m.time+' · '+W.cat[m.category][lang]+(m.status==='delivered'?' · '+t('unread'):''),null,li);el('p',m.body,'yn-body',li);
    if(m.status==='delivered'){const b=el('button',t('seen'),null,li);b.type='button';b.onclick=()=>call('youri_notify_seen',{key:m.key});}}}
   const dv=el('div',null,'yn-device',box);el('h3',t('device'),null,dv);
   el('p',t('permission')+': '+(W.perm[permission()]||W.perm.unsupported)[lang],'yn-note',dv).dataset.ynPermission=permission();
   if(d.push.subscriptions.length){const ul=el('ul',null,'yn-list',dv);for(const s of d.push.subscriptions){const li=el('li',t('registered')+': '+W.kind[s.kind][lang]+' ',null,ul);li.dataset.ynSubscription=s.kind;
    const b=el('button',t('remove'),null,li);b.type='button';b.onclick=()=>call('youri_push_unsubscribe',{id:s.id});}}
   // Explain the local simulation first; the test output follows the buttons.
   el('p',t('deviceNote'),'yn-note',dv);
   const row=el('div',null,'yn-actions',dv);
   // Already registered: show the state instead of a button that would do it again.
   const registered=d.push.subscriptions.length>0;
   const reg=el('button',registered?t('registered'):t('register'),null,row);reg.type='button';reg.dataset.ynRegister='';
   if(registered){reg.disabled=true;reg.dataset.ynRegistered='';}
   else reg.onclick=async()=>{if(busy)return;try{await registerDevice(d);}catch{if(alive)status().textContent=t('failed');}};
   const test=el('button',t('test'),null,row);test.type='button';test.dataset.ynTest='';
   const out=el('p','', 'yn-note',dv);out.dataset.ynSimulation='';out.setAttribute('role','status');
   test.onclick=()=>call('youri_push_simulate',{test:true},async data=>{const o=box.querySelector('[data-yn-simulation]');if(o)await showLocal(data.simulation.payloads,o);});
  }
  function paint(d){box.dataset.ynGate=d.gate.status;if(place==='today')paintToday(d);else paintAccount(d);}
  box.textContent=place==='account'?t('loading'):'';
  request('youri_notify_read',{}).then(d=>{if(alive)paint(d);}).catch(()=>{if(alive){box.textContent=place==='account'?t('failed'):'';}});
  return {destroy(){alive=false;host.replaceChildren();}};
 }
 return {create,words:W,ZONES,SW_URL,SW_SCOPE,shownText};
});
