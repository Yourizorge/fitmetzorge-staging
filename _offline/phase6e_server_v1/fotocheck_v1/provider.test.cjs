'use strict';
// Claude photo review with a fake client: request shape, strict answer, failures, per-member choice.
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('./provider.cjs'),R=require('./rules.cjs');
const set=id=>({id,photos:async()=>R.POSES.map(pose=>({pose,mime:'image/jpeg',data:'/9j/AAAA'}))});
const good={grown:[{muscle:'back',text:'Je rug oogt breder.'}],behind:[],composition:'same',
 tips:[{exercise:'row',text:'Roei twee keer per week.'},{exercise:'bridge',text:'Begin met heupbruggen.'}],note:'Goed ritme, ga zo door.'};
function fake(reply){const calls=[];return {calls,beta:{messages:{create:async req=>{calls.push(req);if(reply instanceof Error)throw reply;return reply;}}}};}
const answer=obj=>({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(obj)}]});

test('claude review sends both photo sets as images, no member id, and returns a valid review', async () => {
  const client=fake(answer(good));
  const p=P.claude({client,model:'claude-sonnet-5-5'});
  const r=await p.review({prev:set('a'),cur:set('b'),lang:'nl',actor:'16000000-0000-4000-8000-000000000003'});
  assert.equal(R.checkReview(r).ok,true);
  const req=client.calls[0];
  assert.equal(req.model,'claude-sonnet-5-5');
  assert.deepEqual(req.betas,['server-side-fallback-2026-07-01']);
  assert.equal(req.fallbacks,'default');
  assert.equal(req.output_config.format.type,'json_schema');
  const images=req.messages[0].content.filter(b=>b.type==='image');
  assert.equal(images.length,6);
  assert.equal(images[0].source.type,'base64');
  assert.ok(!JSON.stringify(req).includes('16000000-0000-4000-8000-000000000003'));
  assert.match(req.system,/never.*(weight|fat)/i);
});

test('first review (no earlier set) sends three photos', async () => {
  const client=fake(answer({...good,grown:[],composition:'unclear'}));
  await P.claude({client,model:'m'}).review({prev:null,cur:set('b'),lang:'en'});
  assert.equal(client.calls[0].messages[0].content.filter(b=>b.type==='image').length,3);
});

test('claude failures throw, so the service answers review_unavailable and nothing is charged', async () => {
  for(const reply of [new Error('down'),{stop_reason:'refusal',content:[]},{stop_reason:'max_tokens',content:[]},{stop_reason:'end_turn',content:[{type:'text',text:'not json'}]}])
    await assert.rejects(P.claude({client:fake(reply),model:'m'}).review({prev:null,cur:set('b'),lang:'nl'}));
});

test('choose: Claude only for members who allowed photo reviews, otherwise the fixed rules', async () => {
  const used=[];
  const claude={kind:'claude',review:async()=>{used.push('claude');return good;}};
  const p=P.choose({claude,photosAllowed:async a=>a==='yes'});
  await p.review({prev:null,cur:set('b'),lang:'nl',actor:'yes'});
  const r=await p.review({prev:null,cur:set('b'),lang:'nl',actor:'no'});
  assert.deepEqual(used,['claude']);
  assert.equal(R.checkReview(r).ok,true);
  const none=P.choose({claude:null,photosAllowed:async()=>true});
  assert.equal(R.checkReview(await none.review({prev:null,cur:set('b'),lang:'nl',actor:'yes'})).ok,true);
});

test('claude review reports its token use for the cost overview', async () => {
  const seen=[];
  const client=fake({...answer(good),usage:{input_tokens:3000,output_tokens:400,cache_read_input_tokens:100}});
  await P.claude({client,model:'m',onUsage:async(a,u)=>{seen.push([a,u]);}}).review({prev:null,cur:set('b'),lang:'nl',actor:'x'});
  assert.deepEqual(seen,[['x',{input:3100,output:400}]]);
});
