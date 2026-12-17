'use strict';
// coach_v1 member card (Instellingen): "Gegevens delen met je trainer".
// Shown only to members with live Personal Coaching; the server decides.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZCoach=api;})(globalThis,()=>{
 const T={title:'Gegevens delen met je trainer',
  off:'Youri is je personal trainer. Sta je het toe, dan ziet hij je trainingen, je herstel en je voortgang. Je kunt dit altijd weer stoppen.',
  on:'Youri ziet je trainingen, je herstel en je voortgang. Stop je met delen, dan ziet hij dat meteen niet meer.',
  allow:'Toestaan',stop:'Stoppen met delen',allowed:'Je deelt je gegevens met Youri.',stopped:'Je deelt je gegevens niet meer.',failed:'Dat lukte niet. Probeer het opnieuw.'};
 function consent({document:doc,host,request}){
  let alive=true;host.hidden=true;
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  function draw(d,said){
   host.replaceChildren();if(!d?.ok||!d.active){host.hidden=true;return;}
   host.hidden=false;host.className='coach-consent';
   el('h2',T.title,null,host);el('p',d.consent?T.on:T.off,null,host);
   const b=el('button',d.consent?T.stop:T.allow,d.consent?null:'primary',host);b.type='button';
   const msg=el('p',said||'','small',host);msg.setAttribute('aria-live','polite');
   b.addEventListener('click',async()=>{b.disabled=true;
    try{const r=await request('coach_consent_set',{on:!d.consent});if(!alive)return;if(!r?.ok)throw Error();draw(r,r.consent?T.allowed:T.stopped);host.querySelector('button')?.focus();}
    catch{if(alive){b.disabled=false;msg.textContent=T.failed;}}});
  }
  request('coach_consent_read',{}).then(d=>{if(alive)draw(d);}).catch(()=>{});
  return {destroy(){alive=false;host.replaceChildren();}};
 }
 return Object.freeze({consent,T});
});
