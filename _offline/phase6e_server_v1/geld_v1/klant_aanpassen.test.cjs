'use strict';
// Geld (24-12-2026): een bestaande klant aanpassen (naam, adres, e-mail, vast pakket). Open concepten nemen de nieuwe
// gegevens over; een definitieve factuur blijft zoals hij verstuurd is.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs'),Svc=require('./service.cjs'),G=require('./ui.js');
const OWNER='16000000-0000-4000-8000-000000000009',M='16000000-0000-4000-8000-000000000001';
const Q4={kind:'quarter',year:2026,n:4};
function setup(){
 const store=S.memory();
 const svc=Svc.create({store,now:()=>Date.UTC(2026,11,17),today:()=>'2026-12-17',ownerActor:OWNER,nameFor:a=>a===M?'member@example.invalid':null,ptClients:()=>[]});
 return (op,input={},actor=OWNER)=>svc.handle(actor,{operation:op,...input});
}
const COMPANY={company:'Test BV',address:'Teststraat 1',kvk:'00000000',vat_number:'NL000000000B00',iban:'NL00TEST0000000000',email:'owner@example.invalid',start_number:41};

test('klant aanpassen: zelfde klant, nieuw e-mailadres; open concept volgt, verstuurde factuur niet',async()=>{
 const call=setup();await call('geld_settings_save',{record:COMPANY});
 const c=(await call('geld_client_save',{record:{name:'Patrick',address:'Straat 1',email:'',package:null}})).id;
 const sent=(await call('geld_invoice_save',{draft:{client:c,lines:[{text:'PT',qty:1,price:4750}]}})).id;
 assert.equal((await call('geld_invoice_send',{id:sent})).ok,true);
 const open=(await call('geld_invoice_save',{draft:{client:c,lines:[{text:'PT',qty:1,price:4750}]}})).id;
 const r=await call('geld_client_save',{record:{id:c,name:'Patrick R.',address:'Straat 2',email:'patrick@example.invalid',package:null}});
 assert.equal(r.ok,true);assert.equal(r.id,c);
 const read=await call('geld_read',{period:Q4,side:'all'});
 assert.equal(read.clients.length,1);
 assert.deepEqual(read.clients[0].email,'patrick@example.invalid');
 assert.deepEqual(read.drafts.find(d=>d.id===open).client_snapshot,{name:'Patrick R.',address:'Straat 2',email:'patrick@example.invalid'});
 assert.equal(read.invoices.find(i=>i.id===sent).client_snapshot.email,'');
});
test('klant aanpassen: de koppeling met een lid blijft, ook als het scherm die niet meestuurt',async()=>{
 const call=setup();
 const c=(await call('geld_client_save',{record:{actor:M,name:'Lid',address:'',email:'',package:null}})).id;
 await call('geld_client_save',{record:{id:c,name:'Lid',address:'',email:'nieuw@example.invalid',package:null}});
 const read=await call('geld_read',{period:Q4,side:'all'});
 assert.equal(read.clients[0].actor,M);assert.equal(read.clients[0].email,'nieuw@example.invalid');
});
test('klant aanpassen: een onbekende klant kan niet; leeg e-mailadres mag',async()=>{
 const call=setup();
 assert.equal((await call('geld_client_save',{record:{id:'c-bestaat-niet',name:'X',address:'',email:'',package:null}})).code,'not_found');
 const c=(await call('geld_client_save',{record:{name:'Marieke',address:'',email:'m@example.invalid',package:null}})).id;
 assert.equal((await call('geld_client_save',{record:{id:c,name:'Marieke',address:'',email:'',package:null}})).ok,true);
});
test('scherm: Klanten-lijst met Aanpassen, teksten en opslaan met id',()=>{
 const W=G.words;
 assert.equal(W.clientsTitle,'Klanten');assert.equal(W.editClient,'Aanpassen');assert.equal(W.clientSaved,'Klant opgeslagen. Open concepten zijn bijgewerkt.');
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'ui.js'),'utf8');
 assert.match(src,/function clientsView\(\)/);
 assert.match(src,/call\('geld_client_save',\{record:\{id:c\.id,/);
 assert.match(src,/clientsView\(\);\}/);
});
test('klant aanpassen: de vaste factuurdag (anker) blijft als pakket en datum niet veranderen',async()=>{
 const store=S.memory();
 const svc=Svc.create({store,now:()=>Date.UTC(2026,11,17),today:()=>'2026-12-17',ownerActor:OWNER,nameFor:()=>null,ptClients:()=>[]});
 const call=(op,input={})=>svc.handle(OWNER,{operation:op,...input});
 const pkg={text:'PT',price:38000,cycle:'month',next:'2027-01-31'};
 const c=(await call('geld_client_save',{record:{name:'M',address:'',email:'',package:pkg}})).id;
 // zoals na een tick in februari: next op de laatste dag, anker nog 31
 const doc=await store.load('settings');const cl=doc.clients.find(x=>x.id===c);
 await store.apply('settings',doc.revision,[{op:'client_put',record:{...cl,package:{...cl.package,next:'2027-02-28'}}}]);
 await call('geld_client_save',{record:{id:c,name:'M',address:'',email:'m@example.invalid',package:{...pkg,next:'2027-02-28'}}});
 const after=(await store.load('settings')).clients.find(x=>x.id===c);
 assert.equal(after.package.anchor,31);assert.equal(after.package.next,'2027-02-28');
 // een nieuwe datum kiezen zet wel een nieuw anker
 await call('geld_client_save',{record:{id:c,name:'M',address:'',email:'',package:{...pkg,next:'2027-03-15'}}});
 assert.equal((await store.load('settings')).clients.find(x=>x.id===c).package.anchor,15);
});
