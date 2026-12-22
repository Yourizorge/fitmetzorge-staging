'use strict';
// 9D: apply a migration plan through the app's own owner operations, and undo it.
// The receipt records every step that succeeded (and the ids it made), so a second apply
// skips what is done and undo reverses exactly that. LOCAL app only (127.0.0.1).
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const P=require('./plan.cjs');

async function must(call,op,body){const r=await call(op,body);if(!r||r.ok!==true)throw Error(op+': '+(r&&r.code||'failed'));return r;}

async function apply(plan,call,receipt,save=()=>{}){
 for(const c of plan.clients)for(const [i,s] of c.steps.entries()){
  const key=c.appfmzId+':'+i;if(receipt[key])continue;
  let done={kind:s.kind,actor:s.actor};
  if(s.kind==='grant_ai')done.grantId=(await must(call,'owner_grant',{actor:s.actor,tier:'ai',end:null,reason:'Gratis van Youri'})).grantId;
  else if(s.kind==='pt_add')done.grantId=(await must(call,'owner_pt_add',{actor:s.actor,end:null,migration:true})).grantId;
  else if(s.kind==='consent')await must(call,'coach_consent_import',{member:s.actor});
  else if(s.kind==='geld_client'){
   const record={actor:s.actor,name:s.name,address:'',email:s.email,package:s.package};
   done.clientId=(await must(call,'geld_client_save',{record})).id;done.name=s.name;done.email=s.email;}
  else if(s.kind==='note')done.noteId=(await must(call,'coach_note_add',{member:s.actor,text:s.text})).id;
  else throw Error('step');
  receipt[key]=done;save(receipt);
 }
 return receipt;
}

async function undo(receipt,call,save=()=>{}){
 for(const key of Object.keys(receipt).reverse()){
  const d=receipt[key];
  if(d.kind==='note')await must(call,'coach_note_delete',{member:d.actor,id:d.noteId});
  else if(d.kind==='geld_client'){
   const g=await must(call,'geld_read',{period:{kind:'year',year:Number(new Date().getFullYear())},side:'all'});
   for(const dr of g.drafts||[])if(dr.client===d.clientId)await must(call,'geld_invoice_delete',{id:dr.id});
   await must(call,'geld_client_save',{record:{id:d.clientId,actor:d.actor,name:d.name,address:'',email:d.email,package:null}});}
  else if(d.kind==='grant_ai'||d.kind==='pt_add')await must(call,'owner_revoke',{actor:d.actor,grantId:d.grantId});
  // consent: revoking Personal Coaching ends the relation, which clears consent.
  delete receipt[key];save(receipt);
 }
 return receipt;
}

// ---- CLI (local app only) ----
function localApi(base){
 const u=new URL(base);if(u.hostname!=='127.0.0.1')throw Error('local_only');
 let cookie='',csrf='';
 const req=async(method,url,body)=>{const h={Origin:base};if(cookie)h.Cookie=cookie;if(body)h['Content-Type']='application/json';if(csrf)h['X-CSRF']=csrf;
  const r=await fetch(base+url,{method,headers:h,body:body?JSON.stringify(body):undefined});
  const sc=r.headers.get('set-cookie');if(sc)cookie=sc.split(';')[0];return r.json().catch(()=>null);};
 return {async login(){await req('POST','/api/login',{email:'youri@example.invalid',password:'fixture-only'}); // public local fixture owner
   const t=await req('GET','/api/today');if(!t||!t.csrf)throw Error('login_failed');csrf=t.csrf;},
  call:(op,body)=>req('POST','/api/extensions',{operation:op,...body})};
}
const readJson=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const writeJson=(f,v)=>fs.writeFileSync(f,JSON.stringify(v,null,1)+'\n','utf8');
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(Date.now());

async function main([cmd,...a]){
 const base=process.env.FMZ_BASE||'http://127.0.0.1:18780';
 if(cmd==='prepare'){ // prepare <extract.json> <decisions.json> <outdir>
  const [extract,decisions,out]=a,planFile=path.join(out,'plan.json');
  if(fs.existsSync(planFile))throw Error('plan_exists: '+planFile);
  const plan=P.buildPlan(readJson(extract),readJson(decisions),{newId:()=>crypto.randomUUID(),today:today()});
  writeJson(planFile,plan);writeJson(path.join(out,'lokale-accounts.json'),plan.accounts);
  console.log(JSON.stringify({plan:planFile,accounts:plan.accounts.length,clients:plan.clients.map(c=>c.decision)}));return;}
 if(cmd==='apply'||cmd==='undo'){ // apply <plan.json> <receipt.json> | undo <receipt.json>
  const api=localApi(base);await api.login();
  const rf=cmd==='apply'?a[1]:a[0],receipt=fs.existsSync(rf)?readJson(rf):{};
  const save=r=>writeJson(rf,r);
  if(cmd==='apply')await apply(readJson(a[0]),api.call,receipt,save);else await undo(receipt,api.call,save);
  console.log(JSON.stringify({[cmd]:'ok',steps_in_receipt:Object.keys(receipt).length}));return;}
 throw Error('usage: prepare|apply|undo');
}
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(String(e.message||e));process.exit(1);});
module.exports={apply,undo};
