'use strict';
// Eerste 90 dagen (spec 2026-12-22 online coach, punt 4): moments in week 1, 2, 4 and 12.
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('./eerste90.js');
const DAY=864e5,START=Date.UTC(2026,11,1,10); // 1 Dec 2026 11:00 Amsterdam
const at=(d,h=12)=>Date.UTC(2026,11,1+d,h-1); // day d after the start, h o'clock Amsterdam (winter)

test('start: from the Youri AI consent or the first schema, whichever came first; none without consent',()=>{
 assert.equal(E.startOf({consent:{at:START},plans:null}),START);
 assert.equal(E.startOf({consent:{at:START},plans:{training:{since:START-5*DAY},nutrition:null}}),START-5*DAY);
 assert.equal(E.startOf({consent:{at:START},plans:{training:{since:START+5*DAY},nutrition:{}}}),START);
 assert.equal(E.startOf({consent:null,plans:{training:{since:START}}}),null);
});

test('moments: day 3 (week 1), week 2, week 4 and week 12, each in a short window',()=>{
 const k=d=>E.moment(START,at(d))?.kind||null;
 assert.equal(k(0),null);assert.equal(k(2),null);
 assert.equal(k(3),'w1');assert.equal(k(6),'w1');assert.equal(k(7),null);
 assert.equal(k(8),'w2');assert.equal(k(13),'w2');assert.equal(k(14),null);
 assert.equal(k(27),null);assert.equal(k(28),'w4');assert.equal(k(34),'w4');assert.equal(k(35),null);
 assert.equal(k(83),null);assert.equal(k(84),'w12');assert.equal(k(90),'w12');assert.equal(k(91),null);
 assert.equal(E.moment(null,at(3)),null);
});

test('texts: nl/en/de for every moment, no emoji, the week 1 question',()=>{
 for(const kind of E.KINDS)for(const lang of [0,1,2]){
  const n=E.text(kind,lang);
  assert.ok(n.title.length>0&&n.title.length<=120&&n.body.length>0&&n.body.length<=400,kind+lang);
  assert.doesNotMatch(n.title+n.body,/\p{Extended_Pictographic}/u);
 }
 assert.equal(E.text('w1',0).title,'Hoe voelen de eerste trainingen?');
 assert.equal(E.text('w1','en').title,E.text('w1',1).title);
});

test('only for the Youri AI package (also its trial), never for PT clients or free members',()=>{
 assert.equal(E.forAi({tier:'ai',source:'subscription'}),true);
 assert.equal(E.forAi({tier:'ai',source:'trial'}),true);
 assert.equal(E.forAi({tier:'ai',source:'personal_coaching'}),false);
 assert.equal(E.forAi({tier:'pro',source:'subscription'}),false);
 assert.equal(E.forAi(null),false);
});

// A tiny h() so the card can be checked without a browser.
const h=(tag,attrs,...kids)=>({tag,attrs:typeof attrs==='string'?{class:attrs}:attrs||{},kids:kids.flat().filter(x=>x!==null&&x!==undefined)});
const flat=n=>typeof n==='string'?n:n&&n.kids?n.kids.map(flat).join(' '):'';
const ctx=(coach,billing={tier:'ai',source:'subscription'},now=at(3))=>({h,lang:0,d:{coach,billing},img:{ai:'ai.webp'},icon:()=>null,now:()=>now});

test('Vandaag card: shows the moment of now; week 4 only when the evaluation card is not there',()=>{
 const coach={consent:{at:START},plans:{training:null,nutrition:null},check:false};
 const c1=E.card(ctx(coach));
 assert.ok(c1);assert.match(flat(c1),/Hoe voelen de eerste trainingen\?/);assert.match(c1.attrs.class,/kaart fjord/);
 assert.equal(E.card(ctx(coach,{tier:'ai',source:'personal_coaching'})),null,'PT client: Youri is the coach');
 assert.equal(E.card(ctx({...coach,consent:null})),null,'no consent');
 assert.equal(E.card(ctx(coach,undefined,at(10)))?.attrs?.['data-eerste90'],'w2');
 assert.equal(E.card(ctx(coach,undefined,at(29)))?.attrs?.['data-eerste90'],'w4');
 assert.equal(E.card(ctx({...coach,check:true},undefined,at(29))),null,'the 4-week evaluation card already shows');
 assert.equal(E.card(ctx(coach,undefined,at(50))),null);
});

// Review 2026-12-22: a PT client who also pays for Youri AI (subscription wins the billing source) is still Youri's client.
test('PT client with a Youri AI subscription: no Youri AI card',()=>{
 const coach={consent:{at:START},plans:{training:null,nutrition:null},check:false};
 const c=ctx(coach);c.d.member={client:true};
 assert.equal(E.card(c),null);
 c.d.member={client:false};assert.ok(E.card(c));
});
