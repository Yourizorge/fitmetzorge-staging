'use strict';
// Product catalog for Voeding: all Dutch products of Open Food Facts with complete values (Youri 2026-12-29: 56,000; was 24,458)
// (ODbL-1.0, "Open Food Facts contributors"), built by catalogus_bijwerken.py into catalogus.tsv;
// catalogus_namen.tsv has the names of the products whose values are missing or wrong.
// basisproducten.tsv has plain foods without a brand (BLS 4.0, Max Rubner-Institut, CC BY 4.0; built by basisproducten_maken.py).
// Search runs on the server in memory: the files are read once (online: at the start).
const fs=require('node:fs'),path=require('node:path');
const plain=s=>/^[\x00-\x7f]*$/.test(s)?s:s.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const norm=s=>' '+plain(String(s||'')).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' ';
const LIMIT=30;
const Scan=require('./scan.js');
// Values that cannot be right (Youri 2026-12-29): members typed these in at Open Food Facts, sometimes kJ as kcal, 0 kcal with
// fat in it, or more than 100 g per 100 g. Such a product is left out; the member then copies the package. Wide limits on
// purpose: alcohol, fibre and sweeteners make kcal differ from 4/4/9 (kcal from protein, carbs and fat).
const SWEET=/eryth|xylit|stevia|zoetst|sweeten|kauwgom|\bgum\b|suikervrij|zonder suiker|sugar ?free|zuckerfrei|konjac|shirataki|alternatief voor/i;
const NOFOOD=/wasmiddel|wasverzachter|vaatwas|spoelmiddel|shampoo|douchegel|gel douche|tandpasta|deodorant|zeep|bodylotion|toiletpapier|keukenrol|lipstick|mascara|scheer|conditioner|parfum|luiers|soa.?test|hondenvoer|kattenvoer/i;
function klopt({name,kcal,protein,carbs,fat}){
 if([kcal,protein,carbs,fat].some(x=>!(x>=0))||protein+carbs+fat>105||kcal>905||NOFOOD.test(name))return false;
 const sum=4*protein+4*carbs+9*fat;
 if(sum>30&&kcal<.6*sum-15&&!SWEET.test(name))return false;
 if(fat>=4&&kcal<.7*sum)return false; // sweets without sugar get this low too, but have hardly any fat
 return kcal<=1.3*sum+80||(sum<60&&kcal<=300);
}
function load(text,names='',basis=''){
 const items=[],byCode=new Map(),byName=new Map();
 for(const line of String(names).split('\n')){const [code,name,brand]=line.split('\t');if(/^\d{14}$/.test(code)&&name)byName.set(code,[name,brand||'']);}
 for(const line of String(text).split('\n')){
  if(!line||line[0]==='#')continue;
  const [code,name,brand,size,unit,kcal,protein,carbs,fat,alt,scans]=line.split('\t');
  if(!/^\d{14}$/.test(code||'')||!name||![kcal,protein,carbs,fat].every(x=>x!==undefined&&Number.isFinite(+x)))continue; // a broken row is skipped
  if(!klopt({name,kcal:+kcal,protein:+protein,carbs:+carbs,fat:+fat}))continue;
  const it=Object.freeze({barcode:code,
   name:name.charAt(0).toUpperCase()+name.slice(1),brand:brand||'',size:size||'',unit:unit==='ml'?'ml':'g',kcal:+kcal,protein:+protein,carbs:+carbs,fat:+fat,source:'off'});
  items.push({it,n:norm(name),h:norm(name+' '+(brand||'')+' '+(alt||'')),pop:Math.floor(2*Math.log10(1+(+scans||0)))}); // pop: how often people scan it, in steps
  byCode.set(code,it);
 }
 for(const line of String(basis).split('\n')){
  if(!line||line[0]==='#')continue;
  const [,name,...v]=line.split('\t');if(!name||v.length!==4||!v.every(x=>x!==''&&Number.isFinite(+x)))continue;
  const it=Object.freeze({barcode:'',name,brand:'',size:'',unit:'g',kcal:+v[0],protein:+v[1],carbs:+v[2],fat:+v[3],source:'bls'}),n=norm(name);
  items.push({it,n,h:n,pop:99}); // the plain food before a brand that matches as well
 }
 function search(q){
  const words=norm(q).trim().split(' ').filter(Boolean);
  if(!words.length||words.join('').length<2)return [];
  const hits=[];
  for(const x of items){
   if(!words.every(w=>x.h.includes(' '+w)))continue;
   let s=0;for(const w of words){if(x.n.includes(' '+w+' '))s+=4;else if(x.n.includes(' '+w))s+=2;}
   if(x.n.startsWith(' '+words[0])||x.n.endsWith(' '+words[words.length-1]+' '))s+=1; // "Halfvolle melk" is as much milk as "Melk hazelnoot"
   hits.push([s,x.n.length,x.it,x.pop]);
  }
  hits.sort((a,b)=>b[0]-a[0]||b[3]-a[3]||a[1]-b[1]);
  return hits.slice(0,LIMIT).map(h=>h[2]);
 }
 function barcode(code){const c=String(code||'').replace(/\D/g,'');if(c.length<8||c.length>14)return null;const u=Scan.long(c);return byCode.get(c.padStart(14,'0'))||(u&&byCode.get(u.padStart(14,'0')))||null;}
 // A product without (good) values: only its name, so the member copies just the values.
 function known(code){const k=byName.get(String(code||'').replace(/\D/g,'').padStart(14,'0'));return k?{name:k[0],brand:k[1]}:null;}
 return Object.freeze({search,barcode,known,size:items.length});
}
let cache=null;
const shared=()=>cache||(cache=load(...['catalogus.tsv','catalogus_namen.tsv','basisproducten.tsv'].map(f=>fs.readFileSync(path.join(__dirname,f),'utf8'))));
module.exports=Object.freeze({load,shared,norm,klopt});
