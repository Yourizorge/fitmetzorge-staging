'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const I=require('./install_ui.js');
const win=(standalone=false)=>({matchMedia:()=>({matches:standalone})});
const ua=userAgent=>({userAgent,maxTouchPoints:0});
test('platform detection: installed, in-app browser, iPhone, iPad desktop UA, other',()=>{
 assert.equal(I.platform(ua('Mozilla/5.0 (iPhone)'),win(true)),'installed');
 assert.equal(I.platform({userAgent:'iPhone Safari',standalone:true},win()),'installed');
 assert.equal(I.platform(ua('Mozilla/5.0 (iPhone) Instagram 300.0'),win()),'inapp');
 assert.equal(I.platform(ua('Mozilla/5.0 (Linux; Android 14) WhatsApp/2.24'),win()),'inapp');
 assert.equal(I.platform(ua('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari'),win()),'ios');
 assert.equal(I.platform(ua('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)'),{...win(),Capacitor:{isNativePlatform:()=>true}}),'installed','iPhone app from the store');
 assert.equal(I.platform({userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari',maxTouchPoints:5},win()),'ios');
 assert.equal(I.platform(ua('Mozilla/5.0 (Windows NT 10.0) Chrome/130'),win()),'other');
});
