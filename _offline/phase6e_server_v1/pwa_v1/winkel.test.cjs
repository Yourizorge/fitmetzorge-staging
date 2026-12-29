'use strict';
// App-winkels (Youri 2026-12-24): de Android-app (Trusted Web Activity, _winkel/android) opent appfmz.nl zonder
// adresbalk alleen als de site zelf zegt dat de app erbij hoort: /.well-known/assetlinks.json met de pakketnaam en
// de SHA-256 van de ondertekensleutel(s). Vingerafdrukken zijn openbaar; ze staan in pwa_v1/assetlinks.json.
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {start}=require('./preview.cjs');
const get=(port,url)=>new Promise((resolve,reject)=>{
 http.get({host:'127.0.0.1',port,path:url,headers:{Host:'127.0.0.1:'+port}},res=>{const c=[];res.on('data',x=>c.push(x));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(c).toString()}));}).on('error',reject);
});
const FILE=path.join(__dirname,'assetlinks.json');

test('assetlinks.json: geldige lijst voor nl.fitmetzorge.app met alleen echte SHA-256-vingerafdrukken',()=>{
 const a=JSON.parse(fs.readFileSync(FILE,'utf8'));
 assert.ok(Array.isArray(a)&&a.length===1);
 assert.deepEqual(a[0].relation,['delegate_permission/common.handle_all_urls']);
 assert.equal(a[0].target.namespace,'android_app');assert.equal(a[0].target.package_name,'nl.fitmetzorge.app');
 for(const f of a[0].target.sha256_cert_fingerprints)assert.match(f,/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
});
test('de server geeft het bestand op /.well-known/assetlinks.json als JSON',async t=>{
 const p=await start(0);t.after(()=>p.close());const port=p.front.address().port;
 const r=await get(port,'/.well-known/assetlinks.json');
 assert.equal(r.status,200);assert.match(r.headers['content-type'],/^application\/json/);
 assert.deepEqual(JSON.parse(r.body),JSON.parse(fs.readFileSync(FILE,'utf8')));
});
test('het Android-project hoort bij dezelfde pakketnaam en opent appfmz.nl',()=>{
 const m=JSON.parse(fs.readFileSync(path.join(__dirname,'../../../_winkel/android/twa-manifest.json'),'utf8'));
 assert.equal(m.packageId,'nl.fitmetzorge.app');assert.equal(m.host,'appfmz.nl');assert.equal(m.enableNotifications,true);
});
test('de vingerafdruk van de uploadsleutel staat erin en die van Google (Play App Signing) ook',()=>{
 const f=JSON.parse(fs.readFileSync(FILE,'utf8'))[0].target.sha256_cert_fingerprints;
 assert.ok(f.includes('0C:C4:1A:31:F7:A9:DB:56:45:93:E0:35:D5:1F:5B:0A:E8:6F:A3:5C:D4:88:DF:F1:5A:45:F5:62:82:05:17:7B'));
 assert.ok(f.includes('1E:85:9E:A3:D7:2C:4A:7B:21:E1:C1:38:61:90:FB:1D:37:EE:A8:97:65:75:86:D5:B3:B6:B5:AD:47:05:8B:05'),'zonder deze toont de app uit de Play Store een adresbalk');
});
