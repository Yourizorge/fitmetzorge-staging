(function(root,factory){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.FMZRewardFeedback=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  // Presentation only. All confirmation and authorization remain the caller's job.
  const COPY={
    nl:{label:'Actie bevestigd',dismiss:'Sluiten',quiet:'Meldingen uit voor deze sessie',workout_finished:'Training afgerond.',own_workout_saved:'Eigen training opgeslagen.',meal_logged:'Maaltijd geregistreerd.',recipe_saved:'Recept opgeslagen.',checkin_saved:'Check-in opgeslagen.',applied:'Plan toegepast.'},
    en:{label:'Action confirmed',dismiss:'Dismiss',quiet:'Mute feedback for this session',workout_finished:'Workout completed.',own_workout_saved:'Own workout saved.',meal_logged:'Meal logged.',recipe_saved:'Recipe saved.',checkin_saved:'Check-in saved.',applied:'Plan applied.'},
    de:{label:'Aktion bestätigt',dismiss:'Schließen',quiet:'Meldungen für diese Sitzung ausblenden',workout_finished:'Training abgeschlossen.',own_workout_saved:'Eigenes Training gespeichert.',meal_logged:'Mahlzeit erfasst.',recipe_saved:'Rezept gespeichert.',checkin_saved:'Check-in gespeichert.',applied:'Plan angewendet.'}
  };
  const HEADINGS=Object.freeze({nl:'Goed gedaan',en:'Well done',de:'Gut gemacht'});
  const BADGE_HEADINGS=Object.freeze({nl:'Nieuwe badge!',en:'New badge!',de:'Neues Abzeichen!'});
  const BADGES=Object.freeze(['meals:1','meals:10','meals:50','own_workouts:1','own_workouts:5','workouts:1','workouts:10','workouts:25','checkins:1','checkins:7','checkins:30']);
  const BADGE_WORDS={
    nl:{meals:['maaltijdregistratie','maaltijdregistraties'],own_workouts:['eigen trainingsschema','eigen trainingsschema’s'],workouts:['afgeronde training','afgeronde trainingen'],checkins:['check-inregistratie','check-inregistraties']},
    en:{meals:['meal registration','meal registrations'],own_workouts:['own workout plan','own workout plans'],workouts:['completed workout','completed workouts'],checkins:['check-in registration','check-in registrations']},
    de:{meals:['Mahlzeitenregistrierung','Mahlzeitenregistrierungen'],own_workouts:['eigenes Trainingsschema','eigene Trainingsschemata'],workouts:['abgeschlossenes Training','abgeschlossene Trainings'],checkins:['Check-in-Registrierung','Check-in-Registrierungen']}
  };
  function badgeTitle(badgeId,language){const [category,count]=badgeId.split(':');return count+' '+BADGE_WORDS[language][category][count==='1'?0:1];}
  const ACTIONS=Object.freeze(['workout_finished','own_workout_saved','meal_logged','recipe_saved','checkin_saved','applied']);
  const BINDING=['actor','workspace','session','epoch','source','version'];
  const exact=(v,names)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&
    Reflect.ownKeys(v).length===names.length&&names.every(k=>{
      const d=Object.getOwnPropertyDescriptor(v,k);return d&&d.enumerable&&Object.hasOwn(d,'value');
    });
  const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_:-]{0,127}$/.test(v);
  const validBinding=v=>['actor','workspace','session'].every(k=>id(v[k]))&&
    Number.isSafeInteger(v.epoch)&&v.epoch>=0&&Number.isSafeInteger(v.version)&&v.version>=0&&
    typeof v.source==='string'&&/^[a-f0-9]{64}$/.test(v.source);
  const identity=v=>JSON.stringify([v.actor,v.workspace,v.session]);
  const answer=(status,reason)=>Object.freeze({status,reason});
  function create({document,container}={}){
    if(!document||typeof document.createElement!=='function')throw Error('feedback_document');
    const host=container===undefined?document.body:container;
    if(!host||typeof host.appendChild!=='function'||host.ownerDocument!==document)throw Error('feedback_container');
    const region=document.createElement('section');region.className='fmz-reward-feedback';
    const live=document.createElement('span');live.className='fmz-reward-feedback__live';
    live.setAttribute('role','status');live.setAttribute('aria-live','polite');live.setAttribute('aria-atomic','true');
    const card=document.createElement('div');card.className='fmz-reward-feedback__card';card.hidden=true;
    const heading=document.createElement('div');heading.className='fmz-reward-feedback__heading';
    const icon=document.createElement('span');icon.className='fmz-reward-feedback__icon';icon.textContent='✓';icon.setAttribute('role','img');
    const title=document.createElement('strong');heading.appendChild(icon);heading.appendChild(title);
    const message=document.createElement('p');message.setAttribute('aria-hidden','true');
    const controls=document.createElement('div');controls.className='fmz-reward-feedback__controls';
    const dismissButton=document.createElement('button'),quietButton=document.createElement('button');
    dismissButton.type=quietButton.type='button';
    dismissButton.setAttribute('data-reward-dismiss','');quietButton.setAttribute('data-reward-quiet','');
    controls.appendChild(dismissButton);controls.appendChild(quietButton);
    card.appendChild(heading);card.appendChild(message);card.appendChild(controls);region.appendChild(live);region.appendChild(card);host.appendChild(region);
    let context=null,quiet=false,destroyed=false,currentContent=null;
    // Bounded instance-lifetime memory. No eviction that could permit a replay.
    const receipts=new Map(),requests=new Map(),CAPACITY=1024;
    function clearBadgeAttributes(){card.removeAttribute('data-reward-kind');card.removeAttribute('data-reward-badge');}
    function dismiss(){card.hidden=true;message.textContent='';live.textContent='';currentContent=null;clearBadgeAttributes();}
    function render(){
      const copy=COPY[context.language];region.lang=context.language;region.setAttribute('aria-label',copy.label);
      dismissButton.textContent=copy.dismiss;quietButton.textContent=copy.quiet;
      const badge=currentContent?.kind==='badge';
      title.textContent=(badge?BADGE_HEADINGS:HEADINGS)[context.language];icon.setAttribute('aria-label',copy.label);
      if(currentContent){
        card.hidden=false;
        if(badge){card.setAttribute('data-reward-kind','badge');card.setAttribute('data-reward-badge',currentContent.id);}
        else clearBadgeAttributes();
        message.textContent=badge?badgeTitle(currentContent.id,context.language):copy[currentContent.id];
        live.textContent=title.textContent+(badge?' ':'. ')+message.textContent;
      }
    }
    function setContext(value){
      if(destroyed)return answer('rejected','destroyed');
      if(!exact(value,[...BINDING,'language'])||!validBinding(value)||!Object.hasOwn(COPY,value.language)){
        context=null;quiet=false;dismiss();return answer('cleared','context_unavailable');
      }
      if(!context||identity(context)!==identity(value))quiet=false;
      if(!context||!BINDING.every(k=>context[k]===value[k]))dismiss();
      context=Object.freeze({...value});render();return answer('ready','context_set');
    }
    function receive(receipt,kind){
      if(destroyed||!context)return answer('rejected',destroyed?'destroyed':'context_unavailable');
      const field=kind==='badge'?'badgeId':'action',allowed=kind==='badge'?BADGES:ACTIONS;
      if(!exact(receipt,[...BINDING,'receiptId','requestId',field,'outcome','readback'])||
        !validBinding(receipt)||!id(receipt.receiptId)||!id(receipt.requestId)||!allowed.includes(receipt[field]))return answer('rejected','receipt_invalid');
      if(receipt.outcome!=='confirmed'||receipt.readback!=='matched')return answer('rejected','confirmation_missing');
      if(!BINDING.every(k=>context[k]===receipt[k]))return answer('rejected','context_mismatch');
      const scope=identity(context),rk=JSON.stringify([scope,receipt.receiptId]),qk=JSON.stringify([scope,receipt.requestId]);
      const encoded=JSON.stringify([kind,...[...BINDING,'receiptId','requestId',field,'outcome','readback'].map(k=>receipt[k])]);
      if(receipts.has(rk)||requests.has(qk))return receipts.get(rk)===encoded&&requests.get(qk)===encoded?
        answer('duplicate','already_observed'):answer('rejected','receipt_conflict');
      if(receipts.size>=CAPACITY)return answer('rejected','dedupe_capacity');
      receipts.set(rk,encoded);requests.set(qk,encoded);
      if(quiet)return answer('suppressed','session_quiet');
      currentContent={kind,id:receipt[field]};render();return answer('shown',kind==='badge'?'confirmed_badge':'confirmed_action');
    }
    const notify=receipt=>receive(receipt,'action'),notifyBadge=receipt=>receive(receipt,'badge');
    function setQuiet(value){
      if(destroyed||!context||typeof value!=='boolean')return answer('rejected','quiet_invalid');
      quiet=value;if(quiet)dismiss();return answer('ready',quiet?'session_quiet':'session_feedback');
    }
    function clear(){if(!destroyed){context=null;quiet=false;dismiss();}}
    const onDismiss=()=>dismiss(),onQuiet=()=>setQuiet(true);
    dismissButton.addEventListener('click',onDismiss);quietButton.addEventListener('click',onQuiet);
    function destroy(){
      if(destroyed)return;clear();destroyed=true;
      dismissButton.removeEventListener('click',onDismiss);quietButton.removeEventListener('click',onQuiet);
      receipts.clear();requests.clear();region.remove();
    }
    return Object.freeze({setContext,notify,notifyBadge,dismiss,clear,destroy,setQuiet});
  }
  return Object.freeze({create,ACTIONS,BADGES});
});
