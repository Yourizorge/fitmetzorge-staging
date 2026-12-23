'use strict';
// PT-assistent (spec docs/superpowers/specs/2026-12-22-pt-assistent-design.md). Youri: "bij pt klanten is t m'n
// assistent die eigenlijk alles al doet ik moet alles accepteren of dingen aanpassen als ik dat zeg".
// For PT clients (Youri is their coach) the AI makes CONCEPTS for Youri, never for the client directly:
//  - after a week/month check-in (key checkin:<ISO week>), after a chat question (key chat:<message id>), and on
//    Tuesday 12:00 (weekupdate slot) for clients without a concept for that week (key week:<ISO week>, numbers only);
//  - a concept = summary for Youri + draft message in Youri's voice + 0-2 bijsturen adjustments (aan 'youri').
// Youri sends (as himself, the member_chat_reply route), edits then sends, or throws away; an adjustment he accepts
// becomes a normal open proposal (data.van 'youri') that the client confirms in the app.
// Only with the client's AI consent (d.ai.consent) and data-sharing consent of the PT relation. Owner only.
// Cost: Youri's (youri_cost in the member document, never the member's AI credit), the same month cap as the
// weekupdate (FMZ_WEEKUPDATE_MAX_EUR, default 25). FMZ_PT_ASSISTENT=off switches it off. One concept per key.
// Wie haakt af (wens-meldingen 2026-12-22): a PT client (sharing + AI consent) with nothing logged for 7+ days gets one
// short concept 'stil' (key stil:<last active day>, at most one per 7 days); no name goes to Claude, the first name is
// put after the greeting here.
const S=require('../member_v1/store.cjs'),G=require('../member_v1/gezondheid_toestemming.cjs'),WU=require('./weekupdate.cjs'),Bij=require('./bijsturen.cjs');
const OPS=Object.freeze(['assistent_read','assistent_send','assistent_discard','assistent_accept','assistent_oefen']);
const LANGS=['nl','en','de'];
// The member's bell when Youri puts an adjustment ready for them.
const PROPOSED={title:['Youri heeft een voorstel voor je','Youri has a proposal for you','Youri hat einen Vorschlag für dich'],
 body:['Bekijk het bij Youri AI en tik op "Ja, gebruiken" als het goed voelt.','Have a look in Youri AI and tap "Yes, use it" if it feels right.','Schau es dir bei Youri AI an und tippe auf "Ja, verwenden", wenn es passt.']};
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const refused=code=>({ok:false,code});
const dayOf=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'});
const monthOf=t=>dayOf(t).slice(0,7);
const area=k=>String(k).replace('adjust_','');
const QUIET_DAYS=7,DAY=864e5;
const firstOf=n=>{const s=String(n||'').trim(),b=s.includes('@')?s.split('@')[0]:s,w=b.split(/[\s._-]+/)[0]||'';return /^(lid|member)$/i.test(w)?'':w.charAt(0).toUpperCase()+w.slice(1);};
// 'Hoi,' / 'Hoi!' / 'Hi' at the start -> 'Hoi Sanne,' (the name never went to Claude).
const greet=(msg,first)=>first?msg.replace(/^(\([^)]*\)\s*)?(Hoi|Hey|Hi|Hallo)\b[,!]?\s*/i,(_,p,g)=>(p||'')+g+' '+first+', '):msg;

function create({store,writer=null,ownerActor,isPt=async()=>false,shares=async()=>true,clients=async()=>[],reply=async()=>({ok:false}),notice=async()=>{},
 langFor=()=>'nl',nameFor=()=>null,catalog=[],onUsage=async()=>{},practice=null,env=process.env,now=()=>Date.now()}){
 const off=()=>String(env?.FMZ_PT_ASSISTENT||'').toLowerCase()==='off'||!writer;
 const queues=new Map();
 const serial=(key,fn)=>{const p=(queues.get(key)||Promise.resolve()).then(fn,fn);const tail=p.catch(()=>{});queues.set(key,tail);
  tail.then(()=>{if(queues.get(key)===tail)queues.delete(key);});return p;};
 async function write(actor,build){
  for(let i=0;;i++){const d=await store.load(actor),muts=build(d);if(!muts.length)return false;
   try{await store.apply(actor,d.revision,muts);return true;}catch(e){if(e.message!=='store_conflict'||i>=2)throw e;}}
 }
 const idOf=at=>'pa'+at.toString(36)+'-'+Math.random().toString(36).slice(2,7);
 const lang=a=>{const l=langFor(a);return LANGS.includes(l)?l:'nl';};
 // An error while checking means: not a PT client (no AI for someone we cannot place).
 const pt=a=>isPt(a).then(x=>x===true,()=>false);
 const drafts=d=>Array.isArray(d.assistent?.drafts)?d.assistent.drafts:[];
 async function spent(){const m=monthOf(now());let sum=0;for(const {doc} of await store.list())sum+=WU.spentOf(doc,m);return sum;}

 // Make one concept. kind: checkin | week | month | chat.
 async function make(actor,{key,kind,week=null,end=null,quiet=null}){
  if(off())return refused('assistent_off');
  if(!S.KEY.test(String(actor))||actor===ownerActor)return refused('request_invalid');
  return serial(actor,async()=>{
   let d=await store.load(actor);
   if(drafts(d).some(x=>x.key===key))return refused('already_done');
   if(!await pt(actor))return refused('not_pt');
   if(!await shares(actor).then(x=>x===true,()=>false))return refused('no_sharing'); // data sharing with Youri (PT relation)
   if(!d.ai?.consent)return refused('consent_required');
   const at=now(),today=dayOf(at),l=lang(actor);
   const checkin=kind==='checkin'?(d.checkins||[]).find(c=>c.week===week)||null:null;
   const st={...WU.statsFor(d,{kind:kind==='month'?'month':'week',end:end||today}),...(kind==='stil'?{days_quiet:quiet}:{})};
   // Chat: every question since Youri's last answer; an older open chat concept is closed (this one replaces it).
   // Review r7: without the client's own health consent the health lines (intake message) never go to Claude.
   const msgs=G.chatFor(d,Array.isArray(d.messages)?d.messages:[]);
   const lastYouri=msgs.map(m=>m.from).lastIndexOf('youri'),questions=kind==='chat'?msgs.slice(lastYouri+1).filter(m=>m.from==='lid').map(m=>m.text):[];
   if(kind==='chat'&&!questions.length)return refused('no_question');
   // Adjustments (pure rules, free): not after a chat question; never twice for an area that already waits.
   const busy=new Set(drafts(d).flatMap(x=>x.adjust.filter(a=>a.state==='open').map(a=>area(a.kind))));
   const adjust=kind==='chat'||kind==='stil'?[]:Bij.voorstellen(d,at,{catalog,pt:true}).filter(v=>v.aan==='youri'&&!busy.has(area(v.kind))).slice(0,2)
    .map(v=>({soort:v.soort,kind:v.kind,data:v.data,state:'open'}));
   let summary=null,message=null,micro=0;
   if(await spent()<WU.capMicro(env)){
    const out=await writer.draft({kind,lang:l,stats:st,checkin:checkin?{energy:checkin.energy,sleep:checkin.sleep,stress:checkin.stress,hunger:checkin.hunger,training:checkin.training,adherence:checkin.adherence,note:checkin.note}:null,
     questions,chat:kind==='chat'?msgs.slice(-8).map(m=>({from:m.from,text:m.text})):[],adjust:adjust.map(a=>a.data.texts?.nl||a.data.explanation)}).catch(()=>({ok:false}));
    const u=out?.usage;
    if(u&&(u.input||u.output)){micro=Math.min(1e8,u.input*2+u.output*10);onUsage(actor,u).catch(()=>{});}
    if(out?.ok){summary=String(out.summary||'').trim().slice(0,900)||null;message=String(out.message||'').trim().slice(0,S.LIMITS.text)||null;
     if(message&&kind==='stil')message=greet(message,firstOf(nameFor(actor))).slice(0,S.LIMITS.text);}
   }
   if(!message&&!adjust.length){ // nothing to show Youri; the tokens (if any) still count for his cap
    if(micro)await write(actor,()=>[{op:'youri_cost',month:monthOf(at),micro}]).catch(()=>{});
    return refused('no_draft');
   }
   const record={id:idOf(at),key,kind,at,week,lang:l,summary,message,msg:message?'open':'none',adjust};
   const ok=await write(actor,doc=>{
    if(!doc.ai?.consent||drafts(doc).some(x=>x.key===key))return micro?[{op:'youri_cost',month:monthOf(at),micro}]:[];
    const close=kind==='chat'?drafts(doc).filter(x=>x.kind==='chat'&&x.msg==='open').map(x=>({op:'pt_draft_state',id:x.id,part:'msg',index:null,from:'open',to:'closed'})):[];
    return [...close,{op:'pt_draft_put',record},...adjust.map(a=>({op:'ai_bijsturen',soort:a.soort,at})),...(micro?[{op:'youri_cost',month:monthOf(at),micro}]:[])];});
   d=await store.load(actor);
   return ok&&drafts(d).some(x=>x.id===record.id)?{ok:true,id:record.id}:refused('already_done');
  });
 }
 // Hooks (fire and forget: the member's own action never waits for or fails on the assistant).
 const onCheckin=(actor,{week,end,kind})=>make(actor,{key:'checkin:'+week,kind:'checkin',week,end}).catch(()=>refused('store_unavailable'));
 const onChat=(actor,msgId)=>make(actor,{key:'chat:'+msgId,kind:'chat'}).catch(()=>refused('store_unavailable'));
 // Wie haakt af: PT clients who share their data, with AI consent and nothing logged for 7+ days.
 async function quietTick(){
  const t=now(),today=dayOf(t);let made=0;
  for(const c of await clients()){
   if(!c?.consent||!S.KEY.test(String(c.member))||c.member===ownerActor)continue;
   try{
    const d=await store.load(c.member);if(!d.ai?.consent)continue;
    const last=WU.lastActive(d);if(!last)continue;
    const days=Math.round((Date.parse(today+'T12:00:00Z')-Date.parse(last+'T12:00:00Z'))/DAY);if(days<QUIET_DAYS)continue;
    if(drafts(d).some(x=>x.kind==='stil'&&(x.key==='stil:'+last||t-x.at<QUIET_DAYS*DAY)))continue;
    const r=await make(c.member,{key:'stil:'+last,kind:'stil',quiet:days});if(r.ok)made++;
   }catch{}
  }
  return made;
 }
 // Tuesday 12:00 - Wednesday 12:00 (weekupdate slot 'fallback'): the weekly concept for PT clients without one.
 async function tick(){
  if(off())return {made:0};
  let made=await quietTick().catch(()=>0);
  const slot=WU.slotOf(now());if(!slot||slot.phase!=='fallback')return {made};
  for(const {key,doc} of await store.list()){
   if(!doc?.ai?.consent||key===ownerActor||drafts(doc).some(x=>x.key==='week:'+slot.week||x.key==='checkin:'+slot.week))continue;
   const answered=(doc.checkins||[]).some(c=>c.week===slot.week);
   try{const r=await make(key,{key:'week:'+slot.week,kind:answered?'checkin':slot.kind,week:slot.week,end:slot.end});if(r.ok)made++;}catch{}
  }
  return {made};
 }

 // Owner view: the PT clients with their waiting concepts.
 const view=x=>({id:x.id,kind:x.kind,week:x.week,at:x.at,lang:x.lang,summary:x.summary,message:x.message,msg:x.msg,
  adjust:x.adjust.map((a,index)=>({index,soort:a.soort,kind:a.kind,text:a.data?.texts?.nl||a.data?.explanation||'',plan:a.data?.plan?.name||null,state:a.state}))});
 async function read(){
  const rows=[];let waiting=0;
  for(const c of await clients()){
   if(!c||!S.KEY.test(String(c.member)))continue;
   const row={member:c.member,name:nameFor(c.member)||'Lid',state:'aan',drafts:[]};
   if(off())row.state='uit';
   else if(!c.consent)row.state='geen_inzage'; // the client did not share data with Youri: not even read
   else{const d=await store.load(c.member);
    if(!d.ai?.consent)row.state='geen_toestemming';
    else row.drafts=drafts(d).filter(S.waiting).sort((a,b)=>b.at-a.at).map(view);}
   waiting+=row.drafts.length;rows.push(row);
  }
  return {ok:true,on:!off(),waiting,practice:!!practice&&!off(),members:rows};
 }
 const find=(d,id)=>drafts(d).find(x=>x.id===id)||null;
 async function send(input){
  if(!exact(input,['member','id','text'])||!S.KEY.test(String(input.member))||typeof input.id!=='string'||typeof input.text!=='string')return refused('request_invalid');
  const text=input.text.trim();if(!text||input.text.length>S.LIMITS.text)return refused('request_invalid');
  return serial(input.member,async()=>{
   const d=await store.load(input.member),x=find(d,input.id);
   if(!x||x.msg!=='open')return refused('not_found');
   if(!d.ai?.consent)return refused('consent_required');
   const r=await reply(input.member,text).catch(()=>refused('store_unavailable'));
   if(!r?.ok)return refused(r?.code||'store_unavailable');
   await write(input.member,doc=>find(doc,input.id)?.msg==='open'?[{op:'pt_draft_state',id:input.id,part:'msg',index:null,from:'open',to:'sent'}]:[]);
   return {ok:true};
  });
 }
 async function discard(input){
  if(!exact(input,['member','id','part','index'])||!S.KEY.test(String(input.member))||typeof input.id!=='string'
   ||!(input.part==='msg'&&input.index===null||input.part==='adjust'&&[0,1].includes(input.index)))return refused('request_invalid');
  return serial(input.member,async()=>{
   const ok=await write(input.member,doc=>{const x=find(doc,input.id);if(!x)return [];
    const open=input.part==='msg'?x.msg==='open':x.adjust[input.index]?.state==='open';
    return open?[{op:'pt_draft_state',id:input.id,part:input.part,index:input.index,from:'open',to:'discarded'}]:[];});
   return ok?{ok:true}:refused('not_found');
  });
 }
 async function accept(input){
  if(!exact(input,['member','id','index'])||!S.KEY.test(String(input.member))||typeof input.id!=='string'||![0,1].includes(input.index))return refused('request_invalid');
  let result=null;
  await serial(input.member,()=>write(input.member,doc=>{
   const x=find(doc,input.id),a=x?.adjust[input.index];
   if(!a||a.state!=='open'){result=refused('not_found');return [];}
   if(!doc.ai?.consent){result=refused('consent_required');return [];}
   const k=area(a.kind),close={op:'pt_draft_state',id:x.id,part:'adjust',index:input.index,from:'open',to:'closed'};
   // The schema changed since the concept was made: this adjustment no longer fits.
   if(a.data?.basis!==doc.plans?.[k]?.id){result=refused('plan_changed');return [close];}
   if((doc.ai.proposals||[]).some(p=>(p.status==='open'||p.status==='waiting')&&area(p.kind)===k)){result=refused('proposal_open');return [];}
   const at=now();result={ok:true};
   return [{op:'ai_proposal',record:{id:'yo'+at.toString(36)+'-'+Math.random().toString(36).slice(2,6),kind:a.kind,data:{...a.data,van:'youri'},at,status:'open'}},
    {...close,to:'accepted'}];}));
  if(result?.ok){const i=Math.max(0,LANGS.indexOf(lang(input.member)));
   await notice(input.member,{key:'assistent-'+input.id+'-'+input.index,title:PROPOSED.title[i],body:PROPOSED.body[i]}).catch(()=>{});}
  return result||refused('not_found');
 }
 async function handle(actor,body){
  const op=body?.operation,input=body?.input??{};
  if(!OPS.includes(op))return refused('request_invalid');
  if(actor!==ownerActor)return refused('owner_only'); // a member can never read or send concepts, not even their own
  try{
   if(op==='assistent_read'){if(!exact(input,[]))return refused('request_invalid');return await read();}
   if(op==='assistent_oefen'){
    if(!exact(input,[]))return refused('request_invalid');
    if(!practice||off())return refused('practice_only');
    const member=await practice.seed(),at=now();
    const r=await make(member,{key:'oefen:'+at.toString(36)+'-'+Math.random().toString(36).slice(2,6),kind:'checkin',week:S.isoWeek(dayOf(at))});
    return r.ok?await read():r;
   }
   if(off())return refused('assistent_off');
   return op==='assistent_send'?await send(input):op==='assistent_discard'?await discard(input):await accept(input);
  }catch(e){return refused(e.message==='store_conflict'?'store_conflict':'store_unavailable');}
 }
 return Object.freeze({OPS,handle,make,onCheckin,onChat,tick,read});
}
// Practice only (FMZ_PROEF_AI=sim): the synthetic PT client "Sanne Proef" (no real person, no login). Made once, and
// this week's check-in once, so "Oefen" always has something to make a concept from.
const PROEF_SANNE='5a000000-0000-4000-8000-00000000a001';
async function proefSeed({store,now=()=>Date.now(),catalog=[]}){
 const t=now(),today=dayOf(t),week=S.isoWeek(today),day=n=>dayOf(t-n*864e5);
 const wd=(new Date(today+'T12:00:00Z').getUTCDay()+6)%7,sunday=dayOf(Date.parse(today+'T12:00:00Z')+(6-wd)*864e5);
 let d=await store.load(PROEF_SANNE);
 if(!d.revision){
  const slugs=[...new Set([...catalog.map(c=>c.slug),'barbell-squat','push-up','plank'])].filter(s=>/^[a-z0-9-]{1,80}$/.test(s)).slice(0,3);
  const plan={id:'yo-proef-t1',name:'Proefschema Sanne',days:['mon','wed','fri'].map(dd=>({day:dd,exercises:slugs.map(slug=>({slug,sets:3,reps:{min:8,max:12},rest:90,load:null}))}))};
  await store.apply(PROEF_SANNE,0,[{op:'ai_consent',consent:{version:'2026-12-20',at:t-30*864e5,photos:false}},
   {op:'plan_put',kind:'training',plan,source:'trainer',at:t-10*864e5},{op:'profile_put',record:{sex:'v',age:34,height:170,excluded:[],target:65}},
   {op:'body_put',record:{day:day(14),weight:69.4,waist:null,chest:null,hips:null}},{op:'body_put',record:{day:day(2),weight:69.1,waist:null,chest:null,hips:null}},
   {op:'workout_done',day:day(6),workout:'own:yo-proef-t1:mon'},{op:'workout_done',day:day(4),workout:'own:yo-proef-t1:wed'},
   {op:'water',day:day(1),ml:1600},{op:'steps',day:day(1),steps:7200}]);
  d=await store.load(PROEF_SANNE);
 }
 if(!(d.checkins||[]).some(c=>c.week===week))await store.apply(PROEF_SANNE,d.revision,[{op:'checkin_invite',record:{week,kind:'week',end:sunday}},
  {op:'checkin_put',record:{week,energy:2,sleep:3,stress:4,hunger:3,training:3,adherence:3,note:'Drukke week op werk, twee trainingen gedaan.'}}]);
 return PROEF_SANNE;
}
module.exports=Object.freeze({create,OPS,PROEF_SANNE,proefSeed});
