'use strict';
// The Youri AI trial button must name the real trial length (billing_v1/rules.cjs), not another number.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
test('proefknop noemt de echte proefperiode van 30 dagen',()=>{
 const src=fs.readFileSync(path.join(__dirname,'ai.js'),'utf8');
 const days=require('../billing_v1/rules.cjs').TRIAL_DAYS??30;
 const line=src.match(/trial:\[[^\]]*\]/)[0];
 assert.match(line,new RegExp(`Probeer ${days} dagen gratis`));
 assert.match(line,new RegExp(`Try ${days} days free`));
 assert.match(line,new RegExp(`${days} Tage gratis`));
});
