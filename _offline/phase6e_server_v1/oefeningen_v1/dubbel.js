// Exercises that are in the library twice (testronde 5: "Opdrukken" and "Opdrukken (push-ups)", "Optrekken" twice).
// The source library (kinetic-place) has some exercises under two slugs. Per pair one stays visible (the best known,
// oefeningen_v1/bekendheid.js); the other is hidden in every pick list and search (member app and owner), but old
// schemas and logs with that slug keep working: canon() turns it into the visible one (name, animation, records, history).
// Check for new doubles: node oefeningen_v1/tools/check-dubbel.cjs (test: oefeningen_v1/dubbel.test.cjs).
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZOefDubbel=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 // hidden slug -> the slug that is shown instead
 const MAP=Object.freeze({
  'pushups':'push-up',                                             // Opdrukken (push-ups) = Opdrukken
  'pullups':'pull-up',                                             // Optrekken (pull-ups) = Optrekken
  'push-ups-with-feet-elevated':'decline-push-up',                 // Opdrukken met voeten verhoogd (op bank)
  'smith-machine-decline-press':'decline-smith-press',             // Decline drukken in de Smith machine (bank)
  'triceps-overhead-extension-with-rope':'overhead-triceps-extension', // Tricepsextensie boven het hoofd met touw (kabel)
  'two-arm-kettlebell-jerk':'double-kettlebell-jerk',              // Jerk met twee kettlebells (twee armen)
 });
 const own=k=>typeof k==='string'&&Object.prototype.hasOwnProperty.call(MAP,k);
 // The slug to show, count and store for any slug (an unknown or visible slug stays as it is).
 const canon=s=>own(s)?MAP[s]:s;
 // Hidden in pick lists and search.
 const verborgen=s=>own(s);
 // Every slug of one exercise: the visible one and its hidden twins (to match old logs).
 const varianten=s=>{const c=canon(s);return [c,...Object.keys(MAP).filter(k=>MAP[k]===c)];};
 return Object.freeze({MAP,canon,verborgen,varianten});
});
