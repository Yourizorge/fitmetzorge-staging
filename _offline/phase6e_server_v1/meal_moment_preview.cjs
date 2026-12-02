'use strict';
// Interactive existing UI; synthetic HTTP/Auth and process-memory domain state only.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const D=require('./domain.cjs'),{FILES,previewHtml}=require('./trainer_directory_preview.cjs');
const R=require('./registration12.cjs');
const W=require('./workout12.cjs');
const root=path.resolve(__dirname,'../..'),uid=n=>'15000000-0000-4000-8000-'+String(n).padStart(12,'0');
const ACCOUNTS=['member','member2','existing','blocked','empty','trainer','routea'];
function createModel(profile='meal'){
 if(!['meal','consent','workout','cohesion'].includes(profile))throw Error('fixture_profile');
 const accounts=profile==='consent'?[...ACCOUNTS,'combined',...Array.from({length:6},(_,i)=>['consent'+(i+1),'uncertain'+(i+1),'unread'+(i+1)]).flat()]:profile==='workout'?[...ACCOUNTS,...Array.from({length:6},(_,i)=>['workout'+(i+1),'lostworkout'+(i+1),'unreadworkout'+(i+1),'emptyworkout'+(i+1)]).flat()]:profile==='cohesion'?[...ACCOUNTS,...Array.from({length:6},(_,i)=>['cohesion'+(i+1),'next'+(i+1)]).flat()]:ACCOUNTS;
 const states=new Map(),receipts=new Map();
 for(const name of accounts){let s=D.initial(['trainer','routea'].includes(name)?'A':'B');
  if(name==='existing')s=D.transition(s,{action:'edit',data:{domain:'nutrition_moment',value:'20:00'}},'member');
  if(name==='blocked')s=D.transition(s,{action:'revoke',data:{}},'member');
  // Explicit read-only unavailable-option fixture, not a valid backend transition.
  if(name==='empty')s.pair.nutrition.fixture.intake.moments.value=['08:00','13:00','19:00'];
  states.set(name,s);receipts.set(name,new Map());
 }
 let historical;
 if(profile==='consent'){historical=R.initial();for(let i=0;i<2;i++){const input=structuredClone(R.view(historical).draft);input.sets[0].load.value=50+i;historical=R.transition(historical,{action:'register12',data:{input}});}receipts.set('combined-history',new Map());}
 const workoutStates=new Map();
 if(['workout','cohesion'].includes(profile))for(const name of accounts.filter(n=>n!=='trainer')){
  let state=W.transition(R.initial(),{action:'start12',data:{}});
  if(!name.startsWith('emptyworkout')){const input=structuredClone(W.view(state).draft);for(const row of input.sets){row.load.value=null;row.reps=null;row.rir=null;row.rpe=null;row.completed=false;}Object.assign(input.sets[0],{reps:8,rir:0,completed:true});input.sets[0].load.value=0;state=W.transition(state,{action:'register12',data:{input}});}
  if(name==='blocked')state=W.transition(state,{action:'revoke',data:{}});
  workoutStates.set(name,state);receipts.set(name+'-workout',new Map());
 }
 function view(name){if(!states.has(name))throw Error('login_required');const i=accounts.indexOf(name);
  return {actor:uid(i+1),workspace:uid(i+101),role:name==='trainer'?'trainer':'member',version:states.get(name).revision,state:D.view(states.get(name)),notices:[],capabilities:{registration12:false,full_day21:false},durable:false,hosted:false};
 }
 function views(name){const primary=view(name);if(workoutStates.has(name)){const state=workoutStates.get(name);return [primary,{actor:primary.actor,workspace:uid(901+accounts.indexOf(name)),role:'member',version:state.revision,state:W.view(state),capabilities:{registration12:true,journey12:true,full_day21:false},durable:false,hosted:false}];}return name==='combined'&&profile==='consent'?[primary,{actor:primary.actor,workspace:uid(900),role:'member',version:historical.revision,state:R.view(historical),capabilities:{registration12:true,journey12:false,full_day21:false},durable:false,hosted:false}]:[primary];}
 function execute(name,body){
  const v=views(name).find(v=>v.workspace===body?.workspace),exact=(x,keys)=>x&&JSON.stringify(Object.keys(x).sort())===JSON.stringify(keys.sort());
  if(!v)throw Error('fixture_request');const history=v.capabilities.registration12,journey=v.capabilities.journey12,receiptKey=journey?name+'-workout':history?'combined-history':name;
  if(!exact(body,['workspace','request_id','version','request'])||body.workspace!==v.workspace||!Number.isSafeInteger(body.version)||typeof body.request_id!=='string'||!/^[a-f0-9-]{36}$/.test(body.request_id))throw Error('fixture_request');
  const request=body.request;
  const allowed=journey?['start12','register12','finish12','revoke']:history?['revoke','register12']:['consent','cohesion'].includes(profile)?['edit','confirm','apply','reject','revoke','recovery']:['edit','confirm','apply','reject','revoke'];
  if(!exact(request,['action','data'])||!allowed.includes(request.action)||request.action==='edit'&&(request.data?.domain!=='nutrition_moment'||!exact(request.data,['domain','value']))||name==='empty')throw Error('fixture_scope');
  const raw=JSON.stringify(body),prior=receipts.get(receiptKey).get(body.request_id);
  if(prior){if(prior.raw!==raw)throw Error('duplicate_conflict');return {version:prior.version,idempotent:true};}
  if(body.version!==v.version)throw Error('version_conflict');
  const next=journey?W.transition(workoutStates.get(name),request):history?R.transition(historical,request):D.transition(states.get(name),request,v.role);
  if(journey)workoutStates.set(name,next);else if(history)historical=next;else states.set(name,next);receipts.get(receiptKey).set(body.request_id,{raw,version:next.revision});return {version:next.revision,idempotent:false};
 }
 return {view,views,execute,accounts};
}
const assets=new Map(FILES.map(name=>['/'+name,path.join(__dirname,name)]));
assets.set('/',path.join(__dirname,'ui.html'));assets.set('/workout-model.js',path.join(root,'assets/training-workout-model.js'));assets.set('/brand.png',path.join(root,'assets/fit-met-zorge-logo-cropped.png'));
function html(raw){return previewHtml(raw).replace('trainer@example.invalid','member@example.invalid').replace('geen database, geen opslag.','alleen servergeheugen, geen database of duurzame opslag.').replace('no database, no saving.','server memory only, no database or durable saving.').replace('keine Datenbank, keine Speicherung.','nur Serverspeicher, keine Datenbank oder dauerhafte Speicherung.').replace('</body>',`<script>words.saved=['Simulatie verwerkt in servergeheugen; geen database.','Simulation processed in server memory; no database.','Simulation im Serverspeicher verarbeitet; keine Datenbank.'];</script></body>`);}
function createServer(profile='meal'){
 const model=createModel(profile);
 const server=http.createServer(async(req,res)=>{
  const reply=(status,value,headers={})=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store',...headers});res.end(JSON.stringify(value));};
  try{
   const host='127.0.0.1:'+server.address().port;
   if(req.headers.host!==host||req.method==='POST'&&req.headers.origin!=='http://'+host)return reply(403,{code:'fixture_origin'});
   let body;
   if(req.method==='POST'){let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>4096)return reply(400,{code:'fixture_size'});}body=JSON.parse(raw);}
   if(req.url==='/api/login'){
    if(req.method!=='POST')return reply(405,{code:'fixture_method'});
    const account=model.accounts.find(name=>body.email===name+'@example.invalid');
    if(!account||body.password!=='fixture-only')return reply(401,{code:'login_required'});
    return reply(200,{}, {'Set-Cookie':'meal_fixture='+account+'; Path=/; HttpOnly; SameSite=Strict'});
   }
   if(req.url==='/api/logout')return req.method==='POST'?reply(200,{}, {'Set-Cookie':'meal_fixture=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict'}):reply(405,{code:'fixture_method'});
   const account=/(?:^|; )meal_fixture=([a-z0-9]+)(?:;|$)/.exec(req.headers.cookie||'')?.[1];
   if(req.url==='/api/today')return req.method!=='GET'?reply(405,{code:'fixture_method'}):model.accounts.includes(account)?reply(200,{csrf:'synthetic-meal-csrf',views:model.views(account)}):reply(401,{code:'login_required'});
   if(req.url==='/api/action'){
    if(req.method!=='POST'||!model.accounts.includes(account)||req.headers['x-csrf']!=='synthetic-meal-csrf')return reply(403,{code:'fixture_scope'});
    return reply(200,model.execute(account,body));
   }
   if(req.method!=='GET')return reply(405,{code:'fixture_method'});
   const file=assets.get(req.url);if(!file)return reply(404,{code:'route'});let raw=fs.readFileSync(file);
   if(file===assets.get('/'))raw=Buffer.from(html(raw.toString()));
   res.writeHead(200,{'Content-Type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'}[path.extname(file)],'Cache-Control':'no-store','Content-Security-Policy':"connect-src 'self'; img-src 'self'; object-src 'none'; frame-src 'none'"});res.end(raw);
  }catch(error){if(!res.headersSent)reply(409,{code:['version_conflict','duplicate_conflict','schedule','consent','approvals','actor'].includes(error.message)?error.message:'fixture_request'});else res.end();}
 });return server;
}
module.exports={createModel,createServer,html,ACCOUNTS};
if(require.main===module){
 const args=process.argv.slice(2),profile=args[1]==='--profile=consent'?'consent':args[1]==='--profile=workout'?'workout':args[1]==='--profile=cohesion'?'cohesion':'meal',match=(args.length===1||args.length===2&&profile!=='meal')&&/^--port=(\d+)$/.exec(args[0]),port=match?Number(match[1]):NaN;
 if(!Number.isSafeInteger(port)||port<1024||port>65535)throw Error('explicit_loopback_port_required');
 const server=createServer(profile);server.requestTimeout=5000;server.headersTimeout=5000;server.on('error',()=>{console.error('preview_start_failed');process.exitCode=1;});
 server.listen(port,'127.0.0.1',()=>console.log(JSON.stringify({url:'http://127.0.0.1:'+port,scope:'synthetic_HTTP_Auth_process_memory',database:false,durable:false,stop:'Ctrl+C'})));
 const stop=()=>{server.close();server.closeAllConnections();};process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
