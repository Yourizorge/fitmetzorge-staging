'use strict';
// Existing app + frozen registration engine. HTTP/Auth are synthetic; no DB.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const R=require('./registration12.cjs'),{FILES,previewHtml}=require('./trainer_directory_preview.cjs');
const root=path.resolve(__dirname,'../..'),uid=n=>'13000000-0000-4000-8000-'+String(n).padStart(12,'0');
function fixtureView(account){
 let state=R.initial(account==='member2'?'lb':'normal');
 if(account!=='empty'){
  let input=structuredClone(R.view(state).draft);
  input.sets[0].load.value=0;input.sets[0].reps=0;input.sets[0].rir=0;input.sets[0].rpe=null;
  input.sets[1].load.value=null;input.sets[1].reps=null;input.sets[1].rir=null;input.sets[1].rpe=null;input.sets[1].completed=false;
  input.sets[2].quality='disputed';input.sets.pop();
  state=R.transition(state,{action:'register12',data:{input}});
  input=structuredClone(R.view(state).draft);input.sets[0].load.value=account==='member2'?77:66;input.sets[0].reps=9;
  state=R.transition(state,{action:'register12',data:{input}});
 }
 if(account==='revoked')state=R.transition(state,{action:'revoke',data:{}});
 const visible=R.view(state);
 // Deliberately malformed metadata only for the explicit error fixture. All
 // ordinary fixtures above are produced by actual frozen pure transitions.
 const view=structuredClone(visible);if(account==='invalid')view.registrations[0].source_hash='0'.repeat(64);
 const actor=account==='member2'?uid(2):uid(1);
 return {actor,workspace:account==='member2'?uid(102):uid(101),role:'member',version:state.revision,
  capabilities:{registration12:true,journey12:false,full_day21:false},state:view,durable:false,hosted:false};
}
const assets=new Map(FILES.map(name=>['/'+name,path.join(__dirname,name)]));
assets.set('/',path.join(__dirname,'ui.html'));assets.set('/workout-model.js',path.join(root,'assets/training-workout-model.js'));assets.set('/brand.png',path.join(root,'assets/fit-met-zorge-logo-cropped.png'));
function createServer(){
 const server=http.createServer(async(req,res)=>{
  const reply=(status,value,headers={})=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store',...headers});res.end(JSON.stringify(value));};
  try{
   const host='127.0.0.1:'+server.address().port;
   if(req.headers.host!==host||req.method==='POST'&&req.headers.origin!=='http://'+host)return reply(403,{code:'fixture_origin'});
   if(req.url==='/api/login'){
    if(req.method!=='POST')return reply(405,{code:'fixture_method'});
    let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>2048)return reply(400,{code:'fixture_size'});}
    const body=JSON.parse(raw),account=['member','member2','empty','invalid','revoked'].find(name=>body.email===name+'@example.invalid');
    if(!account||body.password!=='fixture-only')return reply(401,{code:'login_required'});
    return reply(200,{}, {'Set-Cookie':'history_fixture='+account+'; Path=/; HttpOnly; SameSite=Strict'});
   }
   if(req.url==='/api/logout')return req.method==='POST'?reply(200,{}, {'Set-Cookie':'history_fixture=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict'}):reply(405,{code:'fixture_method'});
   if(req.url==='/api/today'){
    if(req.method!=='GET')return reply(405,{code:'fixture_method'});
    const account=/(?:^|; )history_fixture=(member2|member|empty|invalid|revoked)(?:;|$)/.exec(req.headers.cookie||'')?.[1];
    return account?reply(200,{csrf:'synthetic-history-csrf',views:[fixtureView(account)]}):reply(401,{code:'login_required'});
   }
   if(req.url==='/api/action')return reply(403,{code:'fixture_read_only'});
   if(req.method!=='GET')return reply(405,{code:'fixture_method'});
   const file=assets.get(req.url);if(!file)return reply(404,{code:'route'});
   let raw=fs.readFileSync(file);if(file===assets.get('/'))raw=Buffer.from(previewHtml(raw.toString()).replace('trainer@example.invalid','member@example.invalid'));
   res.writeHead(200,{'Content-Type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'}[path.extname(file)],'Cache-Control':'no-store','Content-Security-Policy':"connect-src 'self'; img-src 'self'; object-src 'none'; frame-src 'none'"});res.end(raw);
  }catch(_){if(!res.headersSent)reply(400,{code:'fixture_request'});else res.end();}
 });
 return server;
}
module.exports={fixtureView,createServer};
if(require.main===module){
 const args=process.argv.slice(2),match=args.length===1&&/^--port=(\d+)$/.exec(args[0]),port=match?Number(match[1]):NaN;
 if(!Number.isSafeInteger(port)||port<1024||port>65535)throw Error('explicit_loopback_port_required');
 const server=createServer();server.requestTimeout=5000;server.headersTimeout=5000;
 server.on('error',()=>{console.error('preview_start_failed');process.exitCode=1;});
 server.listen(port,'127.0.0.1',()=>console.log(JSON.stringify({url:'http://127.0.0.1:'+port,scope:'simulated_HTTP_Auth_read_only',database:false,full_day21:false,stop:'Ctrl+C'})));
 const stop=()=>{server.close();server.closeAllConnections();};process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
