'use strict';
// "Meld dit antwoord" onder alles wat Youri AI schrijft (eis van Google voor AI-antwoorden, 2026-12-26). Server: youri_coach_v1/melden.cjs.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberMelden=api;})(globalThis,()=>{
 const T={
  link:['Meld dit antwoord','Report this answer','Diese Antwort melden'],
  lead:['Wat klopt er niet? Youri leest dit antwoord en je opmerking.','What is wrong? Youri will read this answer and your note.','Was stimmt nicht? Youri liest diese Antwort und deine Anmerkung.'],
  redenen:[['gevaarlijk',['Gevaarlijk advies','Unsafe advice','Gefährlicher Rat']],['fout',['Klopt niet','Not correct','Stimmt nicht']],['ongepast',['Kwetsend of ongepast','Hurtful or inappropriate','Verletzend oder unpassend']],['anders',['Iets anders','Something else','Etwas anderes']]],
  note:['Opmerking (mag leeg)','Note (optional)','Anmerkung (optional)'],send:['Versturen','Send','Senden'],cancel:['Annuleren','Cancel','Abbrechen'],
  done:['Bedankt, je melding is verstuurd naar Youri.','Thanks, your report was sent to Youri.','Danke, deine Meldung wurde an Youri gesendet.'],
  pick:['Kies eerst wat er niet klopt.','First choose what is wrong.','Wähle zuerst, was nicht stimmt.'],
  limited:['Je hebt vandaag al veel gemeld. Probeer het morgen weer.','You already reported a lot today. Try again tomorrow.','Du hast heute schon viel gemeldet. Versuch es morgen wieder.'],
  failed:['Versturen lukte niet. Probeer het opnieuw.','Sending did not work. Try again.','Senden hat nicht geklappt. Versuch es noch einmal.']
 };
 // key: vast per tekst (bijv. het id van het bericht), zodat een half ingevulde melding een herteken overleeft.
 function part(c,{bron,key,tekst}){
  if(!String(tekst||'').trim())return null;
  const {h}=c,l=c.lang,m=c.mem('melden'),s=m[key]||(m[key]={});
  if(s.done)return h('p',{class:'label meld',role:'status'},T.done[l]);
  if(!s.open)return h('button',{type:'button',class:'link meld-link',on:{click:()=>{s.open=true;c.rerender();}}},T.link[l]);
  const send=async()=>{
   if(s.busy)return;if(!s.reden){c.toast(T.pick[l],true);return;}
   s.busy=true;c.rerender();
   const r=await c.req('ai_meld',{bron,reden:s.reden,tekst:String(tekst).slice(0,2000),note:String(s.note||'').trim().slice(0,500)}).catch(()=>null);
   s.busy=false;if(r?.ok){s.done=true;s.note='';}else c.toast((r?.code==='rate_limited'?T.limited:T.failed)[l],true);c.rerender();
  };
  return h('div',{class:'meld meld-open',role:'group','aria-label':T.link[l]},h('p','label',T.lead[l]),
   h('div','chips',...T.redenen.map(([k,x])=>h('button',{type:'button','aria-pressed':String(s.reden===k),on:{click:()=>{s.reden=k;c.rerender();}}},x[l]))),
   h('label','veldlabel',T.note[l],h('textarea',{class:'veld',rows:'2',maxlength:'500',on:{input:ev=>{s.note=ev.target.value;}}},s.note||'')),
   h('div','knoppen',h('button',{type:'button',class:'knop vol klein',disabled:!!s.busy,on:{click:send}},T.send[l]),
    h('button',{type:'button',class:'link',on:{click:()=>{s.open=false;c.rerender();}}},T.cancel[l])));
 }
 return Object.freeze({T,part});
});
