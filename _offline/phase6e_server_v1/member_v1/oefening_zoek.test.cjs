'use strict';
// Testronde 4 (screenshots 22, 23): the member's exercise picker searches like the owner's schema editor
// (oefeningen_v1/zoek.js): muscle-group words, gym words, Dutch names, the best-known exercises first.
const test=require('node:test'),assert=require('node:assert/strict');
const O=require('./oefening.js'),Z=require('../oefeningen_v1/zoek.js'),W=require('../owner_v1/work.js');
const top=(q,lang=0,n=20,g='')=>O.pickList(q,g,lang).slice(0,n).map(x=>x.slug);
test('"borst" finds bench press in the top 20, the classics first',()=>{
 const l=top('borst');
 assert.ok(l.includes('barbell-bench-press'),l.join());assert.ok(l.indexOf('barbell-bench-press')<5);
 assert.ok(l.includes('push-up')||l.includes('pushups'));
});
test('"rug" finds rows and lat pulldown before "brug" and shrugs',()=>{
 const l=top('rug'),i=s=>l.indexOf(s)<0?99:l.indexOf(s);
 for(const s of ['wide-grip-lat-pulldown','seated-cable-rows','bent-over-barbell-row'])assert.ok(l.includes(s),s+' in '+l.join());
 assert.ok(i('seated-cable-rows')<i('parallel-bar-dip')&&i('wide-grip-lat-pulldown')<i('barbell-shrug'));
});
test('English and German muscle words too, names in the member language',()=>{
 assert.ok(top('chest',1).slice(0,5).includes('barbell-bench-press'));
 assert.ok(top('rücken',2).includes('seated-cable-rows'));
 assert.equal(O.pickList('borst','',1).find(x=>x.slug==='barbell-bench-press').name,'Barbell Bench Press');
});
test('same order as the owner editor (one shared search)',()=>{
 for(const q of ['borst','rug','benen','hurk'])assert.deepEqual(top(q,0,10),W.zoek(q,10).map(x=>x.slug),q);
 assert.deepEqual(Z.zoek('rug',{max:5}).map(x=>x.slug),top('rug',0,5));
});
test('a group chip still filters; equipment words still find',()=>{
 assert.ok(O.pickList('borst','rug',0).every(x=>x.group==='rug'));
 assert.ok(O.pickList('kabel','borst',0).some(x=>x.slug==='cable-chest-press'));
});
test('placeholder: "Zoek een oefening" in NL/EN/DE, no "(Engels)"',()=>{
 const src=require('node:fs').readFileSync(require.resolve('./coach.js'),'utf8');
 assert.match(src,/search:\['Zoek een oefening','Search for an exercise','Übung suchen'\]/);
 assert.doesNotMatch(src,/\(Engels\)|\(English\)|\(Englisch\)/);
});
