'use strict';
(()=>{
 const cold=document.body.hasAttribute('data-offline-shell');
 const words={
  // Fase 12: plain member language in the house style (no 'server'/'access blocked' jargon).
  title:['Je bent offline','You are offline','Du bist offline'],
  status:['Fit Met Zorge kan nu geen verbinding maken. Controleer je wifi of mobiele data.','Fit Met Zorge cannot connect right now. Check your Wi-Fi or mobile data.','Fit Met Zorge kann gerade keine Verbindung herstellen. Prüfe dein WLAN oder deine mobilen Daten.'],
  privacy:['Je gegevens blijven veilig. Ze verschijnen weer zodra je opnieuw bent ingelogd.','Your data stays safe. It appears again once you have signed in again.','Deine Daten bleiben sicher. Sie erscheinen wieder, sobald du dich erneut angemeldet hast.'],
  drafts:['Had je iets ingevuld en nog niet opgeslagen? Dat kan nog op dit toestel staan. Na het inloggen controleer je het en sla je het zelf op.','Did you enter something that was not saved yet? It may still be on this device. After signing in, check it and save it yourself.','Hast du etwas eingegeben, das noch nicht gespeichert war? Es kann noch auf diesem Gerät sein. Nach der Anmeldung prüfst du es und speicherst es selbst.'],
  reconnect:['Opnieuw proberen','Try again','Erneut versuchen'],
  note:['Er wordt niets automatisch verstuurd.','Nothing is sent automatically.','Es wird nichts automatisch gesendet.'],
  online:['Je verbinding lijkt terug. Tik op Opnieuw proberen.','Your connection seems to be back. Tap Try again.','Deine Verbindung scheint zurück zu sein. Tippe auf Erneut versuchen.'],
  live:['Offline: wat je nu invult, blijft alleen op dit toestel tot je het zelf opnieuw opslaat.','Offline: what you enter now stays only on this device until you save it again yourself.','Offline: Was du jetzt eingibst, bleibt nur auf diesem Gerät, bis du es selbst erneut speicherst.'],
  ready:['Offlinepagina staat klaar. Je gegevens worden niet op dit toestel bewaard.','Offline page is ready. Your data is not stored on this device.','Offline-Seite ist bereit. Deine Daten werden nicht auf diesem Gerät gespeichert.'],
  unavailable:['Offlinepagina niet beschikbaar. Opnieuw openen lukt alleen met verbinding.','Offline page unavailable. Reopening needs a connection.','Offline-Seite nicht verfügbar. Erneutes Öffnen geht nur mit Verbindung.'],
  light:['Licht','Light','Hell'],dark:['Donker','Dark','Dunkel'],language:['Taal','Language','Sprache'],theme:['Thema','Theme','Design']
 };
 const lang=document.querySelector('#lang'),theme=document.querySelector('#theme');
 let index=0,ready=false,restored=false;
 // Device display choices only. No account preferences, IDs or auth state.
 try{const p=JSON.parse(localStorage.getItem('fmz-shell-display-v1'));if(p&&['nl','en','de'].includes(p.language)&&['light','dark'].includes(p.theme)){index=['nl','en','de'].indexOf(p.language);lang.value=String(index);theme.value=p.theme;}}catch(_){}
 function paint(){
  index=Number(lang.value);if(!Number.isInteger(index)||index<0||index>2)index=0;
  document.documentElement.lang=['nl','en','de'][index];document.body.dataset.theme=theme.value==='dark'?'dark':'light';
  lang.setAttribute('aria-label',words.language[index]);theme.setAttribute('aria-label',words.theme[index]);
  theme.options[0].textContent=words.light[index];theme.options[1].textContent=words.dark[index];
  if(cold){for(const key of ['title','status','privacy','drafts','reconnect','note'])document.querySelector('#shell-'+key).textContent=words[key][index];if(restored)document.querySelector('#shell-status').textContent=words.online[index];}
  else{const node=document.querySelector('#offline-status');if(node)node.textContent=words[!navigator.onLine?'live':ready?'ready':'unavailable'][index];}
 }
 function change(){paint();try{localStorage.setItem('fmz-shell-display-v1',JSON.stringify({language:['nl','en','de'][index],theme:theme.value==='dark'?'dark':'light'}));}catch(_){} }
 lang.addEventListener('change',change);theme.addEventListener('change',change);
 window.addEventListener('offline',()=>{restored=false;paint();});window.addEventListener('online',()=>{restored=true;paint();});
 if(cold)document.querySelector('#shell-reconnect').onclick=()=>location.replace('/');
 else if(location.hostname==='127.0.0.1'&&'serviceWorker' in navigator){
  navigator.serviceWorker.register('/offline_sw.js',{scope:'/',updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(()=>{ready=true;paint();}).catch(()=>{ready=false;paint();});
 }
 paint();
})();
