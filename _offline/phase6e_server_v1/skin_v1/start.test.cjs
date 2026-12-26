'use strict';
// Startscherm (Youri 2026-12-26): bij het openen geen flits van het inlogscherm; eerst een rustig fjordscherm met logo,
// tot de app weet of iemand is ingelogd. Na 8 seconden verdwijnt het vanzelf, ook als een script niet laadt.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {html}=require('../durable_local_front.cjs');
const raw=fs.readFileSync(path.join(__dirname,'../ui.html'),'utf8');
for(const hosted of [true,false])test('de pagina opent met het startscherm vóór het inlogformulier (hosted='+hosted+')',()=>{
 const out=html(raw,{hosted});
 assert.match(out,/<html lang="nl"[^>]* data-fmz-start="1"/);
 const splash=out.indexOf('<div id="fmz-start"');assert.ok(splash>0&&splash<out.indexOf('<form id="login"'));
 const style=out.indexOf('<style id="fmz-start-style">');assert.ok(style>0&&style<out.indexOf('</head>'),'stijl in de kop, dus al voor het eerste beeld');
 assert.match(out,/html\[data-fmz-start\] #fmz-start\{[^}]*animation:[^}]*8s/,'verdwijnt vanzelf');
 assert.match(out,/#fmz-start\{display:none/,'zonder merk nooit zichtbaar');
});
function start(){
 const removed=[],events=[],nodes=new Map();
 const node=()=>({hidden:false,dataset:{},elements:[],children:[],setAttribute(){},append(){},remove(){},focus(){},addEventListener(){}});
 const get=s=>{if(!nodes.has(s))nodes.set(s,node());return nodes.get(s);};
 const c=vm.createContext({document:{readyState:'loading',querySelector:get,createElement:node,addEventListener:(n,fn,o)=>events.push({fn,capture:!!o?.capture}),documentElement:{removeAttribute:n=>removed.push(n)}}});
 vm.runInContext("var $=s=>document.querySelector(s),language=0,current=null,authInFlight=false,settle;function uiSessionEpoch(){return 0}function error(){}function message(){}function lockQueueSession(){}function api(){}function paintAuthFormPending(){}function refresh(){return new Promise((ok,no)=>{settle={ok,no}})}",c);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../startup_access.js'),'utf8'),c);
 const go=()=>{for(const e of events.filter(e=>e.capture))e.fn();return vm.runInContext('refresh()',c);};
 return {c,removed,go};
}
test('het startscherm blijft tot de sessie gelezen is en gaat dan weg: ingelogd',async()=>{
 const s=start(),p=s.go();assert.deepEqual(s.removed,[]);
 vm.runInContext('settle.ok(true)',s.c);await p;assert.ok(s.removed.includes('data-fmz-start'));
});
test('niet ingelogd of geen verbinding: startscherm weg, inlogscherm zichtbaar',async()=>{
 for(const code of ['login_required','network']){const s=start(),p=s.go();
  vm.runInContext(`settle.no(Error('${code}'))`,s.c);await assert.rejects(p);assert.ok(s.removed.includes('data-fmz-start'));}
});
