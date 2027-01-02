'use strict';
// Storage contract for growth_v1 (LOCAL durable app). One JSON document per member
// (key = actor uuid) plus OWNER_DOC with the invite-code index {CODE: actor}.
// The mutation contract and its pure apply() live HERE only; the PostgreSQL driver
// (growth_v1/growth_store.py, reached over the backend's private stdin pipe, tag
// {"growth":1}) stores whole documents with an optimistic revision check.
const OWNER_DOC='__owner__';
const KEY=/^(__owner__|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const DAY=86400000;
const LIMITS=Object.freeze({days:2000,rewards:200,codes:100000});
const fail=code=>{throw Error(code);};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>=946684800000&&x<4133980800000;
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x+'T00:00:00Z'));
const code=x=>typeof x==='string'&&/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(x);
const actorId=x=>typeof x==='string'&&KEY.test(x)&&x!==OWNER_DOC;
const intOrNull=(x,min,max)=>x===null||Number.isSafeInteger(x)&&x>=min&&x<=max;
const REWARD=['id','kind','step','percent','form','cents','days','status','at','used_at','friend'];

function emptyMember(){return {revision:0,code:null,days:[],invited_by:null,invited_at:null,referral:null,rewards:[]};}
function emptyOwner(){return {revision:0,codes:{}};}
const empty=key=>key===OWNER_DOC?emptyOwner():emptyMember();

function check(m,owner){
 if(!m||typeof m!=='object')fail('mutation_invalid');
 const r=m.record;
 const ok=(()=>{
  if(owner)return m.op==='code_index'&&exact(m,['op','code','actor'])&&code(m.code)&&actorId(m.actor)
   ||m.op==='sim_shift'&&exact(m,['op','ms'])&&Number.isSafeInteger(m.ms)&&m.ms>0;
  switch(m.op){
   case 'code_put':return exact(m,['op','code'])&&code(m.code);
   case 'day_remove':
   case 'day_add':return exact(m,['op','day'])&&day(m.day);
   case 'invite_put':return exact(m,['op','by','at'])&&actorId(m.by)&&ms(m.at);
   case 'referral_status':return exact(m,['op','status','at'])&&['pending','valid','invalid'].includes(m.status)&&ms(m.at);
   case 'reward_put':return exact(m,['op','record'])&&exact(r,REWARD)&&id(r.id)&&['loyalty','referral_inviter','referral_friend'].includes(r.kind)
    &&intOrNull(r.step,1,10000)&&(r.percent===null||[25,50,100].includes(r.percent))&&['credit','extend','grant'].includes(r.form)
    &&intOrNull(r.cents,1,100000)&&intOrNull(r.days,1,366)&&r.status==='earned'&&ms(r.at)&&r.used_at===null&&(r.friend===null||actorId(r.friend));
   case 'reward_used':case 'reward_revoke':return exact(m,['op','id','at'])&&id(m.id)&&ms(m.at);
   case 'sim_shift':return exact(m,['op','ms'])&&Number.isSafeInteger(m.ms)&&m.ms>0;
   case 'privacy_wipe':return exact(m,['op']); // AVG: account deleted (privacy_v1)
   default:return false;
  }
 })();
 if(!ok)fail('mutation_invalid');
}

const shiftDay=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')-n*DAY).toISOString().slice(0,10);
// Pure: returns the next document. Throws store_conflict on a broken invariant.
function apply(doc,key,mutations){
 if(!KEY.test(key))fail('request_invalid');
 if(!Array.isArray(mutations)||!mutations.length||mutations.length>50)fail('mutation_invalid');
 const owner=key===OWNER_DOC,s=structuredClone(doc);
 for(const m of mutations){
  check(m,owner);const r=m.record?structuredClone(m.record):null;
  switch(m.op){
   case 'code_index':if(s.codes[m.code]&&s.codes[m.code]!==m.actor)fail('store_conflict');
    if(!s.codes[m.code]&&Object.keys(s.codes).length>=LIMITS.codes)fail('store_capacity');s.codes[m.code]=m.actor;break;
   case 'privacy_wipe':for(const k of Object.keys(s))delete s[k];Object.assign(s,emptyMember());break;
   case 'code_put':if(s.code&&s.code!==m.code)fail('store_conflict');s.code=m.code;break;
   case 'day_remove':s.days=s.days.filter(d=>d!==m.day);break;
   case 'day_add':if(!s.days.includes(m.day)){if(s.days.length>=LIMITS.days)s.days.shift();s.days.push(m.day);s.days.sort();}break;
   case 'invite_put':if(s.invited_by)fail('store_conflict');s.invited_by=m.by;s.invited_at=m.at;break;
   case 'referral_status':if(!s.invited_by)fail('store_conflict');s.referral={status:m.status,at:m.at};break;
   case 'reward_put':if(s.rewards.some(x=>x.id===r.id))fail('store_conflict');if(s.rewards.length>=LIMITS.rewards)fail('store_capacity');s.rewards.push(r);break;
   case 'reward_used':case 'reward_revoke':{const x=s.rewards.find(y=>y.id===m.id);if(!x||x.status!=='earned')fail('store_conflict');
    x.status=m.op==='reward_used'?'used':'revoked';x.used_at=m.at;break;}
   case 'sim_shift':
    if(owner)break;
    {const back=x=>Number.isSafeInteger(x)?x-m.ms:x,n=Math.floor(m.ms/DAY);
     if(n>0)s.days=s.days.map(d=>shiftDay(d,n));
     s.invited_at=back(s.invited_at);if(s.referral)s.referral.at=back(s.referral.at);
     for(const x of s.rewards){x.at=back(x.at);x.used_at=back(x.used_at);}}
    break;
  }
 }
 s.revision=doc.revision+1;
 return s;
}

function memory(){
 const docs=new Map();
 return Object.freeze({kind:'process_memory',
  async load(key){if(!KEY.test(key))fail('request_invalid');return structuredClone(docs.get(key)||empty(key));},
  async apply(key,revision,mutations){
   const current=docs.get(key)||empty(key);if(current.revision!==revision)fail('store_conflict');
   const next=apply(current,key,mutations);docs.set(key,next);return next.revision;},
  async list(){return [...docs.entries()].filter(([k])=>k!==OWNER_DOC).map(([key,doc])=>({key,doc:structuredClone(doc)}));}
 });
}
// call(request) -> Promise<reply>; requests as in growth_v1/growth_store.py.
function remote(call){
 if(typeof call!=='function')fail('store_transport');
 const need=r=>{if(!r||r.ok!==true)fail(r?.code==='store_conflict'?'store_conflict':'store_unavailable');return r;};
 const load=async key=>{if(!KEY.test(key))fail('request_invalid');const r=need(await call({op:'load',key}));return r.doc?{...empty(key),...r.doc}:empty(key);};
 return Object.freeze({kind:'postgresql',load,
  async apply(key,revision,mutations){
   const current=await load(key);if(current.revision!==revision)fail('store_conflict');
   const next=apply(current,key,mutations);need(await call({op:'put',key,revision,doc:next}));return next.revision;},
  async list(){return need(await call({op:'list'})).docs.filter(d=>d.key!==OWNER_DOC).map(d=>({key:d.key,doc:{...emptyMember(),...d.doc}}));}
 });
}
module.exports=Object.freeze({OWNER_DOC,KEY,LIMITS,empty,check,apply,memory,remote});
