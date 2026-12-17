'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const B=require('./bank.cjs'),T=require('./tax.cjs');

test('ING (puntkomma, YYYYMMDD, Af/Bij)',()=>{
 const csv='"Datum";"Naam / Omschrijving";"Rekening";"Tegenrekening";"Code";"Af Bij";"Bedrag (EUR)";"Mutatiesoort";"Mededelingen"\n'+
  '"20261201";"Sportschool De Hal";"NL00INGB0000000001";"NL00RABO0000000002";"OV";"Af";"150,00";"Overschrijving";"Huur december"\n'+
  '"20261203";"A. de Vries";"NL00INGB0000000001";"NL00ABNA0000000003";"OV";"Bij";"1.234,56";"Overschrijving";"Factuur FMZ-2026-7"';
 const r=B.parse(csv);
 assert.equal(r.ok,true);assert.equal(r.format,'ING');
 assert.deepEqual(r.rows,[{date:'2026-12-01',amount:-15000,name:'Sportschool De Hal',text:'Huur december',account:'NL00RABO0000000002'},
  {date:'2026-12-03',amount:123456,name:'A. de Vries',text:'Factuur FMZ-2026-7',account:'NL00ABNA0000000003'}]);
});
test('Rabobank (komma, aanhalingstekens, +/- bedragen)',()=>{
 const csv='"IBAN/BBAN","Munt","BIC","Volgnr","Datum","Rentedatum","Bedrag","Saldo na trn","Tegenrekening IBAN/BBAN","Naam tegenpartij","Naam uiteindelijke partij","Naam initiërende partij","BIC tegenpartij","Code","Batch ID","Transactiereferentie","Machtigingskenmerk","Incassant ID","Betalingskenmerk","Omschrijving-1","Omschrijving-2","Omschrijving-3"\n'+
  '"NL00RABO0000000009","EUR","RABONL2U","000000000000000001","2026-12-05","2026-12-05","-30,01","+1000,00","NL00KPNX0000000004","KPN B.V.","","","","ei","","","","","","Abonnement december","",""\n'+
  '"NL00RABO0000000009","EUR","RABONL2U","000000000000000002","2026-12-06","2026-12-06","+250,00","+1250,00","","Stripe Payments Europe","","","","cb","","","","","","STRIPE PAYOUT","",""';
 const r=B.parse(csv);
 assert.equal(r.format,'Rabobank');
 assert.deepEqual(r.rows.map(x=>[x.date,x.amount,x.name,x.text]),[['2026-12-05',-3001,'KPN B.V.','Abonnement december'],['2026-12-06',25000,'Stripe Payments Europe','STRIPE PAYOUT']]);
});
test('ABN AMRO (tab, geen kop) en bunq',()=>{
 const abn='123456789\tEUR\t20261207\t100,00\t80,00\t20261207\t-20,00\tBEA   NS GROEP IIAM  Utrecht\n';
 const a=B.parse(abn);assert.equal(a.format,'ABN AMRO');
 assert.deepEqual(a.rows,[{date:'2026-12-07',amount:-2000,name:'NS GROEP IIAM Utrecht',text:'BEA NS GROEP IIAM Utrecht',account:''}]);
 const bunq='"Date";"Interest Date";"Amount";"Account";"Counterparty";"Name";"Description"\n"2026-12-08";"2026-12-08";"-12.50";"NL00BUNQ0000000005";"NL00XXXX0000000006";"Google";"Google Workspace"';
 const b=B.parse(bunq);assert.equal(b.format,'bunq');
 assert.deepEqual(b.rows,[{date:'2026-12-08',amount:-1250,name:'Google',text:'Google Workspace',account:'NL00XXXX0000000006'}]);
});
test('algemeen bestand met datum/bedrag/naam, DD-MM-YYYY; onbekend → bank_format',()=>{
 const r=B.parse('datum,bedrag,naam,omschrijving\n09-12-2026,"-45,00",Decathlon,Kettlebell');
 assert.equal(r.format,'Ander bestand');assert.deepEqual(r.rows,[{date:'2026-12-09',amount:-4500,name:'Decathlon',text:'Kettlebell',account:''}]);
 assert.deepEqual(B.parse('a,b\n1,2'),{ok:false,code:'bank_format'});
 assert.deepEqual(B.parse(''),{ok:false,code:'bank_format'});
 assert.deepEqual(B.parse('datum,bedrag,naam\n31-02-2026,5,X'),{ok:false,code:'bank_format'},'a bad row refuses the file');
});
test('hash: same line same hash; a second identical line on the same day is kept apart',()=>{
 const row={date:'2026-12-01',amount:-500,name:'X',text:'y',account:''};
 assert.equal(B.hashOf(row,0),B.hashOf({...row},0));assert.notEqual(B.hashOf(row,0),B.hashOf(row,1));
 assert.match(B.hashOf(row,0),/^b[0-9a-f]{20}$/);
});
test('guess: own rules first, then the word list',()=>{
 const g=r=>B.guess(r,{rules:[{match:'sportschool de hal',category:'huur',part:'pt'}]});
 assert.deepEqual(g({name:'Sportschool De Hal',text:'',amount:-15000}),{category:'huur',part:'pt'});
 assert.deepEqual(g({name:'KPN B.V.',text:'',amount:-3001}),{category:'telefoon',part:'shared'});
 assert.deepEqual(g({name:'NS GROEP',text:'',amount:-2000}),{category:'reis_ov',part:'shared'});
 assert.deepEqual(g({name:'Google',text:'Workspace',amount:-1250}),{category:'software',part:'shared'});
 assert.deepEqual(g({name:'Onbekend',text:'',amount:5000}),{category:'overig_in',part:'shared'});
 assert.deepEqual(g({name:'Onbekend',text:'',amount:-5000}),{category:'overig_uit',part:'shared'});
 for(const x of [g({name:'KPN',text:'',amount:-1}).category])assert.ok(T.CATEGORIES[x]);
});
test('suggest: invoice by number (strong) or amount only (weak); entry within 5 days; stripe = transfer; else new',()=>{
 const inv={id:'i1',number:'FMZ-2026-7',status:'sent',credited_by:null,client_snapshot:{name:'Anna de Vries'},total:{gross:123456}};
 const paidInv={...inv,id:'i2',status:'paid'};
 const entries=[{id:'e1',date:'2026-12-02',amount:3001,dir:'out'},{id:'e2',date:'2026-11-01',amount:3001,dir:'out'}];
 const ctx={invoices:[inv,paidInv],entries,rules:[],linked:new Set()};
 assert.deepEqual(B.suggest({date:'2026-12-03',amount:123456,name:'A. de Vries',text:'Factuur FMZ-2026-7'},ctx)[0],{kind:'invoice',id:'i1',strong:true});
 assert.deepEqual(B.suggest({date:'2026-12-03',amount:123456,name:'Iemand',text:''},ctx)[0],{kind:'invoice',id:'i1',strong:false});
 assert.deepEqual(B.suggest({date:'2026-12-05',amount:-3001,name:'KPN',text:''},ctx)[0],{kind:'entry',id:'e1',strong:true});
 assert.deepEqual(B.suggest({date:'2026-12-05',amount:-3001,name:'KPN',text:''},{...ctx,linked:new Set(['e1'])})[0].kind,'new','an entry is linked once');
 assert.deepEqual(B.suggest({date:'2026-12-06',amount:25000,name:'Stripe Payments Europe',text:'STRIPE PAYOUT'},ctx)[0],{kind:'transfer',strong:true});
 assert.deepEqual(B.suggest({date:'2026-12-07',amount:-2000,name:'NS',text:''},ctx)[0],{kind:'new',category:'reis_ov',part:'shared',strong:false});
});
test('supermarket, tank station shop and cash withdrawals are proposed as private (own rules still win)',()=>{
 const ctx={invoices:[],entries:[],rules:[],linked:new Set()};
 for(const name of ['Albert Heijn 1234','Jumbo Hoogerheide','LIDL','Aldi','Geldmaat'])assert.deepEqual(B.suggest({date:'2026-12-11',amount:-4217,name,text:''},ctx)[0],{kind:'private',strong:false},name);
 assert.equal(B.suggest({date:'2026-12-11',amount:-4217,name:'Albert Heijn',text:''},{...ctx,rules:[{match:'albert heijn',category:'materiaal',part:'pt'}]})[0].kind,'new');
});
test('review: own rules only for money going out; generic file with a debit/credit column; unsigned costs refused',()=>{
 const rules=[{match:'decathlon',category:'materiaal',part:'pt'}],ctx={invoices:[],entries:[],rules,linked:new Set()};
 const s=B.suggest({date:'2026-12-11',amount:2000,name:'Decathlon',text:'Retour'},ctx);
 assert.equal(s.at(-1).category,'overig_in');assert.equal(s.at(-1).strong,false);
 const knab='Transactiedatum;CreditDebet;Bedrag;Tegenrekening;Omschrijving\n11-12-2026;D;30,01;NL00;KPN\n12-12-2026;C;60,50;NL01;Klant';
 const p=B.parse(knab);assert.equal(p.ok,true);assert.deepEqual(p.rows.map(r=>r.amount),[-3001,6050]);
 const unsigned='Datum;Bedrag;Omschrijving\n'+[1,2,3,4,5].map(i=>`0${i}-12-2026;1${i},00;Winkel ${i}`).join('\n');
 assert.equal(B.parse(unsigned).code,'bank_format','all amounts positive and no debit/credit column');
 // A rule matches whole words: "ns" does not hit "Hans Jansen".
 assert.equal(B.guess({amount:-100,name:'Hans Jansen',text:''},{rules:[{match:'ns',category:'reis_ov',part:'pt'}]}).category,'overig_uit');
 assert.equal(B.guess({amount:-100,name:'NS Groep',text:''},{rules:[{match:'ns',category:'reis_ov',part:'pt'}]}).category,'reis_ov');
});
test('review: paid invoices and credit notes are proposed (no double revenue); invoice revenue entries are not',()=>{
 const inv=[{id:'i1',number:'F-1',status:'paid',total:{gross:6050},client_snapshot:{name:'Anna'}},{id:'i2',number:'F-2',status:'sent',credit_of:'i0',total:{gross:-6050},client_snapshot:{name:'Bob'}}];
 const entries=[{id:'e1',dir:'in',amount:6050,date:'2026-12-10',source:'invoice'}];
 assert.deepEqual(B.suggest({date:'2026-12-30',amount:6050,name:'Anna',text:''},{invoices:inv,entries,rules:[],linked:new Set()})[0],{kind:'invoice',id:'i1',strong:true});
 assert.equal(B.suggest({date:'2026-12-30',amount:6050,name:'X',text:''},{invoices:[],entries,rules:[],linked:new Set()})[0].kind,'new');
 assert.deepEqual(B.suggest({date:'2026-12-30',amount:-6050,name:'Bob',text:'terug'},{invoices:inv,entries:[],rules:[],linked:new Set()})[0],{kind:'invoice',id:'i2',strong:true});
});
