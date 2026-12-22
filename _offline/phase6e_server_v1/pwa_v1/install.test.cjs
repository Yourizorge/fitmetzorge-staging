'use strict';
// Fase 12: installability - manifest, fjord icons, favicon, head tags, member-facing title.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {start}=require('./preview.cjs');
const here=f=>path.join(__dirname,f);
const png=f=>{const b=fs.readFileSync(f);assert.equal(b.toString('hex',0,8),'89504e470d0a1a0a',f);return [b.readUInt32BE(16),b.readUInt32BE(20)];};
const get=(port,url)=>new Promise((resolve,reject)=>{
 http.get({host:'127.0.0.1',port,path:url,headers:{Host:'127.0.0.1:'+port}},res=>{const c=[];res.on('data',x=>c.push(x));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(c)}));}).on('error',reject);
});

test('manifest is complete for installation on Android and iOS',()=>{
 const m=JSON.parse(fs.readFileSync(here('manifest.webmanifest'),'utf8'));
 assert.equal(m.id,'/');assert.equal(m.scope,'/');assert.equal(m.display,'standalone');
 assert.equal(m.start_url,'/?bron=beginscherm');assert.equal(m.theme_color,'#30566A');assert.equal(m.background_color,'#F7F8F6');
 assert.equal(m.name,'Fit Met Zorge');assert.ok(m.short_name.length<=12);
 const any=m.icons.filter(i=>i.purpose==='any').map(i=>i.sizes);
 assert.ok(any.includes('192x192')&&any.includes('512x512'));
 assert.ok(m.icons.some(i=>i.purpose==='maskable'&&i.sizes==='512x512'));
 for(const i of m.icons){const [w,h]=png(here(i.src.replace(/^\/pwa\//,'')));assert.equal(w+'x'+h,i.sizes);}
 assert.deepEqual(m.shortcuts.map(s=>s.url),['/#lid/vandaag','/#lid/training','/#lid/voeding']);
});

test('apple icon and favicon exist with the right size',()=>{
 assert.deepEqual(png(here('icons/icon-180.png')),[180,180]);
 assert.deepEqual(png(here('icons/favicon-32.png')),[32,32]);
});

test('the durable front serves the fjord manifest, icons, favicon and install-ready head',async t=>{
 const p=await start(0);t.after(()=>p.close());const port=p.front.address().port;
 const man=await get(port,'/manifest.webmanifest');
 assert.equal(man.status,200);assert.equal(man.headers['content-type'],'application/manifest+json');
 assert.deepEqual(JSON.parse(man.body),JSON.parse(fs.readFileSync(here('manifest.webmanifest'),'utf8')));
 for(const u of ['/pwa/icons/icon-192.png','/pwa/icons/icon-512.png','/pwa/icons/icon-512-maskable.png','/icons/icon-180.png','/icons/icon-192.png','/favicon.ico']){
  const r=await get(port,u);assert.equal(r.status,200,u);assert.equal(r.headers['content-type'],'image/png',u);}
 assert.deepEqual(await get(port,'/icons/icon-192.png').then(r=>r.body),fs.readFileSync(here('icons/icon-192.png')));
 const html=(await get(port,'/')).body.toString();
 assert.match(html,/<title>Fit Met Zorge<\/title>/);
 assert.doesNotMatch(html,/<title>[^<]*coachkandidaat/);
 assert.match(html,/<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">/);
 assert.doesNotMatch(html,/user-scalable=no|maximum-scale=1/); // zoomen moet kunnen (toegankelijkheid, browsertest 2026-12-22)
 assert.match(html,/<meta name="mobile-web-app-capable" content="yes">/);
 assert.match(html,/<link rel="icon" href="\/favicon.ico" type="image\/png">/);
});
