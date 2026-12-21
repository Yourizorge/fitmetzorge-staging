'use strict';
// Fase 12 performance: static files are revalidated (ETag -> 304) instead of re-downloaded on
// every start; fonts/icons may be kept for a week. The app page and the API stay no-store.
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {start}=require('./preview.cjs');
const get=(port,url,headers={})=>new Promise((resolve,reject)=>{
 http.get({host:'127.0.0.1',port,path:url,headers:{Host:'127.0.0.1:'+port,...headers}},res=>{const c=[];res.on('data',x=>c.push(x));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(c)}));}).on('error',reject);
});

test('scripts and styles carry an ETag and answer 304 when unchanged',async t=>{
 const p=await start(0);t.after(()=>p.close());const port=p.front.address().port;
 for(const url of ['/member_v1/ui.js','/member_v1/ui.css','/pwa_v1/pwa.js']){
  const first=await get(port,url);
  assert.equal(first.status,200,url);assert.equal(first.headers['cache-control'],'no-cache',url);
  assert.match(first.headers.etag,/^"[0-9a-f]{40}"$/,url);
  const again=await get(port,url,{'If-None-Match':first.headers.etag});
  assert.equal(again.status,304,url);assert.equal(again.body.length,0,url);
  assert.ok(again.headers['content-security-policy'],url);
  assert.equal((await get(port,url,{'If-None-Match':'"other"'})).status,200,url);
 }
});

test('fonts, images and icons may be cached for a week',async t=>{
 const p=await start(0);t.after(()=>p.close());const port=p.front.address().port;
 for(const url of ['/owner_v1/fonts/figtree-latin.woff2','/pwa/icons/icon-192.png','/member_v1/img/youri-ai.webp']){
  const r=await get(port,url);assert.equal(r.status,200,url);assert.equal(r.headers['cache-control'],'public, max-age=604800',url);assert.ok(r.headers.etag,url);
 }
});

test('the app page, the manifest, the service worker and the API are never cached',async t=>{
 const p=await start(0);t.after(()=>p.close());const port=p.front.address().port;
 for(const url of ['/','/manifest.webmanifest','/offline_sw.js']){
  const r=await get(port,url);assert.equal(r.status,200,url);assert.equal(r.headers['cache-control'],'no-store',url);assert.equal(r.headers.etag,undefined,url);
 }
 assert.equal((await get(port,'/api/today')).headers['cache-control'],'no-store');
});

// 5G speed: the page names every script and style with its content version, so a phone keeps
// them until a new version exists (no 137 revalidations per start). The page itself stays no-store.
test('the page links scripts and styles with their content version',async t=>{
 const p=await start(0);t.after(()=>p.close());const port=p.front.address().port;
 const page=(await get(port,'/')).body.toString();
 const refs=[...page.matchAll(/(?:src|href)="(\/[^"?]+\.(?:js|css))(\?v=([0-9a-f]{12}))?"/g)];
 assert.ok(refs.length>50,'many assets');
 for(const [,url,,v] of refs){assert.ok(v,url+' has a version');}
 const [,url,,v]=refs.find(r=>r[1]==='/member_v1/ui.js');
 const r=await get(port,url+'?v='+v);
 assert.equal(r.status,200);assert.equal(r.headers['cache-control'],'public, max-age=31536000, immutable');
 const stale=await get(port,url+'?v=000000000000');
 assert.equal(stale.status,200);assert.equal(stale.headers['cache-control'],'no-cache','an old version is not kept forever');
});
