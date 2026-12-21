'use strict';
// Online stand (FMZ_MODE=hosted) for the Node front: one validated place for its settings.
// Local mode returns null and changes nothing. Keys are values from the environment, never files.
const {checkKey}=require('./billing_v1/stripe_test.cjs');
const LOOPBACK=/^http:\/\/127\.0\.0\.1:\d{2,5}$/;
const fail=code=>{throw Error(code);};

function originOk(value,proef){
 if(proef&&LOOPBACK.test(value))return true;
 let u;try{u=new URL(value);}catch{return false;}
 return u.protocol==='https:'&&!!u.hostname&&u.origin===value&&!u.username;
}

function load(env=process.env){
 const mode=env.FMZ_MODE||'local';
 if(mode==='local')return null;
 if(mode!=='hosted')fail('hosted_mode_invalid');
 if(env.FMZ_LOCAL_ACCOUNTS)fail('hosted_local_accounts_refused');
 const proef=env.FMZ_HOSTED_PROEF==='1';
 if(proef&&env.RENDER)fail('hosted_proef_on_render');
 const origin=env.FMZ_PUBLIC_ORIGIN;
 if(!origin)fail('hosted_public_origin_missing');
 if(!originOk(origin,proef))fail('hosted_origin_not_https');
 if(!env.FMZ_STRIPE_KEY)fail('hosted_stripe_key_required');
 const stripeLive=env.FMZ_STRIPE_LIVE==='1';
 if(stripeLive&&proef)fail('stripe_live_not_in_proef');
 const stripeKey=checkKey(env.FMZ_STRIPE_KEY,{live:stripeLive});
 const port=env.PORT===undefined?10000:Number(env.PORT);
 if(!Number.isSafeInteger(port)||port<1||port>65535)fail('hosted_port_invalid');
 return Object.freeze({publicOrigin:origin,host:new URL(origin).host,port,proef,stripeKey,stripeLive,
  claudeKey:env.FMZ_CLAUDE_KEY||null,fotoKey:env.FMZ_FOTO_KEY||null});
}
module.exports={load};
