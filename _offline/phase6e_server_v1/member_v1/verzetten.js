'use strict';
// Afspraak verzetten (wens-meldingen 2026-12-22): on the "Volgende afspraak" card of a PT client. The client proposes
// 1-3 other times and a short message; Youri accepts one (the appointment moves, the client gets a notice) or says no
// with a reason. Nothing changes without Youri. Server: coach_v1/verzet.cjs. Typed values live in screen memory.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberVerzetten=api;})(globalThis,()=>{
 const T={
  ask:['Verzetten aanvragen','Ask to reschedule','Verschiebung anfragen'],
  lead:['Welke tijden passen jou wel? Geef er 1 tot 3. Youri kiest er een of laat het je weten.','Which times do work for you? Give 1 to 3. Youri picks one or lets you know.','Welche Zeiten passen dir? Gib 1 bis 3 an. Youri wählt eine aus oder meldet sich.'],
  option:['Voorstel {n}','Option {n}','Vorschlag {n}'],date:['Datum','Date','Datum'],time:['Tijd','Time','Uhrzeit'],
  more:['Nog een tijd toevoegen','Add another time','Weitere Zeit hinzufügen'],remove:['Weghalen','Remove','Entfernen'],
  note:['Bericht aan Youri (mag leeg)','Message to Youri (optional)','Nachricht an Youri (optional)'],
  send:['Verzoek versturen','Send request','Anfrage senden'],sending:['Versturen…','Sending…','Senden…'],cancel:['Annuleren','Cancel','Abbrechen'],
  sent:['Verzoek verstuurd. Youri kijkt ernaar; tot dan blijft je afspraak staan.','Request sent. Youri will look at it; until then your appointment stays.','Anfrage gesendet. Youri schaut sie sich an; bis dahin bleibt dein Termin bestehen.'],
  waiting:['Je vroeg om te verzetten. Youri kijkt ernaar; tot dan blijft deze tijd staan.','You asked to reschedule. Youri will look at it; until then this time stays.','Du hast um eine Verschiebung gebeten. Youri schaut sie sich an; bis dahin bleibt diese Zeit.'],
  proposed:['Jouw voorstel: {list}','Your proposal: {list}','Dein Vorschlag: {list}'],
  withdraw:['Verzoek intrekken','Withdraw request','Anfrage zurückziehen'],withdrawn:['Verzoek ingetrokken.','Request withdrawn.','Anfrage zurückgezogen.'],
  rejected:['Youri kon deze afspraak niet verzetten: {reason}','Youri couldn\'t move this appointment: {reason}','Youri konnte diesen Termin nicht verschieben: {reason}'],
  errors:{option_invalid:['Kies tijden in de toekomst (binnen 2 maanden), anders dan de huidige.','Pick future times (within 2 months), different from the current one.','Wähle Zeiten in der Zukunft (innerhalb von 2 Monaten), anders als die jetzige.'],
   already_open:['Je hebt al een verzoek voor deze afspraak.','You already have a request for this appointment.','Du hast schon eine Anfrage für diesen Termin.'],
   too_many:['Je hebt al 5 open verzoeken. Wacht even op Youri.','You already have 5 open requests. Wait for Youri first.','Du hast schon 5 offene Anfragen. Warte kurz auf Youri.'],
   fill:['Vul bij elk voorstel een datum en tijd in.','Fill in a date and time for each option.','Gib bei jedem Vorschlag Datum und Uhrzeit an.'],
   failed:['Versturen lukte niet. Probeer het opnieuw.','Sending didn\'t work. Try again.','Senden hat nicht geklappt. Versuch es noch einmal.']}
 };
 const fill=(s,v)=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
 // The request as the server wants it, or null when an option is not complete.
 function payload(appt,f){
  const options=(f.options||[]).map(o=>({date:String(o.date||''),time:String(o.time||'')}));
  if(!options.length||options.length>3||options.some(o=>!/^\d{4}-\d{2}-\d{2}$/.test(o.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(o.time)))return null;
  return {appt:appt.id,options,note:String(f.note||'').trim().slice(0,500)};
 }
 const forAppt=(c,appt)=>(c.d.verzet?.requests||[]).filter(r=>r.appt===appt.id).sort((a,b)=>b.at-a.at)[0]||null;
 function part(c,appt){
  const {h}=c,l=c.lang,K=c.K,r=forAppt(c,appt),m=c.mem('verzet-'+appt.id);
  const when=o=>K.dateText(o.date,l,{weekday:true})+' '+o.time;
  if(r&&r.status==='open')return h('div',{class:'verzet',role:'status'},h('p','label',T.waiting[l]),h('p','label',fill(T.proposed[l],{list:r.options.map(when).join(', ')})),
   h('button',{type:'button',class:'link',on:{click:async()=>{const x=await c.req('verzet_intrekken',{id:r.id}).catch(()=>null);
    if(x?.ok){c.d.verzet=x;c.toast(T.withdrawn[l]);}else c.toast(T.errors.failed[l],true);c.rerender();}}},T.withdraw[l]));
  const said=r&&r.status==='rejected'?h('p','label',fill(T.rejected[l],{reason:r.reason})):null;
  if(!m.open)return h('div','verzet',said,h('button',{type:'button',class:'pil',on:{click:()=>{m.open=true;m.f=m.f||{options:[{date:'',time:appt.time}],note:''};c.rerender();}}},T.ask[l]));
  const f=m.f,today=c.d.agenda?.today||'';
  const optRow=(o,i)=>h('fieldset','verzet-optie',h('legend',null,fill(T.option[l],{n:i+1})),
   h('label','veldlabel',T.date[l],h('input',{class:'veld',type:'date',min:today,value:o.date,on:{input:ev=>{o.date=ev.target.value;}}})),
   h('label','veldlabel',T.time[l],h('input',{class:'veld',type:'time',step:'900',value:o.time,on:{input:ev=>{o.time=ev.target.value;}}})),
   f.options.length>1?h('button',{type:'button',class:'link',on:{click:()=>{f.options.splice(i,1);c.rerender();}}},T.remove[l]):null);
  return h('form',{class:'verzet verzet-form',on:{submit:async ev=>{ev.preventDefault();if(m.busy)return;
    const body=payload(appt,f);if(!body){c.toast(T.errors.fill[l],true);return;}
    m.busy=true;c.rerender();const x=await c.req('verzet_vraag',body).catch(()=>null);m.busy=false;
    if(x?.ok){c.d.verzet=x;m.open=false;m.f=null;c.toast(T.sent[l]);}else c.toast((T.errors[x?.code]||T.errors.failed)[l],true);
    c.rerender();}}},
   h('p','label',T.lead[l]),...f.options.map(optRow),
   f.options.length<3?h('button',{type:'button',class:'link',on:{click:()=>{f.options.push({date:'',time:appt.time});c.rerender();}}},T.more[l]):null,
   h('label','veldlabel',T.note[l],h('textarea',{class:'veld',rows:'3',maxlength:'500',on:{input:ev=>{f.note=ev.target.value;}}},f.note)),
   h('div','wu-acties',h('button',{type:'submit',class:'knop vol klein',disabled:!!m.busy},m.busy?T.sending[l]:T.send[l]),
    h('button',{type:'button',class:'link',on:{click:()=>{m.open=false;c.rerender();}}},T.cancel[l])));
 }
 return Object.freeze({T,payload,part});
});
