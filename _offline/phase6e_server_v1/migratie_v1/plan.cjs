'use strict';
// 9D: turn a read-only appfmz extract plus Youri's per-client decision into a migration plan.
// Pure. Only what Youri chose goes over: no schema, no history, never a password.
// decisions: {appfmzId: 'ai_free' | 'pt'}. Clients without a decision stay behind.
const FORBIDDEN=new Set(['password','registered','encrypted_password','passwordHash']);
const DECISIONS=new Set(['ai_free','pt']);

function noPasswords(v){
 if(Array.isArray(v)){v.forEach(noPasswords);return;}
 if(v&&typeof v==='object')for(const [k,x] of Object.entries(v)){if(FORBIDDEN.has(k))throw Error('password_field');noPasswords(x);}
}
const firstOfNextMonth=day=>{const y=Number(day.slice(0,4)),m=Number(day.slice(5,7));
 return m===12?`${y+1}-01-01`:`${y}-${String(m+1).padStart(2,'0')}-01`;};

function buildPlan(extract,decisions,{newId,today}){
 if(!extract||!Array.isArray(extract.clients))throw Error('extract');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(today||''))throw Error('today');
 noPasswords(extract);
 const byId=new Map(extract.clients.map(c=>[c.appfmzId,c]));
 for(const [id,d] of Object.entries(decisions||{})){
  if(!byId.has(id))throw Error('unknown_client');
  if(!DECISIONS.has(d))throw Error('decision');
 }
 const accounts=[],clients=[];
 for(const c of extract.clients){
  const d=decisions[c.appfmzId];if(!d)continue;
  const name=String(c.name||'').trim(),email=String(c.email||'').trim().toLowerCase();
  if(!name||!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email))throw Error('contact');
  const actor=newId(),primary=newId();
  accounts.push({user:actor,primary,email,name});
  const steps=[];
  if(d==='ai_free')steps.push({kind:'grant_ai',actor});
  else{
   const b=c.billing;
   if(!b||b.enabled!==true||b.cycle!=='calendar_month'||!Number.isSafeInteger(b.amount_cents)||b.amount_cents<1||!String(b.package_label||'').trim())throw Error('package');
   steps.push({kind:'pt_add',actor},{kind:'consent',actor},
    {kind:'geld_client',actor,name,email,package:{text:String(b.package_label).trim().slice(0,120),price:b.amount_cents,cycle:'month',next:firstOfNextMonth(today)}});
   const goal=String(c.goal||'').trim();
   if(goal)steps.push({kind:'note',actor,text:('Doel uit appfmz: '+goal).slice(0,1000)});
  }
  clients.push({appfmzId:c.appfmzId,actor,decision:d,steps});
 }
 return {made:today,accounts,clients};
}
module.exports={buildPlan,firstOfNextMonth};
