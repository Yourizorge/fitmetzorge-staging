'use strict';
// account_v1: online only (the page has <html data-fmz-hosted="1">). Adds "Account maken" and
// "Wachtwoord vergeten" to the login screen, and handles the two places a mail link can land:
// /#nieuw-wachtwoord (choose a new password) and /#link-verlopen (expired or used link).
// Locally there is no Supabase, so the page has no data-fmz-hosted and this script does nothing.
(function(){
 if(document.documentElement.dataset.fmzHosted!=='1')return;
 const WORDS={
  nl:{sentTitle:'Kijk in je mail',sentBody:'We hebben een mail gestuurd naar {email}. Tik op de knop in die mail om je account te bevestigen. Daarna kun je hier inloggen met je gebruikersnaam of e-mail.',sentSpam:'Geen mail binnen 5 minuten? Kijk ook bij Ongewenst of Overig, en zet hem dan op Geen ongewenste mail.',toLogin:'Naar inloggen',username:'Gebruikersnaam',loginId:'E-mail of gebruikersnaam',taken:'Deze gebruikersnaam is al in gebruik. Kies een andere.',usernameInvalid:'Kies een gebruikersnaam van 3 tot 20 tekens: letters, cijfers, punt of liggend streepje.',signup:'Account maken',forgot:'Wachtwoord vergeten',name:'Naam',email:'E-mail',password:'Wachtwoord',newPassword:'Nieuw wachtwoord',
   save:'Opslaan',send:'Link sturen',back:'Terug naar inloggen',hint:'Minstens 8 tekens.',
   resend:'Bevestigingsmail opnieuw sturen',resendSent:'Als dit adres bij ons bekend is en nog niet bevestigd, krijg je zo een nieuwe bevestigingsmail (kijk ook bij Ongewenst).',
   checkMail:'Kijk in je mail om je e-mailadres te bevestigen (ook bij ongewenst). Daarna kun je inloggen.',recoverSent:'Als dit adres bij ons bekend is, krijg je een mail met een link.',
   expired:'Deze link is verlopen of al gebruikt. Vraag een nieuwe aan.',changed:'Je wachtwoord is gewijzigd.',
   invalid:'Controleer je naam, e-mail en wachtwoord (8 tot 128 tekens).',passwordInvalid:'Kies een wachtwoord van 8 tot 128 tekens.',
   limited:'Te veel pogingen. Probeer het over 10 minuten opnieuw.',passwordWeak:'Dit wachtwoord is te makkelijk. Kies een langer wachtwoord dat je nergens anders gebruikt.',busy:'Aanmelden lukt nu even niet. Probeer het over een paar minuten opnieuw.',
   adult:'Ik ben 18 jaar of ouder',terms:['Ik ga akkoord met de ','algemene voorwaarden',' en heb de ','privacyverklaring',' gelezen.'],consentRequired:'Vink aan dat je 18 jaar of ouder bent en dat je akkoord gaat met de algemene voorwaarden en de privacyverklaring.',failed:'Dat lukte niet. Probeer het later opnieuw.',again:'Log opnieuw in en probeer het nog eens.'},
  en:{sentTitle:'Check your e-mail',sentBody:'We sent an e-mail to {email}. Tap the button in that e-mail to confirm your account. Then sign in here with your username or e-mail.',sentSpam:'No e-mail within 5 minutes? Check your spam or other folders too, and mark it as not spam.',toLogin:'Go to sign in',username:'Username',loginId:'E-mail or username',taken:'This username is already taken. Choose another one.',usernameInvalid:'Choose a username of 3 to 20 characters: letters, digits, dot or underscore.',signup:'Create account',forgot:'Forgot password',name:'Name',email:'E-mail',password:'Password',newPassword:'New password',
   save:'Save',send:'Send link',back:'Back to sign in',hint:'At least 8 characters.',
   resend:'Send confirmation e-mail again',resendSent:'If we know this address and it is not confirmed yet, you will get a new confirmation e-mail shortly (also check spam).',
   checkMail:'Check your e-mail to confirm your address (also your spam folder). Then you can sign in.',recoverSent:'If we know this address, you will get an e-mail with a link.',
   expired:'This link has expired or was already used. Ask for a new one.',changed:'Your password has been changed.',
   invalid:'Check your name, e-mail and password (8 to 128 characters).',passwordInvalid:'Choose a password of 8 to 128 characters.',
   limited:'Too many attempts. Try again in 10 minutes.',passwordWeak:'This password is too easy. Choose a longer one you do not use anywhere else.',busy:'This is not possible right now. Please try again in a few minutes.',
   adult:'I am 18 or older',terms:['I agree to the ','general terms and conditions',' and have read the ','privacy statement','. (Both documents are in Dutch.)'],consentRequired:'Please confirm that you are 18 or older and that you agree to the general terms and conditions and the privacy statement.',failed:'That did not work. Please try again later.',again:'Sign in again and try once more.'},
  de:{sentTitle:'Schau in dein Postfach',sentBody:'Wir haben eine E-Mail an {email} geschickt. Tippe auf den Button in der E-Mail, um dein Konto zu bestätigen. Danach meldest du dich hier mit Benutzername oder E-Mail an.',sentSpam:'Keine E-Mail nach 5 Minuten? Schau auch im Spam-Ordner nach und markiere sie als kein Spam.',toLogin:'Zur Anmeldung',username:'Benutzername',loginId:'E-Mail oder Benutzername',taken:'Dieser Benutzername ist schon vergeben. Wähle einen anderen.',usernameInvalid:'Wähle einen Benutzernamen mit 3 bis 20 Zeichen: Buchstaben, Ziffern, Punkt oder Unterstrich.',signup:'Konto erstellen',forgot:'Passwort vergessen',name:'Name',email:'E-Mail',password:'Passwort',newPassword:'Neues Passwort',
   save:'Speichern',send:'Link senden',back:'Zurück zur Anmeldung',hint:'Mindestens 8 Zeichen.',
   resend:'Bestätigungsmail erneut senden',resendSent:'Wenn wir diese Adresse kennen und sie noch nicht bestätigt ist, bekommst du gleich eine neue Bestätigungsmail (auch im Spam-Ordner nachsehen).',
   checkMail:'Bitte bestätige deine E-Mail-Adresse über den Link in deinem Postfach (auch im Spam-Ordner). Danach kannst du dich anmelden.',recoverSent:'Wenn wir diese Adresse kennen, bekommst du eine E-Mail mit einem Link.',
   expired:'Dieser Link ist abgelaufen oder wurde schon benutzt. Fordere einen neuen an.',changed:'Dein Passwort wurde geändert.',
   invalid:'Prüfe Name, E-Mail und Passwort (8 bis 128 Zeichen).',passwordInvalid:'Wähle ein Passwort mit 8 bis 128 Zeichen.',
   limited:'Zu viele Versuche. Versuche es in 10 Minuten erneut.',passwordWeak:'Dieses Passwort ist zu einfach. Wähle ein längeres, das du sonst nirgends nutzt.',busy:'Das geht gerade nicht. Versuche es in ein paar Minuten erneut.',
   adult:'Ich bin mindestens 18 Jahre alt',terms:['Ich stimme den ','Allgemeinen Geschäftsbedingungen',' zu und habe die ','Datenschutzerklärung',' gelesen. (Beide Dokumente sind auf Niederländisch.)'],consentRequired:'Bitte bestätige, dass du mindestens 18 Jahre alt bist und den Allgemeinen Geschäftsbedingungen und der Datenschutzerklärung zustimmst.',failed:'Das hat nicht geklappt. Versuche es später erneut.',again:'Melde dich erneut an und versuche es noch einmal.'}};
 const t=k=>(WORDS[document.documentElement.lang]||WORDS.nl)[k];
 const $=s=>document.querySelector(s);
 const el=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e;};
 const say=(text,error=false)=>{const m=$('#message');if(!m)return;m.textContent=text;m.classList.toggle('error',error);m.focus?.();};
 const post=async(path,body,headers={})=>{
  const r=await fetch(path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  let j={};try{j=await r.json();}catch{}
  return {ok:r.ok,code:j.code||null};
 };
 let fieldIds=0;
 const field=(key,name,type,auto)=>{const span=el('span',{textContent:t(key)});span.dataset.accountWord=key;const id='account-'+name+'-'+(++fieldIds);
  return el('label',{htmlFor:id},span,el('input',{id,name,type,required:true,autocomplete:auto,...(type==='password'?{minLength:8,maxLength:128}:{}),...(name==='name'?{maxLength:80}:{}),...(name==='username'?{minLength:3,maxLength:20,pattern:'[A-Za-z0-9._]{3,20}',autocapitalize:'none',spellcheck:false}:{})}));};
 const button=(key,props={})=>{const b=el('button',{type:'button',textContent:t(key),...props});b.dataset.accountWord=key;return b;};
 const login=$('#login');if(!login)return;
 // Inloggen kan met e-mail of gebruikersnaam: het veld heet nog "email" (de server kijkt of er een @ in staat).
 {const id=login.querySelector('input[name="email"]'),span=login.querySelector('[data-login-email]');
  if(id){id.type='text';id.autocapitalize='none';id.spellcheck=false;}
  if(span){span.removeAttribute('data-login-email');span.dataset.accountWord='loginId';span.textContent=t('loginId');}}
 const forms={};
 function show(which){
  login.hidden=which!=='login';
  for(const [k,f] of Object.entries(forms))f.hidden=k!==which;
  (which==='login'?login:forms[which]).querySelector('input')?.focus();
 }
 function form(id,titleKey,fields,submitKey,onSubmit){
  const h=el('h1',{textContent:t(titleKey)});h.dataset.accountWord=titleKey;
  const submit=el('button',{type:'submit',textContent:t(submitKey)});submit.dataset.accountWord=submitKey;
  const f=el('form',{id,hidden:true,className:'account-form'},h,...fields,submit,button('back',{className:'account-link',onclick:()=>show('login')}));
  f.onsubmit=async e=>{e.preventDefault();if(f.dataset.busy)return;f.dataset.busy='1';submit.disabled=true;
   try{await onSubmit(new FormData(f),f);}catch{say(t('failed'),true);}finally{delete f.dataset.busy;submit.disabled=false;}};
  login.after(f);forms[id.replace('fmz-','')]=f;return f;
 }
 const errorFor=code=>code==='consent_required'?t('consentRequired'):code==='username_taken'?t('taken'):code==='username_invalid'?t('usernameInvalid'):code==='rate_limited'?t('limited'):code==='password_weak'?t('passwordWeak'):code==='auth_unavailable'?t('busy'):code==='signup_invalid'||code==='payload'?t('invalid'):t('failed');
 // R7 (juridische check 2026-12-23): two required boxes, both off: 18+ (one age rule in the whole app) and the terms and
 // privacy statement (the real PDFs on the website). The server refuses without them (hosted_backend.py consent_required).
 const DOCS={terms:'https://www.fitmetzorge.com/documenten/Algemene_voorwaarden_FitMetZorge_v1.0.pdf',privacy:'https://www.fitmetzorge.com/documenten/Privacyverklaring_FitMetZorge_v1.0.pdf'};
 const paintCheck=(span,key)=>{const w=t(key);if(typeof w==='string'){span.textContent=w;return;}
  span.replaceChildren(w[0],el('a',{href:DOCS.terms,target:'_blank',rel:'noopener',textContent:w[1]}),w[2],el('a',{href:DOCS.privacy,target:'_blank',rel:'noopener',textContent:w[3]}),w[4]);};
 const checks=[];
 const check=(key)=>{const id='account-'+key+'-'+(++fieldIds),span=el('span',{id:id+'-tekst'});paintCheck(span,key);checks.push([span,key]);
  const box=el('input',{id,name:key,type:'checkbox',required:true});box.setAttribute('aria-labelledby',id+'-tekst');
  return el('label',{htmlFor:id,className:'account-check'},box,span);};
 form('fmz-signup','signup',[field('name','name','text','name'),field('username','username','text','username'),field('email','email','email','email'),field('password','password','password','new-password'),
  el('p',{className:'small',textContent:t('hint')}),check('adult'),check('terms')],'signup',async(data,f)=>{
  const adult=f.querySelector('input[name="adult"]').checked===true,terms=f.querySelector('input[name="terms"]').checked===true;
  if(!adult||!terms)return say(t('consentRequired'),true);
  const r=await post('/api/signup',{name:String(data.get('name')),username:String(data.get('username')).trim(),email:String(data.get('email')),password:String(data.get('password')),
   adult:f.querySelector('input[name="adult"]').checked===true,terms:f.querySelector('input[name="terms"]').checked===true});
  if(!r.ok)return say(errorFor(r.code),true);
  const email=String(data.get('email'));f.reset();showSent(email);
 });
 // Na Account maken: een eigen scherm dat duidelijk zegt dat er een mail onderweg is (niet alleen een regeltje).
 const sentText=el('p');const sentNote=el('p',{className:'account-note'});
 const sentTitle=el('h1',{textContent:t('sentTitle')});sentTitle.dataset.accountWord='sentTitle';
 const sent=el('section',{id:'fmz-sent',hidden:true,className:'account-form account-sent'},sentTitle,sentText,sentNote,
  el('button',{type:'button',textContent:t('toLogin'),onclick:()=>{show('login');}}));
 sent.setAttribute('role','status');sent.setAttribute('aria-live','polite');
 login.after(sent);forms.sent=sent;let sentTo='';
 const paintSent=()=>{sentText.textContent=t('sentBody').replace('{email}',sentTo);sentNote.textContent=t('sentSpam');sent.querySelector('button').textContent=t('toLogin');};
 function showSent(email){sentTo=email;paintSent();show('sent');sent.querySelector('button').focus();scrollTo({top:0});}
 // Gebruikersnaam: telefoons zetten er vaak een spatie achter; die halen we weg. Een fout krijgt onze eigen uitleg.
 {const u=$('#fmz-signup input[name="username"]');
  if(u)u.addEventListener('input',()=>{const v=u.value.replace(/\s+/g,'');if(v!==u.value)u.value=v;
   u.setCustomValidity(!v||/^[A-Za-z0-9._]{3,20}$/.test(v)?'':t('usernameInvalid'));});}
 form('fmz-recover','forgot',[field('email','email','email','username')],'send',async(data,f)=>{
  const r=await post('/api/recover',{email:String(data.get('email'))});
  if(!r.ok)return say(errorFor(r.code),true);
  f.reset();show('login');say(t('recoverSent'));
 });
 // Confirmation mail again (always offered: the answer is the same for every address, nothing is revealed).
 form('fmz-resend','resend',[field('email','email','email','username')],'send',async(data,f)=>{
  const r=await post('/api/resend',{email:String(data.get('email'))});
  if(!r.ok)return say(errorFor(r.code),true);
  f.reset();show('login');say(t('resendSent'));
 });
 login.append(el('div',{className:'account-links'},button('signup',{className:'account-link',onclick:()=>show('signup')}),
  button('forgot',{className:'account-link',onclick:()=>show('recover')}),button('resend',{className:'account-link',onclick:()=>show('resend')})));
 // New password after a recovery link: the link already signed the member in (server-side cookie).
 const dialog=el('dialog',{id:'fmz-new-password',className:'account-dialog'});
 const pwForm=el('form',{method:'dialog'});
 const pwTitle=el('h2',{textContent:t('newPassword')});pwTitle.dataset.accountWord='newPassword';
 const pwSave=el('button',{type:'submit',textContent:t('save')});pwSave.dataset.accountWord='save';
 pwForm.append(pwTitle,field('newPassword','password','password','new-password'),el('p',{className:'small',textContent:t('hint')}),pwSave);
 dialog.append(pwForm);document.body.append(dialog);
 pwForm.onsubmit=async e=>{
  e.preventDefault();const password=String(new FormData(pwForm).get('password'));
  if(password.length<8||password.length>128)return say(t('passwordInvalid'),true);
  pwSave.disabled=true;
  try{
   const today=await fetch('/api/today',{credentials:'same-origin'});const j=today.ok?await today.json():{};
   if(!j.csrf){dialog.close();return say(t('again'),true);}
   const r=await post('/api/password',{password},{'X-CSRF':j.csrf});
   if(!r.ok)return say(r.code==='password_invalid'?t('passwordInvalid'):errorFor(r.code),true);
   pwForm.reset();dialog.close();say(t('changed'));
  }catch{say(t('failed'),true);}finally{pwSave.disabled=false;}
 };
 function fromHash(){
  const h=location.hash;if(h!=='#nieuw-wachtwoord'&&h!=='#link-verlopen')return;
  history.replaceState(null,'',location.pathname+location.search);
  if(h==='#link-verlopen'){show('recover');say(t('expired'),true);}
  else if(typeof dialog.showModal==='function')dialog.showModal();
 }
 // Words follow the language menu. The login heading, button and password label too (testklanten 2026-12-22: the app in
 // English, after signing out the login screen still said "Inloggen"): the language can change outside the menu.
 const LOGIN={nl:['Inloggen','Wachtwoord'],en:['Sign in','Password'],de:['Anmelden','Passwort']};
 const paintLogin=()=>{const w=LOGIN[document.documentElement.lang]||LOGIN.nl;
  for(const n of login.querySelectorAll(':scope > h1,:scope > button[type="submit"]'))if(!n.dataset.accountWord)n.textContent=w[0];
  const pw=login.querySelector('[data-login-password]');if(pw)pw.textContent=w[1];};
 new MutationObserver(()=>{for(const n of document.querySelectorAll('[data-account-word]'))n.textContent=t(n.dataset.accountWord);
  for(const p of document.querySelectorAll('.account-form .small,.account-dialog .small'))p.textContent=t('hint');for(const [span,key] of checks)paintCheck(span,key);if(sentTo)paintSent();paintLogin();})
  .observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 paintLogin();
 window.addEventListener('hashchange',fromHash);fromHash();
})();
