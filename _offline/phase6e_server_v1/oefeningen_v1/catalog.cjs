'use strict';
// The exercise library (898, from staging public.exercises; see BRON.md). Names are always English.
const ALL=Object.freeze(require('./catalog.json').map(e=>Object.freeze({...e,secondary:Object.freeze([...e.secondary])})));
const BY=new Map(ALL.map(e=>[e.slug,e]));
module.exports={all:()=>ALL,bySlug:s=>BY.get(s)||null,groups:()=>[...new Set(ALL.map(e=>e.primary))].sort()};
