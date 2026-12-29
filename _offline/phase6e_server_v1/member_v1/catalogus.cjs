'use strict';
// Product catalog for Voeding (Youri 2026-12-22): 24,458 Dutch products from Open Food Facts
// (ODbL-1.0, "Open Food Facts contributors"), built by catalogus_maken.py into catalogus.tsv.
// Search runs on the server in memory: the 2 MB file is read once, on the first question.
const fs=require('node:fs'),path=require('node:path');
const norm=s=>' '+String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' ';
const LIMIT=30;
const Scan=require('./scan.js');
// Values that cannot be right (Youri 2026-12-29): members typed these in at Open Food Facts, sometimes kJ as kcal, 0 kcal with
// fat in it, or more than 100 g per 100 g. Such a product is left out; the member then copies the package. Wide limits on
// purpose: alcohol, fibre and sweeteners make kcal differ from 4/4/9 (kcal from protein, carbs and fat).
const SWEET=/eryth|xylit|stevia|zoetst|sweeten|kauwgom|\bgum\b|suikervrij|zonder suiker|sugar ?free|zuckerfrei|konjac|shirataki|alternatief voor/i;
const NOFOOD=/wasmiddel|wasverzachter|vaatwas|afwasmiddel|shampoo|douchegel|tandpasta|deodorant|handzeep|bodylotion/i;
function klopt({name,kcal,protein,carbs,fat}){
 if([kcal,protein,carbs,fat].some(x=>!(x>=0))||protein+carbs+fat>105||kcal>905||NOFOOD.test(name))return false;
 const sum=4*protein+4*carbs+9*fat;
 if(sum>30&&kcal<.6*sum-15&&!SWEET.test(name))return false;
 if(fat>=4&&kcal<.7*sum)return false; // sweets without sugar get this low too, but have hardly any fat
 return kcal<=1.3*sum+80||(sum<60&&kcal<=300);
}
function load(text){
 const items=[],byCode=new Map();
 for(const line of String(text).split('\n')){
  if(!line||line[0]==='#')continue;
  const [code,name,brand,size,unit,kcal,protein,carbs,fat,alt]=line.split('\t');
  if(!/^\d{14}$/.test(code||'')||!name||![kcal,protein,carbs,fat].every(x=>x!==undefined&&Number.isFinite(+x)))continue; // a broken row is skipped
  if(!klopt({name,kcal:+kcal,protein:+protein,carbs:+carbs,fat:+fat}))continue;
  const it=Object.freeze({barcode:code,
   name:name.charAt(0).toUpperCase()+name.slice(1),brand:brand||'',size:size||'',unit:unit==='ml'?'ml':'g',kcal:+kcal,protein:+protein,carbs:+carbs,fat:+fat,source:'off'});
  items.push({it,n:norm(name),h:norm(name+' '+(brand||'')+' '+(alt||''))});byCode.set(code,it);
 }
 function search(q){
  const words=norm(q).trim().split(' ').filter(Boolean);
  if(!words.length||words.join('').length<2)return [];
  const hits=[];
  for(const x of items){
   if(!words.every(w=>x.h.includes(' '+w)))continue;
   let s=0;for(const w of words){if(x.n.includes(' '+w+' '))s+=4;else if(x.n.includes(' '+w))s+=2;}
   if(x.n.startsWith(' '+words[0]))s+=1;
   hits.push([s,x.n.length,x.it]);
  }
  hits.sort((a,b)=>b[0]-a[0]||a[1]-b[1]);
  return hits.slice(0,LIMIT).map(h=>h[2]);
 }
 function barcode(code){const c=String(code||'').replace(/\D/g,'');if(c.length<8||c.length>14)return null;const u=Scan.long(c);return byCode.get(c.padStart(14,'0'))||(u&&byCode.get(u.padStart(14,'0')))||null;}
 return Object.freeze({search,barcode,size:items.length});
}
let cache=null;
const shared=()=>cache||(cache=load(fs.readFileSync(path.join(__dirname,'catalogus.tsv'),'utf8')));
module.exports=Object.freeze({load,shared,norm,klopt});
