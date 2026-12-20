'use strict';
// The question form in the Youri AI chat: what the member sees as their message and what goes to the server.
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('./coach.js');
test('training form: message lists the answers, payload has exactly the server fields',()=>{
 const a={pain:false,goal:'Spieropbouw',level:null,days:3,place:'Sportschool',minutes:45,likes:'squats',dislikes:''};
 const f=C.formOut(0,'training',a);
 assert.deepEqual(f.form,{kind:'training',answers:{pain:false,goal:'Spieropbouw',level:null,days:3,place:'Sportschool',minutes:45,likes:'squats',dislikes:null}});
 assert.match(f.text,/trainingsschema/);assert.match(f.text,/Pijn of blessure: nee/);assert.match(f.text,/Niveau: weet ik niet/);assert.match(f.text,/Dagen per week: 3/);
 assert.ok(f.text.length<=2000);
});
test('nutrition form: allergies and dislikes as typed, body details only when given',()=>{
 const a={goal:'Afvallen',meals:4,allergies:' noten, kiwi ',likes:'kip',dislikes:'champignons',sex:'v',age:'31',height:''};
 const f=C.formOut(0,'nutrition',a);
 assert.deepEqual(f.form.answers,{goal:'Afvallen',meals:4,allergies:'noten, kiwi',likes:'kip',dislikes:'champignons',sex:'v',age:31,height:null});
 assert.match(f.text,/Allergie of eet ik niet: noten, kiwi/);
});
test('training form is only ready once the pain question is answered; pain means no schema',()=>{
 assert.equal(C.formReady('training',{pain:null}),false);
 assert.equal(C.formReady('training',{pain:false}),true);
 assert.equal(C.formReady('nutrition',{}),true);
});
