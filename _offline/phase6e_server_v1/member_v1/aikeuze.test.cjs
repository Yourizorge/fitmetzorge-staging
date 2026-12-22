'use strict';
const test=require('node:test'),assert=require('node:assert');
const A=require('./aikeuze.js');
test('Youri AI pop-up only for members without Youri AI, never for the owner (Youri 2026-12-22)',()=>{
 assert.equal(A.needed({tier:'free'},false),true);
 assert.equal(A.needed({tier:'pro'},false),true);
 assert.equal(A.needed({tier:'ai'},false),false);
 assert.equal(A.needed({tier:'free'},true),false);
 assert.equal(A.needed(null,false),false);
});
