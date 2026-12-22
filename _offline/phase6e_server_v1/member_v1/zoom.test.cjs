'use strict';
// Youri 2026-12-22: "inzoomen moet uit zijn als je dubbeltikt". iPhone Safari ignores
// touch-action on <html> alone, so the CSS rule covers every element and a small guard
// cancels the second tap of a double tap. Pinch-zoom stays (accessibility).
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const M=require('./ui.js');
const css=fs.readFileSync(path.join(__dirname,'ui.css'),'utf8');

test('css: double-tap zoom off on every element, pinch-zoom not blocked',()=>{
 assert.match(css,/html,\s*body,\s*\*\s*\{\s*touch-action:\s*manipulation\s*\}/);
 assert.doesNotMatch(css,/touch-action:\s*none/);
});

test('viewport never blocks pinch-zoom',()=>{
 const front=fs.readFileSync(path.join(__dirname,'..','durable_local_front.cjs'),'utf8');
 assert.doesNotMatch(front,/user-scalable\s*=\s*no|maximum-scale\s*=\s*1[^.0-9]/);
});

test('guard cancels the second quick tap, not the first or a slow one',()=>{
 assert.equal(typeof M.doubleTapGuard,'function');
 const g=M.doubleTapGuard();
 const ev=(t,tag='DIV',touches=0)=>{const e={target:{tagName:tag},touches:{length:touches},prevented:false,timeStamp:t,preventDefault(){this.prevented=true;}};g(e);return e.prevented;};
 assert.equal(ev(1000),false,'first tap goes through');
 assert.equal(ev(1200),true,'second tap within 300 ms is cancelled (no zoom)');
 assert.equal(ev(2000),false,'slow tap goes through');
 assert.equal(ev(2100,'INPUT'),false,'never in a text field (select words)');
 assert.equal(ev(2200,'TEXTAREA'),false);
 assert.equal(ev(5000,'DIV',1),false,'still a finger down = pinch, leave alone');
});

test('guard never swallows taps on buttons, links, labels or a different spot',()=>{
 const g=M.doubleTapGuard();
 const ev=(t,x,tag='DIV',extra={})=>{const target={tagName:tag,closest:sel=>extra.inBtn&&/button/.test(sel)?{}:null};const e={target,touches:{length:0},changedTouches:[{clientX:x,clientY:100}],timeStamp:t,prevented:false,preventDefault(){this.prevented=true;}};g(e);return e.prevented;};
 assert.equal(ev(1000,50,'BUTTON'),false);
 assert.equal(ev(1150,50,'BUTTON'),false,'second quick tap on a button (+15 min twice) must count');
 assert.equal(ev(2000,50,'SPAN',{inBtn:true}),false);
 assert.equal(ev(2150,50,'SPAN',{inBtn:true}),false,'icon inside a button counts too');
 assert.equal(ev(3000,50,'LABEL'),false);assert.equal(ev(3100,50,'LABEL'),false);
 assert.equal(ev(4000,50),false);
 assert.equal(ev(4150,200),false,'quick tap on a different spot is a new tap');
 assert.equal(ev(4250,202),true,'same spot again within 300 ms on plain text = zoom tap, cancelled');
});
