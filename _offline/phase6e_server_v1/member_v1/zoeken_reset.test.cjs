'use strict';
// Voedingszoeker (testklanten 2026-12-22): een nieuwe zoekopdracht sluit het blok "product toevoegen"
// en de gekozen portie. De reset stond per ongeluk achter // in commentaar.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
test('food.search resets pick and unknown in code, not in a comment',()=>{
 const src=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8');
 const line=src.split('\n').find(l=>/async search\(raw\)/.test(l));
 assert.ok(line,'search line found');
 const code=line.replace(/\/\/.*$/,'');
 assert.match(code,/m\.pick=null;\s*m\.unknown=null;/);
});
