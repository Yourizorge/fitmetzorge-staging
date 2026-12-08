'use strict';
// The same candidate UI/domain, opt-in read-only modules and feedback. Memory only.
const {createServer}=require('./meal_moment_preview.cjs');
if(require.main===module){
 const match=process.argv.length===3&&/^--port=(\d+)$/.exec(process.argv[2]),port=match?Number(match[1]):NaN;
 if(!Number.isSafeInteger(port)||port<1024||port>65535)throw Error('explicit_loopback_port_required');
 const server=createServer('cohesion',{extensions:true});
 server.requestTimeout=5000;server.headersTimeout=5000;
 server.on('error',()=>{console.error('preview_start_failed');process.exitCode=1;});
 server.listen(port,'127.0.0.1',()=>console.log(JSON.stringify({url:'http://127.0.0.1:'+port,scope:'same_candidate_synthetic_HTTP_Auth_memory',database:false,durable:false,hosted:false,full_day21:false})));
 const stop=()=>{server.closeAllConnections();server.close();};process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
