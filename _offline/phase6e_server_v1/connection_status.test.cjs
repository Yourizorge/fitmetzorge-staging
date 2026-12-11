'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),{create,mount}=require('./connection_status.js');
test('network hint is not server proof; reconnect never sends anything',()=>{
 const c=create();assert.equal(c.state(),'unchecked');const t=c.begin();assert.equal(c.state(),'checking');c.finish(t,true);assert.equal(c.state(),'responded');c.network(false);assert.equal(c.state(),'offline');c.network(true);assert.equal(c.state(),'unchecked');
});
test('stale completions cannot override newer request or offline/reconnect',()=>{
 const c=create(),old=c.begin(),next=c.begin();c.finish(next,true);c.finish(old,false);assert.equal(c.state(),'responded');c.network(false);c.finish(next,true);assert.equal(c.state(),'offline');c.network(true);c.finish(next,true);assert.equal(c.state(),'unchecked');
});
test('failed or unusable response is never saved/online evidence',()=>{
 const c=create();c.finish(c.begin(),false);assert.equal(c.state(),'unavailable');assert.equal(JSON.stringify(c),'{}');
});
test('throwing display observer cannot block other listeners or request completion',()=>{
 const c=create(),seen=[];assert.doesNotThrow(()=>c.subscribe(()=>{throw Error('display');}));c.subscribe(s=>seen.push(s));const ticket=c.begin();assert.doesNotThrow(()=>c.finish(ticket,true));assert.equal(c.state(),'responded');assert.deepEqual(seen,['unchecked','checking','responded']);
});
for(const phase of ['begin','finish'])test(`broken monitor ${phase} preserves success and original network rejection`,async()=>{
 const raw=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8'),code=raw.slice(raw.indexOf('async function api('),raw.indexOf('\nfunction error('));
 const original=Error('original_network_failure');let fail=false;
 const ctx=vm.createContext({FMZConnection:{begin(){if(phase==='begin')throw Error('observer');return {};},finish(){throw Error('observer');}},fetch:async()=>{if(fail)throw original;return {status:200,ok:true,json:async()=>({saved:true})};},csrf:'csrf',location:{origin:'http://127.0.0.1'}});
 vm.runInContext(code,ctx);assert.equal((await vm.runInContext("api('action',{})",ctx)).saved,true);fail=true;await assert.rejects(vm.runInContext("api('action',{})",ctx),e=>e===original);
});
function shell(cold=false){
 const events={},nodes=new Map();const get=id=>{if(!nodes.has(id))nodes.set(id,{value:id==='#lang'?'0':'light',options:[{},{}],hidden:true,setAttribute(){},addEventListener(n,fn){this[n]=fn;}});return nodes.get(id);};
 let reads=0,resolve,checkingResult=true;const c=create(),ctx=vm.createContext({console,globalThis:null,navigator:{onLine:true},location:{hostname:'not-local',replace(){throw Error('navigation');}},localStorage:{getItem(){return null;},setItem(){}},
  document:{querySelector:get,documentElement:{},body:{hasAttribute:()=>cold,dataset:{}}},window:{addEventListener(n,fn){events[n]=fn;}},FMZConnection:c,
  FMZCheckConnection:()=>{reads++;return new Promise(done=>{resolve=()=>done(checkingResult);});}
 });ctx.globalThis=ctx;
 if(!cold)mount(c,{document:ctx.document,window:ctx.window,checkConnection:ctx.FMZCheckConnection});
 else vm.runInContext(fs.readFileSync(path.join(__dirname,'offline_shell.js'),'utf8'),ctx);
 return {c,get,events,reads:()=>reads,finish:()=>resolve(),result:v=>checkingResult=v};
}
for(const language of ['0','1','2'])test(`shell language ${language}: explicit single-flight check and offline disable`,async()=>{
 const h=shell(),button=h.get('#connection-check');h.get('#lang').value=language;h.get('#lang').change();assert.equal(button.hidden,false);assert.ok(button.textContent.length>5);
 const pending=button.onclick();await button.onclick();assert.equal(h.reads(),1);assert.equal(button.disabled,true);h.finish();await pending;assert.equal(button.disabled,false);
 h.events.offline();assert.equal(button.disabled,true);h.events.online();assert.equal(h.reads(),1);assert.equal(h.c.state(),'unchecked');
});
test('busy action defers manual check with explicit feedback; no mutation authority',async()=>{
 const h=shell();h.result(false);const pending=h.get('#connection-check').onclick();h.finish();await pending;assert.match(h.get('#connection-status').textContent,/geen extra aanvraag/);
});
for(const language of ['0','1','2'])test('new input feedback is localized, read-only and clears on a later request '+language,async()=>{
 const h=shell(),button=h.get('#connection-check');h.get('#lang').value=language;h.result('input_retained');
 const work=button.onclick();h.finish();await work;
 assert.match(h.get('#connection-status').textContent,[/Nieuwe invoer.*niet vernieuwd/,/New input.*not refreshed/,/Neue Eingaben.*nicht aktualisiert/][Number(language)]);
 assert.equal(h.reads(),1);assert.equal(button.disabled,false);
 h.c.begin();assert.doesNotMatch(h.get('#connection-status').textContent,/Nieuwe invoer|New input|Neue Eingaben/);assert.equal(h.reads(),1);
});
test('cold shell never exposes authenticated recheck or initializes network monitor',()=>{
 const h=shell(true);assert.equal(h.get('#connection-check').onclick,undefined);h.events.online();assert.equal(h.reads(),0);assert.equal(h.c.state(),'unchecked');
});
test('cached generic shell cannot overwrite live app connection status',()=>{
 const h=shell(),before=h.get('#connection-status').textContent;h.get('#offline-status').textContent='Generic cache ready';assert.equal(h.get('#connection-status').textContent,before);
 const html=fs.readFileSync(path.join(__dirname,'offline_shell.html'),'utf8');assert.ok(!html.includes('connection_status.js'));
 const sw=fs.readFileSync(path.join(__dirname,'offline_sw.js'),'utf8');assert.ok(!sw.includes('connection_status.js'));
});
test('app API hook preserves original errors; read-only recheck honors busy/Auth and epoch',async()=>{
 const raw=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8');const start=raw.indexOf('async function api('),end=raw.indexOf('\nfunction error(',start);assert.ok(start>0&&end>start);
 let responses=[],reads=0,epoch=1;const ctx=vm.createContext({FMZConnection:create(),fetch:async()=>responses.shift(),csrf:'csrf',location:{origin:'http://127.0.0.1'},busy:false,authInFlight:false,uiSessionEpoch:()=>epoch,refresh:async()=>{reads++;}});
 vm.runInContext(raw.slice(start,end),ctx);responses.push({status:403,ok:false,json:async()=>({code:'version_conflict'})});await assert.rejects(vm.runInContext("api('action',{})",ctx),e=>e.message==='version_conflict'&&e.confirmed===true);assert.equal(ctx.FMZConnection.state(),'responded');
 responses.push({status:200,ok:true,json:async()=>{throw Error('unreadable');}});await assert.rejects(vm.runInContext("api('today')",ctx),/unreadable/);assert.equal(ctx.FMZConnection.state(),'unavailable');
 ctx.busy=true;assert.equal(await ctx.FMZCheckConnection(),false);ctx.busy=false;ctx.authInFlight=true;assert.equal(await ctx.FMZCheckConnection(),false);assert.equal(reads,0);
 ctx.authInFlight=false;assert.equal(await ctx.FMZCheckConnection(),true);assert.equal(reads,1);assert.equal(ctx.busy,false);
 ctx.refresh=async()=>{epoch++;ctx.busy=true;};await ctx.FMZCheckConnection();assert.equal(ctx.busy,true);
});
