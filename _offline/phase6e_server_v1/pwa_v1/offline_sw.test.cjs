'use strict';
// Fase 12: the installed app (start_url /?bron=beginscherm) also gets the offline page,
// and the worker can show a generic (mock) push notice that opens the app's inbox.
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','offline_sw.js'),'utf8');
function worker({online=false}={}){
 const handlers={},calls={fetch:0,match:0,shown:[],opened:[],focused:0};
 const clientList=[];
 const context=vm.createContext({URL,Map,Response,
  self:{location:{origin:'http://127.0.0.1:12345'},navigator:{onLine:online},addEventListener:(name,fn)=>{handlers[name]=fn;},
   registration:{showNotification:async(title,options)=>{calls.shown.push({title,options});}},
   clients:{matchAll:async()=>clientList,openWindow:async url=>{calls.opened.push(url);}}},
  fetch:async()=>{calls.fetch++;return new Response('network');},
  caches:{open:async()=>({match:async()=>{calls.match++;return new Response('generic shell');}})}
 });
 vm.runInContext(source,context);
 return {handlers,calls,clientList};
}
const nav=(w,url)=>{let result;w.handlers.fetch({request:{url,method:'GET',mode:'navigate'},respondWith:v=>{result=v;}});return result;};

test('home-screen start offline shows the offline page, without network',async()=>{
 const w=worker();
 assert.equal(await (await nav(w,'http://127.0.0.1:12345/?bron=beginscherm')).text(),'generic shell');
 assert.equal(w.calls.fetch,0);
});
test('other query strings are still never handled',()=>{
 const w=worker();
 assert.equal(nav(w,'http://127.0.0.1:12345/?bron=beginscherm&x=1'),undefined);
 assert.equal(nav(w,'http://127.0.0.1:12345/?probe=1'),undefined);
});
test('a push shows only a generic notice, never the payload text',async()=>{
 const w=worker();let wait;
 w.handlers.push({data:{json:()=>({title:'Gewicht 81 kg',body:'privé'})},waitUntil:p=>{wait=p;}});
 await wait;
 assert.equal(w.calls.shown.length,1);
 const {title,options}=w.calls.shown[0];
 assert.equal(title,'Fit Met Zorge');assert.equal(options.body,'Je hebt een nieuwe melding.');
 assert.equal(options.icon,'/pwa/icons/icon-192.png');assert.equal(options.data.url,'/#lid/meldingen');
 assert.doesNotMatch(JSON.stringify(w.calls.shown),/81|privé/);
});
test('push language follows the generic payload language field only',async()=>{
 const w=worker();let wait;
 w.handlers.push({data:{json:()=>({lang:'de'})},waitUntil:p=>{wait=p;}});await wait;
 assert.equal(w.calls.shown[0].options.body,'Du hast eine neue Mitteilung.');
});
test('tapping the notice focuses an open app window or opens the inbox',async()=>{
 const w=worker();let wait,closed=0;
 w.handlers.notificationclick({notification:{close:()=>{closed++;},data:{url:'/#lid/meldingen'}},waitUntil:p=>{wait=p;}});await wait;
 assert.equal(closed,1);assert.deepEqual(w.calls.opened,['/#lid/meldingen']);
 const w2=worker();let nav2=null;
 w2.clientList.push({url:'http://127.0.0.1:12345/#lid/vandaag',focus:async()=>{w2.calls.focused++;},navigate:async u=>{nav2=u;}});
 w2.handlers.notificationclick({notification:{close(){},data:{url:'https://evil.invalid/'}},waitUntil:p=>{wait=p;}});await wait;
 assert.equal(w2.calls.focused,1);assert.equal(nav2,'/#lid/meldingen');assert.deepEqual(w2.calls.opened,[]);
});
