'use strict';
// Read-only composition inside the EXISTING loopback HTTP/Auth fixture.
// The cookie account is simulated. These checks are not authenticated server proof.
const D=require('./domain.cjs'), N=require('./parallel_nutrition_v1/adapter.cjs');
const NF=require('./parallel_nutrition_v1/fixtures.cjs');
const T=require('./parallel_trainer_v1/projection.cjs');
const TF=require('./parallel_trainer_v1/fixtures.cjs');
const A=require('./parallel_access_v1/adapter.cjs'), E=require('./parallel_data_v1/request_plan.cjs');
const ASSETS=['reward_feedback.js','reward_feedback.css','nutrition_discovery_ui.js','nutrition_discovery_ui.css','trainer_detail_ui.js','trainer_detail_ui.css','account_tools_ui.js','account_tools_ui.css','reward_cabinet_ui.js','reward_cabinet_ui.css','body_progress_ui.js','body_progress_ui.css','nutrition_preferences_ui.js','nutrition_preferences_ui.css','workout_handoff.js','workout_handoff.css','recovery_history.js','recovery_history.css','startup_access.js','decision_review.js','decision_flow.js','decision_flow.css','youri_ai_v1/ui.js','youri_ai_v1/ui.css',
 'youri_ai_v1/onboarding_ui.js','youri_ai_v1/onboarding.css', // Youri AI onboarding intake (claude/youri-intake)
 'youri_ai_v1/notify_ui.js','youri_ai_v1/notify_ui.css', // Youri AI notifications (claude/youri-meldingen)
 'product_extensions_ui.js'];
// Youri AI slice 1 (youri_ai_v1/): one sidecar per model, approved avatar asset.
const Y=require('./youri_ai_v1/sidecar.cjs'),YF=require('./youri_ai_v1/fixtures.cjs');
const YD=require('./youri_ai_v1/day_sidecar.cjs'); // Youri AI day coaching (OB-5..OB-10)
// Youri AI notifications (youri_ai_v1/notify_*): memory store in the preview,
// push service worker served from its own scope /youri-push/.
const YN=require('./youri_ai_v1/notify_service.cjs'),YN_PUSH=YN.pushConfig();
const STATIC=Object.freeze({'/youri-ai-avatar.webp':require('node:path').resolve(__dirname,'../../assets/youri-ai-avatar-3d-v3-256.webp'),
 '/youri-push/sw.js':require('node:path').resolve(__dirname,'youri_ai_v1/push_sw.js')});
function youriBadges(model){
 // Milestones read the existing synthetic reward sidecar of this model, if any.
 return (account,v)=>{const r=require('./product_rewards.cjs').forModel?.(model);if(!r)return [];
  return r.perform(account,{workspace:v.workspace,version:v.version,operation:'rewards_read',input:{}}).badges;};
}
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
function html(raw){return raw.replace('</head>',ASSETS.filter(x=>x.endsWith('.css')).map(x=>`<link rel="stylesheet" href="/${x}">`).join('')+'</head>').replace('</body>',ASSETS.filter(x=>x.endsWith('.js')).map(x=>`<script src="/${x}"></script>`).join('')+'</body>');}
function read(model,account,body){
 if(!model.accounts.includes(account))throw Error('login_required');
 if(!exact(body,['workspace','version','operation','input']))throw Error('fixture_request');
 if(Y.OPS.includes(body.operation))return Y.forModel(model).read(account,body);
 // Youri AI day coaching (youri_ai_v1/day_sidecar.cjs): short/light/substitute/missed + registration + trainer notes.
 if(YD.OPS.includes(body.operation))return YD.forModel(model).read(account,body);
 // Youri AI onboarding intake (claude/youri-intake): stateless, read-only proposals.
 const YO=require('./youri_ai_v1/onboarding_sidecar.cjs');
 if(YO.OPS.includes(body.operation))return YO.forModel(model).read(account,body);
 if(YN.OPS.includes(body.operation))return YN.forModel(model,{entitlementFor:YF.entitlementFor,badgesFor:youriBadges(model),push:YN_PUSH}).handle(account,body);
 const v=model.views(account).find(x=>x.workspace===body.workspace);
 if(!v||v.version!==body.version)throw Error('version_conflict');
 const {operation,input}=body;
 if(operation==='body_progress'){
  if(v.role!=='member'||v.capabilities.registration12||!exact(input,['unitSystem','language'])||!['metric','imperial'].includes(input.unitSystem)||!['nl','en','de'].includes(input.language))throw Error('fixture_scope');
  const B=require('./body_progress_v1/adapter.cjs'),F=require('./body_progress_v1/fixtures.cjs');
  // Explicit additional synthetic source, never real health/body records.
  const {source,expected}=F.fromView(v,{session:'fixture-'+account});
  return B.read(source,expected,input);
 }
 if(operation==='nutrition_preferences_bind'||operation==='nutrition_preferences_prepare'){
  if(v.role!=='member'||v.capabilities.registration12||v.state.route!=='B')throw Error('fixture_scope');
  const P=require('./nutrition_preferences_v1/adapter.cjs'),ctx={view:v,session:'fixture-'+account};
  if(operation==='nutrition_preferences_bind'&&exact(input,[]))return P.bind(ctx);
  if(operation==='nutrition_preferences_prepare'&&exact(input,['binding','selection']))return P.prepare(ctx,{actor:v.actor,workspace:v.workspace,session:ctx.session,binding:input.binding,selection:input.selection});
  throw Error('fixture_request');
 }
 if(operation.startsWith('nutrition_')){
  if(v.role!=='member'||v.capabilities.registration12||v.state.route!=='B')throw Error('fixture_scope');
  const ctx={view:v,session:'fixture-'+account,source:NF.syntheticSource(v)};
  const b=N.bind(ctx);
  if(operation==='nutrition_bind'){
   if(!exact(input,[]))throw Error('fixture_request');
   if(!b.ok)return b;
   const plan=v.state.review?.target||v.state.active;
   return {...b,destinations:plan.nutrition.meals.flatMap((m,meal)=>m.items.map((row,item)=>({meal,item,name:row.name,grams:row.grams,alternatives:row.alternatives}))) };
  }
  const identity={actor:v.actor,workspace:v.workspace,session:ctx.session,binding:input?.binding};
  if(operation==='nutrition_read'&&exact(input,['binding','mode','query','limit','offset']))return N.read(ctx,{...identity,mode:input.mode,query:input.query,limit:input.limit,offset:input.offset});
  if(operation==='nutrition_prepare'&&exact(input,['binding','selection']))return N.prepareEdit(ctx,{...identity,selection:input.selection});
  throw Error('fixture_request');
 }
 if(operation==='trainer_detail'){
  if(!exact(input,['language'])||!['nl','en','de'].includes(input.language)||v.role!=='trainer')throw Error('fixture_scope');
  const member=account==='trainer'?'routea':/^coach[1-6]$/.test(account)?account.replace('coach','trainee'):null;
  if(!member)throw Error('fixture_scope');
  const mv=model.view(member);if(mv.workspace!==v.workspace)throw Error('fixture_scope');
  const f=TF.fromViews(v,mv);
  // Revocation in the shared pure domain must prevent the fixture projection too.
  if(mv.state.consent!==true)f.current.consent.status='revoked';
  return T.project(f.snapshot,f.current,input.language);
 }
 if(operation==='access'){
  if(!exact(input,[]))throw Error('fixture_request');
  // No grant issuer exists in this candidate. Missing never means Free.
  // Only the explicit synthetic Youri AI fixture accounts carry a source, so
  // Account and Youri AI show the same projection.
  const f=YF.entitlementFor(account,v);
  return A.project({envelope:f?f.envelope:null,expected:f?f.expected:null,now:v.state.clock,preferences:null});
 }
 if(operation==='export_preview'){
  if(!exact(input,['selection'])||v.role!=='member')throw Error('fixture_scope');
  const now=Date.now(),s=v.state,subject='synthetic-'+v.actor,revision=v.version+1;
  const resources=[];
  // Inventory revision is one-based, the domain revision is zero-based. The
  // caller still binds the original workspace/domain version on every request.
  const add=(category,name,rows)=>{if(Array.isArray(rows))resources.push({id:'synthetic-'+name,subject,category,revision,count:rows.length,snapshot_sha256:D.hash(rows)});};
  if(v.capabilities.registration12){add('training','registration-history',s.registrations);}
  else{add('plans','plan-history',s.history);add('recovery','recovery-records',s.recovery?.rows);if(s.preferences)add('preferences','preferences',[s.preferences]);}
  // No nutrition-consumption inventory: full day21 stays off. Missing is explicit.
  return E.planExport({synthetic_only:true,subject,revision,generated_at:now,expires_at:now+60000,resources},
   {synthetic_only:true,actor:subject,subject,revision,session_expires:now+60000,can_export:true},input.selection,now);
 }
 throw Error('fixture_scope');
}
module.exports={ASSETS,STATIC,html,read,youriBadges};
