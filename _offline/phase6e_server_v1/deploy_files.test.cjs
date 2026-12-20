'use strict';
// Render/Docker files (plan 2026-12-20, task 10): no secrets in git, no _lokaal in the image, non-root + health check.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(__dirname,'../..'),read=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
const SECRET=['FMZ_PUBLIC_ORIGIN','FMZ_SUPABASE_URL','FMZ_SUPABASE_ANON_KEY','FMZ_PG_HOST','FMZ_PG_PORT','FMZ_PG_USER','FMZ_PG_PASSWORD','FMZ_PG_DATABASE',
 'FMZ_PG_CA_PEM','FMZ_SESSION_KEY','FMZ_OWNER_ACTOR','FMZ_STRIPE_KEY','FMZ_CLAUDE_KEY','FMZ_FOTO_KEY'];
// render.yaml envVars as {key: {sync, value}}: a small reader for the flat list this file uses.
function envVars(yaml){
 const out={};let cur=null;
 for(const line of yaml.split(/\r?\n/)){
  const k=/^\s*-\s*key:\s*(\S+)\s*$/.exec(line);if(k){cur=out[k[1]]={};continue;}
  const f=/^\s+(sync|value|generateValue):\s*(.+?)\s*$/.exec(line);if(f&&cur)cur[f[1]]=f[2];
 }
 return out;
}
test('render.yaml has no secret values',()=>{
 const y=read('deploy/render.yaml'),env=envVars(y);
 for(const k of SECRET){assert.ok(env[k],k+' listed');assert.equal(env[k].sync,'false',k+' sync: false');assert.equal(env[k].value,undefined,k+' has no value');}
 assert.equal(env.FMZ_MODE.value,'hosted');assert.equal(env.FMZ_AI_PROVIDER.value,'claude');assert.equal(env.FMZ_DB_LIMIT_MB.value,'"500"');
 for(const s of ['runtime: docker','region: frankfurt','plan: starter','healthCheckPath: /healthz','autoDeploy: false'])assert.ok(y.includes(s),s);
 assert.doesNotMatch(y,/sk_(test|live)_|sk-ant-|BEGIN CERTIFICATE|postgres(ql)?:\/\//);
});
test('dockerignore excludes _lokaal and env files',()=>{
 const lines=read('.dockerignore').split(/\r?\n/).map(s=>s.trim());
 for(const p of ['_lokaal','**/_lokaal','shots*','**/__pycache__','**/*.test.cjs','**/test_*.py','**/node_modules','.git','**/*.env','*.env'])assert.ok(lines.includes(p),p);
});
test('dockerfile runs as non-root and has healthcheck',()=>{
 const d=read('deploy/Dockerfile');
 assert.match(d,/^USER node$/m);assert.match(d,/^HEALTHCHECK .*\/healthz/m);
 assert.match(d,/ENV FMZ_MODE=hosted/);assert.match(d,/FMZ_PYTHON=python3\.13/);assert.match(d,/NODE_ENV=production/);
 assert.match(d,/npm ci --omit=dev/);assert.match(d,/pip install .*-r .*requirements\.txt/);
 assert.match(d,/CMD \["sh","deploy\/start\.sh"\]/);
 assert.doesNotMatch(d,/_lokaal|ARG .*(KEY|PASSWORD|SECRET)/);
 const s=read('deploy/start.sh');assert.match(s,/exec node durable_local_front\.cjs/);assert.doesNotMatch(s,/echo .*\$FMZ_|set -x/);
});
test('the hosted front needs no --port (PORT from Render)',()=>{
 assert.equal(require('./hosted_config.cjs').load({FMZ_MODE:'hosted',FMZ_PUBLIC_ORIGIN:'https://app.example.nl',FMZ_STRIPE_KEY:'sk_test_'+'x'.repeat(24),PORT:'10000'}).port,10000);
});
