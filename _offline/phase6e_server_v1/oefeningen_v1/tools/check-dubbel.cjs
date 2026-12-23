'use strict';
// Finds exercises whose display names are equal or nearly equal in Dutch, English or German (testronde 5:
// "Opdrukken" and "Opdrukken (push-ups)"). Nearly equal: the same after lower case, no accents, no spaces/hyphens and
// no plural ending ("Pull Up" = "Pullups"), the same words in another order ("Decline Smith Press" = "Smith Machine
// Decline Press" minus filler words), or a part in brackets that only repeats the name in another language
// ("Optrekken (pull-ups)"). Variants with a real difference in brackets ("Hammer curl (afwisselend)") are fine.
// Usage: node oefeningen_v1/tools/check-dubbel.cjs [--all]   (--all also lists the hidden doubles of dubbel.js)
const N=require('../names.js'),V=require('../namen_nl_de.js'),D=require('../dubbel.js');
const TAAL=['nl','en','de'];
const plain=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ß/g,'ss');
const FILL=new Set(['with','the','a','an','and','on','of','to','in','machine','version','style','met','de','het','en','op','aan','in','mit','der','die','das','und','am','an','auf']);
const stem=w=>w.replace(/(es|s|e)$/,'');
const words=s=>plain(s).split(/[^a-z0-9]+/).filter(Boolean).map(stem);
const naam=(slug,t)=>t==='en'?N[slug][0]:(V[slug]&&V[slug][t==='nl'?0:1])||N[slug][0];
const zonder=s=>String(s).replace(/\([^)]*\)/g,' ');
// The name without brackets that only repeat the exercise's name in another language.
function kaal(slug,t){
 const s=naam(slug,t),anders=new Set(TAAL.filter(x=>x!==t).map(x=>words(zonder(naam(slug,x))).join('')));
 return s.replace(/\(([^)]*)\)/g,(m,inner)=>anders.has(words(inner).join(''))?' ':m);
}
const sleutels=(slug,t)=>{const w=words(kaal(slug,t));return ['vast:'+w.join(''),'woorden:'+w.filter(x=>!FILL.has(x)).sort().join(' ')];};
// [{taal, namen:[[slug,naam],...]}] for every group of two or more visible exercises with (nearly) the same name.
function groepen({alles=false}={}){
 const out=[];
 for(const t of TAAL){
  const m=new Map();
  for(const slug of Object.keys(N)){if(!alles&&D.verborgen(slug))continue;
   for(const k of sleutels(slug,t)){if(!m.has(k))m.set(k,new Set());m.get(k).add(slug);}}
  const seen=new Set();
  for(const set of m.values()){if(set.size<2)continue;const ids=[...set].sort(),key=t+'|'+ids.join(',');if(seen.has(key))continue;seen.add(key);
   out.push({taal:t,namen:ids.map(s=>[s,naam(s,t)])});}
 }
 return out;
}
module.exports={groepen,naam,kaal};
if(require.main===module){
 const g=groepen({alles:process.argv.includes('--all')});
 for(const x of g)console.log(x.taal.toUpperCase()+': '+x.namen.map(([s,n])=>n+' ['+s+']'+(D.verborgen(s)?' (verborgen -> '+D.canon(s)+')':'')).join('  =  '));
 console.log(g.length?g.length+' groep(en) met (bijna) gelijke namen.':'Geen (bijna) gelijke namen.');
}
