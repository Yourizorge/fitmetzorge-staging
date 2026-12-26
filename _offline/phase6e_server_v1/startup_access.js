'use strict';
// Opt-in: load after ui.js/queue_ui.js and before their DOMContentLoaded refresh.
// No request is created here. Epoch invalidation makes an interrupted read stale;
// it does not cancel transport or prove anything about server-side execution.
(()=>{
 if(globalThis.FMZStartupAccess)return;
 const words={
  waiting:['Bestaande toegang controleren… Je kunt daarna aanmelden.','Checking existing access… You can sign in afterwards.','Vorhandenen Zugriff prüfen… Danach kannst du dich anmelden.'],
  cancel:['Onderbreken en aanmelden','Interrupt and sign in','Unterbrechen und anmelden']
 };
 let state=document.readyState==='complete'?'superseded':'armed',startupEvent=false;
 const epoch=uiSessionEpoch(),form=$('#login'),originalRefresh=refresh,originalAPI=api,
       originalPaint=paintAuthFormPending,originalSubmit=form.onsubmit;
 const status=document.createElement('p'),cancel=document.createElement('button');
 status.id='startup-access-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 cancel.type='button';cancel.dataset.startupCancel='';cancel.setAttribute('aria-describedby',status.id);
 // Native button inherits the existing keyboard/focus/theme and 44px CSS rules.
 form.append(status,cancel);
 const waiting=()=>state==='armed'||state==='pending';
 function paint(){
  const pending=waiting();
  // Terminal states never rearm: keep legacy '#login button' unambiguous.
  // Detach before painting, so a failed paint cannot leave a hidden extra button.
  // The start screen (skin_v1 start: fjord + logo) covers the form until the first read is known: no login flash.
  if(!pending){try{document.documentElement.removeAttribute('data-fmz-start');}catch(_){}status.remove();cancel.remove();}
  originalPaint();
  status.hidden=cancel.hidden=!pending;
  status.textContent=pending?words.waiting[language]:'';cancel.textContent=words.cancel[language];
  if(pending){
   for(const control of Array.from(form.elements||[]))control.disabled=control!==cancel;
   form.setAttribute('aria-busy','true');cancel.disabled=authInFlight;
  }
 }
 function finish(next){if(!waiting())return;state=next;try{paint();}catch(_){/* Never replace the original refresh result/error. */}}
 const originalError=error;
 function report(error){try{originalError(error);}catch(_){/* Preserve original rejection. */}}
 paintAuthFormPending=paint;
 form.onsubmit=function(event){if(waiting()){event.preventDefault();return;}return originalSubmit.call(this,event);};
 api=function(path,...args){
  // Existing auth owns its own flags. Never release or clear those here.
  if(path==='login'||path==='logout')finish('superseded');
  return originalAPI.call(this,path,...args);
 };
 cancel.onclick=()=>{
  if(!waiting())return false;
  if(authInFlight||current!==null||uiSessionEpoch()!==epoch){finish('superseded');return false;}
  const previous=state;state='interrupted';
  try{lockQueueSession();}
  catch(e){if(uiSessionEpoch()===epoch)state=previous;report(e);try{paint();}catch(_){}return false;}
  if(uiSessionEpoch()===epoch){state=previous;try{paint();}catch(_){}return false;}
  try{paint();Array.from(form.elements||[]).find(el=>!el.disabled&&el!==cancel&&el.type!=='hidden')?.focus();}catch(_){}
  return true;
 };
 refresh=function(...args){
  if(!startupEvent)return originalRefresh.apply(this,args);
  startupEvent=false;
  // Even interruption before DOMContentLoaded must suppress that original read,
  // without swallowing a later login's ordinary refresh.
  if(state!=='armed')return Promise.resolve(false);
  if(authInFlight||current!==null||uiSessionEpoch()!==epoch){finish('superseded');return Promise.resolve(false);}
  state='pending';
  let request;
  try{request=originalRefresh.apply(this,args);}catch(e){request=Promise.reject(e);}
  return Promise.resolve(request).then(value=>{finish('settled');return value;},e=>{
   const own=state==='pending'&&(uiSessionEpoch()===epoch||e.invalidatedSession&&e.invalidatedEpoch===uiSessionEpoch());
   finish(own?'settled':'superseded');
   // No existing session on first open is the normal start, not a failed sign-in:
   // show the login form without a warning.
   if(own&&e?.message==='login_required'){try{message('',false);}catch(_){}}
   else if(own)report(e);
   throw e;
  });
 };
 if(state==='armed'){
  document.addEventListener('DOMContentLoaded',()=>{startupEvent=true;},{capture:true,once:true});
  document.addEventListener('DOMContentLoaded',()=>{startupEvent=false;},{once:true});
 }
 globalThis.FMZStartupAccess=Object.freeze({state:()=>state});
 paint();
})();
