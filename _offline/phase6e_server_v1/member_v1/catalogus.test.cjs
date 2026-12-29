'use strict';
// Product catalog (Open Food Facts, 24,458 Dutch products): search by words and by barcode (Youri 2026-12-22).
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('./catalogus.cjs');
const MINI='# kop\n'+[
 ['00000000041560','Kip braadworst','Ah','300 gram','g','175','15','3','11',''],
 ['08710400000001','Halfvolle melk','Campina','1 l','ml','46','3.5','4.7','1.5','melk halfvol'],
 ['08710400000002','Volle melk','Campina','1 l','ml','62','3.4','4.6','3.5',''],
 ['08710400000003','Melkchocolade reep','Tony\'s Chocolonely','180 g','g','545','7.8','55','32',''],
 ['00012345678905','Crème fraîche','Ah','200 ml','ml','300','2.4','3','30',''],
].map(r=>r.join('\t')).join('\n')+'\n';
const cat=C.load(MINI);
test('search: every word must match the start of a word; name matches rank first',()=>{
 const r=cat.search('melk');
 assert.deepEqual(r.map(x=>x.name),['Volle melk','Halfvolle melk','Melkchocolade reep'],'whole word first, shorter first; only-a-prefix last');
 assert.deepEqual(cat.search('campina volle').map(x=>x.name),['Volle melk']);
 assert.deepEqual(cat.search('kip').map(x=>x.name),['Kip braadworst']);
});
test('search: accents and capitals do not matter; too short or nothing found gives []',()=>{
 assert.deepEqual(cat.search('CREME FRAICHE').map(x=>x.name),['Crème fraîche']);
 assert.deepEqual(cat.search('m'),[]);assert.deepEqual(cat.search('pizza'),[]);
});
test('an item carries values per 100 g or ml, brand and source',()=>{
 const x=cat.search('halfvolle')[0];
 assert.deepEqual(x,{barcode:'08710400000001',name:'Halfvolle melk',brand:'Campina',size:'1 l',unit:'ml',kcal:46,protein:3.5,carbs:4.7,fat:1.5,source:'off'});
});
test('barcode: EAN-13, EAN-8 and UPC-A all find the product; unknown gives null',()=>{
 assert.equal(cat.barcode('8710400000001').name,'Halfvolle melk');
 assert.equal(cat.barcode('00041560').name,'Kip braadworst');
 assert.equal(cat.barcode('012345678905').name,'Crème fraîche');
 assert.equal(cat.barcode('8710400999999'),null);assert.equal(cat.barcode('abc'),null);
});
test('the real catalog loads and finds common Dutch products',()=>{
 const real=C.shared();
 assert.ok(real.size>55500,'all complete Dutch products of Open Food Facts (Youri 2026-12-29)');
 assert.ok(real.search('kwark').length>=10);
 assert.equal(real.barcode('00041560').name,'Kip braadworst');
 assert.ok(real.search('kwark').length<=30);
});
test('a broken row is skipped instead of breaking the whole catalog (review 2026-12-22)',()=>{
 const c=C.load('# kop\nkapot\n00000000041560\tKip\n'+MINI.split('\n').slice(1).join('\n'));
 assert.equal(c.size,5);assert.equal(c.barcode('00041560').name,'Kip braadworst');
});
test('values that cannot be right are left out, unusual but real ones stay (Youri 2026-12-29)',()=>{
 const f=(name,kcal,protein,carbs,fat)=>({name,kcal,protein,carbs,fat});
 for(const x of [f('Witte wijn',653.1,0,0,0),f('Sojasaus',0,6.9,4.2,3.8),f('Gerookte zalm',730,23,0,10),f('Cashewnoten',51.7,16.6,22.4,52.5),f('Chili crunch',112.9,0,40,70),f('Vloeibaar wasmiddel',10,0,2,0),f('Melkchocolade 32%',324,7.7,52,33),f('Volkorenbiscuits',251.3,9,57,18.8)])
  assert.equal(C.klopt(x),false,x.name);
 for(const x of [f('Rode wijn',85,0.1,2.6,0),f('Jenever',222,0,0,0),f('Erythritol',0,0,99.8,0),f('Halfvolle melk',46,3.5,4.7,1.5),f('Zonnebloemolie',900,0,0,100),f('Volkorencrackers',380,11,60,8),f('Water',0,0,0,0),f('Kauwgom suikervrij',160,0,62,0),f('Kidneybonen',100,7.5,13,0.5),f('Peppermint',238,0,97,0.4),f('Reep met maltitol',430,7,45,34)])
  assert.equal(C.klopt(x),true,x.name);
 const rij=(c,n,k,p,ch,v)=>[c,n,'','','g',k,p,ch,v,''].join('\t');
 const c=C.load(rij('08710400000001','Goed',46,3.5,4.7,1.5)+'\n'+rij('08710400000002','Fout',0,6.9,4.2,30));
 assert.equal(c.size,1);assert.equal(c.barcode('8710400000002'),null,'the member copies the package instead');
});
test('among equally good matches the product people scan most comes first (Youri 2026-12-29: many more products)',()=>{
 const rij=(c,n,scans)=>[c,n,'','','g','60','10','4','0','',...(scans===undefined?[]:[scans])].join('\t');
 const c=C.load([rij('08710400000001','Kwark x','2'),rij('08710400000002','Kwark romig','900'),rij('08710400000003','Kwark'),rij('08710400000004','Kwarkbroodje','5000')].join('\n'));
 assert.deepEqual(c.search('kwark').map(x=>x.name),['Kwark romig','Kwark','Kwark x','Kwarkbroodje']);
 assert.equal('scans' in c.search('kwark')[0],false,'not sent to the phone');
});
test('a product without good values is still known by name',()=>{
 const c=C.load('','# kop\n08710400000009\tZoute sticks\tMerk\nkapot\n');
 assert.equal(c.barcode('8710400000009'),null);assert.deepEqual(c.known('8710400000009'),{name:'Zoute sticks',brand:'Merk'});assert.equal(c.known('8710400000010'),null);
 let n=0;for(const l of require('node:fs').readFileSync(require('node:path').join(__dirname,'catalogus_namen.tsv'),'utf8').split('\n').slice(1,400)){const code=l.split('\t')[0];if(code){n++;assert.equal(C.shared().barcode(code),null);assert.ok(C.shared().known(code).name);}}assert.ok(n>300);
});
test('the real list: values per 100 g, not per portion; clean names; empty rows only where 0 is right (review 2026-12-29)',()=>{
 const c=C.shared();
 // Known products with the kcal on the package (within 10%); by name only is fine, a wrong value is not.
 for(const [code,kcal] of [['8719587194911',640],['8721201927973',640],['8710522652114',289],['7315122030709',508],['8690504020233',492],['8715700117829',644],['7610700947388',238]]){
  const x=c.barcode(code);if(x)assert.ok(Math.abs(x.kcal-kcal)<=.1*kcal,code+' '+x.kcal);else assert.ok(c.known(code),code);}
 const fs=require('node:fs'),path=require('node:path'),rows=f=>fs.readFileSync(path.join(__dirname,f),'utf8').split('\n').filter(l=>l&&l[0]!=='#').map(l=>l.split('\t'));
 const T=rows('catalogus.tsv'),N=rows('catalogus_namen.tsv');
 for(const r of [...T,...N])if(/&#?\w+;|<\/?[a-z]|\\/.test(r.slice(1).join(' ')))assert.fail('html: '+r.join(' '));
 const B=rows('basisproducten.tsv');assert.equal(c.size,T.length+B.length,'every row can be right');
 for(const r of B)assert.ok(C.klopt({name:r[1],kcal:+r[2],protein:+r[3],carbs:+r[4],fat:+r[5]}),r.join(' '));
 const leeg=T.filter(r=>r.slice(5,9).every(x=>+x===0)).map(r=>r[1].toLowerCase());
 for(const w of ['stroopwafel','pistache','pinto bonen','burger','zalm','puree'])assert.ok(!leeg.some(n=>n.includes(w)),w);
 assert.ok(leeg.some(n=>/zeezout/.test(n)),'salt really has 0');
});
test('everyday words: the plain product is near the top',()=>{
 const top=q=>C.shared().search(q).slice(0,6);
 assert.ok(top('melk').filter(x=>x.kcal<70).length>=4,'milk, not chocolate (half-fat milk itself is in the app: foods.js)');assert.ok(top('cola').some(x=>/coca.cola/i.test(x.name)));
 for(const [q,a,b] of [['brood',200,300],['pindakaas',550,700],['kwark',45,130]])assert.ok(top(q).filter(x=>x.kcal>=a&&x.kcal<=b).length>=4,q);
});
test('plain foods without a brand (BLS 4.0): first in the search, right values, no doubles',()=>{
 const c=C.shared();
 for(const [q,name,kcal] of [['kipfilet gebakken','Kipfilet, gebakken zonder vet',137],['witte rijst','Witte rijst, gekookt',117],['zalm','Zalm, rauw',180],['broccoli','Broccoli, gekookt',33],['volkoren broodje','Volkoren broodje',288]]){
  const x=c.search(q).slice(0,5).find(y=>y.name===name);assert.ok(x,q);assert.equal(Math.round(x.kcal),kcal,name);assert.equal(x.source,'bls');assert.equal(x.barcode,'');}
 const F=require('node:fs').readFileSync(require('node:path').join(__dirname,'basisproducten.tsv'),'utf8').split('\n').slice(1).filter(Boolean).map(l=>l.split('\t')[1].toLowerCase());
 assert.ok(F.length>600);assert.equal(new Set(F).size,F.length);
});
