'use strict';
// owner_v1: "Privacyverzoek (AVG)" on Eigenaar → App-leden (R7 wissen, 2026-12-23). Youri handles a request that came by
// mail: download a member's data as one JSON file, or delete the account (same server logic as the member's own button,
// privacy_v1/service.cjs, plus a tick that the member asked for it). Also the list of executed deletions (no names).
// Owner texts are Dutch; all text through textContent.
// R11 security (2026-12-24, scan F2+F3): downloading also needs the tick "Dit lid heeft hier zelf om gevraagd" (request:true);
// the file holds no fotocheck photos (only how many and when): those only the member can download himself.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZOwnerPrivacy=api;})(globalThis,()=>{
 const T={title:'Privacyverzoek (AVG)',
  lead:'Vraagt een lid per mail om zijn gegevens of om verwijdering? Kies het lid en handel het hier af. Dat moet binnen een maand. Leden kunnen het ook zelf, bij Profiel → Mijn gegevens.',
  pick:'Lid',choose:'Kies een lid',dl:'Gegevens downloaden',dlDone:n=>`Het bestand van ${n} staat in je downloads. Stuur het beveiligd naar het lid (niet als gewone bijlage in een open mail). De foto's van de fotocheck zitten er niet in: die kan alleen het lid zelf downloaden (Profiel → Mijn gegevens).`,
  askedDl:'Dit lid heeft hier zelf om gevraagd (bijvoorbeeld per mail).',needDl:'Vink eerst aan dat het lid hier zelf om vroeg.',
  del:'Account verwijderen',delHead:n=>`Account van ${n} verwijderen`,
  delText:'Een lopend abonnement wordt eerst opgezegd (terugbetaling alleen binnen de herroepingstermijn). Daarna worden alle appgegevens, foto\'s, pushmeldingen en het login gewist. Betalingen en het bewijs van toestemming blijven 7 jaar bewaard onder een anoniem accountnummer. Dit kun je niet ongedaan maken.',
  asked:'Het lid heeft hier zelf om gevraagd (bijvoorbeeld per mail).',type:'Typ VERWIJDER om te bevestigen',
  go:'Definitief verwijderen',keep:'Annuleren',busy:'Bezig…',
  done:n=>`Het account van ${n} is verwijderd.`,partly:(n,s)=>`Het account van ${n} is nog niet helemaal verwijderd. Dit staat nog open: ${s}. Rond het binnen een maand af; zie hieronder.`,
  stripe:'Het abonnement kon niet worden opgezegd. Er is niets verwijderd. Probeer het later opnieuw.',
  payOpen:'Er staat nog een betaling open (iDEAL die nog wordt verwerkt, of een betaalpagina die nog openstaat). Er is niets verwijderd. Probeer het over een dag opnieuw.',
  need:'Vink aan dat het lid erom vroeg en typ VERWIJDER.',limited:'Even wachten: probeer het over een uur opnieuw.',failed:'Dat lukte niet. Probeer het opnieuw.',
  logTitle:'Uitgevoerde verwijderingen',logNone:'Nog geen verwijderingen.',logLead:'Zonder namen: alleen het accountnummer, zodat je kunt aantonen dat het gedaan is.',
  by:{lid:'door het lid zelf',eigenaar:'door jou',automatisch:'automatisch (90 dagen niet gebruikt)'},
  steps:{stripe:'abonnement',database:'database',login:'login (verwijder dit lid in Supabase → Authentication → Users)',fotos:'foto\'s',app:'appgegevens',meldingen:'pushmeldingen'},
  complete:'helemaal klaar',open:'nog open: '};
 const when=ms=>new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(ms);
 const stepsText=list=>list.map(s=>T.steps[s]||s).join(', ');
 const logLine=r=>`${when(r.at)} · account …${r.actor.slice(-8)} · ${T.by[r.by]||r.by} · ${r.missing.length?T.open+stepsText(r.missing):T.complete}`;
 function save(win,file,data){
  const blob=new win.Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const url=win.URL.createObjectURL(blob),a=win.document.createElement('a');a.href=url;a.download=file;win.document.body.append(a);a.click();a.remove();
  win.setTimeout(()=>win.URL.revokeObjectURL(url),30000);
 }
 function create({doc,call,members:given=[],win:winIn=null,onDeleted=()=>{}}){
  let members=[...given];
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  const win=winIn||doc.defaultView||globalThis;
  let alive=true;
  const codeText=e=>({stripe_failed:T.stripe,payment_open:T.payOpen,confirm_needed:T.need,rate_limited:T.limited}[e?.code]||T.failed);
  async function render(host,said){
   if(!alive)return;
   const sec=el('section',null,'ow-card op-privacy',host);sec.setAttribute('aria-labelledby','op-titel');
   const h=el('h2',T.title,null,sec);h.id='op-titel';el('p',T.lead,'ow-sub',sec);
   const msg=el('p',said||null,'ow-msg',sec);msg.setAttribute('role','status');msg.setAttribute('aria-live','polite');
   const say=(text,bad)=>{msg.textContent=text;msg.className='ow-msg'+(bad?' ow-error':'');};
   const row=el('div',null,'op-rij',sec);
   const lab=el('label',null,'ow-field',row);el('span',T.pick,null,lab);const sel=el('select',null,null,lab);
   el('option',T.choose,null,sel).value='';
   for(const m of [...members].sort((a,b)=>a.name.localeCompare(b.name,'nl'))){const o=el('option',m.name+(m.plan?' · '+m.plan:''),null,sel);o.value=m.member;}
   const knoppen=el('div',null,'op-knoppen',row);
   const bDl=el('button',T.dl,'ow-primary',knoppen);bDl.type='button';
   const bDel=el('button',T.del,'op-weg',knoppen);bDel.type='button';
   const dlLab=el('label',null,'op-vink op-dl',sec);const dlTick=el('input',null,'op-dl-vink',dlLab);dlTick.type='checkbox';el('span',T.askedDl,null,dlLab);
   const nameOf=id=>members.find(m=>m.member===id)?.name||'dit lid';
   const sync=()=>{bDl.disabled=!sel.value;bDel.disabled=!sel.value;};sel.addEventListener('change',()=>{sync();box.hidden=true;dlTick.checked=false;});sync();
   bDl.addEventListener('click',async()=>{const id=sel.value;if(!id)return;
    if(!dlTick.checked){say(T.needDl,true);return;}
    bDl.disabled=true;say(T.busy);
    try{const r=await call('owner_privacy_export',{member:id,request:true});save(win,r.file,r.data);say(T.dlDone(nameOf(id)));}catch(e){say(codeText(e),true);}
    if(alive)sync();});
   // The delete step: its own box with what happens, the tick, the word and two clear buttons.
   const box=el('div',null,'op-bevestig',sec);box.hidden=true;box.setAttribute('role','group');box.setAttribute('aria-labelledby','op-del-kop');
   const bh=el('h3',null,null,box);bh.id='op-del-kop';el('p',T.delText,'ow-sub',box);
   const tl=el('label',null,'op-vink',box);const tick=el('input',null,null,tl);tick.type='checkbox';el('span',T.asked,null,tl);
   const wl=el('label',null,'ow-field',box);el('span',T.type,null,wl);const word=el('input',null,null,wl);word.type='text';word.autocomplete='off';word.spellcheck=false;
   const bk=el('div',null,'op-knoppen',box);
   const go=el('button',T.go,'op-weg',bk);go.type='button';const no=el('button',T.keep,'ow-quiet',bk);no.type='button';
   bDel.addEventListener('click',()=>{bh.textContent=T.delHead(nameOf(sel.value));tick.checked=false;word.value='';box.hidden=false;word.focus?.();});
   no.addEventListener('click',()=>{box.hidden=true;bDel.focus?.();});
   go.addEventListener('click',async()=>{
    const id=sel.value,n=nameOf(id);
    if(!id||!tick.checked||word.value.trim().toUpperCase()!=='VERWIJDER'){say(T.need,true);return;}
    go.disabled=true;go.setAttribute('aria-busy','true');say(T.busy);
    let r=null,err=null;try{r=await call('owner_privacy_delete',{member:id,confirm:word.value,request:true});}catch(e){err=e;}
    if(!alive)return;
    if(err){go.disabled=false;go.removeAttribute('aria-busy');say(codeText(err),true);return;}
    members=members.filter(m=>m.member!==id);onDeleted(id);sec.remove();await render(host,r.missing?.length?T.partly(n,stepsText(r.missing)):T.done(n));
   });
   // Executed deletions (from the owner's own document; no names).
   const lt=el('h3',T.logTitle,'op-log-kop',sec);lt.id='op-log';el('p',T.logLead,'ow-sub',sec);
   const list=el('ul',null,'op-log',sec);list.setAttribute('aria-labelledby','op-log');
   let rows=[];try{rows=(await call('owner_privacy_log')).rows||[];}catch{}
   if(!alive)return;
   if(!rows.length)el('li',T.logNone,'ow-empty',list);
   for(const r of rows.slice(0,50))el('li',logLine(r),r.missing.length?'op-open':null,list);
   return sec;
  }
  return {render,destroy(){alive=false;}};
 }
 return Object.freeze({create,logLine,T});
});
