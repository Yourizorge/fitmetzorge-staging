'use strict';
// Exact installed parser/hook, temporary journals and connection doubles only.
const {test, before} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const Module = require('node:module');
const crypto = require('node:crypto');
const sha = raw => crypto.createHash('sha256').update(raw).digest('hex');
const root = process.env.FMZ_PLATFORM_SOURCE_ROOT;
const deps = process.env.FMZ_EXISTING_HOOK_DEPS;
assert.ok(root && deps, 'explicit existing source/dependency roots required');
const filename = path.join(root,'_offline/phase6e11/endchain_v1/cli_predispatch/hook.cjs');
const raw = fs.readFileSync(filename);
assert.equal(sha(Buffer.from(raw.toString().replaceAll('\r\n','\n'))),
  'd8813529e17d4e471c1f4aeb34c8c572932d781d427574f51d610e67120a078a');
const actual = new Module(filename,module);
actual.filename=filename;actual.paths=Module._nodeModulePaths(path.resolve(deps));
actual._compile(raw.toString(),filename);
const hook=actual.exports;
before(hook.load);
function base(extra={}) {
  return {version:1,environment:'disposable_ci',upstream_commit:hook.UPSTREAM,
    source_commit:'a'.repeat(40),candidate_sha256:'b'.repeat(64),
    invocation_id:'12345678-1234-4234-8234-123456789abc',slot:'quota',cap:64,
    closure_reserve:1,dry_run:false,host:'127.0.0.1',port:54322,database:'postgres',
    user:'postgres',ca_sha256:sha('fixture-ca'),migrations:[],...extra};
}
function prefix(extra={}) {
  const sql='SELECT 872619';
  const hashes=hook.statements(sql).map(v=>v.ast_sha256);
  const cap=hashes.length+16;
  return base({slot:'ci_prefix',local_bootstrap_only:true,
    run_id:'12345678-1234-4234-8234-123456789abc',ci_run:'43196418228',prefix_index:1,
    cap,frame_cap:cap*8+16,sql_bytes:8192,expected_history_versions:[],
    migrations:[{version:'20260812000000',name:'synthetic',sha256:sha(sql),ast_hashes:hashes}],...extra});
}
function ledger(t,policy) {
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'platform-pin-'));
  const file=path.join(folder,'ledger.txt');let result;
  t.after(()=>{if(result){try{fs.closeSync(result.fd);}catch{}}if(fs.existsSync(file))fs.unlinkSync(file);fs.rmdirSync(folder);});
  result=new hook.Ledger(policy,file);return result;
}
test('legacy caps remain quota64 pre_auth28 final28',t=>{
  assert.deepEqual(hook.CAPS,{quota:64,pre_auth:28,final:28});
  for(const [slot,cap] of Object.entries(hook.CAPS)) {
    const dry_run=slot!=='quota';
    assert.throws(()=>ledger(t,base({slot,cap:cap+1,dry_run,closure_reserve:dry_run?0:1})),/policy/);
  }
});
test('local prefix cap formulas and rollback reserve stay exact',t=>{
  const p=prefix();const l=ledger(t,p);
  assert.equal(p.cap,p.migrations[0].ast_hashes.length+16);
  assert.equal(p.frame_cap,p.cap*8+16);
  l.prepay(Array.from({length:p.cap-1},()=>({category:'migration_metadata'})),'simple');
  assert.throws(()=>l.prepay([{category:'migration_metadata'}],'simple'),/capacity/);
  l.stop();l.prepay([{category:'closure'}],'simple');
  assert.throws(()=>l.prepay([{category:'closure'}],'simple'),/capacity/);
  assert.equal(l.finish(1).complete,false);
});
test('prefix cannot expand caps, history window, SQL bytes or remote scope',t=>{
  const p=prefix();
  for(const change of [{environment:'staging'},{host:'example.invalid'},{local_bootstrap_only:false},
    {cap:p.cap+1},{frame_cap:p.frame_cap+1},{prefix_index:0},{prefix_index:45},
    {prefix_index:2},{run_id:null},{ci_run:'bad'},{sql_bytes:131073},{sql_bytes:8191},
    {closure_reserve:0},{dry_run:true},{migrations:[...p.migrations,...p.migrations]}]) {
    assert.throws(()=>ledger(t,{...p,...change}),/policy/,JSON.stringify(change));
  }
});
test('prefix history must validate before registered migration dispatch',t=>{
  const l=ledger(t,prefix());
  assert.throws(()=>l.describe('SELECT 872619'),/history_not_validated/);
  assert.equal(l.rows.length,0);
  assert.throws(()=>l.describe('CREATE EXTENSION pgcrypto'),/unregistered_sql/);
  assert.throws(()=>l.describe('SET SESSION ROLE postgres'),/unregistered_sql/);
});
test('plaintext TLS is still denied before connect',t=>{
  const l=ledger(t,base());let calls=0;
  class Client {
    constructor(){this.connectionParameters={host:'127.0.0.1',port:54322,database:'postgres',
      user:'postgres',password:'fixture-private',ssl:false,options:'-c statement_timeout=5000 -c lock_timeout=1000'};
      this._connectionTimeoutMillis=5000;}
    connect(){calls++;throw Error('socket forbidden');}
  }
  const restore=hook.install(Client,l);
  try{assert.throws(()=>new Client().connect(),/connection_boundary/);assert.equal(calls,0);assert.equal(l.connections,0);}
  finally{restore();}
});
