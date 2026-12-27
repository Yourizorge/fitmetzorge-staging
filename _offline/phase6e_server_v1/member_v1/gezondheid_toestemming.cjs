'use strict';
// R7 (juridische check 2026-12-23, AVG art. 9): the health answers of the intake (high blood pressure, heart, diabetes,
// medication, pregnant or recently given birth, and the after-birth details) only count with the member's own explicit
// consent, kept in the member document as gezondheid:{consent,version,at}. Without it the answers are not kept or sent to
// Claude, and every safety rule treats health as UNKNOWN: the careful standard (youri_coach_v1/rules.cjs healthOf/maxRpe).
// A new text version (VERSION) asks every member again.
const VERSION='2026-12-23';
const UNKNOWN=Object.freeze({unknown:true});
const decided=doc=>doc?.gezondheid?.version===VERSION;
const given=doc=>doc?.gezondheid?.consent===true&&decided(doc);
// The health answers for the rules and Youri AI: the answers with consent; UNKNOWN when the member has an intake but no
// consent (skipped, said no, or an older member who never gave it themselves); null when nothing was asked yet.
const health=doc=>given(doc)?(doc.intake?.health||null):doc?.intake?UNKNOWN:null;
const postpartum=doc=>given(doc)?(doc.intake?.postpartum||null):null;
// Ask on opening: an existing member (intake, Youri AI consent or PT client, also the imported PT clients whose consent was
// set automatically) who has not chosen for this text version yet. A new member gets the question in the intake.
const ask=(doc,client)=>!decided(doc)&&(!!doc?.intake||!!doc?.ai?.consent||client===true);
// Review r7: the intake message in the chat (member_v1/intake.js extraLines / ptMessage) once held the health answers as
// own lines: "- Gezondheid: …" / "Health: …" / "Gesundheit: …" and the after-birth line ("- Net bevallen, 10 weken
// geleden; …", "Zwanger; …"). withoutHealth drops exactly those lines (a free sentence like "Gezondheid is belangrijk" stays).
const HEALTH_LINE=/^\s*(?:-\s*)?(?:(?:Gezondheid|Health|Gesundheit)\s*:|(?:Zwanger|Pregnant|Schwanger|Net bevallen|Recently gave birth|Vor Kurzem entbunden)\s*[,;])/i;
const withoutHealth=text=>String(text??'').split('\n').filter(l=>!HEALTH_LINE.test(l)).join('\n');
// A chat for Claude (or for keeping after a withdrawal): without a current health consent the member's own messages lose
// their health lines; a message that held nothing else is left out. Youri AI's / Youri's own answers stay as they are.
const chatWithoutHealth=list=>(Array.isArray(list)?list:[]).flatMap(m=>{
 if(m?.from!=='lid')return [m];
 const text=withoutHealth(m.text);if(text===m.text)return [m];
 return text.trim()?[{...m,text}]:[];});
// Sleep and the day rhythm (2026-12-27) go along only when the consent text named them (member_v1/doelen.js).
const Doelen=require('./doelen.js');
const chatFor=(doc,list)=>{const l=given(doc)?(Array.isArray(list)?list:[]):chatWithoutHealth(list);if(Doelen.slaapMag(doc))return l;
 return l.flatMap(m=>{const text=Doelen.zonderSlaap(m?.text);return text===m?.text?[m]:text.trim()?[{...m,text}]:[];});};
module.exports=Object.freeze({VERSION,UNKNOWN,given,decided,health,postpartum,ask,withoutHealth,chatWithoutHealth,chatFor});
