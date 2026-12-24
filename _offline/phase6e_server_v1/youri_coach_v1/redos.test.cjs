'use strict';
// R11 security (2026-12-24, scan F4): foodWords must not freeze the server on hostile chat text (ReDoS in the old TAIL
// regex). A 1200-char message with many "in/op/bij" words and a \r ran for minutes; now it must finish in milliseconds (limit 500 ms for busy machines).
// The check runs in a child process with a hard timeout, so a regression fails this test instead of hanging the suite.
const test=require('node:test'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process'),path=require('node:path');
const R=require('./rules.cjs');

const run=code=>spawnSync(process.execPath,['-e',code],{cwd:__dirname,timeout:30000,encoding:'utf8'});
const probe=input=>`const R=require(${JSON.stringify(path.join(__dirname,'rules.cjs'))});const s=${JSON.stringify(input)};
 R.foodWords('x');const t=process.hrtime.bigint();const w=R.foodWords(s);const ms=Number(process.hrtime.bigint()-t)/1e6;
 process.stdout.write(JSON.stringify({ms,w}));`;

test('foodWords: 1200 hostile chars with \\r finish fast (no catastrophic backtracking)',()=>{
 const bodies=[
  'kip'+' in op bij'.repeat(120).slice(0,1190)+' x\ry',
  'kip'+'   in'.repeat(238)+' x\ry',
  'vis'+' in maken'.repeat(132)+'\u2028y',
  'ei'+' op meer'.repeat(149)+'\u2029z'];
 for(const s of bodies){
  assert.ok(s.length>=1190&&s.length<=1210,'about 1200 chars');
  const r=run(probe(s));
  assert.equal(r.error?.code,undefined,'child did not time out');assert.equal(r.status,0,r.stderr);
  const {ms}=JSON.parse(r.stdout);assert.ok(ms<500,'foodWords took '+ms+' ms') // old regex: minutes; 500 ms leaves room for a busy test machine;
 }
});

test('foodWords: \\r, U+2028 and U+2029 count as spaces; normal tails still go',()=>{
 assert.deepEqual(R.foodWords('kip\rin mijn lunch'),['kip']);
 assert.deepEqual(R.foodWords('vis in de\u2028avond'),['vis']);
 assert.deepEqual(R.foodWords('ei\u2029maken graag'),['ei']);
 assert.deepEqual(R.foodWords('no fish in my lunch please'),['fish']);
 assert.deepEqual(R.foodWords('kip en vis maken'),['kip','vis']);
 assert.deepEqual(R.foodWords('kip in'),['kip in'],'a preposition at the very end stays, as before');
 assert.deepEqual(R.foodWords('zonder kip bij het ontbijt voortaan'),['kip']);
 assert.deepEqual(R.foodWords('paprika maken graag alsjeblieft'),['paprika']);
});

test('foodWords: a long segment is cut to about 60 chars before any matching',()=>{
 const long='zonder '+'a'.repeat(500);
 assert.deepEqual(R.foodWords(long),[],'cut, and still longer than 40: no food word');
 assert.deepEqual(R.foodWords('kip in '+'mijn lunch '.repeat(80)),['kip']);
});
