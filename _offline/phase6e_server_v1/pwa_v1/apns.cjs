'use strict';
// iPhone-app (2026-12-26): pushmeldingen via Apple (APNs) voor de app uit de App Store / TestFlight. In die app bestaat Web
// Push niet; het toestel krijgt een Apple-token en staat in push_hook.cjs als {endpoint:'apns:<token>',keys:{p256dh:'',auth:''}}.
// Toestemming, nachtrust, daglimiet en opruimen doet push_hook.cjs, voor alle apparaten gelijk.
// - De tekst is een van de vaste zinnen hieronder (gelijk aan offline_sw.js, bewaakt door apns.test.cjs): nooit gezondheids-
//   of persoonsgegevens. Apple kan deze tekst lezen (Web Push is versleuteld), dus ook de eigenaar krijgt hier geen namen.
// - Aan met FMZ_APNS_KEY (inhoud van het .p8-bestand), FMZ_APNS_KEY_ID en FMZ_APNS_TEAM_ID. TestFlight en de App Store
//   gebruiken allebei de productie-server van Apple.
// - send() geeft alleen een HTTP-status (0 = niet bereikbaar, 410 = dit toestel bestaat niet meer); nooit een token of sleutel.
const http2=require('node:http2'),crypto=require('node:crypto');
const ORIGIN='https://api.push.apple.com',TOPIC='nl.fitmetzorge.app',JWT_MS=50*60000,IDLE_MS=60000;
const ID=/^[A-Z0-9]{10}$/,TOKEN=/^apns:([0-9a-f]{64,200})$/;
const BODY={nl:'Je hebt een nieuwe melding.',en:'You have a new notification.',de:'Du hast eine neue Mitteilung.'};
const TEXT={weekupdate:{nl:'Je weekupdate staat klaar.',en:'Your weekly update is ready.',de:'Dein Wochen-Update ist da.'},
 checkin:{nl:'Je check-in staat klaar.',en:'Your check-in is ready.',de:'Dein Check-in ist da.'},
 eten:{nl:'Even je eten van vandaag bijhouden?',en:'Want to log today\'s food?',de:'Magst du dein Essen von heute eintragen?'},
 training:{nl:'Vandaag is een trainingsdag. Je kunt het!',en:'Today is a training day. You\'ve got this.',de:'Heute ist Trainingstag. Du schaffst das!'},
 afspraak:{nl:'Je hebt binnenkort een afspraak met Youri.',en:'You have an appointment with Youri soon.',de:'Du hast bald einen Termin mit Youri.'},
 eigenaar:{nl:'Nieuws over je leden.',en:'News about your members.',de:'Neues zu deinen Mitgliedern.'},
 test:{nl:'Testmelding: pushberichten werken op dit apparaat.',en:'Test notification: push messages work on this device.',de:'Testmitteilung: Push-Mitteilungen funktionieren auf diesem Gerät.'}};
const tokenOf=endpoint=>typeof endpoint==='string'?TOKEN.exec(endpoint)?.[1]||null:null;
function payloadOf({lang='nl',topic=null}={}){
 const l=Object.hasOwn(BODY,lang)?lang:'nl',own=topic==='eigenaar';
 const body=Object.hasOwn(TEXT,topic||'')?TEXT[topic][l]:BODY[l];
 return {aps:{alert:{title:'Fit Met Zorge',body},sound:'default','thread-id':own?'fmz-eigenaar':'fmz-melding'},route:own?'#eigenaar/instellingen':'#lid/meldingen'};
}
function privateKeyOf(pem){
 try{const k=crypto.createPrivateKey(String(pem).replace(/\\n/g,'\n').trim());
  return k.asymmetricKeyType==='ec'&&k.asymmetricKeyDetails?.namedCurve==='prime256v1'?k:null;}catch{return null;}
}
function fromEnv(env=process.env){
 const keyId=String(env?.FMZ_APNS_KEY_ID||'').trim(),teamId=String(env?.FMZ_APNS_TEAM_ID||'').trim();
 if(!env?.FMZ_APNS_KEY||!ID.test(keyId)||!ID.test(teamId))return null;
 const key=privateKeyOf(env.FMZ_APNS_KEY);return key?{key,keyId,teamId}:null;
}
function describe(env=process.env){
 if(!env?.FMZ_APNS_KEY)return 'iPhone-meldingen: uit (geen sleutel)';
 return fromEnv(env)?'iPhone-meldingen: echt (Apple)':'iPhone-meldingen: uit (sleutel, key-id of team-id klopt niet)';
}
function create({key,keyId,teamId,topic=TOPIC,origin=ORIGIN,now=()=>Date.now(),timeout=10000,connect:open=http2.connect}){
 let session=null,jwt=null;
 function auth(){
  const t=now();
  if(!jwt||t-jwt.at>=JWT_MS||t<jwt.at){const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),head=enc({alg:'ES256',kid:keyId})+'.'+enc({iss:teamId,iat:Math.floor(t/1000)});
   jwt={at:t,value:head+'.'+crypto.sign('sha256',Buffer.from(head),{key,dsaEncoding:'ieee-p1363'}).toString('base64url')};}
  return 'bearer '+jwt.value;
 }
 function connect(){
  if(session&&!session.closed&&!session.destroyed)return session;
  const s=open(origin),drop=()=>{if(session===s)session=null;};
  s.on('error',drop);s.on('close',drop);s.on('goaway',drop);
  s.unref(); // houdt het afsluiten van de server niet op
  s.setTimeout(IDLE_MS,()=>{drop();s.close();});
  return session=s;
 }
 function send(token,notice){
  return new Promise(resolve=>{
   let status=0,body='',done=false,timer=null;const end=x=>{if(done)return;done=true;clearTimeout(timer);resolve(x);};
   try{
    const s=connect(),st=s.request({':method':'POST',':path':'/3/device/'+token,authorization:auth(),'apns-topic':topic,'apns-push-type':'alert','apns-priority':'10',
     'apns-expiration':String(Math.floor(now()/1000)+86400),'content-type':'application/json'});
    // Geen antwoord: de verbinding kan dood zijn, dus de volgende melding begint met een nieuwe.
    timer=setTimeout(()=>{end(0);if(session===s)session=null;s.destroy();},timeout);
    st.setEncoding('utf8');st.on('response',h=>{status=Number(h[':status'])||0;});st.on('data',c=>{if(body.length<2000)body+=c;});
    st.on('error',()=>end(0));st.on('close',()=>end(0));
    // BadDeviceToken: Apple kent dit toestel niet; opnieuw proberen heeft geen zin, dus net als 410 opruimen.
    st.on('end',()=>{let reason=null;try{reason=JSON.parse(body).reason;}catch{}end(status===400&&reason==='BadDeviceToken'?410:status);});
    st.end(JSON.stringify(payloadOf(notice)));
   }catch{end(0);}
  });
 }
 return Object.freeze({send,close(){const s=session;session=null;try{s?.destroy();}catch{}}});
}
module.exports=Object.freeze({create,fromEnv,describe,payloadOf,tokenOf});
