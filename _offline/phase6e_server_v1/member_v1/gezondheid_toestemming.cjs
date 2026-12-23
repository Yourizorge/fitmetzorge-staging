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
module.exports=Object.freeze({VERSION,UNKNOWN,given,decided,health,postpartum,ask});
