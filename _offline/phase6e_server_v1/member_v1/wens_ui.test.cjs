'use strict';
// Member screens for the wens-meldingen (2026-12-22): herinneringen switches and the verzetten request body.
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('./herinneringen.js'),V=require('./verzetten.js');
test('herinneringen: one switch changes, the rest stays; every text in nl/en/de',()=>{
 assert.deepEqual(H.next({eten:true,training:true,afspraak:true,tijd:'08:30'},{eten:false}),{eten:false,training:true,afspraak:true,tijd:'08:30'});
 assert.deepEqual(H.next({eten:true,training:true,afspraak:false,tijd:'08:30'},{tijd:'09:00'}).tijd,'09:00');
 for(const [k,v] of Object.entries(H.T))assert.equal(v.length,3,k);
 assert.doesNotMatch(H.T.sub[0],/moet|vergeten|schuld/i,'no guilt');
});
test('verzetten: 1-3 complete options and a trimmed note, else nothing is sent',()=>{
 const appt={id:'ap1',time:'10:00'};
 assert.deepEqual(V.payload(appt,{options:[{date:'2027-01-05',time:'09:00'}],note:'  ik moet werken '}),{appt:'ap1',options:[{date:'2027-01-05',time:'09:00'}],note:'ik moet werken'});
 assert.equal(V.payload(appt,{options:[{date:'',time:'09:00'}],note:''}),null);
 assert.equal(V.payload(appt,{options:[],note:''}),null);
 assert.equal(V.payload(appt,{options:Array(4).fill({date:'2027-01-05',time:'09:00'}),note:''}),null);
 for(const [k,v] of Object.entries(V.T))if(k!=='errors')assert.equal(v.length,3,k);
 for(const [k,v] of Object.entries(V.T.errors))assert.equal(v.length,3,k);
});
