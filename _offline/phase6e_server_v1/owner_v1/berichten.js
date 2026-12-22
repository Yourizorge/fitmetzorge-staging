'use strict';
// owner_v1: Berichten — the chat between Youri and his PT clients (member_v1 member_chat_*).
// Thread list + one open conversation with a reply box. The server checks owner rights and
// the PT relation again. All text through textContent. Rendered by owner_v1/ui.js.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZOwnerChat=api;})(globalThis,()=>{
 const T={title:'Berichten',lead:'Gesprekken met je PT-klanten. Ze sturen je een bericht vanuit de app; jouw antwoord krijgen ze als melding.',
  empty:'Nog geen berichten. Zodra een PT-klant je iets stuurt, zie je het hier.',pick:'Kies links een gesprek.',
  you:'Jij',reply:'Antwoord',send:'Versturen',sending:'Versturen…',sent:'Verstuurd.',unread:n=>n===1?'1 nieuw':`${n} nieuw`,
  emptyMsg:'Schrijf eerst een bericht.',tooLong:'Maximaal 1000 tekens.',noRelation:'Dit lid is geen PT-klant meer; je kunt niet meer antwoorden.',
  hint:'Enter = versturen, Shift+Enter = nieuwe regel.',threads:'Gesprekken',yesterday:'gisteren'};
 const MONTHS=['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
 const ams=ms=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  .formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return {day:`${p.year}-${p.month}-${p.day}`,time:`${p.hour}:${p.minute}`,d:+p.day,m:+p.month};};
 // A display name: the name as given, or the part before @ of a login, capitalised.
 function who(name){const s=String(name||'').trim();if(!s)return 'Lid';const base=s.includes('@')?s.split('@')[0]:s;return base.charAt(0).toUpperCase()+base.slice(1);}
 function when(at,now){const a=ams(at),n=ams(now);if(a.day===n.day)return a.time;
  if(ams(now-86400000).day===a.day)return T.yesterday;return `${a.d} ${MONTHS[a.m-1]}`;}
 // Unsent replies, per member, while the page is open.
 function drafts(){const m=new Map();return {get:k=>m.get(k)||'',set:(k,v)=>{if(v)m.set(k,v);else m.delete(k);},clear:k=>{m.delete(k);}};}
 function check(text){const t=String(text||'');if(!t.trim())return T.emptyMsg;if(t.length>1000)return T.tooLong;return null;}

 function create({doc,call,errText,head}){
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  let alive=true,open=null;const draft=drafts();
  async function page(host){
   head(host,T.title,T.lead);
   const grid=el('div',null,'bc-grid',host);
   const side=el('nav',null,'ow-card bc-list',grid);side.setAttribute('aria-label',T.threads);
   const pane=el('section',null,'ow-card bc-thread',grid);
   let threads=(await call('member_chat_list')).threads||[];
   if(!alive)return;
   if(open&&!threads.some(t=>t.member===open))open=null;
   if(!open&&threads.length)open=threads[0].member;
   function drawList(){
    side.replaceChildren();
    if(!threads.length){el('p',T.empty,'ow-empty',side);return;}
    for(const t of threads){
     const b=el('button',null,'bc-item'+(t.member===open?' aan':''),side);b.type='button';b.setAttribute('aria-current',String(t.member===open));
     const top=el('span',null,'bc-top',b);el('b',who(t.name),null,top);el('span',when(t.last.at,Date.now()),'bc-tijd',top);
     el('span',(t.last.from==='youri'?T.you+': ':'')+t.last.text,'bc-laatste',b);
     if(t.unread)el('span',T.unread(t.unread),'bc-nieuw',b);
     b.addEventListener('click',()=>{if(open===t.member)return;open=t.member;drawList();void loadThread();});
    }
   }
   async function loadThread(){
    pane.replaceChildren();
    // No conversations yet: the list already says so; the empty thread pane goes (testronde 3: the text showed twice).
    pane.hidden=!threads.length;grid.classList?.toggle?.('bc-leeg',!threads.length);
    if(!open){if(threads.length)el('p',T.pick,'ow-empty',pane);return;}
    const me=open;let r;
    try{r=await call('member_chat_thread',{member:me});}catch(e){if(alive&&open===me)el('p',errText(e),'ow-error',pane).setAttribute('role','alert');return;}
    if(!alive||open!==me)return;
    const t=threads.find(x=>x.member===me);if(t&&t.unread){t.unread=0;drawList();}
    drawThread(r);
   }
   function drawThread(r){
    pane.replaceChildren();
    el('h2',who(r.name),null,pane);
    const log=el('div',null,'bc-log',pane);log.setAttribute('role','log');log.setAttribute('aria-label',who(r.name));
    let day=null;
    for(const m of r.messages){const a=ams(m.at);
     if(a.day!==day){day=a.day;el('p',`${a.d} ${MONTHS[a.m-1]}`,'bc-dag',log);}
     const row=el('div',null,'bc-bel '+(m.from==='youri'?'jij':'lid'),log);el('p',m.text,null,row);el('span',a.time,'bc-tijd',row);}
    const form=el('form',null,'bc-form',pane);
    const label=el('label',T.reply,'bc-label',form);const id='bc-txt';label.htmlFor=id;
    const ta=el('textarea',null,null,form);ta.id=id;ta.rows=3;ta.maxLength=1000;ta.value=draft.get(r.member);ta.disabled=!r.client;
    const row=el('div',null,'bc-acties',form);
    const note=el('p',r.client?T.hint:T.noRelation,'bc-hint',row);note.setAttribute('role','status');
    const btn=el('button',T.send,'ow-primary',row);btn.type='submit';btn.disabled=!r.client;
    ta.addEventListener('input',()=>{draft.set(r.member,ta.value);});
    ta.addEventListener('keydown',ev=>{if(ev.key==='Enter'&&!ev.shiftKey&&!ev.isComposing){ev.preventDefault();form.requestSubmit?.();}});
    let sending=false;
    form.addEventListener('submit',async ev=>{
     ev.preventDefault();if(sending)return; // Enter during a slow send must not send twice
     const bad=check(ta.value);if(bad){note.textContent=bad;ta.focus();return;}
     sending=true;ta.readOnly=true;btn.disabled=true;btn.textContent=T.sending;const me=r.member;
     try{const out=await call('member_chat_reply',{member:me,text:ta.value.trim()});if(!alive)return;
      draft.clear(me);const t=threads.find(x=>x.member===me),last=out.messages[out.messages.length-1];
      if(t&&last){t.last={from:'youri',text:last.text.slice(0,140),at:last.at};threads.sort((a,b)=>b.last.at-a.last.at);drawList();}
      if(open!==me)return; // switched meanwhile: list updated, keep the other thread open
      drawThread(out);const n=pane.querySelector('.bc-hint');if(n)n.textContent=T.sent;pane.querySelector('textarea')?.focus();}
     catch(e){sending=false;ta.readOnly=false;if(!alive)return;btn.disabled=false;btn.textContent=T.send;note.textContent=e?.code==='no_relation'?T.noRelation:errText(e);}
    });
    log.scrollTop=log.scrollHeight;
   }
   drawList();await loadThread();
  }
  return {page,destroy(){alive=false;}};
 }
 return Object.freeze({T,who,when,check,drafts,create});
});
