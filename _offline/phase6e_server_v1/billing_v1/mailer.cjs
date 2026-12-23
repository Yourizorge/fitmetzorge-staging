'use strict';
// Billing mails by e-mail (juridische check: the terms promise a confirmation of cancelling and
// withdrawing, and a reminder before a yearly renewal). The app's login mails go through Supabase
// Auth (its SMTP is Brevo); that route cannot send our own mails, so this is a small sender for
// Brevo's transactional API (no npm package).
// - On only when FMZ_BREVO_API_KEY and FMZ_MAIL_FROM are both set AND the company details for the
//   footer (FMZ_COMPANY_KVK, FMZ_COMPANY_ADRES; review r7) are filled in; otherwise the mails stay in
//   the local outbox (Beheer) as before. describe() is the start-up line; it never shows the key or values.
// - Only member mails with a language (written since this change) and at most 3 days old are sent:
//   switching it on never mails an old backlog. Owner mails stay in the app.
// - At most once: a mail is claimed in the store ('sending') before the send; a failure is retried
//   (3 tries in all). Logs never show a full e-mail address.
// - No health data: billing mails only hold plan, dates and amounts.

// KvK-nummer en vestigingsadres (wettelijk verplicht in de voettekst) komen uit FMZ_COMPANY_KVK en FMZ_COMPANY_ADRES
// (review r7). Leeg of nog een invul-tekst ("[... INVULLEN]"): placeholder, dan gaan er geen echte mails uit.
const PLACEHOLDER={kvk:'[KVK-NUMMER INVULLEN]',address:'[VESTIGINGSADRES INVULLEN]'};
const filled=v=>{const t=String(v??'').trim();return t&&!/[\[\]]|invullen/i.test(t)?t:null;};
function companyFrom(env=process.env){
 const kvk=filled(env.FMZ_COMPANY_KVK),address=filled(env.FMZ_COMPANY_ADRES);
 return Object.freeze({name:'FitMetZorge',owner:'Youri Zorge',kvk:kvk||PLACEHOLDER.kvk,address:address||PLACEHOLDER.address,email:'info@fitmetzorge.com',placeholder:!kvk||!address});
}
const COMPANY=companyFrom(process.env); // the details at start-up (tests: placeholder)
const BREVO_URL='https://api.brevo.com/v3/smtp/email';
const MAX_AGE_MS=3*86400000,MAX_TRIES=3;
const EMAIL=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const LANGS=['nl','en','de'];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function parseFrom(raw){
 const v=String(raw||'').trim();if(!v)return null;
 const m=/^(.*?)\s*<([^<>]+)>$/.exec(v);
 const email=(m?m[2]:v).trim(),name=(m?m[1].replace(/^"|"$/g,'').trim():'')||COMPANY.name;
 return EMAIL.test(email)?{email,name}:null;
}
function config(env=process.env){
 const apiKey=String(env.FMZ_BREVO_API_KEY||'').trim();
 if(!apiKey)return {mode:'off',reason:'geen sleutel'};
 const from=parseFrom(env.FMZ_MAIL_FROM);
 if(!from)return {mode:'off',reason:'geen geldige FMZ_MAIL_FROM'};
 const company=companyFrom(env);
 if(company.placeholder)return {mode:'off',reason:'bedrijfsgegevens nog niet ingevuld'};
 return {mode:'brevo',apiKey,from,company};
}
function describe(env=process.env){
 const c=config(env);return c.mode==='brevo'?'billingmails: echt (Brevo)':'billingmails: uit ('+c.reason+')';
}
function mask(email){
 if(typeof email!=='string'||!email.includes('@'))return '(geen adres)';
 const [user,domain]=email.split('@');return user.slice(0,2)+'***@'+domain.split('.')[0].slice(0,2)+'***';
}

const FOOT={
 nl:{bye:'Groeten,\nYouri van FitMetZorge',why:'Je krijgt deze e-mail over je account of abonnement in de FitMetZorge-app. Vragen? Beantwoord deze e-mail of mail naar '+COMPANY.email+'.',kvk:'KvK'},
 en:{bye:'Best wishes,\nYouri from FitMetZorge',why:'You receive this e-mail about your account or subscription in the FitMetZorge app. Questions? Reply to this e-mail or write to '+COMPANY.email+'.',kvk:'Chamber of Commerce (KvK)'},
 de:{bye:'Viele Grüße,\nYouri von FitMetZorge',why:'Du bekommst diese E-Mail zu deinem Konto oder Abo in der FitMetZorge-App. Fragen? Antworte auf diese E-Mail oder schreib an '+COMPANY.email+'.',kvk:'Handelsregister (KvK)'}
};
// {subject, body (plain text, lines), lang} -> {subject, text, html}
function render({subject,body,lang},co=COMPANY){
 const f=FOOT[LANGS.includes(lang)?lang:'nl'];
 const company=[co.name+' · '+co.owner,f.kvk+' '+co.kvk,co.address,co.email];
 const text=String(body)+'\n\n'+f.bye+'\n\n--\n'+company.join('\n')+'\n'+f.why;
 const p=t=>'<p style="margin:0 0 14px">'+esc(t).replace(/\n/g,'<br>')+'</p>';
 const html='<!DOCTYPE html><html lang="'+(LANGS.includes(lang)?lang:'nl')+'"><head><meta charset="utf-8"><title>'+esc(subject)+'</title></head>'+
  '<body style="margin:0;padding:24px;background:#F7F8F6;color:#23414F;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5">'+
  '<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:24px">'+
  '<p style="margin:0 0 18px;font-weight:bold;color:#30566A">'+esc(COMPANY.name)+'</p>'+
  String(body).split('\n').map(p).join('')+p(f.bye)+
  '<hr style="border:0;border-top:1px solid #C9DAE1;margin:20px 0">'+
  '<p style="margin:0 0 8px;font-size:13px;color:#5b6b73">'+company.map(esc).join('<br>')+'</p>'+
  '<p style="margin:0;font-size:13px;color:#5b6b73">'+esc(f.why)+'</p></div></body></html>';
 return {subject:String(subject),text,html};
}

// Brevo transactional API. request(url,init) -> {status, text()} (fetch-like; injected in tests).
function brevo({apiKey,from,company=COMPANY,request=(url,init)=>fetch(url,init)}){
 return async function send({to,subject,text,html,tag}){
  // Never a real mail with a placeholder KvK or address in the footer (review r7).
  if(!company||company.placeholder)throw Error('company_missing');
  const res=await request(BREVO_URL,{method:'POST',headers:{'api-key':apiKey,'content-type':'application/json',accept:'application/json'},
   body:JSON.stringify({sender:from,to:[{email:to}],replyTo:{email:COMPANY.email,name:COMPANY.name},subject,textContent:text,htmlContent:html,
    ...(tag?{tags:['billing',tag]}:{})}),signal:AbortSignal.timeout(15000)});
  // The answer may echo the address: it is never put in the error.
  if(!res||res.status<200||res.status>=300)throw Error('brevo_'+(res?.status||'geen_antwoord'));
  return {ok:true};
 };
}
// From the environment: the Brevo sender, or null (off).
function senderFromEnv(env=process.env,request){
 const c=config(env);return c.mode==='brevo'?brevo({apiKey:c.apiKey,from:c.from,company:c.company,...(request?{request}:{})}):null;
}

// A plain Brevo sender for our own mails to ourselves (contact_v1: website forms to info@). Needs only the key and
// the sender (no company footer: the mail goes to FitMetZorge itself). replyTo: the person who filled in the form.
function rawSenderFromEnv(env=process.env,request=(url,init)=>fetch(url,init)){
 const apiKey=String(env.FMZ_BREVO_API_KEY||'').trim(),from=parseFrom(env.FMZ_MAIL_FROM);
 if(!apiKey||!from)return null;
 return async function send({to,subject,text,html,replyTo,tag}){
  const res=await request(BREVO_URL,{method:'POST',headers:{'api-key':apiKey,'content-type':'application/json',accept:'application/json'},
   body:JSON.stringify({sender:from,to:[{email:to}],...(replyTo?{replyTo}:{}),subject,textContent:text,htmlContent:html,...(tag?{tags:[tag]}:{})}),
   signal:AbortSignal.timeout(15000)});
  // The answer may echo an address: it is never put in the error.
  if(!res||res.status<200||res.status>=300)throw Error('brevo_'+(res?.status||'geen_antwoord'));
  return {ok:true};
 };
}

// Sends the stored member mails of the billing documents. send=null: off (outbox only).
// company: the footer details (default from the environment at start-up).
function createDelivery({store,send=null,emailFor=()=>null,now=()=>Date.now(),log=line=>console.log(line),company=COMPANY}){
 const say=line=>{try{log(line);}catch{}};
 const due=(m,t)=>m.to==='member'&&LANGS.includes(m.lang)&&t-m.at<=MAX_AGE_MS&&(!m.delivery||m.delivery.status==='failed'&&m.delivery.tries<MAX_TRIES);
 const busy=new Set(),running=new Set();
 async function mark(actor,id,status){
  for(let i=0;i<3;i++){const st=await store.load(actor);
   try{await store.apply(actor,st.revision,[{op:'mail_status',id,status,at:now()}]);return true;}catch(e){if(e.message!=='store_conflict')throw e;}}
  return false;
 }
 async function one(actor,id){
  const key=actor+'\u0000'+id;if(busy.has(key))return;busy.add(key);
  try{
   // Claim first: whoever stores 'sending' sends; a second run (or server) sees it and stops.
   let mail=null;
   for(let i=0;i<3&&!mail;i++){const st=await store.load(actor),m=st.mails.find(x=>x.id===id);if(!m||!due(m,now()))return;
    try{await store.apply(actor,st.revision,[{op:'mail_status',id,status:'sending',at:now()}]);mail=m;}catch(e){if(e.message!=='store_conflict')throw e;}}
   if(!mail)return;
   let to=null;try{to=await emailFor(actor);}catch{}
   if(typeof to!=='string'||!EMAIL.test(to)){await mark(actor,id,'skipped');say('billingmails: niet verstuurd ('+mail.kind+'): geen e-mailadres bekend');return;}
   try{await send({to,tag:mail.kind,...render({subject:mail.subject,body:mail.body,lang:mail.lang},company)});await mark(actor,id,'sent');}
   catch(e){await mark(actor,id,'failed').catch(()=>{});
    say('billingmails: versturen mislukt ('+mail.kind+', '+mask(to)+'): '+String(e?.message||'fout').replace(/[^\w .:-]/g,'').slice(0,60));}
  }finally{busy.delete(key);}
 }
 async function deliver(actor){
  if(!send)return;
  const st=await store.load(actor),t=now();
  for(const m of st.mails)if(due(m,t))await one(actor,m.id).catch(e=>say('billingmails: fout ('+String(e?.message||'').slice(0,40)+')'));
 }
 async function deliverAll(){
  if(!send)return;
  for(const {actor} of await store.list())await deliver(actor).catch(()=>{});
 }
 // Right after a mail is stored (cancel, withdraw, webhook): never delays the member's answer.
 function kick(actor){
  if(!send)return Promise.resolve();
  const p=deliver(actor).catch(()=>{}).finally(()=>running.delete(p));running.add(p);return p;
 }
 const idle=()=>Promise.all([...running]);
 return Object.freeze({mode:send?'brevo':'off',deliver,deliverAll,kick,idle});
}

module.exports=Object.freeze({COMPANY,companyFrom,BREVO_URL,MAX_AGE_MS,MAX_TRIES,config,describe,mask,render,brevo,senderFromEnv,rawSenderFromEnv,createDelivery});
