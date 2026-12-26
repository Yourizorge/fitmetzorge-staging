'use strict';
// Opt-in composition for the existing loopback candidate only. No global app
// publication, provider, entitlement or authoritative browser role. Reward state
// is held only by the optional process-memory fixture, never by browser claims.
(()=>{
 const controllers=[],opened=new Map();let generation=0;
 // owner_v1: one Eigenaar-menu per signed-in owner session; survives re-renders, gone on logout.
 let ownerConsole=null,ownerProbe=null;
 // member_v1: the new member app; one per signed-in member session, gone on logout.
 let memberApp=null;
 function dropMember(){if(memberApp){memberApp.destroy();memberApp=null;}}
 function dropOwner(){ownerProbe=null;if(ownerConsole){ownerConsole.destroy();ownerConsole=null;}}
 const rewards=FMZRewardFeedback.create({document});
 const languageCode=()=>['nl','en','de'][language]||'nl';
 const context=()=>current?{actor:current.actor,workspace:current.workspace,session:'ui-'+uiSessionEpoch(),version:current.version}:null;
 const same=(view,epoch)=>current===view&&views.includes(view)&&epoch===uiSessionEpoch()&&!$('#app').hidden;
 function clear(){try{globalThis.FMZSkin?.app?.view(null);}catch{}batcher?.reset();dropOwner();dropMember();generation++;controllers.splice(0).forEach(c=>c.destroy());opened.clear();rewards.clear();}
 // speed_v1: reads asked together travel as one request; writes go alone (speed_v1/batch_client.js).
 // Every call goes through post(): after "app away and back" a dead connection is retried once and an old csrf is
 // renewed once (speed_v1/batch_client.js FMZBatch.post); a login that is really gone opens the login screen.
 const post=body=>typeof FMZBatch==='object'&&FMZBatch.post?FMZBatch.post({fetch:(u,o)=>fetch(u,o),body,getCsrf:()=>csrf,setCsrf:v=>{csrf=v;},getActor:()=>current?.actor,
   onSignedOut:()=>{try{lockQueueSession();}catch{}}})
  :fetch('/api/extensions',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF':csrf},body:JSON.stringify(body)});
 const batcher=typeof FMZBatch==='object'?FMZBatch.create({send:async body=>{
  const response=await post(body);
  return response.ok?{status:200,json:await response.json()}:{status:response.status,json:null};}}):null;
 async function request(view,epoch,operation,input={}){
  if(!same(view,epoch))throw Error('changed');
  if(batcher){const data=await batcher.ask({workspace:view.workspace,version:view.version,operation,input});if(!same(view,epoch))throw Error('changed');return data;}
  const response=await post({workspace:view.workspace,version:view.version,operation,input});
  if(!same(view,epoch))throw Error('changed');
  if(!response.ok)throw Error('unavailable');
  const data=await response.json();if(!same(view,epoch))throw Error('changed');return data;
 }
 function mountHost(id){const host=document.createElement('section');host.id=id;
  // Component controls never fall through to the legacy data-action dispatcher.
  host.addEventListener('click',e=>e.stopPropagation());host.addEventListener('submit',e=>e.stopPropagation());
  $('#content').append(host);return host;}
 async function rewardContext(view,epoch){
  if(!same(view,epoch)||view.role!=='member'||view.state?.consent!==true)return null;
  const source=await FMZDraftQueue.fingerprint(JSON.parse(JSON.stringify(view.state)));
  if(!same(view,epoch))return null;
  return {...context(),epoch,source,language:languageCode()};
 }
 function mount(){
  const id=++generation;controllers.splice(0).forEach(c=>c.destroy());
  // Hide old-context text synchronously, before any asynchronous fingerprint.
  // Keep the dedupe/quiet state; setContext later decides the new identity.
  rewards.dismiss();
  const view=current,epoch=uiSessionEpoch();
  // skin_v1: the classic screens in the app style; members see no technical lines.
  try{globalThis.FMZSkin?.app?.view(view&&!$('#app').hidden?view.role:null);}catch{}
  let dayCoach=null; // Youri AI day card of this mount (for the Vandaag "Laat zien" offer)
  if(!view||$('#app').hidden){rewards.clear();return;}
  if(typeof FMZMember==='object'){
   if(!memberApp&&FMZMember.eligible(view))memberApp=FMZMember.create({document,
    request:(operation,input)=>request(current,uiSessionEpoch(),operation,input),act:(action,data)=>act(action,data),getView:()=>current,getLanguage:()=>language,
    applyPrefs:p=>{language=['nl','en','de'].indexOf(p.language);$('#lang').value=String(language);document.documentElement.lang=p.language;document.body.dataset.theme=p.theme;$('#theme').value=p.theme;render();},
    openClassic:t=>{tab=t;render();},logout:()=>$('#logout').click()});
   if(memberApp)memberApp.update();
  }
  if(view.role==='member'&&tab==='recovery'&&!view.capabilities.registration12){
   const host=mountHost('recovery-history-host');$('#content').prepend(host);
   controllers.push(FMZRecoveryHistory.create({document,host,getView:()=>current,isCurrent:v=>same(v,epoch),epoch:uiSessionEpoch,language:()=>language,isBusy:()=>busy||authInFlight}));
  }
  // coach_v1 (fase 9B): "Van je coach" — Youri's schema + progress photos, top of Training (server decides who sees it).
  // coach_v1 9C: the member's appointments with Youri, on Vandaag.
  if(view.role==='member'&&tab==='today'&&typeof FMZCoach==='object'&&FMZCoach.agenda){const host=mountHost('coach-agenda-host');$('#content').prepend(host);
   controllers.push(FMZCoach.agenda({document,host,request:(operation,input)=>request(view,epoch,operation,input)}));}
  if(view.role==='member'&&tab==='training'&&typeof FMZCoach==='object'&&FMZCoach.member){const host=mountHost('coach-member-host');$('#content').prepend(host);
   controllers.push(FMZCoach.member({document,host,request:(operation,input)=>request(view,epoch,operation,input)}));}
  if(view.role==='member'&&(tab==='today'||(tab==='training'&&view.capabilities?.journey12))){
   const host=mountHost('workout-handoff-host');$('#content').prepend(host);
   controllers.push(FMZWorkoutHandoff.create({document,host,getView:()=>current,getViews:()=>views,epoch:uiSessionEpoch,language:()=>language,
    isBusy:()=>busy||authInFlight,
    navigate:(target,destination,trigger,valid)=>requestNavigation(()=>{
     if(!valid()||!FMZAccountCenter.tabs(target).includes(destination))return;
     current=target;tab=destination;render();$('#tab-'+tab)?.focus();
    },trigger)}));
  }
  // Youri AI day coaching (youri_ai_v1: little time, low recovery, other
  // equipment, missed session, registration). The server decides access; a
  // locked/unknown entitlement renders only the locked explanation.
  if(view.role==='member'&&['today','training'].includes(tab)&&view.capabilities?.registration12!==true&&typeof FMZYouriAI==='object'){
   const host=mountHost('youri-ai-host'),summary=tab==='today'?$('#content .summary'):null;
   if(summary)summary.after(host);
   const youri=async(operation,input)=>{
    const response=await fetch('/api/extensions',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF':csrf},body:JSON.stringify({workspace:view.workspace,version:view.version,operation,input})});
    if(response.status===409&&(await response.clone().json().catch(()=>({}))).code==='version_conflict')throw Error('version_conflict');
    if(!response.ok||!same(view,epoch))throw Error('unavailable');return response.json();
   };
   controllers.push(dayCoach=FMZYouriAI.create({document,host,language:()=>language,
    read:()=>request(view,epoch,'youri_day_read'),
    propose:input=>request(view,epoch,'youri_day_propose',input),
    decide:input=>youri('youri_day_decide',input),
    register:input=>youri('youri_day_register',input),
    // The registration wrote the workout workspace: re-read so its panel is current.
    onRegistered:()=>{if(same(view,epoch)&&!busy&&!pendingRequest)void refresh().catch(()=>{});}}));
  }
  // Youri AI (OB-9): trainer sees short notes about one-day changes of PT clients.
  if(view.role==='trainer'&&tab==='clients'&&typeof FMZYouriAI==='object'&&FMZYouriAI.createTrainerNotes){
   controllers.push(FMZYouriAI.createTrainerNotes({document,host:mountHost('youri-trainer-host'),language:()=>language,
    read:()=>request(view,epoch,'youri_trainer_notes'),seen:id=>request(view,epoch,'youri_trainer_note_seen',{id})}));
  }
  // Youri AI notifications (youri_ai_v1/notify_ui.js): one Youri card on Vandaag
  // (message, help offer or free tip) and the "Youri AI berichten" settings/list
  // on Account. The time zone stays the existing reminder preference.
  if(view.role==='member'&&['today','account'].includes(tab)&&view.capabilities?.registration12!==true&&typeof FMZYouriNotify==='object'){
   const host=mountHost('youri-notify-host');if(tab==='today')$('#content').prepend(host);
   controllers.push(FMZYouriNotify.create({document,host,place:tab,language:()=>language,
    request:(operation,input)=>request(view,epoch,operation,input),
    // billing_v1: the tip's trial button starts the real trial (durable app only).
    startTrial:typeof FMZBilling==='object'?async()=>{
     const r=await FMZBilling.startTrial((operation,input)=>request(view,epoch,operation,input),language);
     if(r.ok&&typeof FMZInstall==='object')FMZInstall.offer({document,language:()=>language,reason:'trial'});
     if(r.ok)setTimeout(()=>{if(same(view,epoch)&&!busy&&!pendingRequest)void refresh().catch(()=>{});},2500);
     return r;}:null,
    // Reuses the existing reviewed reminder form (Herstel): prefill the zone and
    // open its own review dialog; the member confirms there. No second zone source.
    setZone:tab==='account'?async zone=>{
     if(!same(view,epoch)||busy||authInFlight||pendingRequest||!view.reminders?.preferences||!FMZAccountCenter.tabs(current).includes('recovery'))throw Error('changed');
     openTab('recovery');
     const form=$('[data-reminder-form]'),input=form?.querySelector('[data-reminder-zone]');
     if(tab!=='recovery'||!input)throw Error('changed');
     input.value=zone||'';form.querySelector('[data-reminder-review]').click();
    }:null,
    navigate:target=>{
     // Switch the day card to "Weinig tijd" (also when another mode was open), then show it.
     if(target==='little_time'){dayCoach?.showMode?.('short');$('#youri-ai-host')?.scrollIntoView({block:'start'});$('#youri-ai-host form[data-mode=short] select')?.focus();return;}
     const destination=target==='recovery'?'recovery':'training';if(FMZAccountCenter.tabs(current).includes(destination))openTab(destination);
    }}));
  }
  // Abonnement (billing_v1, durable local app only): member panel on Instellingen,
  // owner Beheer below it for Youri. A return from the payment page is shown on
  // whatever tab opens first. Absent outside the durable app (no FMZBilling).
  if(view.role==='member'&&typeof FMZBilling==='object'){
   // The new member app shows the return on its own Abonnement screen (member_v1).
   const onMemberAbo=typeof FMZMember==='object'&&FMZMember.eligible(view)&&/^#lid\/abonnement/.test(location.hash);
   const returned=onMemberAbo?null:FMZBilling.takeReturn();
   if(tab==='settings'||returned){
    const host=mountHost('billing-host');if(tab!=='settings')$('#content').prepend(host);
    let ownerMounted=false;
    controllers.push(FMZBilling.create({document,host,language:()=>language,returned,
     request:(operation,input)=>request(view,epoch,operation,input),
     onPaid:()=>{if(typeof FMZInstall==='object')FMZInstall.offer({document,language:()=>language,reason:'paid'});},
     onChanged:d=>{if(same(view,epoch)&&!busy&&!pendingRequest)void refresh().catch(()=>{});}}));
    // growth_v1: Loyaliteitskorting + Nodig een vriend uit, under Abonnement.
    if(tab==='settings'&&typeof FMZGrowth==='object')controllers.push(FMZGrowth.member({document,host:mountHost('growth-host'),request:(operation,input)=>request(view,epoch,operation,input)}));
    // achieve_v1: Mijn prestaties, Pauze, Meldingen (members only; the server refuses others).
    if(tab==='settings'&&typeof FMZAchieve==='object')controllers.push(FMZAchieve.settings({document,host:mountHost('achieve-host'),request:(operation,input)=>request(view,epoch,operation,input)}));
    // coach_v1: "Gegevens delen met je trainer" for members with Personal Coaching (server decides).
    if(tab==='settings'&&typeof FMZCoach==='object')controllers.push(FMZCoach.consent({document,host:mountHost('coach-consent-host'),request:(operation,input)=>request(view,epoch,operation,input)}));
    if(tab==='settings'&&typeof FMZBillingOwner==='object')request(view,epoch,'billing_read',{}).then(d=>{
     if(!d?.isOwner||ownerMounted||!same(view,epoch))return;ownerMounted=true;
     if(typeof FMZOwner==='object'){
      // owner_v1: Beheer, Geld, Groei and the new screens live in the Eigenaar-menu.
      const host=mountHost('owner-entry-host');host.className='owner-entry-card';
      const h=document.createElement('h2');h.textContent='Eigenaar-menu';
      const p=document.createElement('p');p.textContent='Dashboard, PT-klanten, app-leden, geld, abonnementen en groei op één plek.';
      const b=document.createElement('button');b.type='button';b.className='primary';b.textContent='Open het eigenaar-menu';
      b.addEventListener('click',()=>{location.hash='#eigenaar/dashboard';});host.append(h,p,b);
      return;
     }
     controllers.push(FMZBillingOwner.create({document,host:mountHost('billing-owner-host'),request:(operation,input)=>request(view,epoch,operation,input)}));
     // geld_v1: the owner's money screen, right under Beheer (durable app only).
     if(typeof FMZGeld==='object')controllers.push(FMZGeld.create({document,host:mountHost('geld-host'),request:(operation,input)=>request(view,epoch,operation,input)}));
     // growth_v1: Beloningen (loyalty + invite rewards), owner only.
     if(typeof FMZGrowth==='object')controllers.push(FMZGrowth.owner({document,host:mountHost('growth-owner-host'),request:(operation,input)=>request(view,epoch,operation,input)}));
     // achieve_v1: streaks and achievements per member, owner only.
     if(typeof FMZAchieve==='object')controllers.push(FMZAchieve.owner({document,host:mountHost('achieve-owner-host'),request:(operation,input)=>request(view,epoch,operation,input)}));
    }).catch(()=>{});
   }
  }
  if(view.role==='member'&&typeof FMZOwner==='object'&&typeof FMZBilling==='object'&&!ownerProbe){
   const live=(operation,input)=>request(current,uiSessionEpoch(),operation,input);
   ownerProbe=request(view,epoch,'billing_read',{}).then(d=>{
    if(!d?.isOwner||ownerConsole)return;
    if(!same(view,epoch)){ownerProbe=null;return;} // view changed meanwhile: probe again on the next mount
    const R=live,embed=fn=>host=>fn({document,host,request:R});
    ownerConsole=FMZOwner.create({document,request:R,mounts:{
     abonnementen:embed(FMZBillingOwner.create),
     geld:typeof FMZGeld==='object'?embed(FMZGeld.create):[],
     groei:[typeof FMZGrowth==='object'?embed(FMZGrowth.owner):null,typeof FMZAchieve==='object'?embed(FMZAchieve.owner):null].filter(Boolean)}});
   }).catch(()=>{ownerProbe=null;});
  }
  const openKey=view.actor+':'+epoch;
  let opening=opened.get(openKey)||Promise.resolve();
  if(view.role==='member'&&view.state?.consent===true&&!opened.has(openKey)){
   // Explicit synthetic app-open observation. The server clock, not a browser
   // date or fabricated day, decides the calendar day and prevents duplicates.
   opening=request(view,epoch,'rewards_open',{requestId:crypto.randomUUID()}).catch(()=>{});opened.set(openKey,opening);
  }
  void rewardContext(view,epoch).then(c=>{if(id===generation)rewards.setContext(c);}).catch(()=>{if(id===generation)rewards.clear();});
  // achieve_v1: streak line + new notifications at the top of Vandaag (durable app only).
  if(view.role==='member'&&tab==='today'&&typeof FMZAchieve==='object'){
   const host=mountHost('achieve-today-host');$('#content').prepend(host);
   controllers.push(FMZAchieve.today({document,host,request:(operation,input)=>request(view,epoch,operation,input)}));
  }
  // The old process-memory trophy cabinet stays in the old preview only; the durable app shows achieve_v1.
  if(view.role==='member'&&['today','account'].includes(tab)&&typeof FMZAchieve!=='object'){
   const host=mountHost('reward-cabinet-host');if(tab==='today')$('#content').prepend(host);
   controllers.push(FMZRewardCabinetUI.create({document,host,context,language:()=>language,
    read:async()=>{await opening;return request(view,epoch,'rewards_read');},
    configure:zone=>request(view,epoch,'rewards_zone',{zone,requestId:crypto.randomUUID()})}));
  }
  if(tab==='account'&&view.role==='member'){
   controllers.push(FMZAccountToolsUI.create({document,host:mountHost('account-tools-host'),context,language:()=>language,
    readAccess:()=>request(view,epoch,'access'),previewExport:selection=>request(view,epoch,'export_preview',{selection})}));
  }
  if(tab==='progress'&&view.role==='member'&&!view.capabilities.registration12){
   controllers.push(FMZBodyProgressUI.create({document,host:mountHost('body-progress-host'),context,language:()=>language,
    units:()=>view.state.preferences?.units,
    read:input=>request(view,epoch,'body_progress',input)}));
  }
  if(view.role==='trainer'&&['clients','review'].includes(tab)){
   controllers.push(FMZTrainerDetailUI.create({document,host:mountHost('trainer-detail-host'),context,language:()=>language,read:()=>request(view,epoch,'trainer_detail',{language:languageCode()})}));
  }
  if(tab==='nutrition'&&view.role==='member'&&view.state.route==='B'&&!view.capabilities.registration12){
   const preferenceHost=mountHost('nutrition-preferences-host');
   let preferenceBinding=null;
   controllers.push(FMZNutritionPreferencesUI.create({document,host:preferenceHost,context,language:()=>language,
    read:async()=>{const result=await request(view,epoch,'nutrition_preferences_bind');preferenceBinding=result.ok===true?result.binding:null;return result;},
    prepare:input=>request(view,epoch,'nutrition_preferences_prepare',{...input,binding:preferenceBinding}),
    onPrepared:async prepared=>{
     if(!same(view,epoch)||busy||authInFlight||pendingRequest||!preferenceBinding||prepared?.ok!==true||JSON.stringify(prepared.binding)!==JSON.stringify(preferenceBinding)||prepared.request?.action!=='intake')throw Error('changed');
     const data=prepared.request.data,expected=structuredClone(view.state.pair.nutrition.fixture.intake);
     if(!data||Object.keys(data).sort().join('|')!=='nutrition|training'||!data.nutrition)throw Error('changed');
     expected.favorites=data.nutrition.favorites;expected.excluded=data.nutrition.excluded;
     if(JSON.stringify(data.training)!==JSON.stringify(view.state.pair.training.fixture.intake)||JSON.stringify(data.nutrition)!==JSON.stringify(expected))throw Error('changed');
     // Never discard another form's unsaved values when this save refreshes the view.
     const edits=navigationEdits(),other=edits.fields.find(el=>!preferenceHost.contains(el));
     const discovery=$('#nutrition-discovery-host');
     const discoveryInput=discovery&&[...discovery.querySelectorAll('input,select')].some(el=>!el.disabled&&(el.tagName==='SELECT'?el.value!=='':el.value!==el.defaultValue));
     if(other||edits.meal||discoveryInput)return 'blocked';
     return act('intake',prepared.request.data);
    }}));
   const host=mountHost('nutrition-discovery-host');
   host.textContent=['Voedingsbron laden…','Loading nutrition source…','Ernährungsquelle laden…'][language];
   void request(view,epoch,'nutrition_bind').then(binding=>{
    if(!same(view,epoch)||id!==generation||!host.isConnected)return;
    host.replaceChildren();
    const ctx=()=>({...context(),binding:binding.binding,enabled:binding.ok===true,destinations:binding.destinations||[]});
    const component=FMZNutritionDiscoveryUI.create({document,host,context:ctx,language:()=>language,
     read:input=>request(view,epoch,'nutrition_read',{...input,binding:binding.binding}),
     prepare:input=>request(view,epoch,'nutrition_prepare',{...input,binding:binding.binding}),
     onPrepared:prepared=>{
      if(!same(view,epoch)||busy||authInFlight||pendingRequest||prepared?.action!=='edit'||prepared.data?.domain!=='nutrition_item')throw Error('changed');
      const x=prepared.data.value,form=$(`form[data-portion="${x.meal}:${x.item}"]`);
      if(!form||!Number.isSafeInteger(x.meal)||!Number.isSafeInteger(x.item))throw Error('unavailable');
      const food=form.querySelector('[name=food]'),grams=form.querySelector('[name=grams]');
      if(!food||!grams||![...food.options].some(o=>o.value===x.food))throw Error('unavailable');
      // Do not overwrite an existing unsaved edit in this destination.
      if(navigationEdits().fields.some(el=>el.form===form))throw Error('unsaved_destination');
      food.value=x.food;grams.value=String(x.grams);openNutritionPlanReview(form);
     }});
    controllers.push(component);
   }).catch(()=>{if(same(view,epoch)&&id===generation&&host.isConnected)host.textContent=['Bron niet beschikbaar. Je invoer in het plan blijft behouden.','Source unavailable. Your plan input is retained.','Quelle nicht verfügbar. Deine Planeingaben bleiben erhalten.'][language];});
  }
  // Youri AI onboarding intake (claude/youri-intake). The server decides whether
  // this is a new account without an applied plan, and the access level. Saving
  // reuses the existing `intake` then `build` actions (with their readback checks);
  // confirm and the separate apply stay in the existing Voorstel tab.
  if(view.role==='member'&&tab==='today'&&view.capabilities?.registration12!==true&&view.state?.route==='B'&&typeof FMZYouriOnboarding==='object'){
   const host=mountHost('youri-onboarding-host');$('#content').prepend(host);host.hidden=true;
   controllers.push(FMZYouriOnboarding.create({document,host,key:view.actor+'|'+view.workspace+'|'+epoch,language:()=>language,
    read:()=>request(view,epoch,'youri_onboarding_read'),
    propose:input=>request(view,epoch,'youri_onboarding_propose',input),
    adjust:input=>request(view,epoch,'youri_onboarding_adjust',input),
    allergies:input=>request(view,epoch,'coach_allergies',input),
    save:async data=>{const first=await act('intake',data);if(first!=='confirmed')return first||'busy';return (await act('build'))||'busy';},
    build:async()=>(await act('build'))||'busy',
    openReview:()=>requestNavigation(()=>{tab='review';render();$('#tab-review')?.focus();}),
    // growth_v1: "Heb je een code van een vriend?" on the welcome step (durable app only).
    welcomeExtra:typeof FMZGrowth==='object'?parent=>{const c=FMZGrowth.codeField({document,host:parent,request:(operation,input)=>request(view,epoch,operation,input)});controllers.push(c);}:null}));
  }
 }
 const previousRender=render;
 render=function(...args){controllers.splice(0).forEach(c=>c.destroy());const result=previousRender(...args);mount();return result;};
 const previousLock=lockQueueSession;
 lockQueueSession=function(...args){clear();return previousLock(...args);};
 const previousSubmit=submitRequest;
 submitRequest=async function(payload){
  const before=current,epoch=uiSessionEpoch(),action=payload?.request?.action;
  const finishBinding=action==='finish12'&&before?FMZPanels.finishBinding(before,epoch):null;
  const outcome=await previousSubmit(payload);
  const after=current;
  if(outcome!=='confirmed'||!before||!after||before.actor!==after.actor||before.workspace!==after.workspace||epoch!==uiSessionEpoch()||after.version!==before.version+1||payload.workspace!==before.workspace||payload.version!==before.version)return outcome;
  const kind={recovery:'checkin_saved',complete:'checkin_saved',apply:'applied',finish12:'workout_finished'}[action];
  if(!kind)return outcome;
  try{
  // Generic action success is insufficient for workout closure. Reuse its exact
  // independent snapshot/registration readback, not a congratulatory shortcut.
  if(finishBinding&&!await FMZPanels.finishConfirmed(finishBinding,after,epoch))return outcome;
  let badge=null;
  if(['recovery','finish12'].includes(action))try{
   const receipt=await request(after,epoch,'rewards_receipt',{requestId:payload.request_id});
   if(receipt.synthetic_only===true&&receipt.actor===after.actor&&receipt.workspace===after.workspace&&receipt.version===after.version&&receipt.requestId===payload.request_id&&Array.isArray(receipt.badgeIds)&&receipt.badgeIds.length===1)badge=receipt.badgeIds[0];
  }catch{ /* The ordinary matched-action feedback does not depend on badges. */ }
  const ctx=await rewardContext(after,epoch);if(!ctx)return outcome;
  rewards.setContext(ctx);
  const {language:unused,...binding}=ctx;
  const receipt={...binding,receiptId:payload.request_id,requestId:payload.request_id,outcome:'confirmed',readback:'matched'};
  if(badge)rewards.notifyBadge({...receipt,badgeId:badge});else rewards.notify({...receipt,action:kind});
  }catch{rewards.clear();} // Optional feedback must never replace a committed result.
  return outcome;
 };
 // Sign-out (ui.js #logout, every role): take this phone off push, at most 4 seconds.
 globalThis.FMZPushSignOut=()=>{
  const off=globalThis.FMZMemberWeekupdate?.pushOff,view=current,epoch=uiSessionEpoch();if(!off||!view)return null;
  return Promise.race([off((operation,input)=>request(view,epoch,operation,input)),new Promise(r=>setTimeout(r,4000))]);
 };
 // Loading while a valid preview session already exists is supported.
 if(current&&!$('#app').hidden)mount();
})();
