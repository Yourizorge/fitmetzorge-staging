'use strict';
// Storage contract for billing_v1 (LOCAL durable app). One JSON document per
// actor plus two global indexes: processed Stripe event ids (idempotency) and
// Stripe customer -> actor. The owner's own data (coupons) lives in OWNER_DOC.
//
// The mutation contract and its pure apply() live HERE only. The PostgreSQL
// driver (billing_v1/billing_store.py, reached over the backend's private stdin pipe)
// stores the resulting document with an optimistic revision check in ONE
// transaction, together with the new event ids and customer ids.
const R=require('./rules.cjs'),{herstelDoc}=require('./herstel_tekst.cjs');
const OWNER_DOC='__owner__';
const fail=code=>{throw Error(code);};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>=946684800000&&x<4133980800000;
const str=(x,max)=>typeof x==='string'&&x.length<=max;
const STATUSES=['incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused'];
const LIMITS=Object.freeze({subscriptions:50,grants:50,consents:200,requests:50,mails:500,sessions:50,coupons:500,credits:200,extensions:200,ai_packs:100,ai_usage:24,pt_codes:500,pt_attempts:10,pt_invites:20,store_subs:50,day_bank:200,gift_codes:500});
const KEYS={
 subscription:['stripe_id','customer','plan','interval','status','period_start','period_end','cancel_at_period_end','cancel_at','first_paid_at','promo','amount_paid'],
 grant:['id','kind','tier','start','end','revoked','reason'],
 consent:['id','kind','text_version','at','session'],
 request:['id','kind','goal','days','note','status','at'],
 mail:['id','kind','to','subject','body','at'],
 session:['id','plan','interval','status','url','at'],
 coupon:['code','percent_off','amount_off','duration','months','max_redemptions','expires_at','plans','active','stripe_coupon','stripe_promo','at'],
 // PT-code (owner doc): only sha256 of the normalised code is stored; 30 days valid, used once.
 pt_code:['id','hash','label','package','created','expires','used_by','used_at','revoked'],
 // PT-uitnodiging (member doc): Youri invites, only the member's own yes makes him a PT client.
 pt_invite:['id','at','status','answered_at'],
 // Winkelabonnement (winkel_v1): alleen na controle bij Apple/Google op de server. id = 'apple:<originalTransactionId>' of 'google:<sha256 van purchaseToken>'.
 // Gratis dagen (dagen.cjs): spaarpot van het lid en de cadeaucodes van Youri (eigenaarsdocument).
 bank:['id','source','tier','days','at','status','started_at'],
 gift_code:['code','tier','days','max','expires_at','active','at','used'],
 store_sub:['id','store','product','plan','interval','status','period_end','auto_renew','first_at','environment']
};
// bought_at en paid (betaalde periodes) komen alleen van Apple.
const storeSub=r=>{if(!r||typeof r!=='object')return false;const {bought_at,paid=[],...base}=r;
 return exact(base,KEYS.store_sub)&&(bought_at===undefined||ms(bought_at))&&Array.isArray(paid)&&paid.length<=60&&paid.every(x=>Array.isArray(x)&&x.length===2&&ms(x[0])&&ms(x[1])&&x[1]>x[0]);};
const ptPackage=p=>p===null||exact(p,['text','price','cycle'])&&typeof p.text==='string'&&p.text.trim().length>=1&&p.text.length<=120
 &&Number.isSafeInteger(p.price)&&p.price>=1&&p.price<=100000000&&['4w','month'].includes(p.cycle);

function empty(){return {...R.emptyState(),sessions:[],coupons:[],credits:[],credit_used:0,extensions:[],ai_usage:[],ai_packs:[],ai_limit:null,pt_codes:[],pt_attempts:[],pt_invites:[],store_subs:[],day_bank:[],gift_codes:[]};}
const MONTH=/^\d{4}-(0[1-9]|1[0-2])$/,count=(x,max)=>Number.isSafeInteger(x)&&x>=0&&x<=max;

function check(m){
 if(!m||typeof m!=='object')fail('mutation_invalid');
 const r=m.record;
 const ok=(()=>{switch(m.op){
  case 'customer_put':return exact(m,['op','customer'])&&id(m.customer);
  // Stripe sandbox: replace a customer the payment provider does not know (simulator left-over).
  case 'customer_replace':return exact(m,['op','customer','previous'])&&id(m.customer)&&id(m.previous)&&m.customer!==m.previous;
  case 'trial_put':return exact(m,['op','start'])&&ms(m.start);
  case 'store_sub_put':return exact(m,['op','record'])&&storeSub(r)&&/^(apple|google):[A-Za-z0-9._-]{1,120}$/.test(r.id)&&['apple','google'].includes(r.store)&&r.id.startsWith(r.store+':')
   &&/^[a-z0-9_.]{1,64}$/.test(r.product)&&['pro','ai'].includes(r.plan)&&['month','year'].includes(r.interval)&&['active','grace','expired','revoked'].includes(r.status)
   &&ms(r.period_end)&&typeof r.auto_renew==='boolean'&&ms(r.first_at)&&['production','sandbox'].includes(r.environment);
  case 'bank_put':return exact(m,['op','record'])&&exact(r,KEYS.bank)&&id(r.id)&&['code','loyalty','referral'].includes(r.source)&&['pro','ai'].includes(r.tier)
   &&Number.isSafeInteger(r.days)&&r.days>=1&&r.days<=90&&ms(r.at)&&r.status==='saved'&&r.started_at===null;
  case 'bank_pause':return exact(m,['op','id','days'])&&id(m.id)&&Number.isSafeInteger(m.days)&&m.days>=1&&m.days<=90;
  case 'bank_start':case 'bank_revoke':return exact(m,['op','id','at'])&&id(m.id)&&ms(m.at);
  case 'gift_code_put':return exact(m,['op','record'])&&exact(r,KEYS.gift_code)&&/^[A-Z0-9]{3,20}$/.test(r.code)&&['pro','ai'].includes(r.tier)&&Number.isSafeInteger(r.days)&&r.days>=1&&r.days<=90
   &&Number.isSafeInteger(r.max)&&r.max>=1&&r.max<=1000&&(r.expires_at===null||ms(r.expires_at))&&r.active===true&&ms(r.at)&&Array.isArray(r.used)&&r.used.length===0;
  case 'gift_code_status':return exact(m,['op','code','active'])&&typeof m.code==='string'&&typeof m.active==='boolean';
  case 'gift_code_use':return exact(m,['op','code','actor','at'])&&typeof m.code==='string'&&id(m.actor)&&ms(m.at);
  case 'subscription_put':return exact(m,['op','record'])&&exact(r,KEYS.subscription)&&id(r.stripe_id)&&id(r.customer)&&['pro','ai'].includes(r.plan)&&['month','year'].includes(r.interval)
   &&STATUSES.includes(r.status)&&ms(r.period_start)&&ms(r.period_end)&&typeof r.cancel_at_period_end==='boolean'&&(r.cancel_at===null||ms(r.cancel_at))&&(r.first_paid_at===null||ms(r.first_paid_at))&&(r.promo===null||/^[A-Z0-9]{3,20}$/.test(r.promo))&&(r.amount_paid===null||Number.isSafeInteger(r.amount_paid)&&r.amount_paid>=0);
  // LOCAL test only (owner 'Testen'): age every stored time by ms, so the real clock moves 'forward'.
  case 'sim_shift':return exact(m,['op','ms'])&&Number.isSafeInteger(m.ms)&&m.ms>0&&m.ms<=400*86400000;
  case 'grant_put':return exact(m,['op','record'])&&exact(r,KEYS.grant)&&id(r.id)&&['complimentary','personal_coaching','referral'].includes(r.kind)&&['pro','ai'].includes(r.tier)
   &&ms(r.start)&&(r.end===null||ms(r.end)&&r.end>r.start)&&r.revoked===false&&str(r.reason,500);
  case 'grant_revoke':return exact(m,['op','id','at'])&&id(m.id)&&ms(m.at);
  case 'consent_put':return exact(m,['op','record'])&&exact(r,KEYS.consent)&&id(r.id)&&['immediate_start'].includes(r.kind)&&id(r.text_version)&&ms(r.at)&&id(r.session);
  case 'event_seen':return exact(m,['op','event_id'])&&id(m.event_id);
  case 'request_put':return exact(m,['op','record'])&&exact(r,KEYS.request)&&id(r.id)&&r.kind==='pt'&&str(r.goal,300)&&Array.isArray(r.days)&&r.days.length<=7&&r.days.every(d=>['ma','di','wo','do','vr','za','zo'].includes(d))
   &&str(r.note,1000)&&r.status==='open'&&ms(r.at);
  case 'request_status':return exact(m,['op','id','status','at'])&&id(m.id)&&['accepted','rejected'].includes(m.status)&&ms(m.at);
  // lang (optional): the member's language; only mails with it are e-mailed (billing_v1/mailer.cjs), older ones stay in the app.
  case 'mail_put':return exact(m,['op','record'])&&(exact(r,KEYS.mail)||exact(r,[...KEYS.mail,'lang'])&&['nl','en','de'].includes(r.lang))&&id(r.id)&&id(r.kind)&&['owner','member'].includes(r.to)&&str(r.subject,200)&&str(r.body,4000)&&ms(r.at);
  // E-mail delivery of one stored mail (mailer.cjs): claimed ('sending') before the send, so a mail goes out at most once.
  case 'mail_status':return exact(m,['op','id','status','at'])&&id(m.id)&&['sending','sent','failed','skipped'].includes(m.status)&&ms(m.at);
  case 'session_put':return exact(m,['op','record'])&&exact(r,KEYS.session)&&id(r.id)&&['pro','ai'].includes(r.plan)&&['month','year'].includes(r.interval)&&['open','complete','expired'].includes(r.status)&&str(r.url,500)&&ms(r.at);
  case 'session_status':return exact(m,['op','id','status'])&&id(m.id)&&['open','complete','expired'].includes(m.status);
  case 'coupon_put':return exact(m,['op','record'])&&exact(r,KEYS.coupon)&&/^[A-Z0-9]{3,20}$/.test(r.code)
   &&(Number.isInteger(r.percent_off)&&r.percent_off>=1&&r.percent_off<=100&&r.amount_off===null||r.percent_off===null&&Number.isInteger(r.amount_off)&&r.amount_off>0)
   &&['once','repeating','forever'].includes(r.duration)&&(r.duration==='repeating'?Number.isInteger(r.months)&&r.months>=1&&r.months<=36:r.months===null)
   &&(r.max_redemptions===null||Number.isInteger(r.max_redemptions)&&r.max_redemptions>=1)&&(r.expires_at===null||ms(r.expires_at))
   &&Array.isArray(r.plans)&&r.plans.length>0&&r.plans.every(p=>['pro','ai'].includes(p))&&typeof r.active==='boolean'&&id(r.stripe_coupon)&&id(r.stripe_promo)&&ms(r.at);
  case 'coupon_status':return exact(m,['op','code','active'])&&typeof m.code==='string'&&typeof m.active==='boolean';
  // growth_v1 rewards: credit on the next invoice (used part comes back via invoice.paid), period extension.
  case 'credit_put':return exact(m,['op','record'])&&exact(r,['id','cents','at'])&&id(r.id)&&Number.isSafeInteger(r.cents)&&r.cents>=1&&r.cents<=1000000&&ms(r.at);
  case 'credit_used_add':return exact(m,['op','cents'])&&Number.isSafeInteger(m.cents)&&m.cents>=1&&m.cents<=1000000;
  case 'extension_put':return exact(m,['op','record'])&&exact(r,['id','days','at'])&&id(r.id)&&Number.isSafeInteger(r.days)&&r.days>=1&&r.days<=366&&ms(r.at);
  // AI-tegoed (ai_tegoed_v1/rules.cjs): one AI action, the 80% warning, a bought pack, Youri's monthly number.
  case 'ai_use':return exact(m,['op','month','from_month','packs','cents'])&&MONTH.test(m.month)&&count(m.from_month,1000)&&count(m.cents,100000)
   &&Array.isArray(m.packs)&&m.packs.length<=20&&m.packs.every(p=>exact(p,['id','n'])&&id(p.id)&&count(p.n,1000)&&p.n>0)&&m.from_month+m.packs.reduce((n,p)=>n+p.n,0)>0;
  case 'ai_notice':case 'ai_gift':return exact(m,['op','month'])&&MONTH.test(m.month);
  // The real Claude cost of a month in millionths of a euro (tokens × price), next to the counted actions.
  case 'ai_cost':case 'ai_cost_youri':return exact(m,['op','month','micro'])&&MONTH.test(m.month)&&count(m.micro,100000000);
  case 'pt_invite_put':return exact(m,['op','record'])&&exact(r,KEYS.pt_invite)&&id(r.id)&&ms(r.at)&&r.status==='open'&&r.answered_at===null;
  case 'pt_invite_status':return exact(m,['op','id','status','at'])&&id(m.id)&&['accepted','declined','withdrawn'].includes(m.status)&&ms(m.at);
  case 'ai_pack_put':return exact(m,['op','record'])&&exact(r,['id','actions','used','at','expires_at','amount'])&&id(r.id)&&count(r.actions,10000)&&r.actions>0&&r.used===0
   &&ms(r.at)&&ms(r.expires_at)&&r.expires_at>r.at&&count(r.amount,1000000);
  case 'ai_limit_set':return exact(m,['op','limit'])&&(m.limit===null||count(m.limit,5000));
  case 'pt_code_put':return exact(m,['op','record'])&&exact(r,KEYS.pt_code)&&id(r.id)&&/^[0-9a-f]{64}$/.test(r.hash)&&typeof r.label==='string'&&r.label.trim().length>=1&&r.label.length<=80
   &&ptPackage(r.package)&&ms(r.created)&&ms(r.expires)&&r.expires>r.created&&r.used_by===null&&r.used_at===null&&r.revoked===false;
  case 'pt_code_use':return exact(m,['op','id','actor','at'])&&id(m.id)&&typeof m.actor==='string'&&m.actor.length>=1&&m.actor.length<=128&&ms(m.at);
  case 'pt_code_revoke':return exact(m,['op','id'])&&id(m.id);
  // A wrong PT-code try by this member (the last 10 are kept; 5 within an hour locks).
  case 'pt_attempt':return exact(m,['op','at'])&&ms(m.at);
  // AVG (privacy_v1): account deleted. Payments, subscriptions, grants and consent proof stay (7-year administration),
  // linked only to the anonymous account number; mails, PT requests, checkout links and invitations go.
  case 'privacy_strip':return exact(m,['op']);
  default:return false;
 }})();
 if(!ok)fail('mutation_invalid');
}

// Every absolute time in a document, moved back by ms (sim_shift).
function shift(s,ms){
 const back=x=>Number.isSafeInteger(x)?x-ms:x;
 if(s.trial)s.trial.start=back(s.trial.start);
 for(const x of s.subscriptions)for(const k of ['period_start','period_end','cancel_at','first_paid_at'])x[k]=back(x[k]);
 for(const x of s.grants){x.start=back(x.start);x.end=back(x.end);}
 for(const list of [s.consents,s.mails,s.sessions,s.requests,s.coupons,s.credits||[],s.extensions||[],s.ai_packs||[]])for(const x of list){x.at=back(x.at);if(x.delivery)x.delivery.at=back(x.delivery.at);if('decided_at' in x)x.decided_at=back(x.decided_at);if('expires_at' in x)x.expires_at=back(x.expires_at);}
 for(const x of s.day_bank||[]){x.at=back(x.at);x.started_at=back(x.started_at);}
 for(const c of s.gift_codes||[]){c.at=back(c.at);c.expires_at=back(c.expires_at);for(const u of c.used)u.at=back(u.at);}
 for(const c of s.pt_codes||[]){c.created=back(c.created);c.expires=back(c.expires);c.used_at=back(c.used_at);}
 s.pt_attempts=(s.pt_attempts||[]).map(back);
 for(const x of s.pt_invites||[]){x.at=back(x.at);x.answered_at=back(x.answered_at);}
}
const cap=(list,name)=>{if(list.length>=LIMITS[name])fail('store_capacity');};
// Pure: returns {state, events, customers}. Throws store_conflict on a broken invariant.
function apply(state,mutations){
 if(!Array.isArray(mutations)||!mutations.length||mutations.length>50)fail('mutation_invalid');
 const s=structuredClone(state),events=[],customers=[];
 for(const m of mutations){
  check(m);const r=m.record?structuredClone(m.record):null;
  switch(m.op){
   case 'customer_put':if(s.customer&&s.customer!==m.customer)fail('store_conflict');if(!s.customer){s.customer=m.customer;customers.push(m.customer);}break;
   case 'customer_replace':if(s.customer!==m.previous)fail('store_conflict');s.customer=m.customer;customers.push(m.customer);
    for(const x of s.subscriptions)if(x.customer===m.previous&&x.status!=='canceled')x.status='canceled';break;
   case 'privacy_strip':s.mails=[];s.requests=[];s.sessions=[];s.pt_invites=[];s.pt_attempts=[];break;
   case 'trial_put':if(s.trial)fail('store_conflict');s.trial={start:m.start};break;
   case 'store_sub_put':{s.store_subs||=[];const i=s.store_subs.findIndex(x=>x.id===r.id);if(i>=0)s.store_subs[i]=r;else{cap(s.store_subs,'store_subs');s.store_subs.push(r);}break;}
   case 'subscription_put':{const i=s.subscriptions.findIndex(x=>x.stripe_id===r.stripe_id);if(i>=0)s.subscriptions[i]=r;else{cap(s.subscriptions,'subscriptions');s.subscriptions.push(r);}break;}
   case 'grant_put':if(s.grants.some(g=>g.id===r.id))fail('store_conflict');cap(s.grants,'grants');s.grants.push(r);break;
   case 'grant_revoke':{const g=s.grants.find(x=>x.id===m.id);if(!g||g.revoked)fail('store_conflict');g.revoked=true;g.end=g.end===null?m.at:Math.min(g.end,Math.max(m.at,g.start+1));break;}
   case 'bank_put':s.day_bank||=[];if(s.day_bank.some(x=>x.id===r.id))fail('store_conflict');cap(s.day_bank,'day_bank');s.day_bank.push(r);break;
   // Abonnement genomen terwijl gratis dagen liepen: de rest gaat terug in de spaarpot (dagen.cjs settle).
   case 'bank_pause':{const x=(s.day_bank||[]).find(y=>y.id===m.id),i=s.grants.findIndex(g=>g.id===m.id);if(!x||x.status!=='started'||i<0||s.grants[i].revoked||m.days>x.days)fail('store_conflict');
    s.grants.splice(i,1);x.status='saved';x.days=m.days;x.started_at=null;break;}
   case 'bank_start':case 'bank_revoke':{const x=(s.day_bank||[]).find(y=>y.id===m.id);if(!x||x.status!=='saved')fail('store_conflict');
    if(m.op==='bank_revoke')x.status='revoked';else{x.status='started';x.started_at=m.at;}break;}
   case 'gift_code_put':s.gift_codes||=[];if(s.gift_codes.some(c=>c.code===r.code))fail('store_conflict');cap(s.gift_codes,'gift_codes');s.gift_codes.push(r);break;
   case 'gift_code_status':{const c=(s.gift_codes||[]).find(x=>x.code===m.code);if(!c)fail('store_conflict');c.active=m.active;break;}
   case 'gift_code_use':{const c=(s.gift_codes||[]).find(x=>x.code===m.code);if(!c||!c.active||c.expires_at!==null&&m.at>=c.expires_at||c.used.length>=c.max||c.used.some(u=>u.actor===m.actor))fail('store_conflict');
    c.used.push({actor:m.actor,at:m.at});break;}
   case 'consent_put':cap(s.consents,'consents');s.consents.push(r);break;
   case 'event_seen':if(events.includes(m.event_id))fail('store_conflict');events.push(m.event_id);break;
   case 'request_put':if(s.requests.some(x=>x.id===r.id))fail('store_conflict');cap(s.requests,'requests');s.requests.push(r);break;
   case 'request_status':{const q=s.requests.find(x=>x.id===m.id);if(!q||q.status!=='open')fail('store_conflict');q.status=m.status;q.decided_at=m.at;break;}
   // The same id again (a webhook repeat, a retried action) adds nothing: never a second mail.
   case 'mail_put':if(s.mails.some(x=>x.id===r.id))break;cap(s.mails,'mails');s.mails.push(r);break;
   case 'mail_status':{const x=s.mails.find(y=>y.id===m.id);if(!x)fail('store_conflict');
    x.delivery={status:m.status,at:m.at,tries:(x.delivery?.tries||0)+(m.status==='failed'?1:0)};break;}
   case 'session_put':{const i=s.sessions.findIndex(x=>x.id===r.id);if(i>=0)s.sessions[i]=r;else{cap(s.sessions,'sessions');s.sessions.push(r);}break;}
   case 'session_status':{const x=s.sessions.find(y=>y.id===m.id);if(!x)fail('store_conflict');x.status=m.status;break;}
   case 'coupon_put':if(s.coupons.some(c=>c.code===r.code))fail('store_conflict');cap(s.coupons,'coupons');s.coupons.push(r);break;
   case 'coupon_status':{const c=s.coupons.find(x=>x.code===m.code);if(!c)fail('store_conflict');c.active=m.active;break;}
   case 'credit_put':s.credits=s.credits||[];if(s.credits.some(c=>c.id===r.id))fail('store_conflict');cap(s.credits,'credits');s.credits.push(r);break;
   case 'credit_used_add':s.credit_used=(s.credit_used||0)+m.cents;break;
   case 'extension_put':s.extensions=s.extensions||[];if(s.extensions.some(c=>c.id===r.id))fail('store_conflict');cap(s.extensions,'extensions');s.extensions.push(r);break;
   case 'ai_use':case 'ai_notice':case 'ai_gift':case 'ai_cost':case 'ai_cost_youri':{s.ai_usage=s.ai_usage||[];let u=s.ai_usage.find(x=>x.month===m.month);
    if(!u){u={month:m.month,used:0,actions:0,cents:0,notified:false};s.ai_usage.push(u);s.ai_usage.sort((a,b)=>a.month<b.month?-1:1);if(s.ai_usage.length>LIMITS.ai_usage)s.ai_usage.splice(0,s.ai_usage.length-LIMITS.ai_usage);}
    if(m.op==='ai_notice'){u.notified=true;break;}
    if(m.op==='ai_gift'){u.gifted=true;break;}
    if(m.op==='ai_cost'){u.real=(u.real||0)+m.micro;break;}
    if(m.op==='ai_cost_youri'){u.youri=(u.youri||0)+m.micro;break;} // Youri's own cost (weekupdate, PT-assistent): never the member's € 4 stop
    s.ai_packs=s.ai_packs||[];
    for(const p of m.packs){const k=s.ai_packs.find(x=>x.id===p.id);if(!k||k.used+p.n>k.actions)fail('store_conflict');k.used+=p.n;}
    u.used+=m.from_month;u.actions=(u.actions||0)+m.from_month+m.packs.reduce((n,p)=>n+p.n,0);u.cents=(u.cents||0)+m.cents;break;}
   case 'ai_pack_put':s.ai_packs=s.ai_packs||[];if(s.ai_packs.some(x=>x.id===r.id))fail('store_conflict');cap(s.ai_packs,'ai_packs');s.ai_packs.push(r);break;
   case 'ai_limit_set':s.ai_limit=m.limit;break;
   case 'pt_code_put':s.pt_codes=s.pt_codes||[];if(s.pt_codes.some(x=>x.id===r.id||x.hash===r.hash))fail('store_conflict');cap(s.pt_codes,'pt_codes');s.pt_codes.push(r);break;
   case 'pt_code_use':{const c=(s.pt_codes||[]).find(x=>x.id===m.id);if(!c||c.used_by!==null||c.revoked||m.at>=c.expires)fail('store_conflict');c.used_by=m.actor;c.used_at=m.at;break;}
   case 'pt_code_revoke':{const c=(s.pt_codes||[]).find(x=>x.id===m.id);if(!c)fail('store_conflict');c.revoked=true;break;}
   case 'pt_invite_put':s.pt_invites=s.pt_invites||[];if(s.pt_invites.some(x=>x.id===r.id||x.status==='open'))fail('store_conflict');
    if(s.pt_invites.length>=LIMITS.pt_invites)s.pt_invites.splice(0,s.pt_invites.length-LIMITS.pt_invites+1);s.pt_invites.push(r);break;
   case 'pt_invite_status':{const x=(s.pt_invites||[]).find(y=>y.id===m.id);if(!x||x.status!=='open')fail('store_conflict');x.status=m.status;x.answered_at=m.at;break;}
   case 'pt_attempt':s.pt_attempts=[...(s.pt_attempts||[]),m.at].slice(-LIMITS.pt_attempts);break;
   case 'sim_shift':shift(s,m.ms);break;
  }
 }
 s.revision=state.revision+1;
 return {state:s,events,customers};
}

function memory(){
 const docs=new Map(),seen=new Set(),index=new Map();
 return Object.freeze({kind:'process_memory',
  async load(actor){return structuredClone(docs.get(actor)||empty());},
  async apply(actor,revision,mutations){
   const current=docs.get(actor)||empty();
   if(current.revision!==revision)fail('store_conflict');
   const next=apply(current,mutations);
   if(next.events.some(e=>seen.has(e))||next.customers.some(c=>index.has(c)))fail('store_conflict');
   next.events.forEach(e=>seen.add(e));next.customers.forEach(c=>index.set(c,actor));docs.set(actor,next.state);return next.state.revision;},
  async actorForCustomer(customer){return index.get(customer)||null;},
  async list(){return [...docs.entries()].filter(([a])=>a!==OWNER_DOC).map(([actor,state])=>({actor,state:structuredClone(state)}));}
 });
}

// call(request) -> Promise<reply>; requests as in billing_v1/billing_store.py.
function remote(call){
 if(typeof call!=='function')fail('store_transport');
 const need=r=>{if(!r||r.ok!==true)fail(r?.code==='store_conflict'?'store_conflict':'store_unavailable');return r;};
 // Text that was stored as mojibake before the UTF-8 pipe fix is repaired on read; the next write stores it correctly.
 const load=async actor=>{const r=need(await call({op:'load',actor}));return r.state?{...empty(),...herstelDoc(r.state)}:empty();};
 return Object.freeze({kind:'postgresql',load,
  async apply(actor,revision,mutations){
   const current=await load(actor);
   if(current.revision!==revision)fail('store_conflict');
   const next=apply(current,mutations);
   need(await call({op:'put',actor,revision,doc:next.state,events:next.events,customers:next.customers}));
   return next.state.revision;},
  async actorForCustomer(customer){return need(await call({op:'actor_for_customer',customer})).actor||null;},
  async list(){return need(await call({op:'list'})).members.filter(m=>m.actor!==OWNER_DOC).map(m=>({actor:m.actor,state:{...empty(),...herstelDoc(m.state)}}));}
 });
}

module.exports=Object.freeze({OWNER_DOC,LIMITS,empty,check,apply,memory,remote});
