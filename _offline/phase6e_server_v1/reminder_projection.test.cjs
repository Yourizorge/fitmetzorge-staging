'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const D=require('./domain.cjs'),F=require('./reminder_fixture.cjs'),V=require('./reminder_projection.js');
const copy=structuredClone,preferences={zone:'Europe/Amsterdam',enabled:{training:true,nutrition:true,checkin:true}};
const project=s=>({actor:'synthetic-member',workspace:'synthetic-workspace',role:'member',version:s.revision,state:D.view(s),reminders:D.reminders(s)});
const go=(s,data=preferences)=>D.transition(s,{action:'reminder_preferences',data},'member');
const seed=n=>F.seed(D.initial('B'),n),prepared=go(seed('remindertrialfinal1')),ready=project(prepared);
for(const route of ['A','B'])for(const z of [null,'UTC','Europe/Amsterdam','US/Eastern','Asia/Kathmandu','Pacific/Kiritimati'])test('Node exact equivalence route '+route+' zone '+z,async()=>{
 let s=D.initial(route);if(z!==null)s=go(s,{...preferences,zone:z});const v=project(s),raw=copy(v);a.equal(await V.valid(v),true);a.deepEqual(v,raw);
});
for(const name of Object.keys(F.ACCOUNT_SCENARIOS))test('canonical '+name+' default and explicitly enabled projection exact',async()=>{
 const s=seed(name);a.equal(await V.valid(project(s)),true);const on=go(s),v=project(on);a.equal(await V.valid(v),true);a.equal(v.reminders.candidates.length,1);a.equal(v.reminders.candidates[0].kind,'checkin');
});
test('revoked projection, with and without namespace, valid but never a candidate',async()=>{
 for(const old of [D.initial('A'),prepared]){const s=copy(old);s.consent=false;const v=project(s);a.equal(v.reminders.status,'blocked');a.equal(v.reminders.reason,'consent');a.equal(await V.valid(v),true);}
});
test('zero candidates/category off, null zone, missing appointments preserved exactly',async()=>{
 for(const change of [s=>{},s=>s.reminders.preferences.enabled={training:false,nutrition:false,checkin:false},s=>s.reminders.preferences.zone=null,s=>{s.recovery.agenda.nextTraining=null;s.recovery.agenda.checkin=null;}]){
 const s=copy(prepared);change(s);a.equal(await V.valid(project(s)),true);}
});
for(const [name,mutate]of Object.entries({
 trialEnd:v=>v.reminders.trial.endsAt+=86400000,trialDate:v=>v.reminders.trial.date='2026-10-02',trialVersion:v=>v.reminders.trial.source_version++,trialZone:v=>v.reminders.trial.zone='UTC',trialKey:v=>v.reminders.trial.key='other',trialHidden:v=>v.reminders.trial.visible=false,
 top:v=>v.reminders.extra=true,status:v=>v.reminders.status='blocked',missingField:v=>delete v.reminders.ledger,authority:v=>v.reminders.identity_authority='auth',backend:v=>v.reminders.backend_status='PASS',write:v=>v.reminders.storage_written=true,automatic:v=>v.reminders.automatic_actions_allowed=true,
 preferences:v=>v.reminders.preferences.enabled.checkin=false,namespaceVersion:v=>v.reminders.version++,ledger:v=>v.reminders.ledger.push({}),origins:v=>v.reminders.origins.pop(),originUtc:v=>v.reminders.origins[1].originalUtc++,originVersion:v=>v.reminders.origins[1].planVersion++,originLocal:v=>v.reminders.origins[1].displayTime='23:59',
 candidateHash:v=>v.reminders.candidates[0].key='f'.repeat(64),candidateRef:v=>v.reminders.candidates[0].reference.sha256='f'.repeat(64),candidateTime:v=>v.reminders.candidates[0].scheduledAt++,candidateVersion:v=>v.reminders.candidates[0].version++,candidateScope:v=>v.reminders.candidates[0].scope.actor='other',candidateDeadline:v=>v.reminders.candidates[0].deadlineAt++,candidateExtra:v=>v.reminders.candidates[0].extra=true,
 candidateOmitted:v=>v.reminders.candidates=[],candidateDuplicate:v=>v.reminders.candidates.push(copy(v.reminders.candidates[0])),missing:v=>v.reminders.missing=[],missingReason:v=>v.reminders.missing[0].reason='unknown',outcomes:v=>v.reminders.outcomes=[],outcomeReason:v=>v.reminders.outcomes[0].reason='not_due'
}))test('exact projection rejects tamper '+name,async()=>{const v=copy(ready);mutate(v);a.equal(await V.valid(v),false);});
for(const [name,mutate]of Object.entries({
 nullNamespace:v=>v.state.reminders=null,falseNamespace:v=>v.state.reminders=false,namespaceActor:v=>v.state.reminders.person='other',namespaceKey:v=>v.state.reminders.extra=true,
 futureClock:v=>v.state.clock=Infinity,badUtcDate:v=>v.state.recovery.agenda.checkin.date='2026-02-31',unsupportedTime:v=>v.state.active.cadence.at='99:99',duplicateIds:v=>v.state.recovery.agenda.nextTraining.id=v.state.recovery.agenda.checkin.id,
 zone:v=>v.state.reminders.preferences.zone='No/Such_Zone',preferenceShape:v=>v.state.reminders.preferences.extra=true,categoryType:v=>v.state.reminders.preferences.enabled.training=1,
 trialLength:v=>v.state.accessSource.grants[0].start++,trialDuplicate:v=>v.state.accessSource.grants.push(copy(v.state.accessSource.grants[0])),trialUnverified:v=>v.state.accessSource.verified=false,trialTier:v=>v.state.accessSource.grants[0].tier='pro',
 revision:v=>v.version++,emptyActor:v=>v.actor='',emptyWorkspace:v=>v.workspace='',trainer:v=>v.role='trainer'
}))test('malformed bound source rejected '+name,async()=>{const v=copy(ready);mutate(v);a.equal(await V.valid(v),false);});
test('coordinated forged hash in candidate/origin/ledger still cannot match independent SHA',async()=>{
 const v=copy(ready);v.reminders.candidates[0].reference.sha256='f'.repeat(64);v.reminders.candidates[0].key='e'.repeat(64);v.reminders.origins[1].sourceHash='f'.repeat(64);a.equal(await V.valid(v),false);
});
test('UTF8 Unicode reference material has exact native Node SHA, without ensure_ascii',async()=>{
 const s=copy(prepared);s.recovery.agenda.description='Überprüfung 🦉 – café';a.equal(await V.valid(project(s)),true);
});
test('actual seen ledger, dedupe and same-day new source cap exact',async()=>{
 const key=ready.reminders.candidates[0].key,s=D.transition(prepared,{action:'reminder_seen',data:{key}},'member'),v=project(s);
 a.equal(await V.valid(v),true);a.ok(v.reminders.outcomes.some(x=>x.reason==='already_shown'));
 const next=copy(s);next.recovery.agenda.version++;next.recovery.agenda.checkin.id='changed-appointment';const capped=project(next);a.ok(capped.reminders.outcomes.some(x=>x.reason==='daily_cap'));a.equal(await V.valid(capped),true);
 for(const mutate of [v=>v.reminders.ledger[0].shownAt++,v=>v.reminders.ledger[0].reference.sha256='b'.repeat(64),v=>v.state.reminders.ledger.push(copy(v.state.reminders.ledger[0])),v=>v.state.reminders.ledger[0].shownAt=v.state.clock+1,v=>v.state.reminders.ledger[0].scope.actor='other',v=>v.state.reminders.ledger[0].localDate='2026-10-02']){
  const bad=copy(v);mutate(bad);a.equal(await V.valid(bad),false);
 }
});
for(const [name,n]of Object.entries({notYet:F.ISSUED-60000,futureOccurrence:F.CLOCK-60000,deadline:F.EXPIRES,expired:F.EXPIRES+60000}))test('clock interval '+name+' exact Node outcome',async()=>{
 const s=copy(prepared);s.clock=n;const v=project(s);a.equal(await V.valid(v),true);a.equal(v.reminders.candidates.length,0);
});
test('missed local day exact when source still valid and UTC remains fixed',async()=>{
 const s=copy(prepared);s.clock=F.CLOCK+86400000;for(const x of [s.pair.link,s.pair.training,s.pair.nutrition])x.expires=s.clock+86400000;s.recovery.sources.expires=s.clock+86400000;
 const v=project(s);a.ok(v.reminders.outcomes.some(x=>x.reason==='missed_local_day'));a.equal(await V.valid(v),true);
});
for(const instant of ['2026-10-25T00:30:00Z','2026-10-25T01:30:00Z','2026-03-29T01:30:00Z'])test('explicit UTC across DST matches Node without alternate instant choice '+instant,async()=>{
 const s=copy(prepared),n=Date.parse(instant),iso=new Date(n).toISOString();s.clock=n;delete s.accessSource;s.recovery.sources.issued=n-86400000;s.recovery.sources.expires=n+86400000;
 for(const x of [s.pair.link,s.pair.training,s.pair.nutrition]){x.at=n-86400000;x.expires=n+86400000;}
 s.recovery.agenda.checkin.date=iso.slice(0,10);s.recovery.agenda.checkin.at=iso.slice(11,16);s.active.cadence.at=iso.slice(11,16);
 const v=project(s);a.equal(await V.valid(v),true);a.equal(v.reminders.candidates[0].scheduledAt,n);
});
test('trial revocation/absence/no-final-day/end-exclusive/midnight source exact',async()=>{
 for(const name of ['remindertrialbefore1','remindertrialexpired1'])a.equal(await V.valid(project(go(seed(name)))),true);
 for(const change of [s=>s.accessSource.grants[0].revoked=true,s=>s.accessSource.grants=[],s=>{const g=s.accessSource.grants[0];g.end=Date.parse('2026-10-01T22:00:00Z');g.start=g.end-30*86400000;},s=>s.reminders.preferences.zone=null]){
  const s=copy(prepared);change(s);a.equal(await V.valid(project(s)),true);
 }
});
const source=fs.readFileSync(path.join(__dirname,'reminder_projection.js'),'utf8');
test('UMD native WebCrypto global only, no Node/policy/transport/timers/storage',async()=>{
 const ctx=vm.createContext({crypto:crypto.webcrypto,TextEncoder,structuredClone});vm.runInContext(source,ctx);a.equal(await ctx.FMZReminderProjection.valid(copy(ready)),true);
 a.doesNotMatch(source,/\brequire\s*\(|\bfetch\s*\(|\bsetTimeout\s*\(|\bsetInterval\s*\(|localStorage|indexedDB|Date\.now|recordShown/);
});
for(const cryptoImpl of [undefined,{subtle:{digest:async()=>{throw Error('digest_failed');}}}])test('unavailable/rejected crypto fails closed',async()=>{
 const ctx=vm.createContext({crypto:cryptoImpl,TextEncoder,structuredClone});vm.runInContext(source,ctx);a.equal(await ctx.FMZReminderProjection.valid(copy(ready)),false);
});
test('mutation during native digest cannot validate a stale snapshot',async()=>{
 let release,entered,first=true;const started=new Promise(r=>entered=r);
 const ctx=vm.createContext({TextEncoder,structuredClone,crypto:{subtle:{digest:async(...args)=>{if(first){first=false;entered();await new Promise(r=>release=r);}return crypto.webcrypto.subtle.digest(...args);}}}});
 vm.runInContext(source,ctx);const v=copy(ready),pending=ctx.FMZReminderProjection.valid(v);await started;v.actor='other';release();a.equal(await pending,false);
});
test('serializable HTTP JSON projection shape validates and null/missing safely rejects',async()=>{
 a.equal(await V.valid(JSON.parse(JSON.stringify(ready))),true);for(const v of [null,undefined,{}, {...ready,reminders:null}])a.equal(await V.valid(v),false);
});

