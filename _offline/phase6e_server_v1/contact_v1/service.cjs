'use strict';
// contact_v1: the website's intake and sign-up forms (www.fitmetzorge.com) go through our own app
// server instead of FormSubmit (a US service). One mail to info@fitmetzorge.com via Brevo (EU),
// reply-to the sender. Nothing is stored: no database, no file; logs never hold the message or a full address.
// - Only JSON from the website origins (CORS preflight limited to them); strict fields and length caps; 8 KB body.
// - Spam without third parties: a honeypot field ('website') and a limit per client address plus a total cap
//   (protects the Brevo quota that the billing mails also use).
// - Mail off (no Brevo key/sender): 503 mail_off, so the site shows "mail ons op info@fitmetzorge.com".
const ORIGINS=Object.freeze(['https://www.fitmetzorge.com','https://fitmetzorge.com']);
const TO='info@fitmetzorge.com';
const BODY_LIMIT=8192;
const LIMITS=Object.freeze({perIp:5,windowMs:600000,total:60,totalMs:3600000});
const EMAIL=/^[^\s@<>()",;:\\]+@[^\s@<>()",;:\\]+\.[^\s@<>()",;:\\]+$/;
const PHONE=/^[0-9+()\-./ ]{6,30}$/;
// Single-line fields: no control characters at all. Text areas: line breaks and tabs allowed.
const LINE=/^[^\u0000-\u001f\u007f\u2028\u2029]*$/,TEXT=/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]*$/;

// field: [max, required, multi-line]
const FORMS=Object.freeze({
 intake:{label:'intake',subject:'Nieuwe intake-aanvraag via de website',fields:{
  naam:[100,true],email:[254,true],telefoon:[30,false],doel:[1000,true,true],opmerkingen:[2000,false,true]}},
 aanmelding:{label:'aanmelding',subject:'Nieuwe pakketaanmelding via de website',fields:{
  naam:[100,true],email:[254,true],telefoon:[30,false],pakket:[120,true],duur:[120,true],voorkeur:[120,false],doel:[1000,true,true]}}
});
const LABELS={naam:'Naam',email:'E-mailadres',telefoon:'Telefoonnummer',pakket:'Pakket',duur:'Duur / optie',voorkeur:'Voorkeur dag/tijd',
 doel:'Doel',opmerkingen:'Opmerkingen'};
// Fixed lines the old form sent as hidden fields: they are ours, so the server adds them (the client cannot change them).
const FIXED={
 intake:[['Aanvraag','Vrijblijvende intake; nog geen pakket gekozen']],
 aanmelding:[]
};
const TERMS=[['Betaalperiode pakketten','Iedere vier weken (28 dagen); 13 betaalperiodes per jaar; inclusief btw; voor nieuwe overeenkomsten'],
 ['Opzegtermijn','Vier weken']];

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function mask(email){
 if(typeof email!=='string'||!email.includes('@'))return '(geen adres)';
 const [user,domain]=email.split('@');return user.slice(0,2)+'***@'+domain.split('.')[0].slice(0,2)+'***';
}

// -> {ok:true, form, values, honey} or {ok:false}
function validate(body){
 if(!body||typeof body!=='object'||Array.isArray(body))return {ok:false};
 const form=FORMS[body.type];if(!form)return {ok:false};
 const allowed=new Set(['type','website',...Object.keys(form.fields)]);
 for(const k of Object.keys(body))if(!allowed.has(k))return {ok:false};
 if(body.website!==undefined&&typeof body.website!=='string')return {ok:false};
 const values={};
 for(const [k,[max,required,multi]] of Object.entries(form.fields)){
  const v=body[k];
  if(v===undefined||v===null){if(required)return {ok:false};continue;}
  if(typeof v!=='string')return {ok:false};
  const t=multi?v.replace(/\r\n?/g,'\n').trim():v.trim();
  if(!t){if(required)return {ok:false};continue;}
  if(t.length>max||!(multi?TEXT:LINE).test(t))return {ok:false};
  values[k]=t;
 }
 if(!EMAIL.test(values.email))return {ok:false};
 if(values.telefoon&&!PHONE.test(values.telefoon))return {ok:false};
 return {ok:true,form,type:body.type,values,honey:!!String(body.website||'').trim()};
}

function compose(type,values){
 const form=FORMS[type];
 const rows=[...FIXED[type],...Object.keys(form.fields).filter(k=>values[k]).map(k=>[LABELS[k],values[k]]),...TERMS];
 const text=form.subject+'\n\n'+rows.map(([k,v])=>k+':\n'+v).join('\n\n')+
  '\n\nVerstuurd via het formulier op www.fitmetzorge.com. Beantwoorden gaat rechtstreeks naar de afzender.';
 const html='<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><title>'+esc(form.subject)+'</title></head>'+
  '<body style="margin:0;background:#F7F8F6;font-family:Arial,sans-serif;color:#23414F"><div style="max-width:600px;margin:0 auto;padding:24px">'+
  '<p style="margin:0 0 18px;font-weight:bold;color:#30566A">'+esc(form.subject)+'</p>'+
  '<table style="border-collapse:collapse;width:100%">'+rows.map(([k,v])=>'<tr><th style="text-align:left;vertical-align:top;padding:6px 12px 6px 0;border-bottom:1px solid #C9DAE1;white-space:nowrap">'+
   esc(k)+'</th><td style="padding:6px 0;border-bottom:1px solid #C9DAE1">'+esc(v).replace(/\n/g,'<br>')+'</td></tr>').join('')+'</table>'+
  '<p style="margin:18px 0 0;font-size:13px;color:#5b6b73">Verstuurd via het formulier op www.fitmetzorge.com. Beantwoorden gaat rechtstreeks naar de afzender.</p>'+
  '</div></body></html>';
 return {to:TO,subject:form.subject,text,html,replyTo:{email:values.email,name:values.naam},tag:'website'};
}

// Reads at most max bytes; null when the body is larger (the rest is drained, not kept).
function readSmall(req,max=BODY_LIMIT){
 return new Promise(resolve=>{
  const parts=[];let size=0,over=false;
  req.on('data',c=>{if(over)return;size+=c.length;if(size>max){over=true;parts.length=0;return;}parts.push(c);});
  req.on('end',()=>resolve(over?null:Buffer.concat(parts).toString('utf8')));
  req.on('error',()=>resolve(null));
 });
}

// send: async ({to,subject,text,html,replyTo,tag}) or null (mail off).
function create({send=null,now=()=>Date.now(),log=line=>console.log(line),origins=ORIGINS,limits=LIMITS}={}){
 const say=line=>{try{log(line);}catch{}};
 const hits=new Map();
 const take=(key,max,windowMs)=>{
  const t=now(),list=(hits.get(key)||[]).filter(x=>t-x<windowMs);
  if(list.length>=max){hits.set(key,list);return false;}
  list.push(t);hits.set(key,list);
  if(hits.size>20000)for(const k of hits.keys()){if(k==='*')continue;hits.delete(k);if(hits.size<=10000)break;}
  return true;
 };
 const allowedOrigin=o=>typeof o==='string'&&origins.includes(o);
 const cors=o=>({'Access-Control-Allow-Origin':o,Vary:'Origin'});
 const answer=(status,json,headers={})=>({status,headers:{'Cache-Control':'no-store',...headers},json});

 // {method, origin, contentType, raw (string, or null when too large), ip} -> {status, headers, json}
 async function respond({method,origin,contentType,raw,ip}){
  if(!allowedOrigin(origin))return answer(403,{ok:false,code:'origin'},{Vary:'Origin'});
  const h=cors(origin);
  if(method==='OPTIONS')return {status:204,headers:{...h,'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type',
   'Access-Control-Max-Age':'600','Cache-Control':'no-store'},json:null};
  if(method!=='POST')return answer(405,{ok:false,code:'method'},{...h,Allow:'POST, OPTIONS'});
  // Every POST counts, valid or not: no free guessing.
  if(!take('ip|'+String(ip||'?'),limits.perIp,limits.windowMs))return answer(429,{ok:false,code:'rate_limited'},h);
  if(raw===null||raw===undefined)return answer(413,{ok:false,code:'request_size'},h);
  if(Buffer.byteLength(String(raw))>BODY_LIMIT)return answer(413,{ok:false,code:'request_size'},h);
  if(!/^application\/json\s*(;|$)/i.test(String(contentType||'')))return answer(415,{ok:false,code:'content_type'},h);
  let body;try{body=JSON.parse(raw);}catch{return answer(400,{ok:false,code:'invalid'},h);}
  const v=validate(body);if(!v.ok)return answer(400,{ok:false,code:'invalid'},h);
  if(v.honey){say('websitecontact: honeypot ingevuld, niet verstuurd');return answer(200,{ok:true},h);}
  if(!send)return answer(503,{ok:false,code:'mail_off'},h);
  if(!take('*',limits.total,limits.totalMs))return answer(429,{ok:false,code:'rate_limited'},h);
  try{await send(compose(v.type,v.values));}
  catch(e){say('websitecontact: versturen mislukt ('+v.type+', '+mask(v.values.email)+'): '+String(e?.message||'fout').replace(/[^\w .:-]/g,'').slice(0,60));
   return answer(502,{ok:false,code:'mail_failed'},h);}
  say('websitecontact: verstuurd ('+v.type+', '+mask(v.values.email)+')');
  return answer(200,{ok:true},h);
 }
 // Node http glue for the front.
 async function serve(req,res,ip){
  const raw=req.method==='POST'?await readSmall(req,BODY_LIMIT):'';
  const r=await respond({method:req.method,origin:req.headers.origin,contentType:req.headers['content-type'],raw,ip});
  if(r.json===null){res.writeHead(r.status,r.headers);return res.end();}
  res.writeHead(r.status,{'Content-Type':'application/json',...r.headers});res.end(JSON.stringify(r.json));
 }
 return Object.freeze({mode:send?'brevo':'off',respond,serve});
}

module.exports=Object.freeze({ORIGINS,TO,BODY_LIMIT,LIMITS,FORMS,validate,compose,readSmall,create,ROUTE:'/api/website-contact'});
