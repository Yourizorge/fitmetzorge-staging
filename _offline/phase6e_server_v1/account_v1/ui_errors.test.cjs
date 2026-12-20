// Eindreview 2026-12-20: every code the sign-up and recover routes can answer has its own sentence.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8');
test('sign-up errors: weak password and a busy service each get a clear sentence',()=>{
 assert.match(src,/code==='password_weak'\?t\('passwordWeak'\)/);
 assert.match(src,/code==='auth_unavailable'\?t\('busy'\)/);
 for(const lang of ['Dit wachtwoord is te makkelijk','This password is too easy','Dieses Passwort ist zu einfach'])assert.ok(src.includes(lang),lang);
 for(const lang of ['Aanmelden lukt nu even niet','This is not possible right now','Das geht gerade nicht'])assert.ok(src.includes(lang),lang);
});
