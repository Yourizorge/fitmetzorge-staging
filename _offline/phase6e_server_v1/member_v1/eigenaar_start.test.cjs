'use strict';
// The owner opens the app on the dashboard, not on a member "Vandaag" that has no schema of its own.
// Only a plain start moves; a link to a member screen (e.g. #lid/abonnement) is respected.
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('./ui.js');
test('a plain start goes to the dashboard',()=>{
 for(const hash of ['','#','#lid','#lid/','#lid/vandaag'])assert.equal(M.ownerLanding(hash),true,hash);
});
test('a chosen member screen or the dashboard itself stays',()=>{
 for(const hash of ['#lid/abonnement','#lid/profiel','#lid/vandaag/x','#eigenaar/dashboard','#eigenaar/leden'])assert.equal(M.ownerLanding(hash),false,hash);
});
