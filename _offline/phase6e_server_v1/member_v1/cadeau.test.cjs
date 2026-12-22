'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
// Fake DOM helper: h(tag, attrs|class, ...children) -> plain object.
const h=(tag,a,...kids)=>({tag,attrs:typeof a==='string'?{class:a}:(a||{}),kids:kids.flat().filter(x=>x!==null&&x!==undefined)});
const text=n=>typeof n==='string'?n:(n.kids||[]).map(text).join(' ');
const find=(n,pred)=>{if(typeof n!=='object')return null;if(pred(n))return n;for(const k of n.kids||[]){const f=find(k,pred);if(f)return f;}return null;};
function fresh(){
 const mem=new Map();globalThis.localStorage={getItem:k=>mem.has(k)?mem.get(k):null,setItem:(k,v)=>mem.set(k,String(v))};
 delete require.cache[require.resolve('./cadeau.js')];return require('./cadeau.js');
}
const MON=(d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'))(new Date());
const ctx=(credit,lang=0)=>{let n=0;return {h,lang,d:{billing:credit===undefined?null:{aiCredit:credit}},rerender:()=>{n++;},renders:()=>n};};
test('no pop-up while the 300 are not used up: the gift stays a surprise',()=>{
 const G=fresh();
 assert.equal(G.layer(ctx({access:true,month:MON,leftMonth:20,total:20})),null);
 assert.equal(G.layer(ctx(undefined)),null);
});
test('pop-up once when the gift starts (from the coach answer or from billing), then never again this month',()=>{
 const G=fresh();
 G.trigger();
 const c=ctx(undefined),n=G.layer(c);
 assert.ok(n);assert.match(text(n),/cadeau/i);assert.equal(find(n,x=>x.attrs.role==='dialog')?.attrs['aria-modal'],'true');
 find(n,x=>x.tag==='button').attrs.on.click();
 assert.equal(c.renders(),1);
 assert.equal(G.layer(ctx({access:true,month:MON,giftActive:true,giftLeft:99})),null,'seen this month');
 const G2=fresh();
 assert.ok(G2.layer(ctx({access:true,month:MON,giftActive:true,giftLeft:99})),'billing alone also opens it');
});
test('credit fully used (300 + gift, or the 4 euro stop): pop-up "op" with a buy button, once a month',()=>{
 const G=fresh();localStorage.setItem('fmz.cadeau.'+MON,'gezien');
 assert.equal(G.layer(ctx({access:true,month:MON,total:5,giftActive:true,giftLeft:5})),null,'still credit: nothing');
 const c=ctx({access:true,month:MON,total:0,giftActive:true,giftLeft:0,pack:{actions:200,amount:499}});
 let opened=null;c.classic=x=>{opened='classic:'+x;};c.go=x=>{opened=x;};
 localStorage.setItem('fmz.cadeau.'+MON,'gezien');
 const n=G.layer(c);assert.ok(n);assert.match(text(n),/op/);assert.match(text(n),/200 AI-acties/);
 const buy=find(n,x=>x.tag==='button'&&/bijkopen/i.test(text(x)));assert.ok(buy);buy.attrs.on.click();assert.equal(opened,'abonnement'); // testronde 3: never the old settings
 assert.equal(G.layer(ctx({access:true,month:MON,total:0})),null,'once a month');
 const G2=fresh();G2.empty();assert.ok(G2.layer(ctx(undefined)),'coach answer "empty" opens it too');
});
// Youri 2026-12-22: 30 AI actions for the whole trial, so no "new credit on the 1st of the month" for a trial member.
test('proef op: eerlijke tekst (geen nieuw tegoed op de 1e), en één keer per proef',()=>{
 const G=fresh(),END=Date.UTC(2027,0,20,12);
 const n=G.layer(ctx({access:true,period:'trial',month:'2026-12',total:0,renewsAt:END}));
 assert.ok(n);const s=text(n);
 assert.match(s,/hele proef/);assert.match(s,/20 januari/);assert.doesNotMatch(s,/1e van de maand|deze maand/);
 find(n,x=>x.tag==='button'&&/Later/.test(text(x))).attrs.on.click();
 assert.equal(G.layer(ctx({access:true,period:'trial',month:'2027-01',total:0,renewsAt:END})),null,'niet opnieuw in januari');
});
