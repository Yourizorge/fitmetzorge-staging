'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const F=require('./fotocheck.js'),R=require('../fotocheck_v1/rules.cjs');
const BANNED=/(^|[^\p{L}])(dik|dun|mooi|lelijk|aantrekkelijk|vetpercentage|ugly|beautiful|skinny|hässlich|schön|dünn)(?=$|[^\p{L}])|\d+\s*(%|kg)/iu;
test('every text exists in nl, en and de and never judges looks or gives numbers',()=>{
 for(const [k,row] of Object.entries(F.T)){
  assert.equal(Array.isArray(row)&&row.length,3,k);
  for(const s of row.flat())assert.ok(typeof s==='string'&&s.length&&!BANNED.test(s),k+': '+s);
 }
 assert.equal(F.T.consentPoints[0].length,4);
 for(const p of R.POSES)assert.ok(F.T['pose_'+p]&&F.T['tip_'+p],p);
 for(const k of R.COMPOSITION)assert.ok(F.T['comp_'+k],k);
 for(const m of R.MUSCLES)assert.ok(F.T['muscle_'+m],m);
});
test('the card shows the right state',()=>{
 const base={ok:true,eligible:{ok:true},available:true,consent:null,sets:[],reviews:[],nextReviewAt:null};
 assert.equal(F.state(null),'loading');
 assert.equal(F.state({...base,eligible:{ok:false,code:'not_eligible'}}),'hidden'); // PT client: Youri judges
 assert.equal(F.state({...base,eligible:{ok:false,code:'not_ai'}}),'teaser');
 assert.equal(F.state({...base,available:false}),'off');
 assert.equal(F.state(base),'consent');
 assert.equal(F.state({...base,consent:{version:R.CONSENT,at:1}}),'ready');
});
test('review button uses the server clock when given',()=>{
 assert.deepEqual(F.canReview({sets:[{id:'fs-a00002',at:8}],reviews:[],nextReviewAt:20,now:25},10),{ok:true});
});
test('review button: only with a set not yet reviewed and after the waiting time',()=>{
 const s=(id,at)=>({id,at,poses:['back','front','side']});
 assert.deepEqual(F.canReview({sets:[],reviews:[],nextReviewAt:null},10),{ok:false,why:'noSet'});
 assert.deepEqual(F.canReview({sets:[s('fs-a00001',5)],reviews:[],nextReviewAt:null},10),{ok:true});
 assert.deepEqual(F.canReview({sets:[s('fs-a00001',5)],reviews:[{set:'fs-a00001',at:6}],nextReviewAt:20},10),{ok:false,why:'wait',at:20}); // just reviewed: show the date
 assert.deepEqual(F.canReview({sets:[s('fs-a00001',5)],reviews:[{set:'fs-a00001',at:6}],nextReviewAt:20},30),{ok:false,why:'noSet'});
 assert.deepEqual(F.canReview({sets:[s('fs-a00002',8),s('fs-a00001',5)],reviews:[{set:'fs-a00001',at:6}],nextReviewAt:20},10),{ok:false,why:'wait',at:20});
 assert.deepEqual(F.canReview({sets:[s('fs-a00002',8),s('fs-a00001',5)],reviews:[{set:'fs-a00001',at:6}],nextReviewAt:20},20),{ok:true});
});
test('review: leftover photos are always deletable',()=>{
 const base={ok:true,available:true,sets:[],reviews:[],nextReviewAt:null};
 assert.equal(F.state({...base,eligible:{ok:false,code:'not_eligible'},hasData:true}),'leftover');
 assert.equal(F.state({...base,eligible:{ok:false,code:'not_ai'},hasData:true}),'leftover');
});
