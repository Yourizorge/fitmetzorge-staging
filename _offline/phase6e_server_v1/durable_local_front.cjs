'use strict';
// Durable LOCAL front: the same candidate UI/assets as product_extensions_preview.cjs,
// but /api/login|logout|today|action go to the original Python server.py Application
// backed by a real loopback PostgreSQL (durable_local.py). The browser never chooses
// actor, role or store: those come from the backend session only.
// Rewards stay a process-memory sidecar (explicitly labelled), extensions stay read-only.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spawn}=require('node:child_process');
const {FILES,previewHtml}=require('./trainer_directory_preview.cjs');
const extensions=require('./product_extensions.cjs');
const root=path.resolve(__dirname,'../..');
const PROXIED=new Set(['/api/login','/api/logout','/api/today','/api/action']);
// Online only (FMZ_MODE=hosted): sign-up, forgot password, mail links, new password (Supabase Auth via the backend).
const HOSTED_PROXIED=new Set(['/api/signup','/api/recover','/api/resend','/api/verify','/api/password']);
// Online: at most 10 requests per 10 minutes per client address, per route.
const LIMITED=new Set(['/api/login','/api/signup','/api/recover','/api/resend','/api/verify','/auth/bevestig']);
const MAIL_ROUTES=new Set(['/api/signup','/api/recover','/api/resend']),MAIL_TOTAL_CAP=200;
const LINK_TYPES=new Set(['signup','recovery','invite','email']);
const REWARD_ACTIONS=new Set(['finish12','start12','recovery']);
const GROWTH_ACTIONS=new Set(['finish12','finish_workout']); // growth_v1 training log
const GrowthFront=require('./growth_v1/front.cjs');
const AchieveFront=require('./achieve_v1/front.cjs');
const CijfersFront=require('./cijfers_v1/front.cjs'); // fase 11: owner page Cijfers + anonymous usage counts
const FotocheckFront=require('./fotocheck_v1/front.cjs'),FotoCrypto=require('./fotocheck_v1/crypto.cjs'); // Youri AI photo check (member-only, sealed)
const CoachFront=require('./coach_v1/front.cjs');
const MemberFront=require('./member_v1/front.cjs'); // member_v1: nieuwe ledenapp (trackers + chat met Youri) // coach_v1: owner console (PT clients, consent, notes, dashboard) // achieve_v1: week streak, achievements, notifications
// Testronde 3: a training the member finished in the app ("Training afronden") counts for the week streak and "Eerste
// training" from 1 set (Fleur: 1 of 15). growth_v1 counts a day from 3 sets (its other sources); sets is only that check.
const countedSets=(sets,finished)=>finished===true&&Number.isSafeInteger(sets)&&sets>=1?Math.max(sets,3):sets;
const KNOWN=['version_conflict','duplicate_conflict','schedule','consent','approvals','actor','login_required','csrf'];

function assets(){
 const map=new Map(FILES.map(name=>['/'+name,path.join(__dirname,name)]));
 require('./candidate_assets.cjs').mount(map);
 map.set('/',path.join(__dirname,'ui.html'));map.set('/workout-model.js',path.join(root,'assets/training-workout-model.js'));map.set('/brand.png',path.join(root,'assets/fit-met-zorge-logo-cropped.png'));
 for(const name of extensions.ASSETS)map.set('/'+name,path.join(__dirname,name));
 if(extensions.STATIC)for(const [url,file] of Object.entries(extensions.STATIC))map.set(url,file); // Youri AI avatar
 // billing_v1 (durable app only): Abonnement/Beheer UI, home-screen install, manifest + icons.
 for(const name of BILLING_ASSETS)map.set('/'+name,path.join(__dirname,name));
 // Fase 12 (pwa_v1): fjord manifest + icons; the old billing_v1 icons stay on disk but are no longer served.
 map.set('/manifest.webmanifest',path.join(__dirname,'pwa_v1/manifest.webmanifest'));
 for(const s of [180,192,512])map.set('/icons/icon-'+s+'.png',path.join(__dirname,'pwa_v1/icons/icon-'+s+'.png'));
 for(const f of ['icon-192.png','icon-512.png','icon-512-maskable.png'])map.set('/pwa/icons/'+f,path.join(__dirname,'pwa_v1/icons/'+f));
 map.set('/favicon.ico',path.join(__dirname,'pwa_v1/icons/favicon-32.png'));
 // App-winkels: the Android app (Trusted Web Activity) may open this site full screen (pwa_v1/winkel.test.cjs).
 map.set('/.well-known/assetlinks.json',path.join(__dirname,'pwa_v1/assetlinks.json'));
 // account_v1 (online only, does nothing without data-fmz-hosted): sign-up and forgot password.
 for(const f of ['account_v1/ui.js','account_v1/ui.css'])map.set('/'+f,path.join(__dirname,f));
 // Barcode reader for phones without BarcodeDetector (iPhone): loaded only when a member taps scan.
 for(const f of ['member_v1/vendor/zxing/zxing-reader.js','member_v1/vendor/zxing/zxing_reader.wasm'])map.set('/'+f,path.join(__dirname,f));
 return map;
}
// Exercise animations: rig, equipment, names and every muscle group that has both its moves and its texts.
function oefeningAssets(){
 const dir=path.join(__dirname,'oefeningen_v1'),groups=fs.existsSync(path.join(dir,'poses'))?fs.readdirSync(path.join(dir,'poses')).filter(f=>f.endsWith('.js')&&fs.existsSync(path.join(dir,'text',f))).sort():[];
 return ['oefeningen_v1/gear.js','oefeningen_v1/rig.js','oefeningen_v1/names.js','oefeningen_v1/dubbel.js','oefeningen_v1/namen_nl_de.js','oefeningen_v1/naam.js','oefeningen_v1/bekendheid.js','oefeningen_v1/zoek.js','oefeningen_v1/aliases.js',...groups.flatMap(f=>['oefeningen_v1/poses/'+f,'oefeningen_v1/text/'+f]),'member_v1/oefening.js'];
}
const BILLING_ASSETS=['pwa_v1/push_client.js', // R6 push: turning push on + test message (members and owner)
 'billing_v1/ui.css','billing_v1/install.css','billing_v1/install_ui.js','winkel_v1/winkel.js','billing_v1/ui.js','billing_v1/owner_ui.js',
 'geld_v1/ui.css','geld_v1/model.js','geld_v1/ask.js','geld_v1/ui.js','growth_v1/ui.css','growth_v1/ui.js','achieve_v1/ui.css','achieve_v1/ui.js',
 'owner_v1/ui.css','owner_v1/work.js','owner_v1/agenda_say.js','owner_v1/agenda.js','owner_v1/inbox.js','owner_v1/appschema.js','owner_v1/berichten.js','owner_v1/cijfers.js','owner_v1/instroom.js','owner_v1/ledenweek.js','owner_v1/verzet.js','owner_v1/meldingen_ui.js','owner_v1/ai_meldingen.js','owner_v1/privacy.js','owner_v1/ui.js','coach_v1/ui.js',
 'owner_v1/fonts/figtree-latin.woff2','owner_v1/fonts/zilla-slab-600-latin.woff2','owner_v1/fonts/zilla-slab-700-latin.woff2','owner_v1/logo-sneeuw.png',
 // member_v1: the new member app (layer over the classic member UI).
 'member_v1/ui.css','member_v1/foods.js','member_v1/recepten_data_1.js','member_v1/recepten_data_2.js','member_v1/recepten_data_3.js','member_v1/recepten_data_4.js','member_v1/recepten_data_5.js','member_v1/recepten_data_6.js','member_v1/recepten_data_7.js','member_v1/recepten_data_8.js','member_v1/recepten.js','member_v1/spieren.js','member_v1/kit.js',...oefeningAssets(),'member_v1/doelen.js','member_v1/screens.js','member_v1/coach.js','member_v1/intake.js','member_v1/aikeuze.js','member_v1/tour.js','member_v1/cadeau.js','member_v1/records.js','member_v1/ai.js','member_v1/fotocheck.js','member_v1/maaltijd.js',
 'member_v1/weekupdate.css','member_v1/weekupdate.js','member_v1/gewoonte.js','member_v1/uitleg.js', // weekupdate + check-in van Youri AI
 'member_v1/wensen.js', // wensen testklanten: tekstgrootte, thuis, inhalen, gewicht per week, sterker worden
 'member_v1/herinneringen.js','member_v1/verzetten.js', // herinneringen + afspraak verzetten (wens-meldingen 2026-12-22)
 'member_v1/melden.js','member_v1/bronnen.js','member_v1/historie.js','member_v1/los.js', // AI-antwoord melden, bronnen, historie en afspraken (2026-12-26)
 'member_v1/privacy.js', // Mijn gegevens: downloaden en account verwijderen (AVG, R7 wissen)
 'member_v1/eetmelding.js', // balk van Youri AI na het invullen van eten (2026-12-28)
 'member_v1/scan.js', // barcode lezen: uitsnede, verscherpen, controlecijfer (2026-12-29)
 'member_v1/ui.js',
 'member_v1/img/logo-sneeuw.png','member_v1/img/youri-ai.webp','member_v1/img/youri.webp','member_v1/img/houding-front.webp','member_v1/img/houding-side.webp','member_v1/img/houding-back.webp',
 // Youri AI duwtjes: de eerste 90 dagen (card on Vandaag; same rules as youri_coach_v1/duwtjes.cjs).
 'member_v1/eerste90.js','member_v1/schema_open.js',
 // pwa_v1 (fase 12): offline bar + page title for both apps.
 'pwa_v1/pwa.css','pwa_v1/pwa.js',
 // pwa_v1: "Open in Safari / Chrome" banner when the app is opened inside Instagram/Facebook (in-app browser).
 'pwa_v1/openbrowser.js',
 // instroom_v1: anonymous counter (visit / Open-button tap / first home-screen open), only {stap, bron} to /api/teller.
 'instroom_v1/teller.js',
 // skin_v1: the classic screens (login, account, intake, history, settings) in the app style.
 'skin_v1/app.css','skin_v1/app.js',
 // speed_v1: start-up reads in one request (before product_extensions_ui.js).
 'speed_v1/batch_client.js'];
const BILLING_HEAD='<link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#30566A"><link rel="apple-touch-icon" href="/icons/icon-180.png">'+
 '<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Fit Met Zorge">'+
 '<meta name="mobile-web-app-capable" content="yes"><link rel="icon" href="/favicon.ico" type="image/png">';
// Fase 12: member-facing title (was developer text) and safe-area aware viewport.
const HEAD_FIXES=[['<title>FitMetZorge | Lokale coachkandidaat</title>','<title>Fit Met Zorge</title>'],
 ['<meta name="viewport" content="width=device-width,initial-scale=1">','<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">']];
// Startscherm (2026-12-26): covers the page until startup_access.js knows whether someone is signed in, so the login form
// never flashes. Same look as the launch image of the iPhone app. Inline in the head: ready before the first paint.
// The animation is the safety net: after 8 s it is gone, also when a script did not load.
const START_STYLE='<style id="fmz-start-style">#fmz-start{display:none}'+
 'html[data-fmz-start] #fmz-start{display:grid;place-content:center;justify-items:center;gap:28px;position:fixed;inset:0;z-index:2147483000;background:#30566A;animation:fmz-start-weg 0s 8s forwards}'+
 '#fmz-start img{display:block;width:min(56vw,240px);height:auto}'+
 '#fmz-start i{width:26px;height:26px;border-radius:50%;border:3px solid rgba(247,248,246,.3);border-top-color:#F7F8F6;opacity:0;animation:fmz-start-draai 1s linear infinite,fmz-start-op .3s 1s forwards}'+
 '@keyframes fmz-start-weg{to{visibility:hidden}}@keyframes fmz-start-draai{to{transform:rotate(1turn)}}@keyframes fmz-start-op{to{opacity:1}}'+
 '@media (prefers-reduced-motion:reduce){#fmz-start i{animation:fmz-start-op .3s 1s forwards}}</style>';
const START_BODY='<div id="fmz-start" aria-hidden="true"><img src="/member_v1/img/logo-sneeuw.png" width="240" height="64" alt=""><i></i></div>';
const BANNER=[
 ['Synthetische preview — geen database, geen opslag.','Synthetische lokale app — opgeslagen in lokale PostgreSQL (alleen deze laptop).'],
 ['HTTP en aanmelden zijn gesimuleerd. Dit zijn geen echte ledengegevens.','Aanmelden is een lokale testlogin, geen echte Supabase Auth. Geen echte ledengegevens.'],
 ['Synthetic preview — no database, no saving.','Synthetic local app — saved in local PostgreSQL (this laptop only).'],
 ['HTTP and sign-in are simulated. No real member data.','Sign-in is a local test login, not real Supabase Auth. No real member data.'],
 ['Synthetische Vorschau — keine Datenbank, keine Speicherung.','Synthetische lokale App — in lokaler PostgreSQL gespeichert (nur dieser Laptop).'],
 ['HTTP und Anmeldung sind simuliert. Keine echten Mitgliederdaten.','Anmeldung ist ein lokaler Testlogin, kein echtes Supabase Auth. Keine echten Mitgliederdaten.'],
 ['trainer@example.invalid / fixture-only','member@example.invalid / fixture-only'],
];
function html(raw,{hosted=false}={}){
 let out=previewHtml(raw);
 for(const [from,to] of BANNER){if(!out.includes(from))throw Error('durable_banner_template');out=out.replace(from,to);}
 if(hosted){ // online: no local test-login banner; account_v1 adds sign-up and forgot password
  out=out.replace(/<aside class="trainer-preview-banner"[\s\S]*?<\/aside>/,'');
  if(out.includes('trainer-preview-banner" role'))throw Error('durable_banner_template');
  out=out.replace('<html lang="nl">','<html lang="nl" data-fmz-hosted="1">').replace('</head>','<link rel="stylesheet" href="/account_v1/ui.css"></head>')
   .replace('</body>','<script src="/account_v1/ui.js"></script></body>');
  if(!out.includes('data-fmz-hosted="1"')||!out.includes('/account_v1/ui.js'))throw Error('durable_hosted_template');
 }
 out=extensions.html(out);
 for(const [from,to] of HEAD_FIXES){if(!out.includes(from))throw Error('durable_head_template');out=out.replace(from,to);}
 // billing scripts load before product_extensions_ui.js mounts (it checks FMZBilling).
 const css=BILLING_ASSETS.filter(x=>x.endsWith('.css')).map(x=>`<link rel="stylesheet" href="/${x}">`).join('');
 const js=BILLING_ASSETS.filter(x=>x.endsWith('.js')).map(x=>`<script src="/${x}"></script>`).join('');
 if(!out.includes('<script src="/product_extensions_ui.js">'))throw Error('durable_billing_template');
 if(!out.includes('<html lang="nl"')||!out.includes('<body>'))throw Error('durable_start_template');
 out=out.replace('<html lang="nl"','<html lang="nl" data-fmz-start="1"').replace('<body>','<body>'+START_BODY).replace('</head>',START_STYLE+'</head>');
 return out.replace('</head>',BILLING_HEAD+css+'</head>').replace('<script src="/product_extensions_ui.js">',js+'<script src="/product_extensions_ui.js">');
}

// Read-only operations the member app may ask together in one 'batch' request (5G speed).
const BATCH_READS=new Set(['member_read','billing_read','achieve_read','agenda_mine','youri_notify_read','coach_consent_read',
 'coach_photo_mine','fotocheck_read','youri_day_read','member_chat_read','coach_read','youri_onboarding_read',
 'weekupdate_read','meal_read_status']);
// Fase 12: cache policy per static file (null = no-store). Never the page, manifest or worker.
const NO_STORE=new Set(['/','/manifest.webmanifest','/offline_sw.js']);
// 5G speed: content version (sha1, 12 hex) per static file, kept while the file is unchanged.
const versions=new Map();
function fileVersion(file){
 const st=fs.statSync(file),hit=versions.get(file);
 if(hit&&hit.mtimeMs===st.mtimeMs&&hit.size===st.size)return hit.v;
 const v=crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0,12);
 versions.set(file,{mtimeMs:st.mtimeMs,size:st.size,v});return v;
}
// The page names each served script/style with its version: a phone keeps it until it changes.
function versionAssets(page,served){
 return page.replace(/(src|href)="(\/[^"?#]+\.(?:js|css))"/g,(m,attr,url)=>{const file=served.get(url);return file?`${attr}="${url}?v=${fileVersion(file)}"`:m;});
}
function cachePolicy(url,file){
 if(NO_STORE.has(url))return null;
 const ext=path.extname(file);
 if(['.woff2','.png','.webp','.wasm'].includes(ext))return 'public, max-age=604800';
 if(['.js','.css','.html'].includes(ext))return 'no-cache';
 return null;
}

// {actor:{name,email}} from the migration-practice accounts file; none when unset or missing.
function localAccounts(file){
 if(!file||!fs.existsSync(file))return {};
 const rows=JSON.parse(fs.readFileSync(file,'utf8')),out={};
 if(!Array.isArray(rows))throw Error('local_accounts');
 for(const r of rows){if(!r||typeof r.user!=='string'||typeof r.email!=='string'||typeof r.name!=='string')throw Error('local_accounts');
  out[r.user]={name:r.name.trim().slice(0,80),email:r.email.trim().toLowerCase()};}
 return Object.freeze(out);
}

// Synchronous view cache for the existing read-only extension/reward modules,
// filled only from backend /api/today responses for the session's own actor.
function snapshotModel(){
 const cache=new Map();
 return {cache,get accounts(){return [...cache.keys()];},views:account=>cache.get(account)||[],
  view(){throw Error('fixture_scope');}}; // no trainer relation is seeded in the durable app
}

// Which accounts get the Youri AI intake. Online every real member is a fresh sign-up (the intake's own
// phase moves on once a plan is active); the owner never. Locally only the seeded member3/member4.
// The page behind a mail link: one button that POSTs the code back (token and type already checked: [A-Za-z0-9_.-]).
const CONFIRM_LABELS=Object.freeze({signup:['Bevestig je account','Account bevestigen'],recovery:['Nieuw wachtwoord','Nieuw wachtwoord instellen'],
 invite:['Je bent uitgenodigd','Uitnodiging openen'],email:['Bevestig je e-mailadres','E-mailadres bevestigen']});
// Same look as the app (skin_v1): Figtree + Zilla Slab from our own origin, fjord band with the piste wave,
// the card below the wave (not pulled over it). Inline <style> only: no scripts, the strict CSP stays.
const CONFIRM_CSP="default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";
const CONFIRM_STYLE='@font-face{font-family:Figtree;src:url(/owner_v1/fonts/figtree-latin.woff2) format("woff2");font-weight:300 900;font-display:swap}'+
 '@font-face{font-family:"Zilla Slab";src:url(/owner_v1/fonts/zilla-slab-700-latin.woff2) format("woff2");font-weight:700;font-display:swap}'+
 'body{margin:0;min-height:100vh;background:#F7F8F6;font:16px/1.5 Figtree,system-ui,-apple-system,"Segoe UI",sans-serif;color:#1C2E37;-webkit-font-smoothing:antialiased}'+
 '.band{position:relative;isolation:isolate;background:#30566A;color:#F7F8F6;padding:max(16px,env(safe-area-inset-top)) 20px 46px}'+
 '.band::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:34px;background:#F7F8F6;clip-path:polygon(0 100%,100% 18%,100% 100%);z-index:-1}'+
 '.band::before{content:"";position:absolute;left:0;right:0;bottom:-1px;height:40px;background:#C9DAE1;clip-path:polygon(0 100%,100% 0,100% 22%,0 100%);opacity:.9;z-index:-1}'+
 '.band p{margin:0;font:700 22px/1.2 "Zilla Slab",Rockwell,Georgia,serif}'+
 'main{max-width:24rem;margin:8px auto 0;padding:0 16px 32px}'+
 '.card{background:#fff;border:1px solid #D6E0E4;border-radius:18px;padding:24px 20px;text-align:center}'+
 'h1{font:700 24px/1.2 "Zilla Slab",Rockwell,Georgia,serif;margin:0 0 .5rem}'+
 '.card p{margin:0 0 1.5rem;color:#4E626C}'+
 'button{width:100%;min-height:52px;padding:0 1.5rem;border:0;border-radius:999px;background:#30566A;color:#fff;font:600 16px Figtree,system-ui,sans-serif;cursor:pointer}'+
 'button:focus-visible{outline:3px solid #C9DAE1;outline-offset:2px}';
function confirmPage(token_hash,type){
 const [title,button]=CONFIRM_LABELS[type],esc=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 return '<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<title>'+esc(title)+' · FitMetZorge</title><style>'+CONFIRM_STYLE+'</style></head><body>'+
  '<header class="band"><p>FitMetZorge</p></header>'+
  '<main><div class="card"><h1>'+esc(title)+'</h1><p>Druk op de knop om verder te gaan.</p>'+
  '<form method="post" action="/auth/bevestig"><input type="hidden" name="token_hash" value="'+esc(token_hash)+'">'+
  '<input type="hidden" name="type" value="'+esc(type)+'">'+
  '<button type="submit">'+esc(button)+'</button>'+
  '</form></div></main></body></html>';
}
function newAccountRule({hosted,ownerActor,fixtureName}){
 return actor=>actor!==ownerActor&&(hosted?true:['member3','member4'].includes(fixtureName(actor)));
}
// Body as text, or null when too big. A refused body is drained (not cut off) so the browser receives the 400 instead
// of a connection reset. Up to 128 KB for everyone; on /api/extensions photo operations may be up to 600 KB (fotocheck_put
// with 3 photos of up to 90 KB, coach_photo_put; technische test 2026-12-22) and the owner may upload up to 7 MB.
const BODY_LIMIT=131072,PHOTO_LIMIT=600000,OWNER_LIMIT=7000000,PHOTO_OPS=new Set(['fotocheck_put','coach_photo_put']);
function readBodyWith(req,ownerUpload){
 return new Promise(resolve=>{
  const parts=[];let size=0,limit=BODY_LIMIT,checked=false,refused=false,photoOnly=false;
  const refuse=()=>{refused=true;parts.length=0;resolve(null);};
  req.on('data',chunk=>{if(refused)return;parts.push(chunk);size+=chunk.length;if(size<=limit)return;
   if(req.url!=='/api/extensions'||checked)return refuse();
   checked=true;req.pause();
   ownerUpload(req).then(ok=>{if(ok)limit=OWNER_LIMIT;else{limit=PHOTO_LIMIT;photoOnly=true;}if(size>limit)refuse();req.resume();},()=>{refuse();req.resume();});});
  req.on('end',()=>{if(refused)return;const text=Buffer.concat(parts).toString();
   if(photoOnly){let op=null;try{op=JSON.parse(text)?.operation;}catch{}if(!PHOTO_OPS.has(op))return refuse();}
   resolve(text);});
  req.on('error',()=>{if(!refused)refuse();});
 });
}
function createServer({backendPort,youriStore=null,billingStore=null,geldStore=null,growthStore=null,achieveStore=null,coachStore=null,memberStore=null,cijfersStore=null,fotocheckStore=null,directoryStore=null,privacyStore=null,fotoKey=FotoCrypto.loadKey(process.env.FMZ_FOTO_KEY_FILE||null),publicOrigin="",hosted=null,stripe=null,contactSend=require('./billing_v1/mailer.cjs').rawSenderFromEnv()}){
 if(!Number.isSafeInteger(backendPort))throw Error('backend_port');
 const served=assets(),model=snapshotModel(),rewards=require('./product_rewards.cjs').create(model);
 // Youri AI slice 1: the durable backend identifies actors by user UUID; the
 // synthetic entitlement fixture is keyed by fixture login name. Map only the
 // seeded synthetic accounts; any other actor has no source (locked, never Free).
 const YOURI_FIXTURE_NAMES=Object.freeze({'16000000-0000-4000-8000-000000000001':'member','16000000-0000-4000-8000-000000000002':'member2',
  // Youri AI onboarding (claude/youri-intake): fresh synthetic sign-ups seeded by durable_local.py.
  '16000000-0000-4000-8000-000000000003':'member3','16000000-0000-4000-8000-000000000004':'member4',
  '16000000-0000-4000-8000-000000000009':'youri'});
 // Onboarding sidecar is stateless; the durable state is the domain intake/review/plan in PG.
 const onboarding=require('./youri_ai_v1/onboarding_sidecar.cjs').create(model,{accountName:actor=>YOURI_FIXTURE_NAMES[actor]||null,
  isNewAccount:newAccountRule({hosted:!!hosted,ownerActor:require('./billing_v1/front.cjs').OWNER_ACTOR,fixtureName:actor=>YOURI_FIXTURE_NAMES[actor]||null})});
 const youriFixtures=require('./youri_ai_v1/fixtures.cjs');
 // billing_v1: real subscriptions/trial/grants (local PG via the private pipe, or
 // process memory when started without a backend pipe). Accounts WITHOUT a billing
 // record keep the old synthetic fixture entitlement (member2/3/4 demo states).
 // Migration practice: real accounts from a file OUTSIDE git (FMZ_LOCAL_ACCOUNTS, same file as durable_local.py).
 const LOCAL=localAccounts(process.env.FMZ_LOCAL_ACCOUNTS);
 // Online (hosted) anyone can sign up: names and e-mails come from the member list (directory_v1), cached 30 s.
 const directory=hosted&&directoryStore?require('./directory_v1/store.cjs').createCache({directoryStore}):null;
 if(directory)directory.refresh().catch(()=>{});
 const emailFor=directory?directory.emailFor:actor=>YOURI_FIXTURE_NAMES[actor]?YOURI_FIXTURE_NAMES[actor]+'@example.invalid':LOCAL[actor]?.email||null;
 const nameFor=directory?directory.nameFor:actor=>YOURI_FIXTURE_NAMES[actor]?YOURI_FIXTURE_NAMES[actor]+'@example.invalid':LOCAL[actor]?.name||'Lid '+String(actor).slice(-4);
 const BillingFront=require('./billing_v1/front.cjs');
 // geld_v1: the owner's own administration (Beheer -> Geld). Created first so
 // billing can hand it payments, refunds and Stripe fees.
 const geld=require('./geld_v1/front.cjs').create({geldStore,ownerActor:BillingFront.OWNER_ACTOR,nameFor,emailFor});
 let cijfers=null; // fase 11 (created after billing; cancel reasons arrive through this hook)
 const knownMembers=directory?directory.actors:()=>[...Object.keys(YOURI_FIXTURE_NAMES),...Object.keys(LOCAL)];
 if(hosted&&!stripe)throw Error('hosted_stripe_required'); // online: only the Stripe sandbox driver, never the simulator
 const betalen=process.env.FMZ_BETALEN==='winkels'?'winkels':'stripe'; // zie winkel_v1 hieronder
 const billing=BillingFront.create({betalen,billingStore,origin:publicOrigin,...(stripe?{stripe}:{}),onCancelReason:r=>cijfers?cijfers.reason(r):undefined,
  fixtureEntitlement:(actor,view)=>{const name=YOURI_FIXTURE_NAMES[actor];return name?youriFixtures.entitlementFor(name,view):null;},
  nameFor,emailFor,knownActors:knownMembers,onMoney:geld.recordApp,
  // Billing mails by e-mail (mailer.cjs) in the member's own app language; memberView is ready once the app runs.
  langFor:a=>{try{return memberView(a)?.state?.preferences?.language||'nl';}catch{return 'nl';}},
  // PT-code used: client (+ package) in Geld, then the coach sees the new PT client at once.
  onPtCode:async({actor,package:pkg})=>{await geld.savePtPackage(actor,pkg);if(coachRef)await coachRef.tick();},
  // PT-uitnodiging from Youri: a notice in the member's app; only the member's own yes makes him a PT client.
  onPtInvite:async({actor,id})=>{if(achieve)await achieve.notice(actor,{key:'pt-invite-'+id,title:'Youri nodigt je uit voor Personal Coaching',
   body:'Wil je dat Youri je persoonlijke coach wordt? Je kiest zelf: kijk bij Profiel → Abonnement.',category:'afspraak'});},
  aiModeFor:()=>{try{return aiMeter.mode;}catch{return 'off';}}});
 let coachRef=null;
 geld.useBilling(billing);
 // winkel_v1: abonnementen uit de App Store / Play Store (alleen na controle bij Apple/Google) in het abonnementsdocument.
 // FMZ_BETALEN=winkels: Stripe verkoopt niets meer (website: "download de app"); standaard (stripe) verandert er niets.
 // Google staat pas aan met FMZ_GOOGLE_SERVICEACCOUNT (JSON-sleutel van het Play-serviceaccount) + FMZ_GOOGLE_MELDING_SLEUTEL.
 const winkel=(()=>{
  const secret=process.env.FMZ_WINKEL_GEHEIM||process.env.FMZ_SESSION_KEY||(hosted?null:'lokaal-alleen-winkel-geheim');
  if(!secret)return null;
  const envs=process.env.FMZ_WINKEL_ALLEEN_PRODUCTIE==='1'?['production']:['production','sandbox']; // sandbox: App Review, TestFlight, testers
  let sa=null;try{const raw=process.env.FMZ_GOOGLE_SERVICEACCOUNT||'';sa=raw?JSON.parse(raw.trim().startsWith('{')?raw:Buffer.from(raw,'base64').toString('utf8')):null;}catch{sa=null;}
  const G=require('./winkel_v1/google.cjs').create({serviceAccount:sa,pakket:process.env.FMZ_GOOGLE_PAKKET||'nl.fitmetzorge.app'});
  const google=G?{...G,environments:envs}:null;
  return require('./winkel_v1/service.cjs').create({store:billing.store,now:()=>billing.now(),secret,ownerActor:BillingFront.OWNER_ACTOR,
   apple:{bundle:process.env.FMZ_APPLE_BUNDLE||'nl.fitmetzorge.app',environments:envs},google,googleKey:process.env.FMZ_GOOGLE_MELDING_SLEUTEL||null,
   actors:async()=>{try{return await knownMembers();}catch{return [];}},
   // Winkelabonnement gestart, verlengd of gestopt: bewaarde gratis dagen gaan zo nodig in.
   onChange:actor=>{setTimeout(()=>{billing.svc.startDays(actor).then(()=>billing.refresh(actor)).catch(()=>{});},0).unref?.();}});
 })();
 const geldTimer=setInterval(()=>{geld.tick().catch(()=>{});},3600000);geldTimer.unref();
 setTimeout(()=>{geld.tick().catch(()=>{});},5000).unref();
 // growth_v1: training log, loyalty discount, invite a friend (rewards through billing).
 const Onboarding=require('./youri_ai_v1/onboarding.cjs');
 const phaseFor=actor=>{const views=model.cache.get(actor)||[],v=views.find(x=>x?.role==='member')||views[0];try{return v?Onboarding.phase(v):null;}catch{return null;}};
 const growth=GrowthFront.create({growthStore,billing,phaseFor,ownerActor:BillingFront.OWNER_ACTOR,nameFor});
 billing.afterAge(async ms=>{await growth.simShift(ms);await growth.tick();});
 let achieve=null; // created after the Youri AI notifications (they share the daily cap)
 const growthTimer=setInterval(()=>{growth.tick().catch(()=>{});},3600000);growthTimer.unref();
 setTimeout(()=>{growth.tick().catch(()=>{});},8000).unref();
 const entitlementFor=billing.entitlementFor;
 const youri=require('./youri_ai_v1/sidecar.cjs').create(model,{entitlementFor});
 // Youri AI day coaching (OB-5..OB-10). Same synthetic entitlement mapping. The
 // adapted-day registration is executed per request through the backend's own
 // /api/action (RegistrationStore transaction in PostgreSQL), see youriExecute.
 const youriDay=require('./youri_ai_v1/day_sidecar.cjs').create(model,{entitlementFor,clientName:()=>null});
 // Youri AI notifications: same service as the preview, persisted in PostgreSQL
 // (youri_ai_v1/notify_store.py) through the backend pipe. Without it: unavailable.
 const YN=require('./youri_ai_v1/notify_service.cjs');
 const youriNotify=youriStore?YN.create({model,store:require('./youri_ai_v1/notify_store.cjs').remote(youriStore),push:YN.pushConfig(),
  badgesFor:extensions.youriBadges(model),extraCount:(a,d)=>achieve?achieve.countFor(a,d):0,
  entitlementFor}):null;
 // achieve_v1: members only (owner/trainer views are skipped); health switch from the member view.
 const memberView=actor=>(model.cache.get(actor)||[]).find(x=>x?.role==='member')||null;
 achieve=AchieveFront.create({achieveStore,billing,growth,ownerActor:BillingFront.OWNER_ACTOR,nameFor,
  healthFor:actor=>{const v=memberView(actor);return v?v.state?.healthLatch===true:null;}, // null: not known, use the stored one
  isMember:actor=>{const views=model.cache.get(actor);return views?views.some(x=>x?.role==='member'):null;},
  youriCount:async(a,d)=>youriNotify?youriNotify.countFor(a,d):0});
 billing.afterAge(async ms=>{await achieve.simShift(ms);await achieve.tick();});
 // Fase 11: owner page Cijfers; members only are counted (owner/trainer views are skipped).
 cijfers=CijfersFront.create({cijfersStore,billing,geld,ownerActor:BillingFront.OWNER_ACTOR,members:knownMembers,
  isMember:actor=>{const views=model.cache.get(actor);return views?views.some(x=>x?.role==='member'):null;}});
 const cijfersTimer=setInterval(()=>{cijfers.tick().catch(()=>{});},3600000);cijfersTimer.unref();
 // Fotocheck door Youri AI: Youri AI members only (not PT); photos sealed with a key file outside git.
 // No key file (FMZ_FOTO_KEY_FILE) = feature off, never stored unsealed.
 // The photo review is chosen once the coach is set up (Claude only with the member's photo consent).
 let fotoProvider=require('./fotocheck_v1/provider.cjs').deterministic;
 const fotocheck=FotocheckFront.create({fotocheckStore,billing,key:fotoKey,ownerActor:BillingFront.OWNER_ACTOR,provider:{kind:'late',review:a=>fotoProvider.review(a)}});
 const fotoTimer=setInterval(()=>{fotocheck.sweep().catch(()=>{});},3600000);fotoTimer.unref();
 // AI-tegoed: counts AI actions only when an AI provider is on (FMZ_AI_PROVIDER=sim locally; default off = fixed rules, free).
 const AiMeter=require('./ai_tegoed_v1/meter.cjs'),AiRules=require('./ai_tegoed_v1/rules.cjs');
 // Real Claude (FMZ_AI_PROVIDER=claude + key file outside git): it only rewords the
 // rules' proposal texts in Youri's voice; numbers stay the rules' numbers.
 let aiMode=AiMeter.modeFrom(process.env),claude=null;
 if(aiMode==='claude'){
  const C=require('./youri_ai_v1/claude.cjs'),cmodel={model:process.env.FMZ_CLAUDE_MODEL||'claude-sonnet-5-5'};
  claude=hosted?C.fromKey(hosted.claudeKey,cmodel):process.env.FMZ_CLAUDE_KEY_FILE?C.fromKeyFile(process.env.FMZ_CLAUDE_KEY_FILE,cmodel):null;
  if(!claude){aiMode='off';console.log('AI-tegoed: geen Claude-sleutel gevonden; Youri AI blijft op vaste regels (gratis).');}
 }
 const claudeWords=new Map(); // proposal id -> reworded result, so later reads show the same words without a new call
 function withWords(r){
  const p=r?.proposal,w=p&&claudeWords.get(p.id);
  return w?{...r,proposal:{...p,result:w}}:r;
 }
 async function enrichAi(op,r,body,actor){
  const p=r?.proposal;
  if(!claude||!p||p.status!=='pending'||p.result?.status!=='proposal')return {used:false};
  if(claudeWords.has(p.id))return {used:false,result:withWords(r)};
  const out=await claude.reword(p.result,body?.input?.language||'nl');
  // The real cost of rewording counts for the member's € 4 month stop (also when the answer is refused: tokens were used).
  if(actor&&out?.usage)billing.svc.trackAiCost(actor,out.usage).catch(()=>{});
  if(!out.ok)return {used:false};
  claudeWords.set(p.id,out.result);if(claudeWords.size>500)claudeWords.delete(claudeWords.keys().next().value);
  return {used:true,result:withWords(r)};
 }
 // Every AI spend goes through here: when Youri's month gift (100 extra after the 300) starts, the member gets a notice once.
 const spendAi=async(a,op)=>{const s=await billing.svc.spendAi(a,op);
  if(s&&s.ok&&s.gift)Promise.resolve().then(()=>achieve.notice(a,{key:'ai-gift-'+AiRules.monthKey(billing.now()),title:'Cadeau van Youri: 100 extra AI-acties',
   body:'Je AI-tegoed van deze maand was op. Youri geeft je er deze maand 100 AI-acties bij, cadeau. Volgende maand begin je weer met 300.',category:'beloning'})).catch(()=>{});
  return s;};
 const aiMeter=AiMeter.create({mode:aiMode,enrich:enrichAi,check:(a,op)=>billing.svc.aiCheck(a,op),spend:spendAi,
  notify:a=>achieve.notice(a,{key:'ai-low-'+AiRules.monthKey(billing.now()),title:'Je AI-tegoed is bijna op',
   body:'Je hebt 80% van je AI-tegoed gebruikt. Je coaching blijft gewoon werken. Kijk in Profiel → Abonnement.',category:'abonnement'})});
 if(aiMeter.mode==='sim')console.log('AI-tegoed: nagebootste Claude actief (geen echte AI, geen kosten).');
 if(aiMeter.mode==='claude')console.log('AI-tegoed: echte Claude actief ('+claude.model+'); kost geld per AI-actie.');
 if(hosted)console.log(hosted.stripeLive?'Stripe: ECHTE betalingen actief (live).':'Stripe: testmodus (sandbox), geen echt geld.');
 const achieveTimer=setInterval(()=>{achieve.tick().catch(()=>{});},3600000);achieveTimer.unref();
 setTimeout(()=>{achieve.tick().catch(()=>{});},10000).unref();
 // coach_v1: relations follow billing's Personal Coaching; member data only through the
 // consent-checked Python member_view (pipe). Without the pipe: memory store, no member data.
 const coach=CoachFront.create({coachStore,billing,growth,achieve,geld,ownerActor:BillingFront.OWNER_ACTOR,nameFor,langFor:a=>memberView(a)?.state?.preferences?.language||'nl'});coachRef=coach;
 billing.afterAge(async ms=>{await coach.simShift(ms);await coach.tick();});
 // PT-assistent practice (FMZ_PROEF_AI=sim, never with real Claude, never on a hosted non-proef server): the synthetic
 // PT client "Sanne Proef" exists only after Youri presses "Oefen" (youri_coach_v1/assistent.cjs proefSeed).
 const Assist=require('./youri_coach_v1/assistent.cjs');
 const proefSanne=aiMeter.mode==='sim'&&(!hosted||hosted.proef)?Assist.PROEF_SANNE:null;
 const isProef=m=>!!proefSanne&&m===proefSanne;
 // PT client (review 2026-12-22): an active coach relation OR a live Personal Coaching grant, whatever wins the billing
 // source (a PT client may also pay for Youri AI). A billing error throws: callers then skip, never "not PT".
 async function ptOf(a){
  if(isProef(a)||await coach.isClient(a))return true;
  return require('./cijfers_v1/rules.cjs').isPt(await billing.store.load(a),billing.now());
 }
 // Data sharing with Youri (coach relation consent), as on the overview; Sanne Proef shares.
 async function sharesOf(a){
  if(isProef(a))return true;
  const r=await coach.handle(BillingFront.OWNER_ACTOR,{operation:'coach_pt_list',input:{}});
  const c=(r?.clients||[]).find(x=>x.member===a);return !!c&&c.status!=='wait';
 }
 const nameOf=m=>isProef(m)?'Sanne Proef':nameFor(m);
 let assistent=null; // the PT-assistent (made below; the member chat and the weekupdate call it)
 // member_v1: own trackers + chat; only PT clients (active coach relation) may chat with Youri.
 const member=MemberFront.create({memberStore,isClient:m=>isProef(m)?Promise.resolve(true):coach.isClient(m),
  onChat:(a,id)=>assistent?assistent.onChat(a,id):null, /* PT-assistent: a concept answer for Youri */ ownerActor:BillingFront.OWNER_ACTOR,nameFor,nameReady:directory?a=>directory.ensure(a):null,
  isMember:actor=>{const views=model.cache.get(actor);return views?views.some(x=>x?.role==='member'):null;},
  notify:(m,n)=>achieve.notice(m,{...n,category:'afspraak'}),now:()=>billing.now(),
  // Barcode scanning only with Pro, Youri AI, Personal Coaching or as owner (same rule as the app).
  canScan:async actor=>{if(actor===BillingFront.OWNER_ACTOR)return true;const BR=require('./billing_v1/rules.cjs');
   return require('./member_v1/kit.js').canScan(BR.summary(await billing.store.load(actor),billing.now()));},
  // A workout finished in the new app counts for the week streak and achievements (growth_v1 log).
  onWorkoutDone:async(actor,{sets,finished,day})=>{const r=await growth.record(actor,{sets:countedSets(sets,finished),day});if(r?.ok)await achieve.touch(actor);},
  // The only workout of a day was a wrong entry and is removed (los.js): that day no longer counts.
  onWorkoutUndone:async(actor,{day})=>{await growth.unrecord(actor,{day});await achieve.touch(actor);},
  onHabitFull:actor=>achieve.award(actor,'habit-7'), // gewoonte van de week 7/7 (member_v1/gewoonte.js)
  // Stappen en slaap van Apple Gezondheid / Health Connect: prepared, OFF unless FMZ_GEZONDHEID_KOPPELING=aan (spec 2026-12-22-gezondheid-koppeling.md).
  koppeling:['aan','on','1','true'].includes(String(process.env.FMZ_GEZONDHEID_KOPPELING||'').toLowerCase())});
 coach.useChat(()=>member.unreadThreads());
 // Maandag-overzicht for the owner: only PT clients (coach_v1 relations), data only with their consent (owner_v1/ledenoverzicht.cjs).
 const ptClients=async()=>{const r=await coach.handle(BillingFront.OWNER_ACTOR,{operation:'coach_pt_list',input:{}});
  const list=(r?.clients||[]).map(c=>({member:c.member,consent:c.status!=='wait'}));
  if(proefSanne&&(await member.store.load(proefSanne)).revision>0)list.push({member:proefSanne,consent:true});
  return list;};
 const ledenWeek=require('./owner_v1/ledenoverzicht.cjs').create({store:member.store,ownerActor:BillingFront.OWNER_ACTOR,nameFor:nameOf,now:()=>billing.now(),clients:ptClients,
  // the client's own weekly check-in setting (off: a missing check-in is not counted, review 2026-12-22)
  checkinOn:async a=>isProef(a)||(await achieve.store.load(a)).settings?.weekupdate!==false});
 // Youri AI-coach (spec 2026-12-19-ai-coach-design.md): free chat with Claude, proposals the member
 // confirms, own schemas. sim = pretend Claude (local test, free); claude = real Claude (key file outside git).
 let coachLlm=null; // the coach's Claude client + model, also used by the weekupdate
 const youriCoach=(()=>{
  const catalog=require('./oefeningen_v1/catalog.json'),ChatC=require('./youri_coach_v1/claude_chat.cjs');
  let client=null,model='sim';
  if(aiMeter.mode==='sim')client=require('./youri_coach_v1/sim.cjs').create({catalog});
  if(aiMeter.mode==='claude'){const C=require('./youri_ai_v1/claude.cjs');client=hosted?C.clientFromKey(hosted.claudeKey,{timeout:60000}):C.clientFromKeyFile(process.env.FMZ_CLAUDE_KEY_FILE,{timeout:60000});model=process.env.FMZ_CLAUDE_MODEL||'claude-sonnet-5-5';}
  if(client)coachLlm={client,model};
  const known=x=>x?.status==='known'?x.value:null;
  const intake=actor=>{const v=memberView(actor);return {t:v?.state?.pair?.training?.fixture?.intake||null,n:v?.state?.pair?.nutrition?.fixture?.intake||null};};
  const FotoP=require('./fotocheck_v1/provider.cjs');
  const cost=(a,u)=>billing.svc.trackAiCost(a,u);
  fotoProvider=FotoP.choose({claude:aiMeter.mode==='claude'&&client?FotoP.claude({client,model,onUsage:cost}):null,
   check:(a,op)=>billing.svc.aiCheck(a,op),spend:spendAi,
   photosAllowed:async a=>{try{return (await member.store.load(a))?.ai?.consent?.photos===true;}catch{return false;}}});
  return require('./youri_coach_v1/service.cjs').create({store:member.store,mode:client?aiMeter.mode:'off',
   coach:client?ChatC.create({client,model,catalog}):null,slugs:new Set(catalog.map(c=>c.slug)),ownerActor:BillingFront.OWNER_ACTOR,
   check:(a,op)=>billing.svc.aiCheck(a,op),spend:spendAi,isClient:m=>isProef(m)?Promise.resolve(true):coach.isClient(m),now:()=>billing.now(),
   // Review 2026-12-22: PT clients (relation or grant) get no Youri AI chat answers and every AI schema change waits for Youri;
   // Youri sees their app data (and spars about it) only when they share it with him. Youri's schema change: a bell notice.
   isPt:ptOf,shares:sharesOf,notice:(a,n)=>achieve.notice(a,{...n,category:'afspraak'}),langFor:a=>memberView(a)?.state?.preferences?.language||'nl',
   onUsage:aiMeter.mode==='claude'?cost:async()=>{},
   personFor:async actor=>{const {n}=intake(actor);return {age:known(n?.age),height:known(n?.height)?.value??null,weight:known(n?.weight)?.value??null,
    excluded:require('./youri_coach_v1/rules.cjs').allergyWords(known(n?.allergies))};},
   summaryExtra:async actor=>{const {t}=intake(actor);return t?{goal:t.goal,experience:t.experience,equipment:t.equipment,minutes_per_workout:t.minutes,workouts_per_week:t.frequency}:{};},
  });
 })();
 // Eten uitlezen uit gewone woorden of een foto (member_v1/maaltijd_lezen.cjs): a proposal the member confirms; 1 AI action
 // from the credit (Youri AI). sim = fixed practice outcome; claude = Haiku (FMZ_CLAUDE_MEAL_MODEL), same key as the coach.
 const maaltijd=(()=>{
  const ML=require('./member_v1/maaltijd_lezen.cjs'),model=process.env.FMZ_CLAUDE_MEAL_MODEL||'claude-haiku-5-5';
  const provider=aiMeter.mode==='sim'?ML.sim():aiMeter.mode==='claude'&&coachLlm?ML.claude({client:coachLlm.client,model,onUsage:(a,u,m)=>billing.svc.trackAiCost(a,u,m)}):null;
  return ML.create({mode:provider?aiMeter.mode:'off',provider,ownerActor:BillingFront.OWNER_ACTOR,check:(a,op)=>billing.svc.aiCheck(a,op),spend:spendAi,
   allowed:async a=>require('./billing_v1/rules.cjs').summary(await billing.store.load(a),billing.now()).tier==='ai',
   consented:ML.consentFrom(member.store)});
 })();
 // Weekupdate + wekelijkse check-in van Youri AI (youri_coach_v1/weekupdate.cjs): Sunday 19:00 check-in, Tuesday 12:00
 // update from the numbers; free for the member (only the read-only access check), tokens counted for Youri.
 // FMZ_WEEKUPDATE=off switches it off; FMZ_WEEKUPDATE_MAX_EUR caps Youri's month cost (default 25).
 // One push hook for the whole app (weekupdate, herinneringen, eigenaar-meldingen): the same device subscriptions and opt-in.
 // Without FMZ_VAPID_* (online now) it is in mock mode: nothing leaves the server, notices are only in the app.
 // Device subscriptions are kept in the member document (the owner's in his own document): a restart keeps push on.
 const pushKeep={load:async()=>(await member.store.list()).filter(r=>Array.isArray(r.doc?.push)).map(r=>({actor:r.key,list:r.doc.push})),
  save:async(actor,list)=>{for(let i=0;i<5;i++){const d=await member.store.load(actor);if(JSON.stringify(d.push||[])===JSON.stringify(list))return;
   try{await member.store.apply(actor,d.revision,[{op:'push_devices',list}]);return;}catch(e){if(e?.message!=='store_conflict')throw e;}}}};
 // R6 push: one line in the Render log at start (never a key), and the hook logs only status numbers.
 const Push=require('./pwa_v1/push_hook.cjs'),Apns=require('./pwa_v1/apns.cjs'),apnsKey=Apns.fromEnv(),pushHook=Push.create({...Push.fromEnv(),apns:apnsKey?Apns.create(apnsKey):null,now:()=>billing.now(),keep:pushKeep,log:line=>console.log(line)});
 console.log(Push.describe());console.log(Apns.describe()); // iPhone-app (2026-12-26)
 console.log(require('./billing_v1/mailer.cjs').describe()); // 'billingmails: echt (Brevo)' or 'uit (...)'; never the key
 // contact_v1: the website forms (www.fitmetzorge.com) to info@ via Brevo; replaces FormSubmit. Stores nothing.
 const contact=require('./contact_v1/service.cjs').create({send:contactSend});
 console.log('websitecontact: '+(contact.mode==='brevo'?'echt (Brevo)':'uit (geen Brevo-sleutel of afzender)'));
 // instroom_v1 (r10 meting): anonymous daily counters (website + app) in the cijfers store under their own key, plus trials
 // and first payments read from billing; owner page Instroom. No IP, no ids, no user agent are kept.
 const IS=require('./instroom_v1/store.cjs');
 const instroom=require('./instroom_v1/service.cjs').create({store:cijfersStore?IS.remote(cijfersStore):IS.memory(),billing:{list:()=>billing.store.list()},
  ownerActor:BillingFront.OWNER_ACTOR,now:()=>billing.now(),log:line=>console.log(line)});
 setInterval(()=>{instroom.tick();},60000).unref();
 const weekupdate=(()=>{
  const WT=require('./youri_coach_v1/weekupdate_text.cjs');
  const writer=aiMeter.mode==='sim'?WT.sim():aiMeter.mode==='claude'&&coachLlm?WT.create(coachLlm):null;
  const setting=async a=>({...require('./achieve_v1/store.cjs').defaults(),...(await achieve.store.load(a)).settings});
  // Testronde 3: practice buttons only for Youri himself (and the synthetic proef client), never for regular members.
  return require('./youri_coach_v1/weekupdate.cjs').create({store:member.store,writer,ownerActor:BillingFront.OWNER_ACTOR,practice:aiMeter.mode==='sim',
   practiceFor:async a=>a===BillingFront.OWNER_ACTOR||isProef(a),
   check:(a,op)=>billing.svc.aiCheck(a,op),notice:(a,n)=>achieve.notice(a,n),push:pushHook,
   settingOn:async a=>(await setting(a)).weekupdate!==false,pushOn:async a=>(await setting(a)).push===true,
   isPt:ptOf,shares:sharesOf,onPtCheckin:(a,x)=>assistent?assistent.onCheckin(a,x):null, // review 2026-12-22 + PT-assistent
   onUsage:aiMeter.mode==='claude'?(a,u)=>billing.svc.trackYouriCost(a,u):async()=>{},now:()=>billing.now()}); // Youri's cost, never the member's credit
 })();
 // PT-assistent (youri_coach_v1/assistent.cjs, spec 2026-12-22-pt-assistent-design.md): concepts for Youri about his PT
 // clients; nothing reaches the client without his click. Cost for Youri within the weekupdate month cap; FMZ_PT_ASSISTENT=off.
 assistent=(()=>{
  const AT=require('./youri_coach_v1/assistent_text.cjs'),catalog=require('./oefeningen_v1/catalog.json');
  const writer=aiMeter.mode==='sim'?AT.sim():aiMeter.mode==='claude'&&coachLlm?AT.create(coachLlm):null;
  return Assist.create({store:member.store,writer,ownerActor:BillingFront.OWNER_ACTOR,isPt:ptOf,shares:sharesOf,clients:ptClients,nameFor:nameOf,catalog,
   reply:(m,text)=>member.handle(BillingFront.OWNER_ACTOR,{operation:'member_chat_reply',input:{member:m,text}}), // as Youri, same route as his own messages
   notice:(a,n)=>achieve.notice(a,{...n,category:'afspraak'}),langFor:a=>memberView(a)?.state?.preferences?.language||'nl',
   onUsage:aiMeter.mode==='claude'?(a,u)=>billing.svc.trackYouriCost(a,u):async()=>{},now:()=>billing.now(), // Youri's cost
   practice:proefSanne?{seed:()=>Assist.proefSeed({store:member.store,now:()=>billing.now(),catalog})}:null});
 })();
 setInterval(()=>{assistent.tick().catch(()=>{});},3600000).unref();setTimeout(()=>{assistent.tick().catch(()=>{});},16000).unref();
 billing.afterAge(async()=>{await assistent.tick();});
 const weekupdateTimer=setInterval(()=>{weekupdate.tick().catch(()=>{});},3600000);weekupdateTimer.unref();
 setTimeout(()=>{weekupdate.tick().catch(()=>{});},15000).unref();
 billing.afterAge(async()=>{await weekupdate.tick();});
 const coachTimer=setInterval(()=>{coach.tick().catch(()=>{}).then(()=>duwtjes.tick()).catch(()=>{});},3600000);coachTimer.unref(); // + Youri AI duwtjes
 setTimeout(()=>{coach.tick().catch(()=>{});},12000).unref();
 // Youri AI duwtjes + eerste 90 dagen (spec 2026-12-22 online coach, 3 en 4): fixed texts, no AI, in the bell
 // (category 'duwtjes'). Only the Youri AI package (also its trial); never PT clients (Youri is their coach).
 const duwtjes=require('./youri_coach_v1/duwtjes.cjs').runner({store:member.store,now:()=>billing.now(),
  notice:(a,n)=>achieve.notice(a,n),settingOn:async a=>(await achieve.store.load(a)).settings?.duwtjes!==false,
  eligible:async a=>{if(a===BillingFront.OWNER_ACTOR||await ptOf(a).catch(()=>true))return false; // unsure: no duwtjes
   const s=require('./billing_v1/rules.cjs').summary(await billing.store.load(a),billing.now());return require('./member_v1/eerste90.js').forAi(s);},
  langFor:a=>memberView(a)?.state?.preferences?.language||'nl',nameFor:(slug,lang)=>require('./oefeningen_v1/naam.js').naam(slug,lang)});
 billing.afterAge(async()=>{await duwtjes.tick();}); // owner 'Testen' (time forward) also runs it
 // Automatisch bijsturen (youri_coach_v1/bijsturen.cjs): hourly proposals, only Youri AI package members, never PT clients.
 const bijsturen=require('./youri_coach_v1/bijsturen.cjs').create({store:member.store,now:()=>billing.now(),catalog:require('./oefeningen_v1/catalog.json'),isClient:ptOf, // ptOf throws when unsure: bijsturen then skips (its .catch(()=>true))
  allowed:async a=>{const s=require('./billing_v1/rules.cjs').summary(await billing.store.load(a),billing.now());return s.tier==='ai'&&s.source!=='personal_coaching';}});
 setInterval(()=>{bijsturen.tick().catch(()=>{});},3600000).unref();setTimeout(()=>{bijsturen.tick().catch(()=>{});},14000).unref();
 billing.afterAge(async()=>{await bijsturen.tick();});
 // Wens-meldingen (2026-12-22). Herinneringen (youri_coach_v1/meldingen.cjs): eten 19:30, trainingsdag, PT-afspraak 24 h / 2 h.
 const OWNER=BillingFront.OWNER_ACTOR,langOf=a=>memberView(a)?.state?.preferences?.language||'nl';
 const ownerAgenda=async(member,from,to)=>{const r=await coach.handle(OWNER,{operation:'agenda_list',from,to,...(member?{member}:{})});if(!r?.ok)throw Error(r?.code||'agenda');return r.rows;};
 const meldingen=require('./youri_coach_v1/meldingen.cjs').create({store:member.store,push:pushHook,ownerActor:OWNER,now:()=>billing.now(),langFor:langOf,
  notice:(a,n)=>achieve.notice(a,n),pushOn:async a=>(await achieve.store.load(a)).settings?.push===true,
  appointments:(from,to)=>ownerAgenda(null,from,to)});
 // Afspraak verzetten (coach_v1/verzet.cjs): the PT client asks, only Youri moves it (normal agenda update).
 const verzet=require('./coach_v1/verzet.cjs').create({store:member.store,ownerActor:OWNER,now:()=>billing.now(),isPt:ptOf,clients:ptClients,nameFor:nameOf,langFor:langOf,
  agendaMine:async m=>{const r=await coach.handle(m,{operation:'agenda_mine'});return r?.ok?r.rows:[];},
  ownerRows:(m,dates)=>ownerAgenda(m,[...dates].sort()[0],[...dates].sort().at(-1)),
  move:({id,revision,date,time})=>coach.handle(OWNER,{operation:'agenda_update',id,revision,date,time}),
  notice:(a,n)=>achieve.notice(a,{...n,category:'afspraak'})});
 // Wie haakt af + Proef loopt deze week af (owner_v1/afhakers.cjs), on #eigenaar/week.
 const afhakers=require('./owner_v1/afhakers.cjs').create({store:member.store,ownerActor:OWNER,now:()=>billing.now(),clients:ptClients,
  members:async()=>{const r=await coach.handle(OWNER,{operation:'coach_members'});return r?.ok?r.members:[];}});
 // Eigenaar-meldingen (owner_v1/eigenaar_meldingen.cjs): push on Youri's own phone for new accounts and AI costs.
 const aiMelden=require('./youri_coach_v1/melden.cjs').create({store:member.store,ownerActor:OWNER,nameFor:nameOf,now:()=>billing.now()});
 const eigenaarMeldingen=require('./owner_v1/eigenaar_meldingen.cjs').create({store:member.store,push:pushHook,ownerActor:OWNER,now:()=>billing.now(),
  knownActors:()=>{try{return knownMembers();}catch{return [];}},nameFor,billing:{store:billing.store,aiTotal:()=>billing.svc.aiTotal()}});
 const meldTimer=setInterval(()=>{meldingen.tick().catch(()=>{});eigenaarMeldingen.tick().catch(()=>{});},300000);meldTimer.unref();
 setTimeout(()=>{eigenaarMeldingen.tick().catch(()=>{});},20000).unref();
 billing.afterAge(async()=>{await meldingen.tick();await eigenaarMeldingen.tick();});
 // AVG (R7 wissen, 2026-12-23, privacy_v1/service.cjs): Mijn gegevens downloaden, Account verwijderen, the owner's AVG tools
 // and the daily clean-up of accounts without access and without an app day for 90 days (privacy statement h. 13).
 // One server logic for all three; Stripe is stopped first through billing_v1's own routes.
 const privacy=require('./privacy_v1/service.cjs').create({ownerActor:OWNER,now:()=>billing.now(),
  stores:{member:member.store,achieve:achieve.store,growth:growth.store,coach:coach.store,billing:billing.store},
  billing:{handle:(a,b)=>billing.handle(a,b)},fotocheck:r=>fotocheck.store.call(r),sql:privacyStore,push:pushHook,
  // R11 security (scan F2): unseal is used only for the member's OWN export (privacy_export, actor from the session);
  // owner_privacy_export never reads or decrypts a fotocheck photo (privacy_v1/service.cjs photoSummary).
  unseal:fotoKey?(a,b)=>FotoCrypto.open(fotoKey,a,Buffer.from(b,'base64')).toString('base64'):null,
  profile:async a=>{const email=emailFor(a);return {name:email?nameFor(a):null,email};},
  notice:(a,n)=>achieve.notice(a,n),knownActors:()=>knownMembers(),
  // R8 klein: the clean-up warning also by e-mail through the billing mailer (only sends when that mailer is on).
  langFor:a=>{try{return memberView(a)?.state?.preferences?.language||null;}catch{return null;}},mailer:{kick:a=>billing.mail.kick(a)},
  // Never cleaned up while there is access: paid, trial, free access from Youri, or PT client (unsure = keep).
  activeFor:async a=>{if(await ptOf(a))return true;const s=require('./billing_v1/rules.cjs').summary(await billing.store.load(a),billing.now());return s.tier!=='free'||!!s.subscription||!!s.trial;},
  afterWipe:async a=>{model.cache.delete(a);sharedToday.clear();if(directory)directory.refresh().catch(()=>{});},
  log:line=>console.log('[fmz] '+line)});
 setInterval(()=>{privacy.tick().catch(()=>{});},3600000).unref();setTimeout(()=>{privacy.tick().catch(()=>{});},25000).unref(); // once a day (own guard)
 billing.afterAge(async()=>{await privacy.tick();}); // owner 'Testen' (time forward) also runs it
 // 9C appointment reminders (1 hour / 1 day before): checked every 5 minutes.
 const agendaTimer=setInterval(()=>{coach.agendaTick().catch(()=>{});},300000);agendaTimer.unref();
 const backend=(method,url,headers,body)=>new Promise((resolve,reject)=>{
  const h={Host:'127.0.0.1:'+backendPort,...headers};
  if(body!==undefined){h.Origin='http://127.0.0.1:'+backendPort;h['Content-Length']=Buffer.byteLength(body);}
  const req=http.request({host:'127.0.0.1',port:backendPort,method,path:url,headers:h,timeout:30000},res=>{
   const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>{const raw=Buffer.concat(chunks).toString();let json=null;try{json=JSON.parse(raw);}catch{}resolve({status:res.statusCode,headers:res.headers,raw,json});});
  });
  req.on('timeout',()=>req.destroy(Error('backend_timeout')));req.on('error',reject);
  if(body!==undefined)req.write(body);req.end();
 });
 const today=cookie=>backend('GET','/api/today',cookie?{Cookie:cookie}:{});
 // Performance (E2E finding): after login the UI fires several /api/extensions reads at
 // once and each needed a full backend /api/today (≈1–1.5 s on Windows), so they queued
 // up for 3–7 s. Share one in-flight/just-finished /api/today per exact cookie for at
 // most SHARED_TODAY_MS. Any proxied POST (action/login/logout) clears all of them, so
 // writes and sign-out are always followed by a fresh backend check.
 const SHARED_TODAY_MS=2000,sharedToday=new Map();
 const sharedTodayFor=cookie=>{
  if(!cookie)return today(cookie);
  const hit=sharedToday.get(cookie),now=Date.now();
  if(hit&&now-hit.at<SHARED_TODAY_MS)return hit.promise;
  const promise=today(cookie);
  sharedToday.set(cookie,{at:now,promise});
  promise.then(r=>{if(r.status!==200)sharedToday.delete(cookie);},()=>sharedToday.delete(cookie));
  for(const [key,value] of sharedToday)if(now-value.at>=SHARED_TODAY_MS)sharedToday.delete(key);
  return promise;
 };
 async function ownerUpload(req){
  const c=await sharedTodayFor(req.headers.cookie);if(c.status!==200)return false;
  const csrf=String(req.headers['x-csrf']||''),expected=String(c.json.csrf||'');
  if(!expected||csrf.length!==expected.length||!crypto.timingSafeEqual(Buffer.from(csrf),Buffer.from(expected)))return false;
  return c.json.views?.[0]?.actor===BillingFront.OWNER_ACTOR;
 }
 const readBody=req=>readBodyWith(req,ownerUpload);
 // Online: requests per client address. Render serves through Cloudflare (Server: cloudflare, CF-RAY), which sets
 // CF-Connecting-IP to the visitor and overwrites any value the visitor sends; the LAST X-Forwarded-For value is then a
 // Cloudflare server that many visitors share. Use CF-Connecting-IP when it is a plain address, else the last
 // X-Forwarded-For value (anything to the left of it came from the client and is ignored).
 const limitHits=new Map();
 const IP_RE=/^[0-9A-Fa-f.:]{2,45}$/;
 const clientAddress=req=>{
  if(!hosted)return req.socket.remoteAddress||'?';
  const cf=String(req.headers['cf-connecting-ip']||'').trim();
  if(IP_RE.test(cf))return cf;
  const parts=String(req.headers['x-forwarded-for']||'').split(',').map(v=>v.trim()).filter(Boolean);
  return parts.at(-1)||req.socket.remoteAddress||'?';
 };
 const hit=(key,max)=>{
  const now=Date.now(),list=(limitHits.get(key)||[]).filter(t=>now-t<600000);
  if(list.length>=max){limitHits.set(key,list);return false;}
  list.push(now);limitHits.set(key,list);
  if(limitHits.size>20000)for(const k of limitHits.keys()){if(k.startsWith('*'))continue;limitHits.delete(k);if(limitHits.size<=10000)break;}
  return true;
 };
 // Routes that send mail also have a total cap, whatever the address (protects the mail quota).
 const allow=(route,address)=>{
  if(!hit(route+'|'+address,10))return false;
  return !MAIL_ROUTES.has(route)||hit('*'+route,MAIL_TOTAL_CAP);
 };
 const server=http.createServer(async(req,res)=>{
  const reply=(status,value,headers={})=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store',...headers});res.end(typeof value==='string'?value:JSON.stringify(value));};
  try{
   if(hosted)res.setHeader('Strict-Transport-Security','max-age=31536000');
   const route=req.url.split('?')[0];
   // Health check for the hosting platform: no Host check, no session, nothing else.
   if(req.method==='GET'&&route==='/healthz'){res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});return res.end('ok');}
   const host=hosted?hosted.host:'127.0.0.1:'+server.address().port,origin=hosted?hosted.publicOrigin:'http://'+host;
   // On this laptop (local app and proef) http://localhost:<same port> is the same machine: a GET is sent to
   // the one origin the app uses (cookies, Origin checks and mail links all use 127.0.0.1). Nothing is served
   // under localhost itself; every other Host and every POST stays refused.
   if((!hosted||hosted.proef)&&(req.method==='GET'||req.method==='HEAD')&&req.url.startsWith('/')&&req.headers.host==='localhost:'+host.split(':')[1]){
    res.writeHead(308,{Location:'http://'+host+req.url,'Cache-Control':'no-store','Content-Length':'0'});return res.end();}
   // contact_v1: the website's own Origin (checked there, with CORS); the Host check stays.
   if(route==='/api/website-contact'){if(req.headers.host!==host)return reply(403,{code:'origin'});return await contact.serve(req,res,clientAddress(req));}
   // instroom_v1: the anonymous counter takes the website's Origin (CORS there) or the app's own; the Host check stays.
   if(route==='/api/teller'){if(req.headers.host!==host)return reply(403,{code:'origin'});
    // Op beginscherm: only for a signed-in member whose trial or first payment is recent (instroom_v1/rules.cjs recentAccount).
    // The session gives a yes/no only; nothing about the member is stored with the count.
    const recent=async()=>{const cookie=req.headers.cookie;if(!cookie)return false;const c=await sharedTodayFor(cookie);if(c.status!==200)return false;
     const actor=c.json?.views?.[0]?.actor;if(!actor||actor===BillingFront.OWNER_ACTOR)return false;
     return require('./instroom_v1/rules.cjs').recentAccount(await billing.store.load(actor),billing.now());};
    return await instroom.serve(req,res,clientAddress(req),origin,{recent});}
   // winkel_v1: meldingen van Apple en Google (server tot server, zonder Origin); de Host-controle blijft.
   if(route==='/api/winkel/apple'||route==='/api/winkel/google'){if(req.headers.host!==host)return reply(403,{code:'origin'});
    if(!winkel)return reply(503,{ok:false});
    if(req.method!=='POST')return reply(405,{ok:false});
    const raw=await readBody(req);if(raw===null)return reply(413,{ok:false},{Connection:'close'});
    const r=await winkel.route(req,raw).catch(()=>({status:500,json:{ok:false}}));return reply(r?r.status:404,r?r.json:{code:'route'});}
   if(req.headers.host!==host||req.method==='POST'&&req.headers.origin!==origin)return reply(403,{code:'origin'});
   if(hosted&&LIMITED.has(route)&&!allow(route,clientAddress(req)))return reply(429,{code:'rate_limited'});
   // Mail link (sign-up confirmation, password reset): the backend makes the session, we pass its cookie on.
   // Mail links (Supabase): opening the link only shows a button, because mail scanners open links too and
   // would use the one-time code. The button POSTs from this page; only then is the code used.
   if(hosted&&route==='/auth/bevestig'&&(req.method==='GET'||req.method==='POST')){
    const go=(location,extra={})=>{res.writeHead(303,{Location:location,'Cache-Control':'no-store','Referrer-Policy':'no-referrer',...extra});res.end();};
    const valid=(token_hash,type)=>LINK_TYPES.has(type)&&/^[A-Za-z0-9_.-]{1,512}$/.test(token_hash);
    if(req.method==='GET'){
     const q=new URL(req.url,'http://link').searchParams,token_hash=q.get('token_hash')||'',type=q.get('type')||'';
     if(!valid(token_hash,type))return go('/#link-verlopen');
     // same-origin (not no-referrer): the button's POST must carry our Origin; nothing leaves the site.
     res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'same-origin',
      'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
      'Content-Security-Policy':CONFIRM_CSP});
     return res.end(confirmPage(token_hash,type));
    }
    if(req.headers.origin!==hosted.publicOrigin)return reply(403,{code:'origin'});
    const raw=await readBody(req);
    const form=new URLSearchParams(typeof raw==='string'?raw:''),token_hash=form.get('token_hash')||'',type=form.get('type')||'';
    if(!valid(token_hash,type))return go('/#link-verlopen');
    sharedToday.clear();
    const r=await backend('POST','/api/verify',{'Content-Type':'application/json'},JSON.stringify({token_hash,type}));
    if(r.status!==200||r.json?.ok!==true)return go('/#link-verlopen');
    return go(r.json.next==='/#nieuw-wachtwoord'?'/#nieuw-wachtwoord':'/',r.headers['set-cookie']?{'Set-Cookie':r.headers['set-cookie']}:{});
   }
   let raw;
   // Every body is at most 128 KB, except receipts (geld_file_put, max 5 MB as base64 = 7 MB):
   // past 128 KB we only read on after checking that this is the logged-in owner with a valid csrf.
   if(req.method==='POST'){raw=await readBody(req);if(raw===null)return reply(400,{code:'request_size'},{Connection:'close'});}
   const cookie=req.headers.cookie;
   if(PROXIED.has(req.url)||hosted&&HOSTED_PROXIED.has(req.url)){
    if(req.method==='POST')sharedToday.clear();
    const headers={};if(cookie)headers.Cookie=cookie;
    if(req.method==='POST'){headers['Content-Type']=req.headers['content-type']||'';if(req.headers['x-csrf'])headers['X-CSRF']=String(req.headers['x-csrf']);}
    let body=null;if(req.url==='/api/action'){try{body=JSON.parse(raw);}catch{}}
    const action=body?.request?.action,track=req.method==='POST'&&typeof action==='string'&&REWARD_ACTIONS.has(action);
    const growthTrack=req.method==='POST'&&GROWTH_ACTIONS.has(action);
    const before=track||growthTrack?await today(cookie):null;
    const result=await backend(req.method,req.url,headers,req.method==='POST'?raw:undefined);
    // growth_v1: a finished workout goes into the server-timestamped training log.
    if(growthTrack&&result.status===200&&before?.status===200){
     try{const after=await today(cookie),actor=before.json.views[0]?.actor;
      if(actor&&after.status===200){const sets=GrowthFront.setsDone(action,before.json.views.find(v=>v.workspace===body.workspace),after.json.views.find(v=>v.workspace===body.workspace));
       if(sets){await growth.record(actor,{sets});model.cache.set(actor,after.json.views);await achieve.touch(actor);}}}catch{}
    }
    if(track&&result.status===200&&before?.status===200&&result.json){
     const actor=before.json.views[0]?.actor,beforeView=before.json.views.find(v=>v.workspace===body.workspace);
     const after=await today(cookie);
     if(actor&&after.status===200){model.cache.set(actor,after.json.views);rewards.after(actor,beforeView,body,result.json);}
    }
    const out={};if(result.headers['set-cookie'])out['Set-Cookie']=result.headers['set-cookie'];
    // (claude/youri-intake) The original Store omits `registration12` on primary plan
    // workspaces; the existing decision UI (decision_review.js) requires an explicit
    // `false`, so Confirm/Apply in Voorstel stayed disabled in the durable app. Make
    // the absent flag explicit (same shape as the preview); nothing else is changed.
    if(req.url==='/api/today'&&result.status===200&&Array.isArray(result.json?.views)){
     for(const v of result.json.views)if(v?.capabilities&&!Object.hasOwn(v.capabilities,'registration12'))v.capabilities.registration12=false;
     // achieve_v1: every app open records a health week and places due notifications (never blocks).
     const member=result.json.views.find(v=>v?.role==='member');
     if(member?.actor){model.cache.set(member.actor,result.json.views);achieve.touch(member.actor).catch(()=>{});cijfers.track(member.actor,'open');privacy.seen(member.actor).catch(()=>{});} // privacy: last app day
     return reply(result.status,result.json,out);
    }
    return reply(result.status,result.raw,out);
   }
   if(req.url==='/api/extensions'){
    if(req.method!=='POST')return reply(405,{code:'method'});
    const current=await sharedTodayFor(cookie);
    if(current.status!==200)return reply(current.status,current.raw);
    const csrf=String(req.headers['x-csrf']||''),expected=String(current.json.csrf||'');
    if(csrf.length!==expected.length||!crypto.timingSafeEqual(Buffer.from(csrf),Buffer.from(expected)))return reply(403,{code:'csrf'});
    const actor=current.json.views[0]?.actor;if(!actor)return reply(403,{code:'workspace_denied'});
    model.cache.set(actor,current.json.views);
    const body=JSON.parse(raw);
    if(Buffer.byteLength(raw)>require('./geld_v1/front.cjs').bodyLimit(body?.operation))return reply(400,{code:'request_size'});
    await billing.refresh(actor); // sync entitlement cache for this request
    // One operation through the normal handler; `reply` here returns {status,value} instead of writing.
    const run=async(body,reply)=>{
     if(typeof body?.operation==='string'&&privacy.OPS.includes(body.operation)){ // AVG: export / delete (privacy_v1)
      const r=await privacy.handle(actor,body);if(r?.ok&&/delete$/.test(body.operation))sharedToday.clear();return reply(200,r);}
     if(typeof body?.operation==='string'&&geld.OPS.includes(body.operation))return reply(200,await geld.handle(actor,body)); // geld_v1 (owner only)
     if(typeof body?.operation==='string'&&cijfers.OPS.includes(body.operation))return reply(200,await cijfers.handle(actor,body)); // cijfers_v1 (owner only)
     if(typeof body?.operation==='string'&&ledenWeek.OPS.includes(body.operation))return reply(200,await ledenWeek.handle(actor,body)); // owner_v1 maandag-overzicht (owner only)
     if(typeof body?.operation==='string'&&assistent.OPS.includes(body.operation))return reply(200,await assistent.handle(actor,body)); // PT-assistent (owner only)
     if(typeof body?.operation==='string'&&afhakers.OPS.includes(body.operation))return reply(200,await afhakers.handle(actor,body)); // wie haakt af (owner only)
     if(typeof body?.operation==='string'&&instroom.OPS.includes(body.operation))return reply(200,await instroom.handle(actor,body)); // instroom: van link tot betaling (owner only)
     if(typeof body?.operation==='string'&&aiMelden.OPS.includes(body.operation))return reply(200,await aiMelden.handle(actor,body)); // AI-antwoord melden
     if(typeof body?.operation==='string'&&eigenaarMeldingen.OPS.includes(body.operation))return reply(200,await eigenaarMeldingen.handle(actor,body)); // eigenaar-meldingen (owner only)
     if(typeof body?.operation==='string'&&verzet.OPS.includes(body.operation))return reply(200,await verzet.handle(actor,body)); // afspraak verzetten
     if(typeof body?.operation==='string'&&meldingen.OPS.includes(body.operation))return reply(200,await meldingen.handle(actor,body)); // herinneringen
     // Fase 11: a successful member operation counts once per feature per week, without who (never blocks).
     const counted=r=>{if(r&&r.ok!==false&&!r.code)cijfers.track(actor,body.operation);return reply(200,r);};
     if(typeof body?.operation==='string'&&require('./winkel_v1/service.cjs').OPS.includes(body.operation)){ // winkel_v1 (App Store / Play Store)
      if(!winkel)return reply(200,{ok:false,code:'store_unavailable'});
      const r=await winkel.handle(actor,body);if(body.operation==='winkel_info')r.betalen=betalen;return reply(200,r);}
     // Winkelmodus: kopen gaat alleen nog in de app (Apple/Google); Stripe slaapt.
     if(betalen==='winkels'&&['billing_checkout_start','billing_ai_pack_checkout'].includes(body?.operation))return reply(200,{ok:false,code:'store_only'});
     if(typeof body?.operation==='string'&&billing.OPS.includes(body.operation)){ // billing_v1
      const r=await billing.handle(actor,body);
      if(body.operation==='billing_read'&&r&&r.ok!==false)r.betalen=betalen; // de app toont winkelknoppen of 'download de app'
      if(/^owner_(pt_|revoke)/.test(body.operation))coach.tick().catch(()=>{}); // PT start/stop: relation + consent notice now
      return reply(200,r);}
     if(typeof body?.operation==='string'&&fotocheck.OPS.includes(body.operation))return counted(await aiMeter.run(actor,body.operation,()=>fotocheck.handle(actor,body))); // fotocheck_v1 (member only)
     if(typeof body?.operation==='string'&&coach.OPS.includes(body.operation))return counted(await coach.handle(actor,body)); // coach_v1
     if(typeof body?.operation==='string'&&growth.OPS.includes(body.operation))return counted(await growth.handle(actor,body)); // growth_v1
     if(typeof body?.operation==='string'&&achieve.OPS.includes(body.operation))return counted(await achieve.handle(actor,body)); // achieve_v1
     if(typeof body?.operation==='string'&&weekupdate.OPS.includes(body.operation))return counted(await weekupdate.handle(actor,body)); // weekupdate + check-in (youri_coach_v1)
     if(typeof body?.operation==='string'&&(youriCoach.OPS.includes(body.operation)||youriCoach.OWNER_OPS.includes(body.operation)))return counted(await youriCoach.handle(actor,body)); // youri_coach_v1
     if(typeof body?.operation==='string'&&maaltijd.OPS.includes(body.operation))return counted(await maaltijd.handle(actor,body)); // eten uitlezen (member_v1/maaltijd_lezen.cjs)
     if(typeof body?.operation==='string'&&member.OPS.includes(body.operation))return counted(await member.handle(actor,body)); // member_v1
     if(typeof body?.operation==='string'&&youri.OPS.includes(body.operation))return counted(withWords(await aiMeter.run(actor,body.operation,async()=>youri.read(actor,body),body)));
     if(typeof body?.operation==='string'&&youriDay.OPS.includes(body.operation)){
      // Youri AI day registration: forward the prepared workout12 action with this
      // session's own cookie/CSRF, then read it back from the database.
      const youriExecute=async payload=>{
       sharedToday.clear();
       const done=await backend('POST','/api/action',{Cookie:cookie,'Content-Type':'application/json','X-CSRF':expected},JSON.stringify(payload));
       if(done.status!==200)throw Error(KNOWN.includes(done.json?.code)?done.json.code:'request');
       const after=await today(cookie);
       const saved=after.status===200&&after.json.views.find(v=>v.workspace===payload.workspace)?.state?.youri_days?.some(d=>d.id===payload.request.data.entry.id);
       if(!saved)throw Error('request');
       model.cache.set(actor,after.json.views);
       // growth_v1: a registered Youri AI day with >=3 completed sets counts as a training.
       try{const sets=GrowthFront.daySets(payload.request.data.entry);if(sets){await growth.record(actor,{sets});await achieve.touch(actor);}}catch{}
       return done.json;
      };
      return counted(withWords(await aiMeter.run(actor,body.operation,()=>youriDay.read(actor,body,{execute:youriExecute}),body)));
     }
     if(typeof body?.operation==='string'&&onboarding.OPS.includes(body.operation))return counted(await aiMeter.run(actor,body.operation,async()=>onboarding.read(actor,body))); // Youri AI onboarding
     if(typeof body?.operation==='string'&&YN.OPS.includes(body.operation)){ // Youri AI notifications
      if(!youriNotify)return reply(503,{code:'server_unavailable'});
      return reply(200,await youriNotify.handle(actor,body));
     }
     return reply(200,typeof body?.operation==='string'&&body.operation.startsWith('rewards_')?rewards.perform(actor,body):extensions.read(model,actor,body));
    };
    // 5G speed: the member app sends its start-up reads as one 'batch'. Each read goes through run()
    // exactly as on its own, in order; sign-in, CSRF and the entitlement refresh happen once.
    if(body?.operation==='batch'){
     const ops=body.input?.ops;
     const okOp=o=>o&&typeof o==='object'&&BATCH_READS.has(o.operation)&&(o.input===undefined||(o.input&&typeof o.input==='object'&&!Array.isArray(o.input)));
     if(!Array.isArray(ops)||!ops.length||ops.length>20||!ops.every(okOp))return reply(400,{code:'batch'});
     const results=[];
     for(const o of ops){
      const one=await run({workspace:body.workspace,version:body.version,operation:o.operation,input:o.input||{}},(status,value)=>({status,value}));
      let value=one.value;if(typeof value==='string'){try{value=JSON.parse(value);}catch{value={code:'request'};}}
      results.push({status:one.status,body:value});
     }
     return reply(200,{ok:true,results});
    }
    const one=await run(body,(status,value)=>({status,value}));
    return reply(one.status,one.value);
   }
   if(req.url.startsWith('/billing/')){ // billing_v1: simulated Stripe pages + webhook
    const r=await billing.route(req,raw);if(!r)return reply(404,{code:'route'});
    if(r.json)return reply(r.status,r.json);
    res.writeHead(r.status,{'Cache-Control':'no-store',...(r.type?{'Content-Type':r.type+'; charset=utf-8'}:{}),...(r.headers||{})});return res.end(r.body||'');
   }
   if(req.method!=='GET')return reply(405,{code:'method'});
   const file=served.get(req.url.split('?')[0]);if(!file)return reply(404,{code:'route'});
   let data=fs.readFileSync(file);if(file===served.get('/'))data=Buffer.from(versionAssets(html(data.toString(),{hosted:!!hosted}),served));
   const headers={'Content-Type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.json':'application/json','.wasm':'application/wasm'}[path.extname(file)],'Cache-Control':'no-store','Content-Security-Policy':"connect-src 'self'; img-src 'self' blob: data:; object-src 'none'; frame-src 'none'"};
   // Fase 12 performance: revalidate static files by content hash (304) instead of re-sending them;
   // fonts/images for a week. The page itself, the manifest and the service worker stay no-store.
   const asked=/[?&]v=([0-9a-f]{12})(?:&|$)/.exec(req.url)?.[1];
   let policy=cachePolicy(req.url.split('?')[0],file);
   // A versioned script/style that matches the current content never changes: keep it a year.
   if(policy==='no-cache'&&asked&&asked===fileVersion(file))policy='public, max-age=31536000, immutable';
   if(policy){
    const etag='"'+crypto.createHash('sha1').update(data).digest('hex')+'"';
    headers['Cache-Control']=policy;headers.ETag=etag;
    if(req.headers['if-none-match']===etag){delete headers['Content-Type'];res.writeHead(304,headers);return res.end();}
   }
   res.writeHead(200,headers);res.end(data);
  }catch(error){console.error('[fmz] request failed',req.method,req.url.split('?')[0],String(error?.message||error?.code||'unknown').slice(0,120));
   if(!res.headersSent)reply(error?.code==='ECONNREFUSED'||error?.message==='backend_timeout'?503:409,{code:KNOWN.includes(error?.message)?error.message:error?.code==='ECONNREFUSED'?'server_unavailable':'request'});else res.end();}
 });
 server.fmz=Object.freeze({growth,achieve,coach,member,nameFor,knownMembers}); // for tests
 server.fmzDuwtjes=duwtjes; // for tests (Youri AI duwtjes)
 server.fmzPrivacy=privacy; // for tests (AVG, privacy_v1)
 server.fmzPt=ptOf;server.fmzBilling=billing;server.fmzAssistent=assistent; // for tests (PT-assistent, review 2026-12-22)
 server.flushCounters=()=>instroom.flush(); // shutdown: write the waiting Instroom counts first
 return server;
}

// Start the Python backend as a child owned through stdin (EOF => it shuts down).
// The backend reads and writes JSON lines on a pipe: force UTF-8 (on Windows Python would use cp1252).
const backendEnv=env=>({...env,FMZ_DURABLE_WATCH_STDIN:'1',FMZ_NODE:process.execPath,PYTHONIOENCODING:'utf-8',PYTHONUTF8:'1'});
function startBackend({python=process.env.FMZ_PYTHON,database=process.env.FMZ_PG_DATABASE}={}){
 const cmd=python||'py',args=python?[]:['-3.13'];
 args.push(path.join(__dirname,'durable_local.py'),'serve');if(database)args.push('--database',database);
 const child=spawn(cmd,args,{cwd:__dirname,stdio:['pipe','pipe','inherit'],windowsHide:true,
  env:backendEnv(process.env)});
 // Youri AI notifications: after the ready line, stdout carries only replies to
 // Youri store requests sent as JSON lines on the same private stdin pipe.
 const pending=new Map();let nextId=1,started=false;
 const ready=new Promise((resolve,reject)=>{
  let buffer='';
  // Decode as one UTF-8 stream: a reply larger than one pipe chunk may split a character (é, –) over two chunks.
  child.stdout.setEncoding('utf8');
  child.stdout.on('data',chunk=>{buffer+=chunk;let i;
   while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+1);
    if(!started){started=true;try{resolve(JSON.parse(line));}catch(e){reject(e);}continue;}
    let reply=null;try{reply=JSON.parse(line);}catch{}
    const tag=replyTag(reply);
    const p=tag&&pending.get(tag+':'+reply.id);if(p){pending.delete(tag+':'+reply.id);clearTimeout(p.timer);p.resolve(reply);}}});
  child.once('exit',code=>{reject(Error('backend_exit_'+code));for(const p of pending.values())p.reject(Error('store_unavailable'));pending.clear();});
 });
 // One private pipe, ten stores: requests are tagged {<tag>:1} with a tag from STORE_TAGS.
 const pipe=tag=>request=>new Promise((resolve,reject)=>{
  const id=nextId++,key=tag+':'+id,timer=setTimeout(()=>{pending.delete(key);reject(Error('store_unavailable'));},30000);
  pending.set(key,{resolve,reject,timer});child.stdin.write(JSON.stringify({[tag]:1,id,...request})+'\n');
 });
 const youriStore=pipe('youri'),billingStore=pipe('billing'),geldStore=pipe('geld'),growthStore=pipe('growth'),achieveStore=pipe('achieve'),coachStore=pipe('coach'),memberStore=pipe('member'),cijfersStore=pipe('cijfers'),fotocheckStore=pipe('fotocheck'),directoryStore=pipe('directory'),privacyStore=pipe('privacy');
 return {child,ready,youriStore,billingStore,geldStore,growthStore,achieveStore,coachStore,memberStore,cijfersStore,fotocheckStore,directoryStore,privacyStore};
}

// Store tags on the private pipe; a reply is routed back by its tag (a tag missing here = every request times out).
const STORE_TAGS=Object.freeze(['youri','billing','geld','growth','achieve','coach','member','cijfers','fotocheck','directory','privacy']);
function replyTag(reply){return STORE_TAGS.find(t=>reply?.[t]===1)||null;}
module.exports={confirmPage,CONFIRM_CSP,countedSets,readBodyWith,createServer,startBackend,backendEnv,html,replyTag,newAccountRule,MAIL_TOTAL_CAP};
if(require.main===module){
 // Online stand (FMZ_MODE=hosted): settings from the environment only (hosted_config.cjs); local needs --port.
 const hosted=require('./hosted_config.cjs').load(process.env);
 const arg=process.argv.slice(2).map(x=>/^--port=(\d+)$/.exec(x)).find(Boolean),port=hosted?hosted.port:arg?Number(arg[1]):NaN;
 if(!hosted&&(!Number.isSafeInteger(port)||port<1024||port>65535))throw Error('explicit_loopback_port_required');
 // Online the platform routes the public address to this port; the proef stays on this laptop.
 const bind=hosted&&!hosted.proef?'0.0.0.0':'127.0.0.1';
 const publicOrigin=hosted?hosted.publicOrigin:'http://127.0.0.1:'+port;
 const stripe=hosted?require('./billing_v1/stripe_test.cjs').createStripeTest({secretKey:hosted.stripeKey,live:hosted.stripeLive,portalReturnUrl:publicOrigin+'/'}):null;
 const fotoKey=hosted?FotoCrypto.parseKey(hosted.fotoKey):FotoCrypto.loadKey(process.env.FMZ_FOTO_KEY_FILE||null);
 const {child,ready,youriStore,billingStore,geldStore,growthStore,achieveStore,coachStore,memberStore,cijfersStore,fotocheckStore,directoryStore,privacyStore}=startBackend();
 const stop=()=>{try{child.stdin.end();}catch{}try{child.kill();}catch{}};
 process.once('exit',stop);
 ready.then(info=>{
  const server=createServer({backendPort:info.backend_port,youriStore,billingStore,geldStore,growthStore,achieveStore,coachStore,memberStore,cijfersStore,fotocheckStore,directoryStore,privacyStore,
   fotoKey,publicOrigin,hosted,stripe});server.requestTimeout=30000;server.headersTimeout=30000;
  server.on('error',()=>{console.error('durable_front_start_failed');stop();process.exit(1);});
  if(hosted)require('./member_v1/catalogus.cjs').shared(); // read the products now, not while a member waits
  server.listen(port,bind,()=>console.log(JSON.stringify(hosted?{url:publicOrigin,durable:true,auth:'supabase',hosted:true,proef:hosted.proef}
   :{url:'http://127.0.0.1:'+port,login:'member@example.invalid / fixture-only',
   database:info.database,durable:true,auth:'local_test_login_not_gotrue',hosted:false,full_day21:false,rewards:'process_memory'})));
  const shutdown=async()=>{try{await Promise.race([server.flushCounters(),new Promise(r=>setTimeout(r,5000))]);}catch{}server.closeAllConnections();server.close();stop();};process.once('SIGINT',shutdown);process.once('SIGTERM',shutdown);
  child.once('exit',()=>{console.error('durable_backend_stopped');server.closeAllConnections();server.close();});
 },error=>{console.error('durable_backend_unavailable');stop();process.exitCode=2;});
}
