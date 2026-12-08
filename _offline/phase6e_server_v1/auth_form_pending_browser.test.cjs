'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'auth_form_pending_browser.cjs'),'utf8');
const never=()=>new Promise(()=>{});

// Run the actual harness with in-memory Playwright/fs and short deadline clocks.
// This validates harness failure behavior, not browser rendering or server Auth.
function setup(options={}){
 const stats={contexts:0,contextCloses:0,browserCloses:0,aborts:[],continues:[],screenshots:[],writes:0,sets:[]};
 const fault=key=>{if(typeof options[key]==='function')return options[key]();if(options[key]==='hang')return never();if(options[key])throw options[key];};
 let sandbox;
 const browser={
  async newContext({viewport}){
   await fault('contextCreate');stats.contexts++;
   const state={language:'0',lang:'nl',theme:'light',langControl:'0',themeControl:'light',pending:false,app:false,email:'',password:'',tasks:[],handlers:new Map()};
   const document={documentElement:{get lang(){return state.lang;},scrollWidth:viewport.width},body:{dataset:{get theme(){return state.theme;}}},activeElement:{},querySelector(s){return s==='#lang'?{value:state.langControl}:s==='#theme'?{value:state.themeControl}:{contains:()=>false};}};
   const evaluate=(fn,arg)=>{sandbox.document=document;sandbox.innerWidth=viewport.width;sandbox.language=Number(state.language);sandbox.busy=state.pending;sandbox.authInFlight=state.pending;return vm.runInContext('('+fn.toString()+')',sandbox)(arg);};
   function dispatch(endpoint){
    if(state.pending)return;
    state.pending=true;if(endpoint==='logout')state.app=false;
    if(options.missing===endpoint)return;
    const route={
     async continue(){stats.continues.push(endpoint);await fault('routeContinue');state.pending=false;
      if(endpoint==='login'){state.app=true;state.language=state.langControl='0';state.lang='nl';state.theme=state.themeControl='light';}
      else{state.email=state.password='';}
     },
     async abort(){stats.aborts.push(endpoint);state.pending=false;await fault('routeAbort');},
     async fulfill(){state.pending=false;state.app=false;}
    };
    state.tasks.push(Promise.resolve().then(()=>state.handlers.get('**/api/'+endpoint)(route)));
   }
   const locator=selector=>({
    async selectOption(value){stats.sets.push({selector,value,app:state.app});if(options.ignoreAppearance&&state.app)return;
     if(selector==='#lang'){state.language=state.langControl=value;state.lang=['nl','en','de'][Number(value)];}else state.theme=state.themeControl=value;
    },
    async fill(value){state[selector.includes('email')?'email':'password']=value;},
    async click(){dispatch(selector==='#logout'?'logout':'login');},
    async waitFor(){if(selector==='#app')await Promise.all(state.tasks);},
    async evaluateAll(fn){await fault('fields');return fn(Array.from({length:3},()=>({disabled:state.pending})));},
    async evaluate(fn){return evaluate(fn,{dispatchEvent(){dispatch('login');}});},
    async getAttribute(){return String(state.pending);},
    async isHidden(){return !state.app;},async focus(){},
    async inputValue(){return state[selector.includes('email')?'email':'password'];}
   });
   const page={setDefaultTimeout(){},setDefaultNavigationTimeout(){},on(){},locator,
    async goto(){await fault('goto');},
    async route(pattern,handler){state.handlers.set(pattern,handler);},
    async unroute(pattern){state.handlers.delete(pattern);},
    async waitForFunction(fn){await Promise.all(state.tasks);assert.equal(evaluate(fn),true);},
    async evaluate(fn){return evaluate(fn);},keyboard:{async press(){}},
    async screenshot({path:file}){stats.screenshots.push({file,lang:state.lang,theme:state.theme});await fault('screenshot');}
   };
   return {async newPage(){await fault('newPage');return page;},async route(){},async close(){stats.contextCloses++;await fault('contextClose');}};
  },
  async close(){stats.browserCloses++;await fault('browserClose');}
 };
 sandbox=vm.createContext({module:{exports:{}},URL,Event:class{},setTimeout:(fn)=>setTimeout(fn,25),clearTimeout,
  require(name){if(name==='mock-playwright')return {chromium:{async launch(){return browser;}}};
   if(name==='node:fs')return {mkdirSync(){fault('mkdir');},writeFileSync(){stats.writes++;fault('write');}};
   return require(name);
  }
 });
 vm.runInContext(source,sandbox,{filename:'auth_form_pending_browser.cjs'});
 return {stats,run:()=>sandbox.module.exports.run('http://127.0.0.1:12345','mock-playwright','mock-output')};
}

for(const endpoint of ['login','logout'])test(`missing ${endpoint} request times out and closes resources`,{timeout:2000},async()=>{
 const h=setup({missing:endpoint});await assert.rejects(h.run(),new RegExp(endpoint+'_request_timeout'));
 assert.equal(h.stats.contextCloses,1);assert.equal(h.stats.browserCloses,1);
});

test('all twelve combinations reapply stored-preference reset and record effective values',async()=>{
 const h=setup(),result=await h.run();assert.equal(result.status,'PASS');assert.equal(result.results.length,12);
 assert.equal(result.checks,192);assert.equal(result.server_auth_proof,false);assert.equal(result.pending_evidence,'client_route_interception');
 for(const row of result.results){assert.equal(row.effective.lang,['nl','en','de'][Number(row.lang)]);assert.equal(row.effective.theme,row.theme);}
 for(const shot of h.stats.screenshots)assert.ok(shot.file.endsWith(`auth-pending-${['nl','en','de'].indexOf(shot.lang)}-${shot.theme}-${shot.file.includes('1440')?'1440':'390'}.png`));
 assert.equal(h.stats.sets.filter(s=>s.app).length,24);assert.equal(h.stats.contextCloses,12);assert.equal(h.stats.browserCloses,1);
});

test('ineffective post-login language/theme selection fails instead of falsely labeling a matrix case',async()=>{
 const h=setup({ignoreAppearance:true});await assert.rejects(h.run(),/effective_appearance_after_login/);
 assert.equal(h.stats.contexts,3);assert.equal(h.stats.contextCloses,3);assert.equal(h.stats.browserCloses,1);
});

for(const diagnostic of ['screenshot','mkdir','write'])test(`${diagnostic} failure cannot replace primary error`,async()=>{
 const primary=Error('PRIMARY_UI_ASSERTION'),h=setup({goto:primary,[diagnostic]:Error('SECONDARY_DIAGNOSTIC')});
 await assert.rejects(h.run(),e=>e===primary);assert.equal(h.stats.writes,1);assert.equal(h.stats.contextCloses,1);assert.equal(h.stats.browserCloses,1);
});

test('stalled diagnostic and failing cleanup preserve original error and still close browser',{timeout:2000},async()=>{
 const primary=Error('PRIMARY_UI_ASSERTION'),h=setup({goto:primary,screenshot:'hang',contextClose:Error('CONTEXT'),browserClose:Error('BROWSER')});
 await assert.rejects(h.run(),e=>e===primary);assert.equal(h.stats.writes,1);assert.equal(h.stats.contextCloses,1);assert.equal(h.stats.browserCloses,1);
});

test('failed held assertion aborts request; abort failure is consumed without replacing assertion',async()=>{
 const primary=Error('PRIMARY_FIELDS'),h=setup({fields:primary,routeAbort:Error('ABORT')});
 await assert.rejects(h.run(),e=>e===primary);assert.deepEqual(h.stats.aborts,['login']);assert.deepEqual(h.stats.continues,[]);
 assert.equal(h.stats.contextCloses,1);assert.equal(h.stats.browserCloses,1);
});

for(const resource of ['contextClose','browserClose'])test(`${resource} timeout fails an otherwise successful run`,{timeout:2000},async()=>{
 const h=setup({[resource]:'hang'});await assert.rejects(h.run(),new RegExp(resource==='contextClose'?'context_close_timeout':'browser_close_timeout'));
 assert.ok(h.stats.contextCloses>0);assert.equal(h.stats.browserCloses,1);
});

test('page setup failure closes its context and preserves primary through cleanup failure',async()=>{
 const primary=Error('PAGE_SETUP'),h=setup({newPage:primary,contextClose:Error('CONTEXT')});await assert.rejects(h.run(),e=>e===primary);
 assert.equal(h.stats.contextCloses,1);assert.equal(h.stats.browserCloses,1);
});

for(const step of ['contextCreate','newPage'])test(`${step} timeout reaches browser cleanup`,{timeout:2000},async()=>{
 const h=setup({[step]:'hang'});await assert.rejects(h.run(),new RegExp(step==='contextCreate'?'context_create_timeout':'page_create_timeout'));
 assert.equal(h.stats.contextCloses,step==='newPage'?1:0);assert.equal(h.stats.browserCloses,1);
});

test('stalled route abort cannot prevent context/browser cleanup or replace primary',{timeout:2000},async()=>{
 const primary=Error('PRIMARY_FIELDS'),h=setup({fields:primary,routeAbort:'hang'});
 await assert.rejects(h.run(),e=>e===primary);assert.deepEqual(h.stats.aborts,['login']);
 assert.equal(h.stats.contextCloses,1);assert.equal(h.stats.browserCloses,1);
});

test('context created after setup timeout is closed without resuming the scenario',{timeout:2000},async()=>{
 let release;const delayed=new Promise(resolve=>{release=resolve;}),h=setup({contextCreate:()=>delayed});
 await assert.rejects(h.run(),/context_create_timeout/);release();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.stats.contexts,1);assert.equal(h.stats.contextCloses,1);assert.equal(h.stats.browserCloses,1);
 assert.equal(h.stats.sets.length,0);assert.equal(h.stats.screenshots.length,0);
});
