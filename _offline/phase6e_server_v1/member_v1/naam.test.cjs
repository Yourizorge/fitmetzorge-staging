'use strict';
// Browsertest 2026-12-22: "Goedenavond, Lid" -> never show the placeholder name "Lid 1234" as a first name.
const test=require('node:test'),assert=require('node:assert/strict');
const U=require('./ui.js');
test('first name: real names and e-mail addresses work; the placeholder "Lid 1234" (or Member/Mitglied) gives no name',()=>{
 assert.equal(U.firstName('marieke de vries'),'Marieke');assert.equal(U.firstName('sanne.proef@example.invalid'),'Sanne');
 for(const x of ['Lid a1b2','Lid','lid 0003','Member 12ab','Mitglied',null,''])assert.equal(U.firstName(x),'',String(x));
 assert.equal(U.firstName('Lidia Jansen'),'Lidia');
});
