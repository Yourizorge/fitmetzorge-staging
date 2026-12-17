'use strict';
// Long-lived twin of worker.cjs for the durable LOCAL app only (durable_speed.py):
// the same operations and reply shape, but one JSON request per line on stdin and
// one JSON reply per line on stdout, so the app does not start Node for every read.
// worker.cjs stays the one-shot reference; test_durable_speed.py checks both agree.
const D=require('./domain.cjs');
const R=require('./registration12.cjs');
const W=require('./workout12.cjs');
const A=require('./account_center.cjs');
const MAX=10*1024*1024;
function run(p){
 const value=p.op==='reminders'?D.reminders(p.state):p.op==='access'?A.access(p.source,p.now):p.op==='workout12_view'?W.view(p.state):p.op==='workout12_transition'?W.transition(p.state,p.request):p.op==='registration_initial'?R.initial(p.scenario):p.op==='registration_view'?R.view(p.state):
  p.op==='registration_transition'?R.transition(p.state,p.request):p.op==='initial'?D.initial(p.route):p.op==='view'?D.view(p.state):
  p.op==='transition'?D.transition(p.state,p.request,p.role):null;
 if(value===null)throw Error('operation');
 return value;
}
function reply(line){
 try{return JSON.stringify({ok:true,value:run(JSON.parse(line))});}
 catch(e){const code=/^(missing|not_applicable):[a-zA-Z]+$/.test(e.message)?e.message.replace(':','_'):e.message;return JSON.stringify({ok:false,code:/^[a-zA-Z_]+$/.test(code)?code:'domain_error'});}
}
let buf='';
process.stdin.setEncoding('utf8');
process.stdin.on('data',chunk=>{
 buf+=chunk;
 if(buf.length>MAX*2)process.exit(2);
 let i;
 while((i=buf.indexOf('\n'))>=0){const line=buf.slice(0,i);buf=buf.slice(i+1);if(line.trim())process.stdout.write(reply(line)+'\n');}
});
process.stdin.on('end',()=>process.exit(0));
