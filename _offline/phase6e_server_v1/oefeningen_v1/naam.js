// The exercise name a member or the owner sees, in their language: Dutch and German from namen_nl_de.js,
// English stays the library name (names.js). Only for showing: slugs, storage and the AI exchange stay English.
// naam(slug, lang[, fallback]): lang 0/1/2 (member screens) or 'nl'/'en'/'de' (server); default Dutch.
// A slug without a translation shows English; an unknown slug gives the fallback (the trainer's own text) or null.
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./names.js'),require('./namen_nl_de.js'),root);
 else root.FMZOefNaam=factory(null,null,root);
})(typeof globalThis!=='undefined'?globalThis:this,function(N0,V0,root){
 'use strict';
 const has=(o,k)=>!!o&&typeof k==='string'&&Object.prototype.hasOwnProperty.call(o,k);
 const taal=l=>l===1||l==='en'?'en':l===2||l==='de'?'de':'nl';
 const plain=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,' ').trim();
 function make(N,V){
  const n=()=>N||root.FMZOefNames||{},v=()=>V||root.FMZOefNamenNlDe||{};
  function naam(slug,lang,fallback=null){
   const l=taal(lang),t=has(v(),slug)?v()[slug]:null;
   if(t&&l!=='en'&&t[l==='nl'?0:1])return t[l==='nl'?0:1];
   if(has(n(),slug))return n()[slug][0];
   return fallback==null?null:String(fallback);
  }
  // Every name of one exercise (en, nl, de, slug), lower case without accents: for the search fields.
  const zoekTekst=slug=>plain([slug,has(n(),slug)?n()[slug][0]:'',...(has(v(),slug)?v()[slug]:[])].join(' '));
  return Object.freeze({naam,zoekTekst,taal,plain,make});
 }
 return make(N0,V0);
});
