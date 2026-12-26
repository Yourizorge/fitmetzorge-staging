'use strict';
// youri_coach_v1/melden.cjs: "Meld dit antwoord" (eis van Google voor AI-antwoorden, 2026-12-26). Het lid meldt één tekst van
// Youri AI met een reden; de melding staat in het eigen document van het lid (dus mee in download en verwijderen) en Youri ziet hem
// op zijn dashboard. Alleen wat het lid zelf meldt wordt zichtbaar voor Youri, nooit de rest van het gesprek.
const OPS=Object.freeze(['ai_meld']),OWNER_OPS=Object.freeze(['owner_ai_meldingen','owner_ai_melding_klaar']);
const BRONNEN=Object.freeze(['chat','voorstel','weekupdate','fotocheck','maaltijd']),REDENEN=Object.freeze(['gevaarlijk','fout','ongepast','anders']);
const PER_DAG=20,MAX_OPEN=40,DAY=86400000,MAX=2000,NOTE=500;
const exact=(x,keys)=>!!x&&typeof x==='object'&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const refused=code=>({ok:false,code});
function create({store,ownerActor,nameFor=()=>null,now=()=>Date.now()}){
 async function change(key,build){
  for(let i=0;i<4;i++){const d=await store.load(key),m=build(d);if(!m.length)return d;
   try{await store.apply(key,d.revision,m);return await store.load(key);}catch(e){if(e.message!=='store_conflict'||i===3)throw e;}}
 }
 async function meld(actor,i){
  if(!exact(i,['bron','reden','tekst','note'])||!BRONNEN.includes(i.bron)||!REDENEN.includes(i.reden)||typeof i.tekst!=='string'||!i.tekst.trim()||typeof i.note!=='string'||i.note.length>NOTE)return refused('request_invalid');
  const at=now();let full=false;
  await change(actor,d=>{
   const l=d.ai_meldingen||[];
   if(l.filter(x=>x.at>at-DAY).length>=PER_DAG||l.filter(x=>x.status==='open').length>=MAX_OPEN){full=true;return [];}
   return [{op:'ai_meld_put',record:{id:'am-'+at.toString(36)+'-'+(d.revision+1).toString(36),at,bron:i.bron,reden:i.reden,tekst:i.tekst.trim().slice(0,MAX),note:i.note.trim(),status:'open'}}];});
  return full?refused('rate_limited'):{ok:true};
 }
 async function list(){
  const items=[];
  for(const {key,doc} of await store.list())for(const m of doc.ai_meldingen||[])items.push({member:key,name:nameFor(key)||'Lid',...m});
  items.sort((a,b)=>(a.status==='open'?0:1)-(b.status==='open'?0:1)||b.at-a.at);
  return {ok:true,open:items.filter(x=>x.status==='open').length,items:items.slice(0,100)};
 }
 async function handle(actor,body){
  const op=body?.operation,i=body?.input??{}; // de app stuurt {workspace,version,operation,input}
  try{
   if(op==='ai_meld')return await meld(actor,i);
   if(!OWNER_OPS.includes(op))return refused('request_invalid');
   if(actor!==ownerActor)return refused('owner_only');
   if(op==='owner_ai_meldingen')return await list();
   if(!exact(i,['member','id'])||typeof i.member!=='string'||typeof i.id!=='string')return refused('request_invalid');
   await change(i.member,d=>(d.ai_meldingen||[]).some(x=>x.id===i.id&&x.status==='open')?[{op:'ai_meld_klaar',id:i.id}]:[]);
   return await list();
  }catch{return refused('store_unavailable');}
 }
 return Object.freeze({OPS:Object.freeze([...OPS,...OWNER_OPS]),handle});
}
module.exports=Object.freeze({create,OPS,OWNER_OPS,BRONNEN,REDENEN});
