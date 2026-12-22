'use strict';
// Afspraak verzetten (wens-meldingen, approved by Youri 2026-12-22). A PT client asks to move one planned appointment:
// 1-3 proposed times + a short message. Nothing changes until Youri decides in his PT overview:
//  - Accepteren: the appointment moves to the chosen time through the normal agenda update (coach_v1 agenda_update),
//    which also tells the client ("Afspraak verzet");
//  - Afwijzen: with a reason in Youri's own words; the client gets a notice that the appointment stays.
// The request lives in the client's own member document (member_v1 ops verzet_put / verzet_state).
const S=require('../member_v1/store.cjs'),G=require('./agenda.cjs');
const MEMBER_OPS=Object.freeze(['verzet_mijn','verzet_vraag','verzet_intrekken']),OWNER_OPS=Object.freeze(['verzet_lijst','verzet_accepteer','verzet_afwijzen']);
const OPS=Object.freeze([...MEMBER_OPS,...OWNER_OPS]);
const LANGS=['nl','en','de'],DAY=864e5,MAX_OPEN=5,AHEAD_DAYS=62,SHOW_DAYS=14;
const T={stays:{title:['Je afspraak blijft staan','Your appointment stays as planned','Dein Termin bleibt bestehen'],
 body:['Youri kan je {type} van {day} om {time} niet verzetten. {reason}','Youri can\'t move your {type} on {day} at {time}. {reason}','Youri kann deinen Termin {type} am {day} um {time} nicht verschieben. {reason}']}};
const li=l=>Math.max(0,LANGS.indexOf(l));
const fill=(s,v)=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const refused=code=>({ok:false,code});
const dayLabel=(d,lang)=>new Intl.DateTimeFormat(['nl-NL','en-GB','de-DE'][li(lang)],{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
const list=d=>Array.isArray(d?.verzet)?d.verzet:[];
const shown=x=>({id:x.id,appt:x.appt,date:x.date,time:x.time,type:x.type,options:x.options.map(o=>({...o})),note:x.note,at:x.at,status:x.status,reason:x.reason,chosen:x.chosen,decided:x.decided});

function create({store,agendaMine=async()=>[],ownerRows=async()=>[],move=async()=>({ok:false}),notice=async()=>{},isPt=async()=>false,clients=async()=>[],
 nameFor=()=>null,langFor=()=>'nl',ownerActor,now=()=>Date.now()}){
 const lang=a=>{const l=langFor(a);return LANGS.includes(l)?l:'nl';};
 const name=m=>{const s=String(nameFor(m)||'').trim();if(!s)return 'Lid';const b=s.includes('@')?s.split('@')[0]:s;return b.charAt(0).toUpperCase()+b.slice(1);};
 async function write(actor,build){
  for(let i=0;;i++){const d=await store.load(actor),muts=build(d);if(!muts.length)return false;
   try{await store.apply(actor,d.revision,muts);return true;}catch(e){if(e.message!=='store_conflict'||i>=2)throw e;}}
 }
 const queues=new Map();
 const serial=(key,fn)=>{const p=(queues.get(key)||Promise.resolve()).then(fn,fn);const tail=p.catch(()=>{});queues.set(key,tail);
  tail.then(()=>{if(queues.get(key)===tail)queues.delete(key);});return p;};
 const future=(o,t)=>G.validDate(o?.date)&&G.validTime(o?.time)&&G.startMs(o.date,o.time)>t;

 async function mine(actor){
  const d=await store.load(actor),t=now();
  return {ok:true,requests:list(d).filter(x=>x.status==='open'||x.decided&&t-x.decided<SHOW_DAYS*DAY).map(shown)};
 }
 async function ask(actor,input){
  if(!exact(input,['appt','options','note'])||typeof input.appt!=='string'||!Array.isArray(input.options)||typeof input.note!=='string')return refused('request_invalid');
  if(await isPt(actor).then(x=>x===true,()=>false)!==true)return refused('pt_only');
  const t=now(),note=input.note.trim(),options=input.options.map(o=>exact(o,['date','time'])?{date:o.date,time:o.time}:null);
  if(!options.length||options.length>3||options.some(o=>!o)||note.length>500)return refused('request_invalid');
  const rows=await agendaMine(actor),a=rows.find(r=>r.id===input.appt);
  if(!a||a.status!=='planned'||!future(a,t))return refused('not_found');
  const last=t+AHEAD_DAYS*DAY;
  if(options.some(o=>!future(o,t)||G.startMs(o.date,o.time)>last))return refused('option_invalid');
  if(options.some(o=>o.date===a.date&&o.time===a.time)||new Set(options.map(o=>o.date+' '+o.time)).size!==options.length)return refused('option_invalid');
  return serial(actor,async()=>{
   const d=await store.load(actor);
   if(list(d).some(x=>x.appt===a.id&&x.status==='open'))return refused('already_open');
   if(list(d).filter(x=>x.status==='open').length>=MAX_OPEN)return refused('too_many');
   const record={id:'vz'+t.toString(36)+Math.random().toString(36).slice(2,6),appt:a.id,date:a.date,time:a.time,type:String(a.type).slice(0,40),
    options:options.sort((x,y)=>(x.date+x.time).localeCompare(y.date+y.time)),note,at:t,status:'open',reason:null,chosen:null,decided:null};
   await write(actor,()=>[{op:'verzet_put',record}]);
   return {...await mine(actor),id:record.id};
  });
 }
 async function withdraw(actor,input){
  if(!exact(input,['id'])||typeof input.id!=='string')return refused('request_invalid');
  return serial(actor,async()=>{
   const ok=await write(actor,d=>list(d).some(x=>x.id===input.id&&x.status==='open')?[{op:'verzet_state',id:input.id,to:'withdrawn',reason:null,chosen:null,at:now()}]:[]);
   return ok?await mine(actor):refused('not_found');
  });
 }
 // Owner: every open request of his PT clients, with whether the appointment is still as it was.
 async function openList(){
  const out=[];
  for(const c of await clients()){
   if(!c||!S.KEY.test(String(c.member)))continue;
   const d=await store.load(c.member).catch(()=>null),open=list(d).filter(x=>x.status==='open');if(!open.length)continue;
   let rows=[];try{rows=await ownerRows(c.member,open.map(x=>x.date));}catch{rows=[];}
   for(const x of open){const a=rows.find(r=>r.id===x.appt);
    out.push({member:c.member,name:name(c.member),...shown(x),changed:!a||a.status!=='planned'||a.date!==x.date||a.time!==x.time});}
  }
  return {ok:true,open:out.sort((a,b)=>a.at-b.at)};
 }
 async function accept(input){
  if(!exact(input,['member','id','keuze'])||!S.KEY.test(String(input.member))||typeof input.id!=='string'||![0,1,2].includes(input.keuze))return refused('request_invalid');
  return serial(input.member,async()=>{
   const d=await store.load(input.member),x=list(d).find(y=>y.id===input.id);
   if(!x||x.status!=='open')return refused('not_found');
   const o=x.options[input.keuze];if(!o)return refused('request_invalid');
   if(!future(o,now()))return refused('option_past');
   const a=(await ownerRows(input.member,[x.date])).find(r=>r.id===x.appt);
   if(!a||a.status!=='planned'||a.date!==x.date||a.time!==x.time)return refused('appt_changed');
   const r=await move({id:a.id,revision:a.revision,date:o.date,time:o.time}).catch(()=>refused('store_unavailable'));
   if(!r?.ok)return refused(r?.code||'store_unavailable');
   await write(input.member,doc=>list(doc).some(y=>y.id===x.id&&y.status==='open')?[{op:'verzet_state',id:x.id,to:'accepted',reason:null,chosen:input.keuze,at:now()}]:[]);
   return {ok:true,date:o.date,time:o.time};
  });
 }
 async function reject(input){
  if(!exact(input,['member','id','reden'])||!S.KEY.test(String(input.member))||typeof input.id!=='string'||typeof input.reden!=='string')return refused('request_invalid');
  const reason=input.reden.trim();if(!reason||reason.length>300)return refused('reason_required');
  return serial(input.member,async()=>{
   let x=null;
   const ok=await write(input.member,d=>{x=list(d).find(y=>y.id===input.id&&y.status==='open')||null;return x?[{op:'verzet_state',id:x.id,to:'rejected',reason,chosen:null,at:now()}]:[];});
   if(!ok)return refused('not_found');
   const l=lang(input.member),i=li(l);
   await notice(input.member,{key:'verzet-'+x.id,title:T.stays.title[i],body:fill(T.stays.body[i],{type:x.type,day:dayLabel(x.date,l),time:x.time,reason}).slice(0,400)}).catch(()=>{});
   return {ok:true};
  });
 }
 async function handle(actor,body){
  const op=body?.operation,input=body?.input??{};
  if(!OPS.includes(op)||!S.KEY.test(String(actor)))return refused('request_invalid');
  try{
   if(OWNER_OPS.includes(op)){
    if(actor!==ownerActor)return refused('owner_only');
    if(op==='verzet_lijst')return exact(input,[])?await openList():refused('request_invalid');
    return op==='verzet_accepteer'?await accept(input):await reject(input);
   }
   if(actor===ownerActor)return refused('members_only');
   if(op==='verzet_mijn')return exact(input,[])?await mine(actor):refused('request_invalid');
   return op==='verzet_vraag'?await ask(actor,input):await withdraw(actor,input);
  }catch(e){return refused(e.message==='store_conflict'?'store_conflict':'store_unavailable');}
 }
 return Object.freeze({OPS,MEMBER_OPS,OWNER_OPS,handle,openList});
}
module.exports=Object.freeze({create,OPS,MEMBER_OPS,OWNER_OPS,T});
