'use strict';
// member_v1 chats: "Youri AI" (fixed rules on the youri_day ops, never an external AI,
// always a proposal the member confirms) and the chat with Youri the person (PT clients).
(function(root,factory){const api=factory(root.FMZMemberKit||(typeof require==='function'?require('./kit.js'):null));if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberAI=api;})(globalThis,K=>{
 const A={
  hello:['Hoi{name}! Ik ben Youri AI. Ik pas je training van vandaag aan als het even anders loopt: korter, lichter, een oefening vervangen of een gemiste training inhalen. Wat kan ik voor je doen?',
   'Hi{name}! I am Youri AI. I adjust today\'s workout when things go differently: shorter, lighter, swap an exercise or make up a missed workout. What can I do for you?',
   'Hi{name}! Ich bin Youri AI. Ich passe dein heutiges Training an: kürzer, leichter, eine Übung ersetzen oder ein verpasstes Training nachholen. Was kann ich für dich tun?'],
  chips:[['Ik heb maar 30 minuten','Ik ben moe','Ik heb geen stang','Ik heb een training gemist'],['I only have 30 minutes','I am tired','I have no barbell','I missed a workout'],['Ich habe nur 30 Minuten','Ich bin müde','Ich habe keine Langhantel','Ich habe ein Training verpasst']],
  help:['Ik help je met je training van vandaag. Zeg bijvoorbeeld hoeveel tijd je hebt, hoe je je voelt, welk materiaal er niet is, of dat je een training hebt gemist.',
   'I help you with today\'s workout. Tell me how much time you have, how you feel, which equipment is missing, or that you missed a workout.',
   'Ich helfe dir mit deinem heutigen Training. Sag mir, wie viel Zeit du hast, wie du dich fühlst, welche Ausrüstung fehlt oder dass du ein Training verpasst hast.'],
  askYouri:[' Voor andere vragen kun je Youri zelf een bericht sturen.',' For other questions you can message Youri himself.',' Für andere Fragen kannst du Youri direkt schreiben.'],
  which:['Welk materiaal heb je wel?','Which equipment do you have?','Welche Ausrüstung hast du?'],
  equipChips:[['Thuis, zonder spullen','Geen stang','Geen halters','Geen machines'],['At home, no equipment','No barbell','No dumbbells','No machines'],['Zu Hause, ohne Geräte','Keine Langhantel','Keine Kurzhanteln','Keine Maschinen']],
  pain:['Heb je pijn of een blessure? Train dan niet door. Laat het Youri weten, en ga bij twijfel naar je huisarts.','In pain or injured? Then do not train through it. Tell Youri, and see your doctor when in doubt.','Schmerzen oder eine Verletzung? Dann trainiere nicht weiter. Sag Youri Bescheid und geh im Zweifel zum Arzt.'],
  proposal:['Voorstel','Proposal','Vorschlag'],yes:['Ja, doe maar','Yes, do it','Ja, mach das'],no:['Nee','No','Nein'],
  done:['Top, je training van vandaag is aangepast. Je schema zelf blijft hetzelfde.','Great, today\'s workout is adjusted. Your plan itself stays the same.','Super, dein heutiges Training ist angepasst. Dein Plan bleibt gleich.'],
  declined:['Prima, we houden je training zoals hij was.','Fine, we keep your workout as it was.','Gut, wir lassen dein Training, wie es war.'],
  noSession:['Ik zie vandaag geen training in je schema.','I see no workout in your plan today.','Ich sehe heute kein Training in deinem Plan.'],
  noTiming:['Je schema heeft geen tijden per oefening, dus inkorten lukt hier niet. Vraag Youri om hulp.','Your plan has no times per exercise, so I cannot shorten it. Ask Youri for help.','Dein Plan hat keine Zeiten pro Übung, daher kann ich nicht kürzen. Frag Youri.'],
  notMissed:['Die training staat nog open of is al gedaan, dus er valt niets in te halen.','That workout is still open or already done, so there is nothing to make up.','Dieses Training ist noch offen oder schon erledigt.'],
  // AI-tegoed op: the rule-based answer still comes, the extra AI help pauses.
  paused:['Je AI-tegoed is op, dus dit voorstel komt uit mijn vaste regels. Op de 1e van de maand krijg je nieuw tegoed.','Your AI credit is used up, so this proposal comes from my fixed rules. New credit arrives on the 1st of the month.','Dein KI-Guthaben ist aufgebraucht, daher kommt dieser Vorschlag aus meinen festen Regeln. Am 1. des Monats bekommst du neues Guthaben.'],
  fail:['Dat lukt nu even niet. Probeer het zo nog eens.','That does not work right now. Please try again soon.','Das klappt gerade nicht. Versuch es gleich nochmal.'],
  locked:['Youri AI hoort bij het Youri AI-abonnement. Het pakt je training van vandaag aan als het even anders loopt.','Youri AI is part of the Youri AI subscription. It adjusts today\'s workout when things go differently.','Youri AI gehört zum Youri AI-Abo. Es passt dein heutiges Training an, wenn es anders läuft.'],
  trial:['Probeer 30 dagen gratis','Try 30 days free','30 Tage gratis testen'],seeSub:['Bekijk abonnementen','See subscriptions','Abos ansehen'],
  trialOn:['Je proefperiode is gestart. Welkom bij Youri AI!','Your trial has started. Welcome to Youri AI!','Deine Testphase hat begonnen. Willkommen bei Youri AI!'],
  thinking:['Even kijken…','Let me check…','Moment…'],note:['Youri AI geeft voorstellen; jij beslist. Geen medisch advies.','Youri AI makes proposals; you decide. Not medical advice.','Youri AI macht Vorschläge; du entscheidest. Keine medizinische Beratung.'],
  mic:['Inspreken','Speak','Sprechen'],micStop:['Stoppen met inspreken','Stop speaking','Sprechen beenden'],chatToYouri:['Stuur Youri een bericht','Message Youri','Youri schreiben']
 };
 const w=(c,k)=>(A[k]||K.W[k])[c.lang];
 const MIN=[10,15,20,30,45],WEEKS=[0,1,2,3];
 const EQUIP={barbell:/stang|barbell|langhantel/,dumbbell:/halter|dumbbell|kurzhantel/,bench:/bank|bench/,cable:/kabel|cable|seilzug/,machine:/machine|apparat|apparaten|toestel|gerät/,kettlebell:/kettlebell/,band:/band|elastiek/,pullup_bar:/optrekstang|pull.?up|klimmzug/};
 // Pure: read a member's sentence into one Youri day intent.
 function intent(text){
  const s=String(text||'').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g,'');
  if(/pijn|blessure|geblesseerd|verrekt|injur|pain|hurt|schmerz|verletz/.test(s))return {kind:'pain'};
  if(/gemist|overgeslagen|niet gelukt|niet gedaan|inhalen|missed|skipped|verpasst|nachholen|ausgelassen/.test(s)){
   const m=s.match(/(\d+)\s*(weken|week|weeks|wochen|woche)/);const n=m?Number(m[1]):0;
   return {kind:'missed',weeks:WEEKS.reduce((a,b)=>b<=n?b:a,0)};
  }
  const mins=s.match(/(\d+)\s*(min|minuten|minutes|minuut)/);
  if(mins||/weinig tijd|kort|haast|snel|little time|short|quick|wenig zeit|kurz/.test(s)){
   const n=mins?Number(mins[1]):30;return {kind:'short',minutes:MIN.reduce((a,b)=>b<=n?b:a,MIN[0])};
  }
  const scores={sleep:null,energy:null,recovery:null};
  if(/slecht geslapen|weinig geslapen|moe geslapen|slept badly|little sleep|schlecht geschlafen/.test(s))scores.sleep=3;
  if(/moe|uitgeput|futloos|geen energie|tired|exhausted|mude|erschopft/.test(s))scores.energy=3;
  if(/spierpijn|stijf|beurs|sore|stiff|muskelkater/.test(s))scores.recovery=3;
  if(scores.sleep||scores.energy||scores.recovery||/lichter|zwaar|rustig aan|lighter|easier|leichter/.test(s)){
   if(!scores.sleep&&!scores.energy&&!scores.recovery)scores.energy=3;return {kind:'light',scores};
  }
  const missing=Object.keys(EQUIP).filter(k=>EQUIP[k].test(s));
  const home=/thuis|zonder spullen|zonder materiaal|at home|no equipment|zu hause|ohne gerate/.test(s);
  if(home||missing.length||/vervang|ander(e)? oefening|niet beschikbaar|bezet|replace|swap|ersetz|besetzt/.test(s))return {kind:'substitute',home,missing};
  if(/^(hoi|hallo|hey|hi|hello|goedemorgen|goedemiddag|goedenavond|help|wat kan je|what can you)/.test(s.trim()))return {kind:'help'};
  return {kind:'unknown'};
 }
 const equipmentFor=(it,options)=>it.home?[]:(options||[]).filter(o=>!it.missing.includes(o));
 function sessionFor(day,kind){
  if(!day?.sessions?.length)return null;
  if(kind==='missed'){const k=day.missed?.candidates?.[0]?.key;return k?day.sessions.find(s=>s.key===k)||null:null;}
  const wd=day.today?.weekday;return day.sessions.find(s=>s.day===wd)||day.sessions[0];
 }
 const uuid=()=>globalThis.crypto?.randomUUID?globalThis.crypto.randomUUID():'00000000-0000-4000-8000-'+String(Date.now()).padStart(12,'0').slice(-12);

 // ---------- Youri AI ----------
 function ai(c){
  const {h}=c,mem=c.mem('ai'),day=c.d.day,lang=['nl','en','de'][c.lang];
  // PT client (review 2026-12-22): Youri is the coach. The Youri AI tab is the chat with Youri; his assistant prepares concepts.
  if(c.d.member?.client&&!c.isOwner)return chat(c);
  if(!mem.log)mem.log=[{who:'ai',text:A.hello[c.lang].replace('{name}',c.firstName?' '+c.firstName:'')}];
  const head=h('header','kop klein',h('div','rij',h('a',{class:'terug',href:K.href('vandaag')},c.icon('terug'),K.W.today[c.lang])),
   h('div',{class:'rijtje',style:'margin-top:8px'},h('div','aifoto',h('img',{src:c.img.ai,alt:'',width:'52',height:'52'}),h('i',null,c.icon('ster'))),
    h('div',null,h('h1',{style:'margin:0;font-size:24px'},w(c,'ai')),h('p','sub',w(c,'aiSub')))));
  const locked=!day||day.gate?.status!=='available';
  const log=h('div',{class:'gesprek','aria-live':'polite'});
  const bubble=m=>{
   if(m.who==='proposal')return proposalCard(c,m);
   const b=h('div','bubbel '+(m.who==='ik'?'ik':'hij'),m.text);
   return m.link?h('div',{style:'display:contents'},b,h('a',{class:'pil',href:m.link,style:'align-self:flex-start'},c.icon('chat'),w(c,'chatToYouri'))):b;
  };
  if(locked){
   log.append(...[bubble({who:'ai',text:A.locked[c.lang]}),
    c.d.billing?.trialAvailable?h('button',{type:'button',class:'knop vol',style:'align-self:stretch',on:{click:async ev=>{ev.currentTarget.disabled=true;
     try{const r=await c.req('billing_trial_start',{});if(!r?.ok)throw Error();c.toast(w(c,'trialOn'));await c.load(['billing','day']);}catch{ev.currentTarget.disabled=false;c.toast(w(c,'fail'),true);}}}},c.icon('ster'),w(c,'trial')):null,
    h('button',{type:'button',class:'knop rand',style:'align-self:stretch',on:{click:()=>c.go('abonnement')}},w(c,'seeSub'))].filter(Boolean));
   return {head,main:[log],nav:true};
  }
  // Youri AI-coach: free chat + schemas once the member agreed; the fixed rules stay as fallback.
  const Coach=globalThis.FMZMemberCoach;
  if(Coach&&c.d.coach?.available&&!mem.classic)return Coach.chat(c,{head,typ});
  log.append(...mem.log.map(bubble));
  if(mem.busy)log.append(h('div','bubbel hij',w(c,'thinking')));
  const send=async text=>{
   text=String(text||'').trim();if(!text||mem.busy)return;
   mem.log.push({who:'ik',text});mem.busy=true;mem.draft='';c.rerender();
   try{await answer(c,mem,text,day,lang);}catch{mem.log.push({who:'ai',text:A.fail[c.lang]});}
   mem.busy=false;c.rerender(true);
  };
  const chips=mem.chips||A.chips[c.lang];
  const sugg=h('div','suggesties',...chips.map(x=>h('button',{type:'button',on:{click:()=>send(x)}},x)));
  const foot=typ(c,mem,send,A.note[c.lang]);
  return {head,main:[log],footer:[sugg,foot],nav:true,scrollEnd:true};
 }
 async function answer(c,mem,text,day,lang){
  const it=intent(text);mem.chips=null;
  if(it.kind==='pain'){mem.log.push({who:'ai',text:A.pain[c.lang],link:c.d.member?.client?K.href('chat'):null});return;}
  if(it.kind==='help'||it.kind==='unknown'){mem.log.push({who:'ai',text:A.help[c.lang]+(c.d.member?.client?A.askYouri[c.lang]:''),link:c.d.member?.client&&it.kind==='unknown'?K.href('chat'):null});return;}
  if(it.kind==='substitute'&&!it.home&&!it.missing.length){mem.log.push({who:'ai',text:A.which[c.lang]});mem.chips=A.equipChips[c.lang];return;}
  const s=sessionFor(day,it.kind);
  if(!s){mem.log.push({who:'ai',text:it.kind==='missed'?A.notMissed[c.lang]:A.noSession[c.lang]});return;}
  const input=it.kind==='short'?{kind:'short',session:s.key,language:lang,minutes:it.minutes,equipment:day.equipment_options||[],supersets:false,substitutions:true}
   :it.kind==='light'?{kind:'light',session:s.key,language:lang,scores:it.scores,complaint:false}
   :it.kind==='substitute'?{kind:'substitute',session:s.key,language:lang,equipment:equipmentFor(it,day.equipment_options)}
   :{kind:'missed',session:s.key,language:lang,weeks_without_training:it.weeks};
  let r;try{r=await c.req('youri_day_propose',input);}catch{r=null;}
  const code=r?.code;
  if(!r?.proposal){mem.log.push({who:'ai',text:code==='route_a_no_timing'?A.noTiming[c.lang]:code==='not_missed'?A.notMissed[c.lang]:A.fail[c.lang]});return;}
  const p=r.proposal;
  if(r.ai?.paused&&r.ai.code==='ai_credit_empty')mem.log.push({who:'ai',text:A.paused[c.lang]});
  if(p.status==='pending')mem.log.push({who:'proposal',p});else mem.log.push({who:'ai',text:p.result?.summary||A.fail[c.lang]});
 }
 function proposalCard(c,m){
  const {h}=c,p=m.p,res=p.result||{};
  const lines=(res.exercises||[]).filter(x=>x.changed).map(x=>(typeof x.label==='string'?x.label:(x.label?.[c.lang]||''))+(x.substitute?' → '+x.substitute.label:'')+(x.explanation?': '+x.explanation:''))
   .concat((res.dropped||[]).map(d=>d.label+': '+d.explanation));
  const decide=async(decision,choice=null)=>{
   if(m.state)return;m.state='busy';c.rerender();
   try{const r=await c.req('youri_day_decide',{proposal:p.id,decision,requestId:uuid(),choice});if(!r?.proposal)throw Error();
    m.state=decision;c.mem('ai').log.push({who:'ai',text:r.proposal.confirmation||(decision==='confirm'?A.done[c.lang]:A.declined[c.lang])});}
   catch{m.state=null;c.mem('ai').log.push({who:'ai',text:A.fail[c.lang]});}
   c.rerender(true);
  };
  const opts=p.kind==='missed'?Object.values(res.options||{}).filter(o=>o.option!=='move_week'||o.days?.length):null;
  return h('div','voorstel',h('p','label',c.icon('ster'),w(c,'proposal')),h('p',{style:'font-weight:600;margin-top:4px'},res.summary||''),
   lines.length?h('ul',null,...lines.slice(0,8).map(l=>h('li',null,l))):null,
   m.state==='confirm'||m.state==='decline'?h('p','label',m.state==='confirm'?'✓ '+A.yes[c.lang]:A.no[c.lang])
   :opts?h('div','opties',...opts.map(o=>h('button',{type:'button',class:'knop rand klein',style:'width:100%;height:auto;min-height:44px;padding:8px 14px',disabled:m.state==='busy',
     on:{click:()=>decide('confirm',{option:o.option,day:o.option==='motivate'?null:o.option==='move_week'?o.days[0]:o.day})}},o.text)),
     h('button',{type:'button',class:'link',disabled:m.state==='busy',on:{click:()=>decide('decline')}},A.no[c.lang]))
   :h('div','knoppen',h('button',{type:'button',class:'knop vol',disabled:m.state==='busy',on:{click:()=>decide('confirm')}},A.yes[c.lang]),
     h('button',{type:'button',class:'knop rand',disabled:m.state==='busy',on:{click:()=>decide('decline')}},A.no[c.lang])),
   globalThis.FMZMemberMelden?.part(c,{bron:'voorstel',key:'dag-'+p.id,tekst:[res.summary,...lines].filter(Boolean).join('\n')}));
 }
 // Typing bar with optional speech input (browser speech recognition, nothing leaves the device via us).
 function typ(c,mem,send,note){
  const {h}=c;
  const ta=h('textarea',{rows:'1',maxlength:'1000',placeholder:mem===c.mem('ai')?w(c,'aiPlaceholder'):w(c,'chatPlaceholder'),'aria-label':mem===c.mem('ai')?w(c,'aiPlaceholder'):w(c,'chatPlaceholder'),
   on:{input:ev=>{mem.draft=ev.target.value;ev.target.style.height='auto';ev.target.style.height=Math.min(140,ev.target.scrollHeight)+'px';},
    keydown:ev=>{if(ev.key==='Enter'&&!ev.shiftKey){ev.preventDefault();send(ta.value);}}}});
  ta.value=mem.draft||'';
  const SR=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
  // In de iPhone-app geen eigen spraakknop: het toetsenbord heeft er al een (en spraak zonder iOS-toestemming kan de app laten stoppen).
  const mic=SR&&globalThis.FMZWinkel?.inApp?.(globalThis)!=='apple'?h('button',{type:'button',class:'rond l'+(mem.listening?' aan':''),'aria-label':mem.listening?A.micStop[c.lang]:A.mic[c.lang],'aria-pressed':String(!!mem.listening),on:{click:()=>{
   if(mem.listening){mem.rec?.stop();return;}
   const r=new SR();r.lang=['nl-NL','en-GB','de-DE'][c.lang];r.interimResults=false;r.maxAlternatives=1;
   r.onresult=e=>{const said=e.results?.[0]?.[0]?.transcript||'';if(said){mem.draft=said;ta.value=said;}};
   r.onend=()=>{mem.listening=false;mem.rec=null;c.rerender();if(mem.draft)ta.focus();};r.onerror=()=>{};
   mem.rec=r;mem.listening=true;try{r.start();}catch{mem.listening=false;}c.rerender();}}},c.icon('mic')):null;
  return h('div',{style:'flex:none'},h('form',{class:'typ',on:{submit:ev=>{ev.preventDefault();send(ta.value);}}},mic,ta,h('button',{type:'submit',class:'rond','aria-label':w(c,'send')},c.icon('stuur'))),
   note?h('p','aimeld',note):null);
 }

 // ---------- Chat met Youri (PT) ----------
 function chat(c){
  const {h}=c,mem=c.mem('chat'),d=c.d.chat;
  const head=h('header','kop klein',h('div','rij',h('a',{class:'terug',href:K.href('vandaag')},c.icon('terug'),K.W.today[c.lang])),
   h('div',{class:'rijtje',style:'margin-top:8px'},h('img',{class:'portret',src:c.img.youri,alt:'',width:'52',height:'52',style:'width:52px;height:52px;border:2px solid #F7F8F6'}),
    h('div',null,h('h1',{style:'margin:0;font-size:24px'},'Youri'),h('p','sub',w(c,'chatSub')))));
  if(!c.d.member?.client)return {head,main:[h('div','gesprek',h('div','bubbel hij',w(c,'chatNoPt')),h('a',{class:'knop vol',href:K.href('ai'),style:'align-self:stretch'},c.icon('ster'),w(c,'ai')))],nav:false};
  const log=h('div',{class:'gesprek','aria-live':'polite'});
  const pc=globalThis.FMZMemberCoach?.ptConsentCard?.(c);if(pc)log.append(pc);
  const sa=globalThis.FMZMemberCoach?.sleepAsk?.(c);if(sa)log.append(sa);
  const msgs=d?.messages||[];
  if(!d)log.append(h('p','leeg',w(c,'loading')));
  else if(!msgs.length)log.append(h('div','bubbel hij',w(c,'chatEmpty')));
  let lastDay=null;
  for(const m of msgs){const dd=K.amsDay(m.at);if(dd!==lastDay){lastDay=dd;log.append(h('span','dag',dd===K.amsDay(Date.now())?K.W.today[c.lang]:K.dateText(dd,c.lang,{weekday:false})));}
   log.append(h('div','bubbel '+(m.from==='lid'?'ik':'hij'),m.text,h('small',null,K.amsTime(m.at))));}
  const send=async text=>{
   text=String(text||'').trim();if(!text||mem.busy)return;mem.busy=true;
   try{const r=await c.req('member_chat_send',{text});if(!r?.ok)throw Error();c.d.chat=r;mem.draft='';}catch{c.toast(K.W.notSaved[c.lang],true);}
   mem.busy=false;c.rerender(true);
  };
  return {head,main:[log],footer:[typ(c,mem,send,null)],nav:false,scrollEnd:true};
 }
 return Object.freeze({A,intent,equipmentFor,sessionFor,ai,chat});
});
