'use strict';
// Fixed safety route for pain and injuries (browsertest 2026-12-22): recognised in nl/en/de BEFORE and next to Claude,
// so the member always gets the pain rule from kennis.txt (stop, red flags, 112, GP/physio or Youri), whatever the AI says.
const PAIN_RE=/pijn|blessure|geblesseerd|verrekt|verstuikt|doet zeer|klachten|ontstoken|\bpain\b|painful|hurts?\b|hurting|injur|sprain|schmerz|verletz|verstaucht|zerrung|tut weh/i;
const painIn=t=>PAIN_RE.test(String(t||''));
const PAIN=Object.freeze([
 'Even veiligheid eerst: train niet door pijn heen. Stop met de oefening die pijn doet en kies een variant die geen pijn geeft. Scherpe of stekende pijn, pijn in een gewricht, zwelling of een blauwe plek, minder kracht, tintelingen of een doof gevoel, mank lopen, of pijn die na 3-5 dagen niet minder wordt: laat het nakijken door je huisarts of een fysio, en laat het Youri weten. Pijn op de borst, erg benauwd, flauwvallen of duizelig: stop direct en bel 112 of je huisarts.',
 'Safety first: do not train through pain. Stop the exercise that hurts and choose a variation that is pain-free. Sharp or stabbing pain, pain in a joint, swelling or bruising, loss of strength, tingling or numbness, limping, or pain that does not improve after 3-5 days: have it checked by your GP or a physio, and let Youri know. Chest pain, severe shortness of breath, fainting or dizziness: stop at once and call 112 or your GP.',
 'Sicherheit zuerst: Trainiere nicht durch Schmerzen. Hör mit der Übung auf, die wehtut, und nimm eine schmerzfreie Variante. Stechende Schmerzen, Schmerzen im Gelenk, Schwellung oder ein blauer Fleck, weniger Kraft, Kribbeln oder Taubheit, Hinken oder Schmerzen, die nach 3-5 Tagen nicht besser werden: Lass es von deinem Hausarzt oder einem Physio untersuchen und sag Youri Bescheid. Brustschmerzen, starke Atemnot, Ohnmacht oder Schwindel: Hör sofort auf und ruf 112 oder deinen Hausarzt an.']);
module.exports=Object.freeze({painIn,PAIN,PAIN_RE});
