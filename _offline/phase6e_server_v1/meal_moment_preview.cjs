'use strict';
// Interactive existing UI; synthetic HTTP/Auth and process-memory domain state only.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const D=require('./domain.cjs'),{FILES,previewHtml}=require('./trainer_directory_preview.cjs');
const R=require('./registration12.cjs');
const W=require('./workout12.cjs');
const root=path.resolve(__dirname,'../..'),uid=n=>'15000000-0000-4000-8000-'+String(n).padStart(12,'0');
const ACCOUNTS=['member','member2','existing','blocked','empty','trainer','routea'];
// Explicit process-memory outbox double. It mirrors only the existing outbox.py
// desired/changes/visible contract; it is not PostgreSQL/receipt/delivery evidence.
const fixtureKey=value=>require('node:crypto').createHash('sha256').update(D.canonical(value).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))).digest('hex');
function fixtureDesired(state){
 const events=new Map();for(const n of state.notices)if(n.status==='current')events.set(n.id,{source:state.sourceHash,kind:'records_changed'});
 const p=state.review;if(p)events.set(fixtureKey({source:p.source,kind:p.kind,target:p.target,base:p.base}),{source:p.source,kind:'proposal_pending'});return events;
}
function fixtureOutbox(rows,state,action,requestId,selected,now=new Date().toISOString()){
 const active=fixtureDesired(state),next=structuredClone(rows),expiry='2099-01-01T00:00:00.000Z';
 if(action==='notice_seen'&&!next.some(n=>n.id===selected&&['pending','seen'].includes(n.status)&&Date.parse(n.expires_at)>Date.parse(now)))throw Error('notice_unavailable');
 for(const n of next){let status=n.status;
  if(!state.consent)status='withdrawn';
  else if(Date.parse(n.expires_at)<=Date.parse(now)&&['pending','seen'].includes(status))status='expired';
  else if(['reject','block'].includes(action)&&['pending','seen'].includes(status))status='declined';
  else if(action==='apply'&&['pending','seen'].includes(status))status='applied';
  else if(!active.has(n.id)&&['pending','seen'].includes(status))status='superseded';
  else if(action==='notice_seen'&&n.id===selected)status='seen';
  if(status!==n.status){n.status=status;n.history.push({status,at:now,request_id:requestId});}
 }
 if(state.consent&&!['reject','block','apply','notice_seen'].includes(action))for(const [id,metadata] of active)if(!next.some(n=>n.id===id))next.push({id,...metadata,status:'pending',expires_at:expiry,history:[{status:'pending',at:now,request_id:requestId}]});
 return next;
}
function createModel(profile='meal'){
 if(!['meal','consent','workout','cohesion'].includes(profile))throw Error('fixture_profile');
 const accounts=profile==='consent'?[...ACCOUNTS,'combined',...Array.from({length:6},(_,i)=>['consent'+(i+1),'uncertain'+(i+1),'unread'+(i+1)]).flat()]:profile==='workout'?[...ACCOUNTS,...Array.from({length:6},(_,i)=>['workout'+(i+1),'lostworkout'+(i+1),'unreadworkout'+(i+1),'emptyworkout'+(i+1)]).flat()]:profile==='cohesion'?[...ACCOUNTS,...Array.from({length:6},(_,i)=>['cohesion'+(i+1),'next'+(i+1)]).flat()]:ACCOUNTS;
 if(profile==='cohesion')accounts.push(...Array.from({length:6},(_,i)=>['notice'+(i+1),'lostnotice'+(i+1),'unreadnotice'+(i+1),'coach'+(i+1),'trainee'+(i+1)]).flat());
 if(profile==='cohesion')accounts.push(...Array.from({length:6},(_,i)=>['intake'+(i+1),'lostintake'+(i+1),'invalidintake'+(i+1)]).flat());
 if(profile==='cohesion')accounts.push(...Object.keys(require('./reminder_fixture.cjs').ACCOUNT_SCENARIOS));
 // Youri AI onboarding (claude/youri-intake): two fresh synthetic sign-ups (AI trial / Free).
 if(profile==='cohesion')accounts.push('member3','member4');
 const isTrainer=name=>name==='trainer'||profile==='cohesion'&&/^coach\d+$/.test(name);
 const owner=name=>profile==='cohesion'?(name==='trainer'?'routea':/^coach\d+$/.test(name)?name.replace('coach','trainee'):name):name;
 const registered=new Map(accounts.map((name,index)=>[name,index]));
 const states=new Map(),receipts=new Map(),outboxes=new Map();
 // Initialize only a registered owner's fixture on first access. Aliased trainer
 // accounts resolve to that same owner before any state or receipt is allocated.
 function ensurePrimary(requested){
  if(!registered.has(requested))throw Error('login_required');
  const name=owner(requested);if(states.has(name))return;
  let s=D.initial(isTrainer(name)||name==='routea'||profile==='cohesion'&&/^trainee\d+$/.test(name)?'A':'B');
  if(name==='existing')s=D.transition(s,{action:'edit',data:{domain:'nutrition_moment',value:'20:00'}},'member');
  if(name==='blocked')s=D.transition(s,{action:'revoke',data:{}},'member');
  // Explicit read-only unavailable-option fixture, not a valid backend transition.
  if(name==='empty')s.pair.nutrition.fixture.intake.moments.value=['08:00','13:00','19:00'];
  if(profile==='cohesion'&&(/^(notice|lostnotice|unreadnotice|trainee)\d+$/.test(name)||name==='routea'))for(const row of s.recovery.rows.filter(r=>r.value===null))s=D.transition(s,{action:'recovery',data:{id:row.id,version:row.version,value:row.metric==='sleep'?480:7}},'member');
  if(profile==='cohesion'&&/^(notice|lostnotice|unreadnotice|trainee)\d+$/.test(name)){const i=Number(name.match(/\d+$/)[0])-1;s=D.transition(s,{action:'preferences',data:{language:['nl','nl','en','en','de','de'][i],theme:i%2?'dark':'light',units:'metric'}},'member');}
  // Explicit incomplete synthetic source, never a successful generated plan.
  if(profile==='cohesion'&&/^invalidintake\d+$/.test(name)){const training=structuredClone(s.pair.training.fixture.intake),nutrition=structuredClone(s.pair.nutrition.fixture.intake);nutrition.target={status:'missing',value:null};s=D.transition(s,{action:'intake',data:{training,nutrition}},'member');}
  if(profile==='cohesion'&&Object.hasOwn(require('./reminder_fixture.cjs').ACCOUNT_SCENARIOS,name))s=require('./reminder_fixture.cjs').seed(s,name);
  states.set(name,s);receipts.set(name,new Map());
  if(profile==='cohesion'){
   const rows=fixtureOutbox([],s,'fixture_read_only_seed','synthetic-seed');
   if(/^notice\d+$/.test(name))for(const status of ['expired','superseded','withdrawn','seen','declined','applied'])rows.push({id:fixtureKey({name,status}),kind:'proposal_pending',source:'e'.repeat(64),status,expires_at:status==='expired'?'2000-01-01T00:00:00.000Z':'2099-01-01T00:00:00.000Z',history:[{status,at:'2026-12-02T00:00:00.000Z',request_id:'synthetic-history'}]});
   outboxes.set(name,rows);
  }
 }
 let historical;
 function ensureHistorical(){if(historical)return;historical=R.initial();for(let i=0;i<2;i++){const input=structuredClone(R.view(historical).draft);input.sets[0].load.value=50+i;historical=R.transition(historical,{action:'register12',data:{input}});}receipts.set('combined-history',new Map());}
 const workoutStates=new Map();
 function ensureWorkout(name){
  if(!['workout','cohesion'].includes(profile)||isTrainer(name)||workoutStates.has(name))return;
  let state=W.transition(R.initial(),{action:'start12',data:{}});
  if(!name.startsWith('emptyworkout')){const input=structuredClone(W.view(state).draft);for(const row of input.sets){row.load.value=null;row.reps=null;row.rir=null;row.rpe=null;row.completed=false;}Object.assign(input.sets[0],{reps:8,rir:0,completed:true});input.sets[0].load.value=0;state=W.transition(state,{action:'register12',data:{input}});}
  if(name==='blocked')state=W.transition(state,{action:'revoke',data:{}});
  workoutStates.set(name,state);receipts.set(name+'-workout',new Map());
 }
 function view(name){ensurePrimary(name);const i=registered.get(name);
  const key=owner(name),s=states.get(key),trainer=isTrainer(name);
  // Same minimal trainer projection as store.read; no member facts/outbox/intake.
  const state=profile==='cohesion'&&trainer?{revision:s.revision,route:s.route,active:{version:s.active.version,training:structuredClone(s.active.training)},review:s.review?{kind:s.review.kind,base:s.review.base,member:s.review.member,trainer:s.review.trainer,target:{training:structuredClone(s.review.target.training),cadence:structuredClone(s.review.target.cadence)}}:null,status:s.status,reason:s.review?'review_available':'no_review'}:D.view(s);
  return {actor:uid(i+1),workspace:uid(registered.get(key)+101),role:trainer?'trainer':'member',version:s.revision,state,reminders:trainer?null:D.reminders(s),notices:trainer?[]:structuredClone(outboxes.get(key)||[]),capabilities:{registration12:false,full_day21:false},durable:false,hosted:false};
 }
 function views(name){const primary=view(name);ensureWorkout(name);if(name==='combined'&&profile==='consent')ensureHistorical();if(workoutStates.has(name)){const state=workoutStates.get(name);return [primary,{actor:primary.actor,workspace:uid(901+registered.get(name)),role:'member',version:state.revision,state:W.view(state),capabilities:{registration12:true,journey12:true,full_day21:false},durable:false,hosted:false}];}return name==='combined'&&profile==='consent'?[primary,{actor:primary.actor,workspace:uid(900),role:'member',version:historical.revision,state:R.view(historical),capabilities:{registration12:true,journey12:false,full_day21:false},durable:false,hosted:false}]:[primary];}
 function execute(name,body){
  const v=views(name).find(v=>v.workspace===body?.workspace),exact=(x,keys)=>x&&JSON.stringify(Object.keys(x).sort())===JSON.stringify(keys.sort());
  if(!v)throw Error('fixture_request');const history=v.capabilities.registration12,journey=v.capabilities.journey12,receiptKey=journey?name+'-workout':history?'combined-history':owner(name);
  if(!exact(body,['workspace','request_id','version','request'])||body.workspace!==v.workspace||!Number.isSafeInteger(body.version)||typeof body.request_id!=='string'||!/^[a-f0-9-]{36}$/.test(body.request_id))throw Error('fixture_request');
  const request=body.request;
  // youri_day_register: Youri AI adapted-day registration (youri_ai_v1/registration.cjs, OB-10).
 const allowed=journey?['start12','register12','finish12','revoke','youri_day_register']:history?['revoke','register12']:['consent','cohesion'].includes(profile)?['edit','confirm','apply','reject','revoke','recovery']:['edit','confirm','apply','reject','revoke'];
  if(profile==='cohesion'&&!history){allowed.push('notice_seen','complete');if(v.role==='member')allowed.push('reminder_preferences','reminder_seen');}
  const memberRouteB=profile==='cohesion'&&!history&&v.role==='member'&&v.state.route==='B';
  if(memberRouteB)allowed.push('intake','build','preferences','restore','compare_window');
  const sharedRouteA=profile==='cohesion'&&!history&&v.state.route==='A';if(sharedRouteA)allowed.push('approve','block','restore');
  if(sharedRouteA&&v.role==='member')allowed.push('compare_window');
  const editDomains=sharedRouteA?['time']:memberRouteB?['nutrition_moment','training_exercise','training_session','time','nutrition_item','nutrition_portion']:['nutrition_moment'];
  if(!exact(request,['action','data'])||!allowed.includes(request.action)||request.action==='compare_window'&&!exact(request.data,['bundle'])||request.action==='edit'&&(!editDomains.includes(request.data?.domain)||!exact(request.data,['domain','value']))||name==='empty')throw Error('fixture_scope');
  if(request.action.startsWith('reminder_')&&(v.role!=='member'||v.state.consent!==true))throw Error('consent');
  const raw=JSON.stringify(body),prior=receipts.get(receiptKey).get(body.request_id);
  if(prior){if(prior.raw!==raw||prior.actor!==name)throw Error('duplicate_conflict');return {version:prior.version,idempotent:true};}
  if(body.version!==v.version)throw Error('version_conflict');
  const notice=request.action==='notice_seen';
  if(notice&&(v.role!=='member'||!v.state.consent||!exact(request.data,['id'])||!/^[a-f0-9]{64}$/.test(request.data.id)))throw Error('notice_payload');
  const next=journey?W.transition(workoutStates.get(name),request):history?R.transition(historical,request):notice?states.get(owner(name)):D.transition(states.get(owner(name)),request,v.role);
  if(profile==='cohesion'&&!history)outboxes.set(owner(name),fixtureOutbox(outboxes.get(owner(name)),next,request.action,body.request_id,request.data.id));
  if(journey)workoutStates.set(name,next);else if(history)historical=next;else states.set(owner(name),next);receipts.get(receiptKey).set(body.request_id,{raw,version:next.revision,actor:name});return {version:next.revision,idempotent:false};
 }
 return {view,views,execute,accounts};
}
const assets=new Map(FILES.map(name=>['/'+name,path.join(__dirname,name)]));
require('./candidate_assets.cjs').mount(assets);
assets.set('/',path.join(__dirname,'ui.html'));assets.set('/workout-model.js',path.join(root,'assets/training-workout-model.js'));assets.set('/brand.png',path.join(root,'assets/fit-met-zorge-logo-cropped.png'));
function html(raw){return previewHtml(raw).replace('trainer@example.invalid','member@example.invalid').replace('geen database, geen opslag.','alleen servergeheugen, geen database of duurzame opslag.').replace('no database, no saving.','server memory only, no database or durable saving.').replace('keine Datenbank, keine Speicherung.','nur Serverspeicher, keine Datenbank oder dauerhafte Speicherung.').replace('</body>',`<script>words.saved=['Simulatie verwerkt in servergeheugen; geen database.','Simulation processed in server memory; no database.','Simulation im Serverspeicher verarbeitet; keine Datenbank.'];</script></body>`);}
function createServer(profile='meal',options={}){
 if(Object.keys(options).some(k=>k!=='extensions')||options.extensions!==undefined&&typeof options.extensions!=='boolean'||options.extensions&&profile!=='cohesion')throw Error('fixture_options');
 const extensions=options.extensions?require('./product_extensions.cjs'):null;
 const served=new Map(assets);if(extensions)for(const name of extensions.ASSETS)served.set('/'+name,path.join(__dirname,name));
 if(extensions?.STATIC)for(const [url,file] of Object.entries(extensions.STATIC))served.set(url,file); // Youri AI avatar
 const model=createModel(profile);
 const rewards=extensions?require('./product_rewards.cjs').create(model):null;
 const server=http.createServer(async(req,res)=>{
  const reply=(status,value,headers={})=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store',...headers});res.end(JSON.stringify(value));};
  try{
   const host='127.0.0.1:'+server.address().port;
   if(req.headers.host!==host||req.method==='POST'&&req.headers.origin!=='http://'+host)return reply(403,{code:'fixture_origin'});
   let body;
   if(req.method==='POST'){let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>131072)return reply(400,{code:'fixture_size'});}body=JSON.parse(raw);}
   if(req.url==='/api/login'){
    if(req.method!=='POST')return reply(405,{code:'fixture_method'});
    const account=model.accounts.find(name=>body.email===name+'@example.invalid');
    if(!account||body.password!=='fixture-only')return reply(401,{code:'login_required'});
    return reply(200,{}, {'Set-Cookie':'meal_fixture='+account+'; Path=/; HttpOnly; SameSite=Strict'});
   }
   if(req.url==='/api/logout')return req.method==='POST'?reply(200,{}, {'Set-Cookie':'meal_fixture=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict'}):reply(405,{code:'fixture_method'});
   const account=/(?:^|; )meal_fixture=([a-z0-9]+)(?:;|$)/.exec(req.headers.cookie||'')?.[1];
   if(req.url==='/api/extensions'&&extensions){
    if(req.method!=='POST'||!model.accounts.includes(account)||req.headers['x-csrf']!=='synthetic-meal-csrf')return reply(403,{code:'fixture_scope'});
    return reply(200,typeof body?.operation==='string'&&body.operation.startsWith('rewards_')?rewards.perform(account,body):extensions.read(model,account,body));
   }
   if(req.url==='/api/today')return req.method!=='GET'?reply(405,{code:'fixture_method'}):model.accounts.includes(account)?reply(200,{csrf:'synthetic-meal-csrf',views:model.views(account)}):reply(401,{code:'login_required'});
   if(req.url==='/api/action'){
    if(req.method!=='POST'||!model.accounts.includes(account)||req.headers['x-csrf']!=='synthetic-meal-csrf')return reply(403,{code:'fixture_scope'});
    const before=rewards?model.views(account).find(v=>v.workspace===body?.workspace):null;
    const result=model.execute(account,body);if(rewards)rewards.after(account,before,body,result);
    return reply(200,result);
   }
   if(req.method!=='GET')return reply(405,{code:'fixture_method'});
   const file=served.get(req.url);if(!file)return reply(404,{code:'route'});let raw=fs.readFileSync(file);
   if(file===assets.get('/'))raw=Buffer.from(extensions?extensions.html(html(raw.toString())):html(raw.toString()));
   res.writeHead(200,{'Content-Type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp'}[path.extname(file)],'Cache-Control':'no-store','Content-Security-Policy':"connect-src 'self'; img-src 'self'; object-src 'none'; frame-src 'none'"});res.end(raw);
  }catch(error){if(!res.headersSent)reply(409,{code:['version_conflict','duplicate_conflict','schedule','consent','approvals','actor'].includes(error.message)?error.message:'fixture_request'});else res.end();}
 });return server;
}
module.exports={createModel,createServer,html,ACCOUNTS,fixtureKey,fixtureDesired,fixtureOutbox};
if(require.main===module){
 const args=process.argv.slice(2),profile=args[1]==='--profile=consent'?'consent':args[1]==='--profile=workout'?'workout':args[1]==='--profile=cohesion'?'cohesion':'meal',match=(args.length===1||args.length===2&&profile!=='meal')&&/^--port=(\d+)$/.exec(args[0]),port=match?Number(match[1]):NaN;
 if(!Number.isSafeInteger(port)||port<1024||port>65535)throw Error('explicit_loopback_port_required');
 const server=createServer(profile);server.requestTimeout=5000;server.headersTimeout=5000;server.on('error',()=>{console.error('preview_start_failed');process.exitCode=1;});
 server.listen(port,'127.0.0.1',()=>console.log(JSON.stringify({url:'http://127.0.0.1:'+port,scope:'synthetic_HTTP_Auth_process_memory',database:false,durable:false,stop:'Ctrl+C'})));
 const stop=()=>{server.close();server.closeAllConnections();};process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
