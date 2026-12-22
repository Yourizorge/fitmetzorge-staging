'use strict';
// PT-assistent (spec 2026-12-22-pt-assistent-design.md): the draft Youri gets for one PT client.
// One small Claude request (same client and model as the coach and the weekupdate), no tools:
// a 2-3 sentence summary for Youri (Dutch) and a draft message to the client in Youri's own voice.
// Youri reads, edits and sends it himself; nothing here reaches the client. No name or e-mail goes to Claude.
// sim() is the free practice text (FMZ_PROEF_AI=sim).
const LANG={nl:'Dutch',en:'English',de:'German'};
const MAX_TOKENS=450,SUMMARY=900,MESSAGE=1000;
const SYSTEM=[
 'You are the assistant of Youri, a Dutch personal trainer (FitMetZorge). You prepare a DRAFT for Youri about one of his personal-training clients. Youri reads and edits it before anything goes to the client.',
 'The message is written as Youri himself (first person), in his voice: warm, direct, coaching, informal "je/jij", short sentences, encouraging without hype, never guilt or shame, concrete (one or two clear next steps).',
 'Use only the numbers and answers you are given (counted by the app); never invent numbers or progress.',
 'Adjustments in the data are only suggestions for Youri: never say that something has been changed or will be changed; at most ask if the client would like that.',
 'No medical advice, no diagnosis, no medication; with pain or health worries the message says Youri wants to discuss it in person or to see their GP.',
 'Answer in exactly two parts, plain text, no markdown, no emoji:',
 'SAMENVATTING: 2-3 short sentences in Dutch for Youri: how the client is doing and what needs his attention.',
 'BERICHT: the draft message to the client, at most about 80 words, no sign-off.'
].join('\n');
const KIND={checkin:'The client just filled in the weekly (or monthly) check-in ("checkin": energy, sleep, training and adherence 1-5 with 5 = best; stress and hunger 1-5 with 5 = high; note = their own words). React to the answers and the numbers.',
 week:'Weekly update from the numbers only (the client did not fill in the check-in).',
 month:'Monthly review from the numbers of the last 4 weeks ("weeks" = trainings per week, oldest first).',
 stil:'The client has not logged or trained anything in the app for a while ("days_quiet" = days since the last activity). Write a very short, warm check-in that starts with "Hoi," (or Hi/Hallo in the client\'s language, no name): notice it has been quiet, ask how it is going, no guilt, no pressure, and offer one small next step. At most about 40 words.',
 chat:'The client asked Youri something in the chat ("questions", newest last; "chat" = recent messages, from lid = client, youri = Youri). The message answers the questions.'};
const parse=t=>{const m=/SAMENVATTING:\s*([\s\S]*?)\n\s*BERICHT:\s*([\s\S]*)$/i.exec(t);if(!m)return null;
 const summary=m[1].trim().slice(0,SUMMARY),message=m[2].trim().slice(0,MESSAGE);return summary&&message?{summary,message}:null;};

function create({client,model,effort='low'}){
 if(!client||!model)throw Error('assistent_config');
 async function draft({kind,lang,stats,checkin=null,questions=[],chat=[],adjust=[]}){
  const usage={input:0,output:0};
  try{
   const data={stats,...(checkin?{checkin}:{}),...(questions.length?{questions:questions.slice(-5).map(q=>String(q).slice(0,1000))}:{}),
    ...(chat.length?{chat:chat.slice(-8).map(m=>({from:m.from,text:String(m.text).slice(0,600)}))}:{}),...(adjust.length?{adjustments_for_youri:adjust}:{})};
   const res=await client.beta.messages.create({model,max_tokens:MAX_TOKENS,betas:['server-side-fallback-2026-07-01'],fallbacks:'default',output_config:{effort},
    system:[{type:'text',text:SYSTEM,cache_control:{type:'ephemeral'}},{type:'text',text:(KIND[kind]||KIND.week)+' The BERICHT is in '+(LANG[lang]||LANG.nl)+'; the SAMENVATTING always in Dutch.'}],
    messages:[{role:'user',content:'Data (JSON): '+JSON.stringify(data)}]});
   const u=res?.usage||{};usage.input=(u.input_tokens||0)+(u.cache_read_input_tokens||0)+(u.cache_creation_input_tokens||0);usage.output=u.output_tokens||0;
   const text=(res?.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('').trim();
   if(!text||res.stop_reason==='refusal')return {ok:false,reason:'claude_empty',usage};
   const p=parse(text);if(!p)return {ok:false,reason:'claude_format',usage};
   return {ok:true,...p,usage};
  }catch{return {ok:false,reason:'claude_unavailable',usage};}
 }
 return Object.freeze({draft});
}

// Practice text (no Claude, no cost), clearly marked.
const P={
 mark:['(Oefenmodus, geen echte Claude) ','(Practice mode, not real Claude) ','(Übungsmodus, kein echtes Claude) '],
 tired:['Fijn dat je je check-in hebt ingevuld. Je energie en slaap waren laag: we houden het deze week rustig. Wil je dat ik je trainingen iets lichter maak?',
  'Thanks for filling in your check-in. Your energy and sleep were low: let\'s keep this week calm. Shall I make your trainings a bit lighter?',
  'Danke für deinen Check-in. Deine Energie und dein Schlaf waren niedrig: Wir machen diese Woche ruhig. Soll ich deine Trainings etwas leichter machen?'],
 good:['Mooi bezig deze week! Je hebt {a} trainingen gedaan. Volgende week: plan ze nu alvast in je agenda.',
  'Nice work this week! You did {a} trainings. Next week: put them in your calendar now.',
  'Stark diese Woche! Du hast {a} Trainings gemacht. Nächste Woche: Trag sie jetzt schon in deinen Kalender ein.'],
 stil:['Hoi, ik zag dat het even stil is in de app. Alles goed met je? Zin om deze week klein te beginnen, met één korte training? Laat maar weten.','Hi, I noticed it has been quiet in the app. Are you doing okay? Fancy starting small this week, with one short workout? Let me know.','Hallo, ich habe gesehen, dass es in der App gerade ruhig ist. Alles gut bei dir? Lust, diese Woche klein anzufangen, mit einem kurzen Training? Sag Bescheid.'],
 chat:['Goede vraag! Ik kijk er even naar en kom er vandaag bij je op terug.','Good question! I will look into it and get back to you today.','Gute Frage! Ich schaue es mir an und melde mich heute noch bei dir.']
};
function sim(){
 async function draft({kind,lang,stats:s,checkin=null,questions=[]}){
  const i=Math.max(0,['nl','en','de'].indexOf(lang)),done=s?.planned?s.workouts+' van '+s.planned+' trainingen':(s?.workouts||0)+' trainingen';
  let summary,message;
  if(kind==='stil'){summary='Al '+(s?.days_quiet??7)+' dagen niets gelogd of getraind in de app.';message=P.stil[i];}
  else if(kind==='chat'){summary='Stelt een vraag in de chat: "'+String(questions.at(-1)||'').slice(0,120)+'". Deze week '+done+'.';message=P.chat[i];}
  else if(checkin){const tired=checkin.energy<=2||checkin.sleep<=2||checkin.stress>=4;
   summary='Vulde de check-in in: energie '+checkin.energy+'/5, slaap '+checkin.sleep+'/5, stress '+checkin.stress+'/5. Deze week '+done+'.'+(checkin.note?' Notitie: "'+checkin.note.slice(0,120)+'".':'');
   message=tired?P.tired[i]:P.good[i].replace('{a}',s?.workouts||0);}
  else{summary='Geen check-in ingevuld. Deze week '+done+'.';message=P.good[i].replace('{a}',s?.workouts||0);}
  return {ok:true,summary:('(Oefenmodus) '+summary).slice(0,SUMMARY),message:(P.mark[i]+message).slice(0,MESSAGE),usage:{input:0,output:0}};
 }
 return Object.freeze({draft});
}
module.exports=Object.freeze({create,sim,SYSTEM,MAX_TOKENS,parse});
