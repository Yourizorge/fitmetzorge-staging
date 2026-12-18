'use strict';
// Provider seam for the photo review. Contract (a real adapter must keep it):
//   provider.kind 'deterministic' | 'claude'
//   provider.review({prev:{id,photos:()=>Promise<[{pose,mime,data}]>}|null, cur:{same}, lang}) -> Promise<review>
//   The reply is ALWAYS re-checked with rules.checkReview before it is stored or shown.
// Rules for a real adapter (only after Youri's explicit yes; costs money per review):
//  - server-only; key never in the browser or in git; no member name or id in the request;
//  - only the two sets of that member; no storage at the provider where that can be switched off;
//  - monthly budget cap; on any failure: 'review_unavailable', never a guess.
// This file makes NO network call and holds NO key.
const R=require('./rules.cjs');
const deterministic=Object.freeze({kind:'deterministic',async review({prev,cur,lang}){return R.deterministicReview(prev,cur,lang);}});
module.exports=Object.freeze({deterministic});
