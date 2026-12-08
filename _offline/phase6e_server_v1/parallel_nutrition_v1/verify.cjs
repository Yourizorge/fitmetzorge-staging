'use strict';
// Reproducible local verification. Writes receipts only in this owned directory.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '../../..');
require('./adapter.cjs');
require('./fixtures.cjs');
require('../meal_moment_preview.cjs');
const suites = [
  '_offline/phase6e_server_v1/parallel_nutrition_v1/adapter.test.cjs',
  '_offline/phase6e_server_v1/parallel_nutrition_v1/candidate.test.cjs',
  '_offline/phase6e_server_v1/nutrition_plan_fixture.test.cjs',
  '_offline/phase6e_server_v1/nutrition_plan_review.test.cjs'
];
const files = [...new Set([...Object.keys(require.cache), ...suites.map(f => path.join(root,f)),
  path.join(root,'assets/phase4-nutrition-slice3.js'),
  path.join(root,'_offline/phase6e_server_v1/panels.js'),
  path.join(root,'_offline/phase6e_server_v1/ui.js'),
  path.join(root,'_offline/phase6e_server_v1/ui.css'), path.join(__dirname,'offline_guard.cjs')])].sort();
const hashes = () => Object.fromEntries(files.map(f => [path.relative(root,f).replaceAll('\\','/'),
  crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')]));
const before = hashes(), started = new Date().toISOString();
const args = ['--require',path.join(__dirname,'offline_guard.cjs'),'--test','--test-concurrency=2',
  '--test-timeout=15000','--test-reporter=tap',...suites];
const result = spawnSync(process.execPath,args,{cwd:root,encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024});
const after = hashes(), stable = JSON.stringify(before) === JSON.stringify(after);
const stamp = started.replaceAll(':','-').replaceAll('.','-');
const dir = path.join(__dirname,'evidence',stamp); fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(path.join(dir,'stdout.tap'),result.stdout || '');
fs.writeFileSync(path.join(dir,'stderr.txt'),result.stderr || '');
const count = name => Number((result.stdout || '').match(new RegExp('^# '+name+' (\\d+)','m'))?.[1] ?? NaN);
const receipt = {started,finished:new Date().toISOString(),node:process.version,command:[process.execPath,...args],
  exitCode:result.status,error:result.error?.message || null,signal:result.signal,stable,
  tests:count('tests'),pass:count('pass'),fail:count('fail'),skipped:count('skipped'),cancelled:count('cancelled'),
  networkGuard:'All sockets/listeners, DNS, HTTP(S), fetch and WebSocket attempts fail the test process.',
  scope:'Pure/synthetic in-memory candidate only; no server or Auth/PG started.',before,after};
fs.writeFileSync(path.join(dir,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify({receipt:path.relative(root,path.join(dir,'receipt.json')),tests:receipt.tests,
  pass:receipt.pass,fail:receipt.fail,skipped:receipt.skipped,cancelled:receipt.cancelled,exitCode:receipt.exitCode,
  stable,sourceFiles:files.length,error:receipt.error},null,2));
process.exitCode = result.status === 0 && stable && receipt.tests > 0 && receipt.fail === 0 && receipt.skipped === 0 && receipt.cancelled === 0 ? 0 : 1;
