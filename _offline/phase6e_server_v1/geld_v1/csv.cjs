'use strict';
// CSV for Dutch Excel: UTF-8 BOM, ';' separator, decimal comma.
const T=require('./tax.cjs');
const MODE_LABEL={nl21:'21%',nl9:'9%',none:'geen btw',eu_reverse:'btw verlegd (EU)',noneu_reverse:'btw verlegd (buiten EU)'};
const PART_LABEL={app:'App',pt:'PT',shared:'Gedeeld'};
const money=c=>(c<0?'-':'')+Math.floor(Math.abs(c)/100)+','+String(Math.abs(c)%100).padStart(2,'0');
const cell=v=>{const s=String(v);return /[;"\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
// rows: [{date,category,text,part,gross,vat,mode,file}] with signed side amounts.
function toCsv(rows){
 const head=['Datum','Soort','Omschrijving','Deel','Bedrag incl. btw','Btw','Bedrag excl. btw','Btw-soort','Bon'];
 const lines=[head.join(';')];let g=0,v=0;
 for(const r of rows){g+=r.gross;v+=r.vat;
  lines.push([r.date,T.CATEGORIES[r.category]?.label||r.category,r.text,PART_LABEL[r.part]||r.part,money(r.gross),money(r.vat),money(r.gross-r.vat),MODE_LABEL[r.mode]||r.mode,r.file?'ja':'nee'].map(cell).join(';'));}
 lines.push(['Totaal','','','',money(g),money(v),money(g-v),'',''].join(';'));
 return '﻿'+lines.join('\r\n')+'\r\n';
}
module.exports=Object.freeze({toCsv,money,MODE_LABEL,PART_LABEL});
