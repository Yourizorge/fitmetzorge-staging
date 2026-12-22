'use strict';
// Herstel van verminkte tekst (testronde 3): "Sanne Ã¢â‚¬â€œ PT online proef" is "Sanne – PT online proef" whose UTF-8
// bytes were read as Windows-1252 once or more (the Python store pipe used cp1252 before 2026-12-22, commit 211f192).
// Like ftfy, but only for recognisable mojibake: a string is changed only when its characters map back to bytes that are
// valid UTF-8 and give a shorter, plausible text (round trip exact, no new characters outside Latin-1/Latin Extended-A,
// Windows-1252 punctuation and general punctuation/currency); otherwise it stays exactly as it is ("Café", "Ñandú",
// "€ 19,99", "Spaß…", "Maß–Band", "Ç’est" never change).
const CP1252={0x20ac:0x80,0x201a:0x82,0x0192:0x83,0x201e:0x84,0x2026:0x85,0x2020:0x86,0x2021:0x87,0x02c6:0x88,0x2030:0x89,0x0160:0x8a,0x2039:0x8b,
 0x0152:0x8c,0x017d:0x8e,0x2018:0x91,0x2019:0x92,0x201c:0x93,0x201d:0x94,0x2022:0x95,0x2013:0x96,0x2014:0x97,0x02dc:0x98,0x2122:0x99,0x0161:0x9a,
 0x203a:0x9b,0x0153:0x9c,0x017e:0x9e,0x0178:0x9f};
// A lead byte of a 2-4 byte UTF-8 sequence shown as Windows-1252 (Â-ô), followed by a continuation byte shown the same way.
const SIGN=/[Â-ô][\u0080-¿ŒœŠšŸŽžƒˆ˜–—‘-„†-•…‰‹›€™]/;
const utf8=new TextDecoder('utf-8',{fatal:true});
function once(s){
 const bytes=[];
 for(const ch of s){const c=ch.codePointAt(0);if(c<0x100)bytes.push(c);else if(CP1252[c]!==undefined)bytes.push(CP1252[c]);else return null;}
 let out;try{out=utf8.decode(Uint8Array.from(bytes));}catch{return null;}
 if(out.length>=s.length)return null;
 // Round trip: the repaired text must turn back into exactly the same mojibake.
 let back='';for(const b of Buffer.from(out,'utf8'))back+=CP1252_BACK[b]||String.fromCharCode(b);
 if(back!==s)return null;
 // Plausible text only: every character the repair introduces must be one that real (Western) text or a further mojibake
 // layer uses. "Spaß…" would become "Spa߅" (NKo), "Ç’est" "ǒest" (Latin Extended-B): those are real text, left alone.
 const had=new Set(s);
 for(const ch of out)if(!had.has(ch)&&!plausible(ch.codePointAt(0)))return null;
 return out;
}
const CP1252_BACK={};for(const [u,b] of Object.entries(CP1252))CP1252_BACK[b]=String.fromCodePoint(Number(u));
const CP1252_CHARS=new Set(Object.keys(CP1252).map(Number));
function plausible(c){
 return c<0x80||(c>=0xa0&&c<=0x17f)||CP1252_CHARS.has(c)||(c>=0x2000&&c<=0x206f)||(c>=0x20a0&&c<=0x20cf)||(c>=0x2100&&c<=0x214f);
}
function herstel(s){
 if(typeof s!=='string'||!SIGN.test(s))return s;
 let cur=s;for(let i=0;i<4&&SIGN.test(cur);i++){const next=once(cur);if(next===null)break;cur=next;}
 return cur;
}
// Every string in a stored document (objects and arrays, nested); other values stay as they are.
function herstelDoc(x){
 if(typeof x==='string')return herstel(x);
 if(Array.isArray(x))return x.map(herstelDoc);
 if(x&&typeof x==='object'){const o={};for(const [k,v] of Object.entries(x))o[k]=herstelDoc(v);return o;}
 return x;
}
module.exports=Object.freeze({herstel,herstelDoc});
