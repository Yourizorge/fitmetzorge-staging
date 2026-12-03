'use strict';
// Interactive HTTP/Auth fixture only. No DB, persistence, real identities or AI.
// Main: node trainer_directory_preview.cjs --port=18772 ; stop with Ctrl+C.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const D=require('./domain.cjs');
const ROOT=path.resolve(__dirname,'../..');
const FILES=['ui.html','ui.js','ui.css','display.js','panels.js','progress_view.js','training_edit_review.js','training_edit_ui.js','restore_review.js','restore_ui.js','plan_apply_review.js','plan_apply_ui.js','reminder_projection.js','reminder_review.js','reminder_ui.js','draft_queue.js','draft_review.js','connection_status.js','queue_ui.js','account_center.js','offline_shell.js','offline_shell.html','offline_shell.css','offline_sw.js'];
const assets=new Map(FILES.map(name=>['/'+name,path.join(__dirname,name)]));
require('./candidate_assets.cjs').mount(assets);
assets.set('/',path.join(__dirname,'ui.html'));assets.set('/workout-model.js',path.join(ROOT,'assets/training-workout-model.js'));assets.set('/brand.png',path.join(ROOT,'assets/fit-met-zorge-logo-cropped.png'));
const uid=n=>'12000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actorA=uid(90),actorB=uid(91);
function previewHtml(html){
 if(!html.includes('</head>')||!html.includes('<body>'))throw Error('preview_template');
 const style='<style id="trainer-preview-style">body #boundary{display:none!important}.trainer-preview-banner{max-width:1040px;margin:12px auto;padding:16px;border:3px solid var(--warn);background:var(--surface);color:var(--fg);overflow-wrap:anywhere}.trainer-preview-banner [lang]{display:none}html[lang=nl] .trainer-preview-banner [lang=nl],html[lang=en] .trainer-preview-banner [lang=en],html[lang=de] .trainer-preview-banner [lang=de]{display:block}</style>';
 const banner='<aside class="trainer-preview-banner" role="note"><p lang="nl"><strong>Synthetische preview — geen database, geen opslag.</strong><br>HTTP en aanmelden zijn gesimuleerd. Dit zijn geen echte ledengegevens.</p><p lang="en"><strong>Synthetic preview — no database, no saving.</strong><br>HTTP and sign-in are simulated. No real member data.</p><p lang="de"><strong>Synthetische Vorschau — keine Datenbank, keine Speicherung.</strong><br>HTTP und Anmeldung sind simuliert. Keine echten Mitgliederdaten.</p><p class="small">trainer@example.invalid / fixture-only · Stop: Ctrl+C</p></aside>';
 return html.replace('</head>',style+'</head>').replace('<body>','<body>'+banner);
}
function fixtureViews(account){
 if(account==='empty')return [];
 const actor=account==='trainer'?actorA:actorB;
 const active={version:1,training:{sessions:[]},nutrition:{meals:[]},cadence:{option:'synthetic',at:'09:00'}};
 const row=(n,review,route='A')=>({workspace:uid(n),actor,role:'trainer',version:3,
  capabilities:{registration12:false,full_day21:false},durable:false,hosted:false,
  state:{route,active:structuredClone(active),review:review===null?null:{id:'synthetic-'+n,kind:'checkin',rule:{fixture:true},target:structuredClone(active),...review},status:'synthetic',reason:'none'}});
 if(account==='trainer2')return [row(201,null,'A')];
 return [row(101,{member:true,trainer:false}),row(102,{member:false,trainer:false}),row(103,{member:true,trainer:true}),row(104,null),row(105,{}),{...row(106,null,'B'),role:'member',state:D.view(D.initial('B'))}];
}
function createServer(){
 const server=http.createServer(async(req,res)=>{
  const reply=(status,value,headers={})=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store',...headers});res.end(JSON.stringify(value));};
  try{
   const host='127.0.0.1:'+server.address().port;
   if(req.headers.host!==host||req.method==='POST'&&req.headers.origin!=='http://'+host)return reply(403,{code:'fixture_origin'});
   if(req.method!=='GET'&&req.method!=='POST')return reply(405,{code:'fixture_method'});
   if(req.url==='/api/login'){
    if(req.method!=='POST')return reply(405,{code:'fixture_method'});
    let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>2048)return reply(400,{code:'fixture_size'});}
    const body=JSON.parse(raw),account=['trainer','trainer2','empty'].find(name=>body.email===name+'@example.invalid');
    if(!account||body.password!=='fixture-only')return reply(401,{code:'login_required'});
    return reply(200,{}, {'Set-Cookie':'directory_fixture='+account+'; Path=/; HttpOnly; SameSite=Strict'});
   }
   if(req.url==='/api/logout')return req.method==='POST'?reply(200,{}, {'Set-Cookie':'directory_fixture=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict'}):reply(405,{code:'fixture_method'});
   if(req.url==='/api/today'){
    if(req.method!=='GET')return reply(405,{code:'fixture_method'});
    const account=/(?:^|; )directory_fixture=(trainer2|trainer|empty)(?:;|$)/.exec(req.headers.cookie||'')?.[1];
    return account?reply(200,{csrf:'synthetic-directory-csrf',views:fixtureViews(account)}):reply(401,{code:'login_required'});
   }
   // Opening a real proposal uses the actual UI. Every mutation is denied.
   if(req.url==='/api/action')return reply(403,{code:'fixture_read_only'});
   if(req.method!=='GET')return reply(405,{code:'fixture_method'});
   const file=assets.get(req.url);if(!file)return reply(404,{code:'route'});
   const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'}[path.extname(file)];
   let raw=fs.readFileSync(file);
   if(file===assets.get('/'))raw=Buffer.from(previewHtml(raw.toString()));
   res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store','Content-Security-Policy':"connect-src 'self'; img-src 'self'; object-src 'none'; frame-src 'none'"});res.end(raw);
  }catch(_){if(!res.headersSent)reply(400,{code:'fixture_request'});else res.end();}
 });
 return server;
}
module.exports={fixtureViews,FILES,createServer,previewHtml};
if(require.main===module){
 const args=process.argv.slice(2),match=args.length===1&&/^--port=(\d+)$/.exec(args[0]),port=match?Number(match[1]):NaN;
 if(!Number.isSafeInteger(port)||port<1024||port>65535)throw Error('explicit_loopback_port_required');
 const server=createServer();server.requestTimeout=5000;server.headersTimeout=5000;
 server.on('error',()=>{console.error('preview_start_failed');process.exitCode=1;});
 server.listen(port,'127.0.0.1',()=>console.log(JSON.stringify({url:'http://127.0.0.1:'+port,scope:'simulated_HTTP_Auth_read_only',database:false,full_day21:false,stop:'Ctrl+C'})));
 const stop=()=>{server.close();server.closeAllConnections();};process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
