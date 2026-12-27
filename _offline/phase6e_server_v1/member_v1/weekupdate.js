'use strict';
// Weekupdate van Youri AI (Youri 2026-12-22): the card on Vandaag with this week's (or month's) numbers and
// Youri AI's short text, a link to answer in the Youri AI chat, and once (after the first update was seen)
// the question whether the phone may get a notice. The server (youri_coach_v1/weekupdate.cjs) makes the update.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberWeekupdate=api;})(globalThis,()=>{
 const DL=()=>globalThis.FMZMemberDoelen||(typeof require==='function'?require('./doelen.js'):null);
 const T={
  steps:['Stappen gem.','Steps avg','Schritte Ø'],sleep:['Slaap gem.','Sleep avg','Schlaf Ø'],
  week:['Je weekupdate','Your weekly update','Dein Wochen-Update'],month:['Je maandterugblik','Your monthly review','Dein Monatsrückblick'],
  by:['van Youri AI','from Youri AI','von Youri AI'],
  workouts:['Trainingen','Trainings','Trainings'],prs:['Nieuwe PR\'s','New PRs','Neue Rekorde'],weight:['Gewicht','Weight','Gewicht'],
  toGo:['Nog tot streefgewicht','Still to target weight','Noch bis Zielgewicht'],food:['Voeding gelogd','Food logged','Essen protokolliert'],
  days:['dagen','days','Tage'],protein:['Eiwit gem.','Protein avg','Eiweiß Ø'],
  answer:['Antwoord Youri AI','Reply to Youri AI','Youri AI antworten'],hide:['Verbergen','Hide','Ausblenden'],
  pushQ:['Wil je een seintje op je telefoon als je volgende update klaarstaat?','Want a notice on your phone when your next update is ready?','Möchtest du eine Mitteilung aufs Handy, wenn dein nächstes Update da ist?'],
  yes:['Ja, graag','Yes, please','Ja, gerne'],no:['Nee, dank je','No, thanks','Nein, danke'],
  home:['Tip: zet de app op je beginscherm (Deel, dan "Zet op beginscherm"). Dan kan Youri AI je een seintje sturen als je update klaarstaat.',
   'Tip: add the app to your home screen (Share, then "Add to Home Screen"). Then Youri AI can send you a notice when your update is ready.',
   'Tipp: Leg die App auf deinen Home-Bildschirm (Teilen, dann "Zum Home-Bildschirm"). Dann kann Youri AI dir eine Mitteilung schicken, wenn dein Update da ist.'],
  ok:['Oké','OK','OK'],pushOn:['Top, je krijgt voortaan een seintje.','Great, you will get a notice from now on.','Super, du bekommst ab jetzt eine Mitteilung.'],
  pushOff:['Geen probleem. Je ziet je update altijd hier en in je meldingen.','No problem. You always see your update here and in your notifications.','Kein Problem. Du siehst dein Update immer hier und in deinen Mitteilungen.'],
  practice:['Oefenmodus: maak nu een update (oefenen, gratis).','Practice mode: make an update now (practice, free).','Übungsmodus: Jetzt ein Update machen (Übung, kostenlos).'],
  makeWeek:['Maak weekupdate','Make weekly update','Wochen-Update machen'],makeMonth:['Maak maandterugblik','Make monthly review','Monatsrückblick machen'],
  made:['Je update staat klaar.','Your update is ready.','Dein Update ist da.'],
  ci:['Je check-in staat klaar','Your check-in is ready','Dein Check-in ist da'],ciMonth:['Je maandcheck-in staat klaar','Your monthly check-in is ready','Dein Monats-Check-in ist da'],
  ciSub:['Een paar tikken over je week. Youri AI geeft je daarna je focus voor volgende week.','A few taps about your week. Then Youri AI gives you your focus for next week.','Ein paar Klicks zu deiner Woche. Danach gibt dir Youri AI deinen Fokus für nächste Woche.'],
  ciSubPt:['Een paar tikken over je week. Youri bekijkt je antwoorden zelf.','A few taps about your week. Youri looks at your answers himself.','Ein paar Klicks zu deiner Woche. Youri sieht sich deine Antworten selbst an.'],
  ciSubPtShare:['Een paar tikken over je week. Youri ziet je antwoorden pas als je je gegevens met hem deelt.','A few taps about your week. Youri only sees your answers once you share your data with him.','Ein paar Klicks zu deiner Woche. Youri sieht deine Antworten erst, wenn du deine Daten mit ihm teilst.'],
  ciEval:['Dit is ook je 4-wekenevaluatie: je hoeft die niet apart in te vullen.','This is also your 4-week evaluation: no need to fill that in separately.','Das ist auch deine 4-Wochen-Auswertung: Du musst sie nicht extra ausfüllen.'],
  fill:['Invullen','Fill in','Ausfüllen'],
  q_energy:['Energie','Energy','Energie'],lo_energy:['laag','low','niedrig'],hi_energy:['hoog','high','hoch'],
  q_sleep:['Slaap','Sleep','Schlaf'],lo_sleep:['slecht','poor','schlecht'],hi_sleep:['goed','good','gut'],
  q_stress:['Stress','Stress','Stress'],lo_stress:['weinig','little','wenig'],hi_stress:['veel','a lot','viel'],
  q_hunger:['Honger','Hunger','Hunger'],lo_hunger:['weinig','little','wenig'],hi_hunger:['veel','a lot','viel'],
  q_training:['Hoe ging trainen?','How did training go?','Wie lief das Training?'],lo_training:['zwaar','hard','schwer'],hi_training:['top','great','super'],
  q_adherence:['Hoe goed hield je je aan je plan?','How well did you stick to your plan?','Wie gut hast du deinen Plan eingehalten?'],lo_adherence:['nauwelijks','hardly','kaum'],hi_adherence:['helemaal','fully','voll'],
  weightQ:['Gewicht (kg, mag leeg)','Weight (kg, optional)','Gewicht (kg, optional)'],waistQ:['Taille (cm, mag leeg)','Waist (cm, optional)','Taille (cm, optional)'],
  noteQ:['Nog iets kwijt?','Anything else?','Noch etwas?'],photo:['Foto toevoegen bij de fotocheck','Add a photo in the photo check','Foto beim Fotocheck hinzufügen'],
  send:['Versturen','Send','Senden'],sending:['Versturen…','Sending…','Senden…'],
  sentAi:['Verstuurd. Het antwoord van Youri AI staat bij je weekupdate en in de chat.','Sent. Youri AI\'s answer is in your week update and in the chat.','Gesendet. Die Antwort von Youri AI steht bei deinem Wochen-Update und im Chat.'],
  sentPt:['Verstuurd. Youri bekijkt je check-in.','Sent. Youri will look at your check-in.','Gesendet. Youri sieht sich deinen Check-in an.'],
  sentStored:['Verstuurd en bewaard. Dank je!','Sent and saved. Thank you!','Gesendet und gespeichert. Danke!'],
  makeCheckin:['Open check-in','Open check-in','Check-in öffnen'],
  failed:['Dat lukte nu niet. Heb je Youri AI aangezet en deze week iets gelogd?','That did not work. Did you switch on Youri AI and log something this week?','Das hat nicht geklappt. Hast du Youri AI eingeschaltet und diese Woche etwas protokolliert?']
 };
 const SHOW_MS=7*864e5,QUESTIONS=['energy','sleep','stress','hunger','training','adherence'];
 const num=(v,lo,hi)=>{const t=String(v??'').trim().replace(',','.');if(!t)return null;const n=Number(t);return Number.isFinite(n)&&n>=lo&&n<=hi?Math.round(n*10)/10:undefined;};
 const ready=a=>QUESTIONS.every(q=>Number.isInteger(a[q])&&a[q]>=1&&a[q]<=5);
 // The check-in as the server wants it, or null when something does not fit.
 function payload(a){if(!ready(a))return null;const weight=num(a.weight,30,300),waist=num(a.waist,40,200),note=String(a.note||'').trim();
  if(weight===undefined||waist===undefined||note.length>400)return null;return {...Object.fromEntries(QUESTIONS.map(q=>[q,a[q]])),weight,waist,note};}
 const hidesEval=c=>c?.d?.weekupdate?.checkin?.evaluation===true;

 const dec=(x,l)=>String(x).replace('.',l===1?'.':',');
 // [label, value] pairs for the numbers that are there.
 function tiles(st,l){
  const out=[[T.workouts[l],st.planned?st.workouts+' / '+st.planned:String(st.workouts)]];
  if(st.prs?.count)out.push([T.prs[l],String(st.prs.count)]);
  if(st.weight&&st.weight.delta!==null&&st.weight.delta!==undefined)out.push([T.weight[l],(st.weight.delta>0?'+':'')+dec(st.weight.delta,l)+' kg']);
  if(st.weight&&st.weight.toGo!==null&&st.weight.toGo!==undefined&&st.weight.toGo>0)out.push([T.toGo[l],dec(st.weight.toGo,l)+' kg']);
  out.push([T.food[l],st.food.days+' / '+(st.kind==='month'?28:7)+' '+T.days[l]]);
  if(st.food.protein!==null&&st.food.proteinGoal)out.push([T.protein[l],st.food.protein+' / '+st.food.proteinGoal+' g']);
  if(st.steps&&st.kind==='month')out.push([T.steps[l],DL().num(st.steps.avg,l)+' / '+DL().num(st.steps.goal,l)]);
  if(st.sleep&&st.kind==='month')out.push([T.sleep[l],DL().uur(st.sleep.avg,l)+' / '+DL().uur(st.sleep.goal,l)]);
  return out;
 }
 const hideKey=u=>u.week+':'+u.at;
 const visible=(u,now,hidden)=>!!u&&now-u.at<SHOW_MS&&hidden!==hideKey(u);
 // 'ask' | 'homescreen' | null. Asked once, and only after the member saw an update.
 function pushAsk({seen,asked,permission,ios,standalone}){
  if(!seen||asked)return null;
  if(ios&&!standalone)return 'homescreen'; // iPhone: push only works from the home-screen app
  return permission==='default'?'ask':null;
 }
 const store={get:k=>{try{return globalThis.localStorage?.getItem(k)??null;}catch{return null;}},set:(k,v)=>{try{globalThis.localStorage?.setItem(k,v);}catch{}}};
 const K_HIDE='fmz-wu-hidden',K_SEEN='fmz-wu-seen',K_ASKED='fmz-wu-push-asked';
 function env(win=globalThis){
  const P=pc({}),app=P?.appSub?.(win); // iPhone app: no home screen tip, push goes through Apple
  if(app!==undefined)return {ios:true,standalone:true,permission:app?'granted':P.check(win)?'unsupported':'default'};
  const nav=globalThis.navigator||{},ua=String(nav.userAgent||'');
  const ios=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&nav.maxTouchPoints>1);
  let standalone=false;try{standalone=nav.standalone===true||!!globalThis.matchMedia?.('(display-mode: standalone)').matches;}catch{}
  const permission=typeof globalThis.Notification==='function'&&'serviceWorker' in nav?globalThis.Notification.permission:'unsupported';
  return {ios,standalone,permission};
 }
 // R6 push (2026-12-23): pwa_v1/push_client.js does the browser part (worker on scope '/', permission first in the tap);
 // the push setting goes on only after the server stored this phone, and a failure is said, not swallowed.
 const pc=c=>c.pushClient||globalThis.FMZPushClient||(typeof require==='function'?require('../pwa_v1/push_client.js'):null);
 const saver=c=>sub=>c.req('weekupdate_push',{subscription:sub});
 function pushYes(c){
  const l=c.lang;store.set(K_ASKED,'1');
  const job=pc(c).enable({win:c.win||globalThis,key:c.d.weekupdate?.push?.key,save:saver(c)}); // inside the tap (iOS)
  return job.then(async r=>{
   if(r.ok){try{const a=await c.req('achieve_read',{});const ok=a?.settings?(a.settings.push?{ok:true}:await c.req('achieve_settings',{settings:{...a.settings,push:true}})):null;
     if(!ok?.ok)r={ok:false,code:'server'};}catch{r={ok:false,code:'server'};}}
   if(r.ok){c.toast(T.pushOn[l]);c.load?.(['meldingen','achieve']);}else c.toast(pc(c).errorText(r.code,l),true);
   c.rerender();
  });
 }
 async function make(c,kind,op='weekupdate_now'){
  const r=await c.req(op,{kind}).catch(()=>null);
  if(r?.ok){c.d.weekupdate=r;store.set(K_HIDE,'');c.toast(T.made[c.lang]);c.load?.(['chat','coach','achieve']);}
  else c.toast(T.failed[c.lang],true);
  c.rerender();
 }
 // Review 2026-12-22: the form starts empty (an old weight sent again every week looked like a new measurement).
 const startAnswers=()=>({note:'',weight:'',waist:''});
 const subKey=w=>w?.pt?(w.share===false?'ciSubPtShare':'ciSubPt'):'ciSub';
 const sentKey=r=>r?.received==='youri'?'sentPt':r?.received==='stored'?'sentStored':'sentAi';
 // Sign-out: remove this phone's push subscription on the server and in the browser, so the next member on this
 // phone never gets a push meant for someone else.
 async function pushOff(req,nav=globalThis.navigator,win=globalThis){
  try{let sub=pc({})?.appSub?.(win);
   if(sub===undefined){const reg=await nav?.serviceWorker?.getRegistration?.();sub=await reg?.pushManager?.getSubscription?.();}
   if(!sub)return false;
   try{await req('weekupdate_push_off',{endpoint:sub.endpoint});}catch{}
   try{await sub.unsubscribe();}catch{}
   return true;}catch{return false;}
 }
 function checkinCard(c,w,practice){
  const {h}=c,l=c.lang,m=c.mem('weekupdate'),v=w.checkin,a=m.answers||(m.answers=startAnswers());
  const head=h('div','rijtje',h('img',{src:c.img.ai,alt:'',width:'44',height:'44',class:'wu-foto'}),
   h('div',{style:'flex:1;min-width:0'},h('h2',null,(v.kind==='month'?T.ciMonth:T.ci)[l]),h('p','label',T[subKey(w)][l])));
  if(!m.open)return h('section',{class:'kaart wu'},head,v.evaluation?h('p','label',T.ciEval[l]):null,
   h('div','wu-acties',h('button',{type:'button',class:'knop vol klein',on:{click:()=>{m.open=true;c.load?.(['fotocheck','member']);c.rerender();}}},T.fill[l])),practice);
  const rows=QUESTIONS.map(q=>h('div',{class:'wu-vraag',role:'group','aria-label':T['q_'+q][l]},h('p',null,h('b',null,T['q_'+q][l])),
   h('div','wu-schaal',...[1,2,3,4,5].map(n=>h('button',{type:'button',class:'wu-tik','aria-pressed':String(a[q]===n),'aria-label':T['q_'+q][l]+' '+n,on:{click:()=>{a[q]=n;c.rerender();}}},String(n)))),
   h('div','wu-uiteinden',h('span',null,'1 '+T['lo_'+q][l]),h('span',null,'5 '+T['hi_'+q][l]))));
  const field=(k,label,attrs)=>h('label','wu-veld',h('span',null,label),h('input',{...attrs,value:a[k],on:{input:e=>{a[k]=e.target.value;}}}));
  const FC=globalThis.FMZMemberFotocheck,photo=FC&&c.d.fotocheck&&FC.state?.(c.d.fotocheck)==='ready'?h('a',{class:'link',href:c.K.href('voortgang')},T.photo[l]):null;
  const p=payload(a);
  return h('section',{class:'kaart wu'},head,v.evaluation?h('p','label',T.ciEval[l]):null,...rows,
   field('weight',T.weightQ[l],{type:'text',inputmode:'decimal',autocomplete:'off'}),field('waist',T.waistQ[l],{type:'text',inputmode:'decimal',autocomplete:'off'}),
   h('label','wu-veld',h('span',null,T.noteQ[l]),h('textarea',{maxlength:'400',rows:'3',on:{input:e=>{a.note=e.target.value;}}},a.note)),
   photo,
   h('div','wu-acties',h('button',{type:'button',class:'knop vol klein',disabled:!ready(a)||m.busy,on:{click:async()=>{
    const body=payload(a);if(!body){c.toast(T.failed[l],true);return;}m.busy=true;c.rerender();
    const r=await c.req('checkin_send',body).catch(()=>null);m.busy=false;
    if(r?.ok){m.open=false;m.answers=null;c.d.weekupdate=r;c.toast(T[sentKey(r)][l]);c.load?.(['chat','coach','member','achieve']);}
    else c.toast(T.failed[l],true);
    c.rerender();}}},m.busy?T.sending[l]:T.send[l])),practice);
 }
 function card(c){
  const {h}=c,l=c.lang,w=c.d.weekupdate,m=c.mem('weekupdate');
  if(!w)return null;
  if(!m.lang){m.lang=true;c.req('weekupdate_read',{language:['nl','en','de'][l]}).catch(()=>{});} // the update comes in the member's language
  const e=env();
  if(!m.sub&&e.permission==='granted'&&w.push?.key){m.sub=true;pc(c)?.sync({win:c.win||globalThis,key:w.push.key,save:saver(c)}).catch(()=>{});} // re-send on app start, never asks
  const u=w.update,practice=w.practice?h('div',{class:'wu-oefen'},h('p','label',T.practice[l]),
   h('div','wu-acties',h('button',{type:'button',class:'pil',on:{click:()=>make(c,'week','checkin_now')}},T.makeCheckin[l]),
    h('button',{type:'button',class:'pil',on:{click:()=>make(c,'week')}},T.makeWeek[l]),h('button',{type:'button',class:'pil',on:{click:()=>make(c,'month')}},T.makeMonth[l]))):null;
  if(w.checkin)return checkinCard(c,w,practice);
  if(!visible(u,Date.now(),store.get(K_HIDE)))return practice?h('section','kaart wu',practice):null;
  const seen=store.get(K_SEEN);if(!seen)store.set(K_SEEN,hideKey(u));
  const ask=pushAsk({seen:!!seen,asked:!!store.get(K_ASKED),...e});
  // The small step for the daily goals (monthly): the member says yes or no right here.
  const stap=u.kind==='month'?(c.d.coach?.proposals||[]).find(p=>p.kind==='goals'&&p.status==='open'):null;
  return h('section',{class:'kaart wu','aria-label':T[u.kind]?.[l]||T.week[l]},
   h('div','rijtje',h('img',{src:c.img.ai,alt:'',width:'44',height:'44',class:'wu-foto'}),
    h('div',{style:'flex:1;min-width:0'},h('h2',null,(T[u.kind]||T.week)[l]),h('p','label',T.by[l]+' · '+c.K.shortDate(u.stats.from,l)+' – '+c.K.shortDate(u.stats.to,l)))),
   h('div','wu-cijfers',...tiles(u.stats,l).map(([k,v])=>h('div','wu-tegel',h('b',null,v),h('span',null,k)))),
   u.text?h('p','wu-tekst',u.text):null,u.text?globalThis.FMZMemberMelden?.part(c,{bron:'weekupdate',key:'wu-'+u.week+u.kind,tekst:u.text}):null,
   stap?globalThis.FMZMemberCoach?.card(c,stap):null,
   h('div','wu-acties',h('a',{class:'knop vol klein',href:c.K.href('ai')},T.answer[l]),
    h('button',{type:'button',class:'link',on:{click:()=>{store.set(K_HIDE,hideKey(u));c.rerender();}}},T.hide[l])),
   ask==='ask'?h('div',{class:'wu-push',role:'group'},h('p',null,T.pushQ[l]),h('div','wu-acties',
    h('button',{type:'button',class:'pil',on:{click:()=>pushYes(c)}},T.yes[l]),
    h('button',{type:'button',class:'pil',on:{click:()=>{store.set(K_ASKED,'1');c.toast(T.pushOff[l]);c.rerender();}}},T.no[l]))):null,
   ask==='homescreen'?h('div',{class:'wu-push',role:'note'},h('p',null,T.home[l]),
    h('button',{type:'button',class:'pil',on:{click:()=>{store.set(K_ASKED,'1');c.rerender();}}},T.ok[l])):null,
   practice);
 }
 return Object.freeze({T,QUESTIONS,tiles,visible,hideKey,pushAsk,ready,payload,hidesEval,card,startAnswers,subKey,sentKey,env,pushOff,pushYes});
});
