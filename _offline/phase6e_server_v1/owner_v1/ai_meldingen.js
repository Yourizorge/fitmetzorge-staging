'use strict';
// owner_v1: gemelde AI-antwoorden (youri_coach_v1/melden.cjs, eis van Google 2026-12-26), bovenaan de Youri AI-pagina.
// Per melding: wie, waarom, de tekst van Youri AI en de opmerking. "Afgehandeld" haalt hem weg. All text through textContent.
(function(root,factory){const api=factory();root.FMZOwnerAiMeldingen=api;if(typeof module==='object'&&module.exports)module.exports=api;})(globalThis,()=>{
 const T={title:'Gemelde antwoorden van Youri AI',lead:'Leden vonden dat er iets niet klopte. Lees het even na en reageer als dat nodig is. Moet Youri AI iets anders doen? Geef de tekst dan door aan Claude.',
  reden:{gevaarlijk:'Gevaarlijk advies',fout:'Klopt niet',ongepast:'Kwetsend of ongepast',anders:'Iets anders'},
  bron:{chat:'gesprek',voorstel:'voorstel',weekupdate:'weekupdate',fotocheck:'fotocheck',maaltijd:'maaltijd lezen'},
  text:'Youri AI schreef',note:'Opmerking',done:'Afgehandeld',busy:'Bezig…',saved:'Afgehandeld.',failed:'Dat lukte niet. Probeer het opnieuw.'};
 const when=ms=>new Date(ms).toLocaleDateString('nl-NL',{day:'numeric',month:'short',timeZone:'Europe/Amsterdam'});
 const task=r=>{const n=r?.open||0;return n?{kind:'ai_melding',key:null,text:n===1?'1 lid meldde een antwoord van Youri AI':n+' antwoorden van Youri AI gemeld door leden'}:null;};
 function create({doc,call}){
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  let alive=true;
  async function render(host,said){
   let r;try{r=await call('owner_ai_meldingen');}catch{return;}
   if(!alive)return;
   const open=r.items.filter(x=>x.status==='open');if(!open.length&&!said)return;
   const sec=el('section',null,'ow-card vz-lijst',host);sec.setAttribute('aria-label',T.title);
   el('h2',T.title+(open.length?' ('+open.length+')':''),null,sec);if(open.length)el('p',T.lead,'ow-sub',sec);
   if(said)el('p',said,'ow-msg lw-ok',sec).setAttribute('role','status');
   for(const x of open){
    const c=el('article',null,'vz-verzoek',sec);
    el('h3',x.name+': '+T.reden[x.reden],null,c);el('p',when(x.at)+', '+T.bron[x.bron],'ow-sub',c);
    if(x.note){el('p',T.note,'lw-label',c);el('p',x.note,'lw-note',c);}
    el('p',T.text,'lw-label',c);el('p',x.tekst,'lw-note',c);
    const msg=el('p',null,'ow-msg',c);msg.setAttribute('role','status');
    const row=el('div',null,'ow-actions',c),b=el('button',T.done,'ow-primary ow-small',row);b.type='button';
    b.addEventListener('click',async()=>{b.disabled=true;b.textContent=T.busy;
     try{await call('owner_ai_melding_klaar',{member:x.member,id:x.id});}catch{if(!alive)return;msg.textContent=T.failed;b.disabled=false;b.textContent=T.done;return;}
     if(!alive)return;sec.remove();await render(host,T.saved);});
   }
  }
  return {render,destroy(){alive=false;}};
 }
 return Object.freeze({T,task,create});
});
