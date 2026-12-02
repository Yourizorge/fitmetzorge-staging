(function(root){
'use strict';
// Device/network status only: no account identifiers, drafts, credentials,
// timers, persistence, polling, retries or mutation dispatch.
function create(online=true){
 let generation=0,sequence=0,state=online?'unchecked':'offline';const listeners=new Set();
 const notify=listener=>{try{listener(state);}catch(_){/* Display cannot change a request outcome. */}};
 const publish=value=>{state=value;for(const listener of listeners)notify(listener);};
 return Object.freeze({
  state:()=>state,
  subscribe(fn){listeners.add(fn);notify(fn);return ()=>listeners.delete(fn);},
  network(available){online=available===true;generation++;publish(online?'unchecked':'offline');},
  begin(){const ticket=Object.freeze({generation,sequence:++sequence});if(online)publish('checking');return ticket;},
  finish(ticket,responded){if(ticket.generation!==generation||ticket.sequence!==sequence)return;publish(!online?'offline':responded===true?'responded':'unavailable');}
 });
}
function mount(connection,{document,window,checkConnection,reviewNavigation}){
 const node=document.querySelector('#connection-status'),button=document.querySelector('#connection-check'),lang=document.querySelector('#lang');
 if(!node||!button||!lang)return;
 const words={
  unchecked:['Verbinding met de appserver nog niet gecontroleerd.','Connection to the app server has not been checked.','Verbindung zum App-Server noch nicht geprüft.'],
  checking:['Verbinding met de appserver controleren…','Checking the app server connection…','Verbindung zum App-Server wird geprüft…'],
  responded:['Appserver reageert. Dit bevestigt niet dat een concept is opgeslagen.','App server responded. This does not confirm that a draft was saved.','App-Server antwortet. Das bestätigt nicht, dass ein Entwurf gespeichert wurde.'],
  unavailable:['Appserver niet bereikbaar of geen bruikbaar antwoord. Bewaarde concepten blijven behouden.','App server unavailable or no usable response. Saved drafts are kept.','App-Server nicht erreichbar oder keine nutzbare Antwort. Gespeicherte Entwürfe bleiben erhalten.'],
  offline:['Browser meldt offline. Bewaarde concepten blijven behouden; er wordt niets automatisch verzonden.','Browser reports offline. Saved drafts are kept; nothing is sent automatically.','Browser meldet offline. Gespeicherte Entwürfe bleiben erhalten; nichts wird automatisch gesendet.'],
  check:['Verbinding controleren','Check connection','Verbindung prüfen'],
  wait:['Rond de lopende handeling eerst af; er is geen extra aanvraag verzonden.','Finish the current operation first; no additional request was sent.','Laufenden Vorgang zuerst abschließen; keine zusätzliche Anfrage gesendet.']
 };
 let checking=false,deferred=false;
 function paint(){const index=['0','1','2'].includes(lang.value)?Number(lang.value):0,state=connection.state();node.textContent=words[state][index]+(deferred?' '+words.wait[index]:'');button.hidden=false;button.textContent=words.check[index];button.disabled=checking||state==='checking'||state==='offline';}
 connection.subscribe(paint);lang.addEventListener('change',paint);
 for(const [event,value] of [['offline',false],['online',true]])window.addEventListener(event,()=>{deferred=false;connection.network(value);});
 const check=async()=>{if(button.disabled||checking)return;checking=true;deferred=false;paint();try{deferred=await checkConnection()===false;}catch(_){/* Original request/session handling owns the failure. */}finally{checking=false;paint();}};
 button.onclick=()=>{if(button.disabled||checking)return;if(reviewNavigation)return reviewNavigation(check,button);return check();};
}
if(typeof module==='object')module.exports={create,mount};else{root.FMZConnection=create(navigator.onLine!==false);mount(root.FMZConnection,{document,window,checkConnection:()=>root.FMZCheckConnection(),reviewNavigation:(proceed,trigger)=>root.requestNavigation(proceed,trigger)});}
})(globalThis);
