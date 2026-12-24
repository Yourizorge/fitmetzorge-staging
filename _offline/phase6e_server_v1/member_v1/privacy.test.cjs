'use strict';
// Mijn gegevens (R7 wissen, AVG): the member's download and delete screen. Display + controller only.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const P=require('./privacy.js'),K=require('./kit.js');
function h(tag,attrs,...kids){const a=typeof attrs==='string'?{class:attrs}:(attrs||{});return {tag,attrs:a,kids:kids.flat().filter(k=>k!==null&&k!==undefined&&k!==false)};}
const text=n=>typeof n==='string'?n:Array.isArray(n)?n.map(text).join(' '):n?.kids?n.kids.map(text).join(' '):'';
const find=(n,f,out=[])=>{if(n&&typeof n==='object'){if(Array.isArray(n)){n.forEach(x=>find(x,f,out));return out;}if(f(n))out.push(n);for(const k of n.kids||[])find(k,f,out);}return out;};
const button=(n,re)=>find(n,x=>x.tag==='button'&&re.test(text(x)))[0];
function ctx({lang=0,answers={}}={}){
 const calls=[],mems={},saved=[],moved=[];
 const win={Blob:function(parts,o){this.parts=parts;this.type=o.type;},URL:{createObjectURL:b=>{saved.push(b);return 'blob:x';},revokeObjectURL:()=>{}},
  setTimeout:(f)=>{f();},location:{replace:u=>moved.push(u),reload:()=>moved.push('reload')},
  document:{createElement:()=>({click(){},remove(){}}),body:{append(){}}}};
 const c={h,lang,K,win,icon:n=>({tag:'svg',attrs:{name:n},kids:[]}),mem:k=>mems[k]||(mems[k]={}),rerender:()=>{},
  req:async(op,input)=>{calls.push([op,input]);const a=answers[op];return typeof a==='function'?a(input):a??{ok:true};}};
 return {c,calls,saved,moved,mems};
}
const kop=(c,{title})=>h('header',null,h('h1',null,title));

test('the screen is a route, linked from Profiel, in three languages',()=>{
 assert.ok(K.SCREENS.includes('gegevens'));assert.equal(K.route('#lid/gegevens').screen,'gegevens');
 for(const l of [0,1,2]){const s=ctx({lang:l});const out=P.screen(s.c,{kop});
  assert.ok(button(out,/./),'buttons');assert.match(text(out),[/VERWIJDER/,/DELETE/,/LÖSCHEN/][l]);
  assert.match(text(out),[/7 jaar/,/7 years/,/7 Jahre/][l],'says what stays');}
 const row=P.row(ctx().c);assert.equal(row.attrs.href,K.href('gegevens'));assert.match(text(row),/Mijn gegevens/);
 const scr=fs.readFileSync(path.join(__dirname,'screens.js'),'utf8');assert.match(scr,/FMZMemberPrivacy\.row\(c\)/);
});
test('download: asks privacy_export and hands the JSON to the browser (no localStorage)',async()=>{
 const s=ctx({answers:{privacy_export:{ok:true,file:'fitmetzorge-gegevens-2026-12-23-00a1.json',data:{format:'fitmetzorge-gegevens-v1'}}}});
 await button(P.screen(s.c,{kop}),/Download mijn gegevens/).attrs.on.click();
 assert.deepEqual(s.calls,[['privacy_export',{}]]);assert.equal(s.saved.length,1);assert.equal(s.saved[0].type,'application/json');
 assert.match(s.saved[0].parts[0],/fitmetzorge-gegevens-v1/);assert.match(text(P.screen(s.c,{kop})),/downloads/);
 assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'privacy.js'),'utf8'),/localStorage\.|sessionStorage\./);
});
test('download refused by the rate limit shows a clear text',async()=>{
 const s=ctx({answers:{privacy_export:{ok:false,code:'rate_limited'}}});
 await button(P.screen(s.c,{kop}),/Download/).attrs.on.click();assert.match(text(P.screen(s.c,{kop})),/over een uur/);
});
test('delete: nothing is sent without the exact word; then privacy_delete, a goodbye and sign-out',async()=>{
 const s=ctx({answers:{privacy_delete:{ok:true,loggedOut:true}}});
 let out=P.screen(s.c,{kop});
 await button(out,/definitief verwijderen/).attrs.on.click();assert.equal(s.calls.length,0);
 assert.match(text(P.screen(s.c,{kop})),/precies zo over/);
 const field=find(P.screen(s.c,{kop}),x=>x.tag==='input')[0];field.attrs.on.input({target:{value:'verwijder'}});
 out=P.screen(s.c,{kop});await button(out,/definitief verwijderen/).attrs.on.click();
 assert.deepEqual(s.calls,[['privacy_delete',{confirm:'verwijder'}]]);
 assert.match(text(P.screen(s.c,{kop})),/Je account is verwijderd/);assert.deepEqual(s.moved,['/']);
});
test('delete: a Stripe failure says nothing was deleted',async()=>{
 const s=ctx({answers:{privacy_delete:{ok:false,code:'stripe_failed'}}});s.c.mem('gegevens').word='VERWIJDER';
 await button(P.screen(s.c,{kop}),/definitief/).attrs.on.click();
 assert.match(text(P.screen(s.c,{kop})),/niets verwijderd/);assert.deepEqual(s.moved,[]);
 assert.equal(P.okWord(' Löschen '),true);assert.equal(P.okWord('ja'),false);
});
test('delete: an open payment says nothing was deleted, in three languages',async()=>{
 for(const [l,re] of [[0,/betaling open.*niets verwijderd/],[1,/payment is still open.*nothing was deleted/],[2,/Zahlung ist noch offen.*nichts gelöscht/]]){
  const s=ctx({lang:l,answers:{privacy_delete:{ok:false,code:'payment_open'}}});s.c.mem('gegevens').word='DELETE';
  await find(P.screen(s.c,{kop}),x=>x.tag==='button'&&/gg-weg/.test(x.attrs.class))[0].attrs.on.click();
  assert.match(text(P.screen(s.c,{kop})),re);assert.deepEqual(s.moved,[]);
 }
});
test('delete not fully finished: honest text (Youri finishes it within a month), never "deleted"',async()=>{
 const res=[[0,/nog niet helemaal klaar.*binnen een maand/,/Je account is verwijderd/],[1,/not fully finished.*within a month/,/Your account has been deleted/],[2,/noch nicht ganz abgeschlossen.*innerhalb eines Monats/,/Dein Konto wurde gelöscht/]];
 for(const [l,yes,no] of res){
  const s=ctx({lang:l,answers:{privacy_delete:{ok:true,paid:'none',complete:false,missing:['database','login'],loggedOut:false}}});s.c.mem('gegevens').word='VERWIJDER';
  await find(P.screen(s.c,{kop}),x=>x.tag==='button'&&/gg-weg/.test(x.attrs.class))[0].attrs.on.click();
  const t=text(P.screen(s.c,{kop}));assert.match(t,yes);assert.doesNotMatch(t,no);
  assert.deepEqual(s.moved,[],'login still there: no sign-out jump');
 }
 // Login removed but e.g. the photos step still open: honest text, then signed out.
 const s=ctx({answers:{privacy_delete:{ok:true,complete:false,missing:['fotos'],loggedOut:true}}});s.c.mem('gegevens').word='VERWIJDER';
 await find(P.screen(s.c,{kop}),x=>x.tag==='button'&&/gg-weg/.test(x.attrs.class))[0].attrs.on.click();
 assert.match(text(P.screen(s.c,{kop})),/nog niet helemaal klaar/);assert.deepEqual(s.moved,['/']);
});

test('account verwijderen zegt dat een abonnement via Apple of Google zelf opgezegd moet worden (App Review 5.1.1(v))',()=>{
 const P=require('./privacy.js');
 for(const l of [0,1,2])assert.ok(P.T.delList[l].some(x=>/App Store/.test(x)&&/Google Play/.test(x)),'taal '+l);
 assert.match(P.T.paidStore[0],/zelf op/);
});
