// Eindreview 2026-12-20: every code the sign-up and recover routes can answer has its own sentence.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8');
test('sign-up errors: weak password and a busy service each get a clear sentence',()=>{
 assert.match(src,/code==='password_weak'\?t\('passwordWeak'\)/);
 assert.match(src,/code==='auth_unavailable'\?t\('busy'\)/);
 for(const lang of ['Dit wachtwoord is te makkelijk','This password is too easy','Dieses Passwort ist zu einfach'])assert.ok(src.includes(lang),lang);
 for(const lang of ['Aanmelden lukt nu even niet','This is not possible right now','Das geht gerade nicht'])assert.ok(src.includes(lang),lang);
});
// Browsertest 2026-12-22: inloggen vóór de bevestiging zei "controleer je e-mail en wachtwoord".
test('niet bevestigd: eigen zin bij inloggen, en altijd een knop "bevestigingsmail opnieuw sturen"',()=>{
 const main=fs.readFileSync(path.join(__dirname,'..','ui.js'),'utf8');
 assert.match(main,/email_unconfirmed:\['Je e-mailadres is nog niet bevestigd/);
 assert.match(src,/post\('\/api\/resend',\{email:/);
 assert.match(src,/button\('resend',\{className:'account-link'/);
 for(const lang of ['Bevestigingsmail opnieuw sturen','Send confirmation e-mail again','Bestätigungsmail erneut senden'])assert.ok(src.includes(lang),lang);
 for(const lang of ['Als dit adres bij ons bekend is en nog niet bevestigd','If we know this address and it is not confirmed yet','Wenn wir diese Adresse kennen und sie noch nicht bestätigt ist'])assert.ok(src.includes(lang),lang);
});
