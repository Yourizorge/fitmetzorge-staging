'use strict';
// Geld (24-12-2026): op het tabblad Btw "Jaar" kiezen sprong terug naar het 1e kwartaal. Nu: Jaar opent het jaaroverzicht,
// Maand het overzicht, en een wissel van periode blijft bij vandaag (of bij het dichtstbijzijnde stuk van de getoonde periode).
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('./model.js');

test('periodSwitch: blijft bij vandaag als vandaag in de getoonde periode valt',()=>{
 assert.deepEqual(M.periodSwitch({kind:'year',year:2026},'quarter','2026-12-24'),{kind:'quarter',year:2026,n:4});
 assert.deepEqual(M.periodSwitch({kind:'quarter',year:2026,n:4},'month','2026-12-24'),{kind:'month',year:2026,n:12});
 assert.deepEqual(M.periodSwitch({kind:'quarter',year:2026,n:4},'year','2026-12-24'),{kind:'year',year:2026});
});
test('periodSwitch: een voorbij jaar gaat naar het laatste kwartaal, een toekomstig naar het eerste',()=>{
 assert.deepEqual(M.periodSwitch({kind:'year',year:2025},'quarter','2026-12-24'),{kind:'quarter',year:2025,n:4});
 assert.deepEqual(M.periodSwitch({kind:'year',year:2027},'quarter','2026-12-24'),{kind:'quarter',year:2027,n:1});
 assert.deepEqual(M.periodSwitch({kind:'quarter',year:2026,n:3},'month','2026-12-24'),{kind:'month',year:2026,n:9});
});
test('viewForKind: op Btw opent Jaar het jaaroverzicht en Maand het overzicht; elders blijft het scherm',()=>{
 assert.equal(M.viewForKind('btw','year'),'jaar');
 assert.equal(M.viewForKind('btw','month'),'overzicht');
 assert.equal(M.viewForKind('btw','quarter'),'btw');
 assert.equal(M.viewForKind('overzicht','year'),'overzicht');
 assert.equal(M.viewForKind('facturen','month'),'facturen');
});
test('het scherm gebruikt deze regels bij de keuzelijst en bij het tabblad Btw',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'ui.js'),'utf8');
 assert.match(src,/kind\.onchange=\(\)=>\{view=M\.viewForKind\(view,kind\.value\);period=M\.periodSwitch\(period,kind\.value,M\.today\(\)\)/);
 assert.match(src,/view==='btw'\)\{if\(period\.kind!=='quarter'\)\{period=M\.periodSwitch\(period,'quarter',M\.today\(\)\)/);
});
