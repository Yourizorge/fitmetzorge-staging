'use strict';
// Geld: de app verstuurt (nog) geen e-mail. Teksten zeggen dat eerlijk; een factuur kun je als PDF openen of als tekst kopiëren.
const test=require('node:test'),assert=require('node:assert/strict');
const G=require('./ui.js');
test('geen belofte van versturen: knoppen en meldingen zijn eerlijk',()=>{
 const W=G.words;
 assert.doesNotMatch(W.send,/[Vv]ersturen/);assert.doesNotMatch(W.saveSend,/versturen/);
 assert.match(W.outbox,/Nog niet per e-mail verstuurd/);assert.doesNotMatch(W.outbox,/Verstuurde e-mails/);
 assert.doesNotMatch(W.creditSure,/verstuurd die/);
 assert.match(W.sentNote,/nog niet per e-mail verstuurd/);assert.match(W.sentNote,/PDF/);
 assert.equal(typeof W.copyText,'string');
});
test('factuur als tekst om te kopiëren: nummer, klant, regels, totaal en betaalgegevens',()=>{
 const inv={number:'2026-014',date:'2026-12-22',due:'2027-01-05',vat_rate:21,credit_of:null,client_snapshot:{name:'Mila de Vries',address:'',email:'mila@example.invalid'},
  lines:[{text:'Personal training',qty:4,price:4000}],total:{net:13223,vat:2777,gross:16000}};
 const s={company:'Fit Met Zorge',iban:'NL00TEST0000000000',email:'info@example.invalid'};
 const t=G.invoiceText(inv,s);
 for(const x of ['2026-014','Mila de Vries','Personal training','160,00','NL00TEST0000000000','Fit Met Zorge'])assert.ok(t.includes(x),x);
});
