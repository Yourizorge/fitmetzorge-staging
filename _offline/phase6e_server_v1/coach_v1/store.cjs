'use strict';
// Storage contract for coach_v1 (LOCAL durable app): one JSON document per TRAINER
// (key = trainer uuid) with that trainer's relations, consent, private notes, history
// and dashboard snoozes. A trainer only ever loads its own document (isolation).
// The PostgreSQL driver (coach_v1/coach_store.py, pipe tag {"coach":1}) stores whole
// documents and also answers the consent-checked member_view.
const R=require('./rules.cjs');
const KEY=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY=86400000;
const LIMITS=Object.freeze({relations:200,notes:200,events:500,snoozes:200});
const fail=code=>{throw Error(code);};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>=946684800000&&x<4133980800000;
const EVENTS=['pt_start','pt_end','consent_on','consent_off','note','payment','achievement'];

function empty(){return {revision:0,relations:{},snoozed:{}};}
const relation=()=>({active:false,since:null,consent:false,consent_at:null,notes:[],events:[]});

function check(m){
 if(!m||typeof m!=='object')fail('mutation_invalid');
 const ok=(()=>{switch(m.op){
  case 'relation_sync':return exact(m,['op','member','active','at'])&&KEY.test(m.member)&&typeof m.active==='boolean'&&ms(m.at);
  case 'consent':return exact(m,['op','member','on','at'])&&KEY.test(m.member)&&typeof m.on==='boolean'&&ms(m.at);
  case 'note_put':return exact(m,['op','member','note'])&&KEY.test(m.member)&&exact(m.note,['id','at','edited_at','text'])&&id(m.note.id)&&ms(m.note.at)&&m.note.edited_at===null&&R.noteOk(m.note.text);
  case 'note_edit':return exact(m,['op','member','id','text','at'])&&KEY.test(m.member)&&id(m.id)&&R.noteOk(m.text)&&ms(m.at);
  case 'note_delete':return exact(m,['op','member','id'])&&KEY.test(m.member)&&id(m.id);
  case 'event_add':return exact(m,['op','member','event'])&&KEY.test(m.member)&&exact(m.event,['at','kind','text'])&&ms(m.event.at)&&EVENTS.includes(m.event.kind)&&typeof m.event.text==='string'&&m.event.text.length<=200;
  case 'snooze':return exact(m,['op','key','until'])&&id(m.key)&&ms(m.until);
  case 'unsnooze':return exact(m,['op','key'])&&id(m.key);
  case 'sim_shift':return exact(m,['op','ms'])&&Number.isSafeInteger(m.ms)&&m.ms>0;
  default:return false;
 }})();
 if(!ok)fail('mutation_invalid');
}
const push=(list,x,max)=>{if(list.length>=max)list.shift();list.push(x);};
const event=(r,at,kind,text='')=>push(r.events,{at,kind,text},LIMITS.events);

// Pure: returns the next document.
function apply(doc,key,mutations){
 if(!KEY.test(key))fail('request_invalid');
 if(!Array.isArray(mutations)||!mutations.length||mutations.length>50)fail('mutation_invalid');
 const s=structuredClone(doc);
 const rel=member=>s.relations[member]||fail('not_found');
 for(const m of mutations){
  check(m);
  switch(m.op){
   case 'relation_sync':{
    let r=s.relations[m.member];
    if(!r){if(Object.keys(s.relations).length>=LIMITS.relations)fail('store_capacity');if(!m.active)break;r=s.relations[m.member]=relation();}
    if(r.active!==m.active){r.active=m.active;if(m.active){r.since=m.at;event(r,m.at,'pt_start');}else{event(r,m.at,'pt_end');
     // Consent belongs to this PT period: a restart asks again.
     if(r.consent){r.consent=false;r.consent_at=null;event(r,m.at,'consent_off');}}}
    break;}
   case 'consent':{const r=rel(m.member);if(r.consent!==m.on){r.consent=m.on;r.consent_at=m.on?m.at:null;event(r,m.at,m.on?'consent_on':'consent_off');}break;}
   case 'note_put':{const r=rel(m.member);if(r.notes.some(n=>n.id===m.note.id))fail('store_conflict');if(r.notes.length>=LIMITS.notes)fail('store_capacity');r.notes.push({...m.note});break;}
   case 'note_edit':{const n=rel(m.member).notes.find(x=>x.id===m.id)||fail('not_found');n.text=m.text;n.edited_at=m.at;break;}
   case 'note_delete':{const r=rel(m.member);if(!r.notes.some(n=>n.id===m.id))fail('not_found');r.notes=r.notes.filter(n=>n.id!==m.id);break;}
   case 'event_add':event(rel(m.member),m.event.at,m.event.kind,m.event.text);break;
   case 'snooze':{const now=m.until-R.SNOOZE_MS; // expired snoozes are dropped first
    for(const [k,u] of Object.entries(s.snoozed))if(u<=now)delete s.snoozed[k];
    if(!s.snoozed[m.key]&&Object.keys(s.snoozed).length>=LIMITS.snoozes)fail('store_capacity');s.snoozed[m.key]=m.until;break;}
   case 'unsnooze':delete s.snoozed[m.key];break;
   case 'sim_shift':
    for(const k of Object.keys(s.snoozed))s.snoozed[k]-=m.ms;
    for(const r of Object.values(s.relations)){
     if(r.since!==null)r.since-=m.ms;if(r.consent_at!==null)r.consent_at-=m.ms;
     for(const e of r.events)e.at-=m.ms;
     for(const n of r.notes){n.at-=m.ms;if(n.edited_at!==null)n.edited_at-=m.ms;}
    }
    break;
  }
 }
 s.revision=doc.revision+1;
 return s;
}

function memory(){
 const docs=new Map();
 return Object.freeze({kind:'process_memory',
  async load(key){if(!KEY.test(key))fail('request_invalid');return structuredClone(docs.get(key)||empty());},
  async apply(key,revision,mutations){
   const current=docs.get(key)||empty();if(current.revision!==revision)fail('store_conflict');
   const next=apply(current,key,mutations);docs.set(key,next);return next.revision;},
  async list(){return [...docs.entries()].map(([key,doc])=>({key,doc:structuredClone(doc)}));}
 });
}
// call(request) -> Promise<reply>; requests as in coach_v1/coach_store.py.
function remote(call){
 if(typeof call!=='function')fail('store_transport');
 const need=r=>{if(!r||r.ok!==true)fail(r?.code==='store_conflict'?'store_conflict':'store_unavailable');return r;};
 const load=async key=>{if(!KEY.test(key))fail('request_invalid');const r=need(await call({op:'load',key}));return r.doc?{...empty(),...r.doc}:empty();};
 return Object.freeze({kind:'postgresql',load,
  async apply(key,revision,mutations){
   const current=await load(key);if(current.revision!==revision)fail('store_conflict');
   const next=apply(current,key,mutations);need(await call({op:'put',key,revision,doc:next}));return next.revision;},
  async list(){return need(await call({op:'list'})).docs.map(d=>({key:d.key,doc:{...empty(),...d.doc}}));},
  // Consent-checked projection of a member's own app data (checked again in Python).
  async memberView(trainer,member){const r=await call({op:'member_view',trainer,member});
   if(!r)fail('store_unavailable');return r.ok?{ok:true,view:r.view}:{ok:false,code:r.code};}
 });
}
module.exports=Object.freeze({KEY,DAY,LIMITS,EVENTS,empty,check,apply,memory,remote});
