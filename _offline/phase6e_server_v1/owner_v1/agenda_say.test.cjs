'use strict';
// Youri AI agenda: spoken/typed Dutch sentence -> appointment draft (fixed rules, no AI).
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./agenda_say.js');
const TYPES=[{name:'Intake',duration:45,location:'Hoogerheide'},{name:'Personal training',duration:60,location:'Hoogerheide'},
 {name:'Check-in',duration:30,location:'Online'},{name:'Meting',duration:30,location:'Hoogerheide'},{name:'Voedingscheck',duration:30,location:'Online'},
 {name:'Online coaching',duration:30,location:'Online'},{name:'Evaluatiegesprek',duration:45,location:'Hoogerheide'}];
const PEOPLE=[{member:'a',name:'Anna de Vries'},{member:'b',name:'Bas Jansen'},{member:'c',name:'Anouk Bakker'},{member:'d',name:'member3@example.invalid'},{member:'e',name:'Annabel Smit'}];
const ctx={today:'2026-12-17',now:'19:50',people:PEOPLE,types:TYPES}; // a Thursday
const P=t=>S.parse(t,ctx);

test('full sentence: date word, time, type, name',()=>{
 const r=P('Morgen om 10 uur personal training met Anna');
 assert.deepEqual(r.draft,{member:'a',date:'2026-12-18',time:'10:00',duration:60,type:'Personal training',location:'Hoogerheide',repeat:'',reminder:1440,note:''});
 assert.deepEqual(r.missing,[]);
});
test('dates: weekdays, next week, day month, numeric, over n dagen',()=>{
 assert.equal(P('dinsdag 9 uur Bas').draft.date,'2026-12-22');
 assert.equal(P('donderdag 20 uur Bas').draft.date,'2026-12-17','today, still ahead');
 assert.equal(P('donderdag 9 uur Bas').draft.date,'2026-12-24','today but already past: next week');
 assert.equal(P('volgende week maandag 9 uur Bas').draft.date,'2026-12-21');
 assert.equal(P('22 december 9 uur Bas').draft.date,'2026-12-22');
 assert.equal(P('op 5 januari om 9 uur Bas').draft.date,'2027-01-05','past month means next year');
 assert.equal(P('23-12 om 9:00 Bas').draft.date,'2026-12-23');
 assert.equal(P('overmorgen 9 uur Bas').draft.date,'2026-12-19');
 assert.equal(P('over 3 dagen 9 uur Bas').draft.date,'2026-12-20');
 assert.equal(P('vandaag om 21 uur Bas').draft.date,'2026-12-17');
});
test('no date: today if the time is still ahead, otherwise tomorrow',()=>{
 assert.equal(P('om 21 uur check-in met Bas').draft.date,'2026-12-17');
 assert.equal(P('om 9 uur check-in met Bas').draft.date,'2026-12-18');
});
test('times: words, half, kwart, dayparts, afternoon guess',()=>{
 const t=s=>P('morgen '+s+' Bas').draft.time;
 assert.equal(t('om half 11'),'10:30');assert.equal(t('om kwart over 9'),'09:15');assert.equal(t('om kwart voor 8'),'07:45');
 assert.equal(t('om 9.30'),'09:30');assert.equal(t('om 10 uur 15'),'10:15');assert.equal(t('om tien uur'),'10:00');
 assert.equal(t('om 3 uur'),'15:00','1-5 without daypart: afternoon');assert.equal(t('om 7 uur \'s avonds'),'19:00');
 assert.equal(t('\'s ochtends om 7 uur'),'07:00');assert.equal(t('om 6 uur'),'06:00');assert.equal(t('om 14:45'),'14:45');
 assert.equal(t('om half drie'),'14:30');
});
test('types, duration, location, repeat, reminder, note',()=>{
 let d=P('vrijdag om 12 uur een intake met Anouk').draft;assert.deepEqual([d.type,d.duration,d.location],['Intake',45,'Hoogerheide']);
 d=P('morgen 12 uur voedingscheck Bas 45 minuten').draft;assert.deepEqual([d.type,d.duration,d.location],['Voedingscheck',45,'Online']);
 d=P('morgen 12 uur meten met Bas anderhalf uur thuis').draft;assert.deepEqual([d.type,d.duration,d.location],['Meting',90,'Aan huis']);
 d=P('morgen 12 uur PT met Bas online').draft;assert.deepEqual([d.type,d.location],['Personal training','Online']);
 assert.equal(P('maandag 9 uur training met Anna elke week').draft.repeat,'weekly');
 assert.equal(P('maandag 9 uur training met Anna om de week').draft.repeat,'biweekly');
 assert.equal(P('maandag 9 uur evaluatie met Anna elke maand').draft.repeat,'monthly');
 assert.equal(P('maandag 9 uur check in met Anna').draft.type,'Check-in');
 assert.equal(P('maandag 9 uur Anna geen herinnering').draft.reminder,0);
 assert.equal(P('maandag 9 uur Anna herinnering een uur van tevoren').draft.reminder,60);
 assert.equal(P('maandag 9 uur Anna notitie neem je schoenen mee').draft.note,'Neem je schoenen mee');
 assert.equal(P('maandag 9 uur Anna').draft.type,'Personal training','default type');
});
test('people: full name wins, ambiguity asks, email-style names, unknown',()=>{
 assert.equal(P('morgen 9 uur met Anna de Vries').draft.member,'a');
 assert.equal(P('morgen 9 uur met Annabel').draft.member,'e');
 assert.equal(P('morgen 9 uur met Vries').draft.member,'a');
 assert.equal(P('morgen 9 uur met member 3').draft.member,'d');
 const amb=S.parse('morgen 9 uur met Anna',{...ctx,people:[...PEOPLE,{member:'f',name:'Anna Pieters'}]});
 assert.equal(amb.draft.member,null);assert.deepEqual(amb.choices.map(p=>p.member).sort(),['a','f']);assert.ok(amb.missing.includes('member'));
 const none=P('morgen 9 uur met Kees');assert.equal(none.draft.member,null);assert.deepEqual(none.choices,[]);assert.ok(none.missing.includes('member'));
});
test('missing time is asked, never guessed; empty text gives nothing',()=>{
 const r=P('morgen training met Anna');assert.equal(r.draft.time,null);assert.deepEqual(r.missing,['time']);
 assert.equal(S.parse('   ',ctx),null);assert.equal(S.parse(null,ctx),null);
});
test('summary line for the confirm card',()=>{
 assert.equal(S.summary(P('morgen om 10 uur personal training met Anna').draft,ctx),'Personal training met Anna de Vries, vrijdag 18 december, 10:00–11:00, Hoogerheide');
});
test('a name heard as two words ("member 3") beats a shorter name that is only part of it ("member")',()=>{
 const people=[{member:'m',name:'member@example.invalid'},{member:'m3',name:'member3@example.invalid'}];
 const ctx={today:'2026-12-17',now:'19:50',people,types:[]};
 assert.equal(S.parse('morgen 10 uur met member 3',ctx).draft.member,'m3');
 assert.equal(S.parse('morgen 10 uur met member',ctx).draft.member,'m');
});
