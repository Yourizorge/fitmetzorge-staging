'use strict';
// Herstel van verminkte tekst: echte Duitse/Franse tekst blijft heel, echte mojibake wordt nog steeds hersteld.
const test=require('node:test'),assert=require('node:assert');
const H=require('./herstel_tekst.cjs');

test('echte tekst met ß/Ç gevolgd door leestekens blijft onaangetast',()=>{
 for(const s of ['Spaß…','Maß–Band','Fuß“','Ç’est','Spaß – super','Straße—weg','Ça va…','Ç‘a','Fuß”','Größe…'])
  assert.equal(H.herstel(s),s,s);
 assert.deepEqual(H.herstelDoc({a:['Spaß…',{b:'Maß–Band'}]}),{a:['Spaß…',{b:'Maß–Band'}]});
});

test('echte mojibake wordt nog steeds hersteld',()=>{
 assert.equal(H.herstel('Sanne ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“ PT online proef'),'Sanne – PT online proef');
 assert.equal(H.herstel('Sanne Ã¢â‚¬â€œ PT online proef'),'Sanne – PT online proef');
 assert.equal(H.herstel('Sanne â€“ PT online proef'),'Sanne – PT online proef');
 assert.equal(H.herstel('cafÃ©'),'café');
 assert.equal(H.herstel('GrÃ¶ÃŸe'),'Größe');
 assert.equal(H.herstel('Youriâ€™s schema'),'Youri’s schema');
});
