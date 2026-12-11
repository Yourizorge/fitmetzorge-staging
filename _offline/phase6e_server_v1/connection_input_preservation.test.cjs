'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8'),queue=fs.readFileSync(path.join(__dirname,'queue_ui.js'),'utf8');
const start=source.includes('function captureConnectionRead(')?source.indexOf('function captureConnectionRead('):source.indexOf('globalThis.FMZCheckConnection='),
 code=source.slice(start,source.indexOf('\nfunction error(',start))+'\n'+
 source.slice(source.indexOf('async function refresh('),source.indexOf('\nasync function submitRequest('))+'\n'+
 queue.slice(queue.indexOf('function acceptRecoveryReadAccess('),queue.indexOf('globalThis.FMZQueueSession'));
function harness(){
 const field={type:'number',value:'7',checked:false,validity:{badInput:false},isConnected:true},fields=[field],messages=[],calls=[];
 const before={actor:'member',workspace:'one',role:'member',version:1,capabilities:{registration12:false},state:{consent:true}},after=structuredClone(before);after.version=2;
 const state={renders:0,epoch:1,meal:null,project:null,response:()=>({views:[after],csrf:'new-csrf'})};
 const nodes=new Map();const $=id=>{if(!nodes.has(id))nodes.set(id,{value:'',querySelectorAll:()=>fields,replaceChildren(){fields.length=0;},hidden:false});return nodes.get(id);};
 const c=vm.createContext({document:{body:{dataset:{}},documentElement:{}},$,current:before,views:[before],csrf:'old-csrf',tab:'recovery',language:0,busy:false,authInFlight:false,pendingRequest:null,
  mealMoment:{snapshot:()=>state.meal},uiSessionEpoch:()=>state.epoch,checkUiSession:epoch=>{if(epoch!==state.epoch)throw Object.assign(Error('stale'),{staleSession:true});},
  FMZPanels:{recoveryWords:{unavailable:['unavailable','unavailable','unavailable']}},FMZReminderProjection:{valid:async()=>state.project?state.project():true},
  message:(...args)=>messages.push(args),api:async name=>{a.equal(name,'today');calls.push(name);return state.response();},
  render:()=>{state.renders++;field.value='server-rendered';}
 });
 vm.runInContext(code,c);
 const hold=()=>{let release;state.response=()=>new Promise(r=>release=r);return body=>release(body||{views:[after],csrf:'new-csrf'});};
 return {c,state,field,fields,before,after,calls,messages,hold,check:()=>c.FMZCheckConnection()};
}
test('in-flight typing survives manual connection read and preserves original view/csrf',async()=>{
 const h=harness(),release=h.hold(),work=h.check();h.field.value='8';release();
 a.equal(await work,'input_retained');a.equal(h.field.value,'8');a.equal(h.c.current,h.before);a.equal(h.c.csrf,'old-csrf');a.equal(h.state.renders,0);a.equal(h.calls.length,1);a.equal(h.c.busy,false);
});
test('unchanged form adopts explicit read; existing reviewed discard remains possible',async()=>{
 const h=harness();h.field.value='already-reviewed-input';a.equal(await h.check(),true);a.equal(h.c.current,h.after);a.equal(h.state.renders,1);a.equal(h.c.csrf,'new-csrf');
});
for(const kind of ['checkbox','select','invalid','textarea','new_node','replaced_node','pending','meal'])test('in-flight '+kind+' is retained without POST',async()=>{
 const h=harness(),release=h.hold(),work=h.check();
 if(kind==='checkbox')h.field.checked=true;
 else if(kind==='select')h.field.options=[{value:'a',selected:false},{value:'b',selected:true}];
 else if(kind==='invalid')h.field.validity.badInput=true;
 else if(kind==='textarea')h.field.value='new\nnotes';
 else if(kind==='new_node')h.fields.push({...h.field});
 else if(kind==='replaced_node')h.fields[0]={...h.field};
 else if(kind==='pending')h.c.pendingRequest={request_id:'unchanged-original-required'};
 else h.state.meal={phase:'editing',value:'18:00'};
 release();a.equal(await work,'input_retained');a.equal(h.c.current,h.before);a.equal(h.state.renders,0);a.deepEqual(h.calls,['today']);
});
test('input changed during asynchronous projection validation is also retained',async()=>{
 const h=harness();h.after.reminders={};let release,entered;const started=new Promise(r=>entered=r);
 h.state.project=()=>{entered();return new Promise(r=>release=r);};const work=h.check();await started;h.field.value='9';release(true);
 a.equal(await work,'input_retained');a.equal(h.c.current,h.before);a.equal(h.state.renders,0);
});
for(const kind of ['workspace','actor','view','tab','in_place_version'])test('late response after '+kind+' change cannot adopt or wipe the selected view',async()=>{
 const h=harness(),release=h.hold(),work=h.check();
 if(kind==='tab')h.c.tab='nutrition';
 else if(kind==='in_place_version')h.before.version++;
 else h.c.current={...h.before,...(kind==='workspace'?{workspace:'two'}:kind==='actor'?{actor:'other'}:{})};
 const selected=h.c.current;h.field.value='keep';release();a.equal(await work,'view_changed');a.equal(h.c.current,selected);a.equal(h.state.renders,0);a.equal(h.field.value,'keep');
});
test('new epoch keeps newer busy flag and rejects old completion',async()=>{
 const h=harness(),release=h.hold(),work=h.check();h.state.epoch++;h.c.current={...h.before,actor:'new'};h.c.busy=true;release();
 await a.rejects(work,e=>e.staleSession);a.equal(h.c.current.actor,'new');a.equal(h.c.busy,true);a.equal(h.state.renders,0);
});
for(const kind of ['revoked','missing'])test('fresh '+kind+' access takes precedence over new input',async()=>{
 const h=harness(),release=h.hold(),work=h.check();h.field.value='new';const revoked={...h.after,state:{consent:false}};
 release({views:kind==='missing'?[]:[revoked],csrf:'denied-csrf'});a.equal(await work,'access_lost');a.equal(h.c.current,kind==='missing'?null:revoked);a.equal(h.state.renders,1);
});
test('foreign actor companion response cannot be adopted even with an allowed current member',async()=>{
 const h=harness();h.state.response=()=>({views:[h.after,{...h.after,actor:'foreign',workspace:'private'}]});
 a.equal(await h.check(),'view_changed');a.equal(h.c.current,h.before);a.equal(h.state.renders,0);
});
test('original transport error preserved; next explicit unchanged read works',async()=>{
 const h=harness(),error=Error('original');h.state.response=()=>{throw error;};await a.rejects(h.check(),e=>e===error);
 a.equal(h.field.value,'7');a.equal(h.c.current,h.before);a.equal(h.c.busy,false);
 h.state.response=()=>({views:[h.after],csrf:'new'});a.equal(await h.check(),true);a.equal(h.calls.length,2);
});
test('busy and Auth block without extra read; double click is single flight',async()=>{
 const h=harness();h.c.busy=true;a.equal(await h.check(),false);h.c.busy=false;h.c.authInFlight=true;a.equal(await h.check(),false);h.c.authInFlight=false;
 a.equal(h.calls.length,0);const release=h.hold(),work=h.check();a.equal(await h.check(),false);a.equal(h.calls.length,1);release();await work;
});
