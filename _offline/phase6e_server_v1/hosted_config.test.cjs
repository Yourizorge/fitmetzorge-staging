'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./hosted_config.cjs');
const full=(o={})=>{const e={FMZ_MODE:'hosted',FMZ_PUBLIC_ORIGIN:'https://app.example.test',FMZ_STRIPE_KEY:'sk_test_abcdefghij12',
 FMZ_CLAUDE_KEY:'sk-ant-test',FMZ_FOTO_KEY:'ab'.repeat(32),...o};for(const k of Object.keys(e))if(e[k]===undefined)delete e[k];return e;};
const code=env=>{try{load(env);}catch(e){return e.message;}return 'no error';};

test('local by default',()=>{assert.equal(load({}),null);assert.equal(load({FMZ_MODE:'local'}),null);});
test('unknown mode refused',()=>assert.equal(code({FMZ_MODE:'prod'}),'hosted_mode_invalid'));
test('hosted full env',()=>{
 const c=load(full({PORT:'12345'}));
 assert.equal(c.publicOrigin,'https://app.example.test');assert.equal(c.host,'app.example.test');
 assert.equal(c.port,12345);assert.equal(c.proef,false);assert.equal(c.stripeKey,'sk_test_abcdefghij12');
 assert.equal(c.claudeKey,'sk-ant-test');assert.equal(c.fotoKey,'ab'.repeat(32));
 assert.equal(load(full()).port,10000);
});
test('origin must be https without path',()=>{
 assert.equal(code(full({FMZ_PUBLIC_ORIGIN:'http://app.example.test'})),'hosted_origin_not_https');
 assert.equal(code(full({FMZ_PUBLIC_ORIGIN:'https://app.example.test/x'})),'hosted_origin_not_https');
 assert.equal(code(full({FMZ_PUBLIC_ORIGIN:undefined})),'hosted_public_origin_missing');
});
test('stripe key required',()=>assert.equal(code(full({FMZ_STRIPE_KEY:undefined})),'hosted_stripe_key_required'));
test('stripe live key refused',()=>assert.equal(code(full({FMZ_STRIPE_KEY:'sk_live_abc'})),'stripe_live_key_refused'));
test('local accounts refused',()=>assert.equal(code(full({FMZ_LOCAL_ACCOUNTS:'x'})),'hosted_local_accounts_refused'));
test('bad port refused',()=>assert.equal(code(full({PORT:'0'})),'hosted_port_invalid'));
test('proef refused on render',()=>{
 const e=full({FMZ_HOSTED_PROEF:'1',FMZ_PUBLIC_ORIGIN:'http://127.0.0.1:18795'});
 const c=load(e);assert.equal(c.proef,true);assert.equal(c.host,'127.0.0.1:18795');
 assert.equal(code({...e,RENDER:'true'}),'hosted_proef_on_render');
});

// Echte betalingen: een live sleutel werkt alleen met de aparte schakelaar FMZ_STRIPE_LIVE=1.
const LIVE='sk_live_'+'abcdefghij12',RLIVE='rk_live_'+'abcdefghij12';
test('live key only with FMZ_STRIPE_LIVE=1',()=>{
 assert.equal(code(full({FMZ_STRIPE_KEY:LIVE})),'stripe_live_key_refused');
 assert.equal(code(full({FMZ_STRIPE_KEY:LIVE,FMZ_STRIPE_LIVE:'ja'})),'stripe_live_key_refused');
 const c=load(full({FMZ_STRIPE_KEY:LIVE,FMZ_STRIPE_LIVE:'1'}));
 assert.equal(c.stripeKey,LIVE);assert.equal(c.stripeLive,true);
 assert.equal(load(full({FMZ_STRIPE_KEY:RLIVE,FMZ_STRIPE_LIVE:'1'})).stripeLive,true);
 assert.equal(load(full()).stripeLive,false);
});
test('live switch with a test key is refused (no silent test mode)',()=>
 assert.equal(code(full({FMZ_STRIPE_LIVE:'1'})),'stripe_test_key_with_live_switch'));
test('live switch never in the local proef',()=>
 assert.equal(code(full({FMZ_STRIPE_KEY:LIVE,FMZ_STRIPE_LIVE:'1',FMZ_HOSTED_PROEF:'1',FMZ_PUBLIC_ORIGIN:'http://127.0.0.1:18795'})),'stripe_live_not_in_proef'));
