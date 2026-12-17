# Fase 9B Implementation Plan

> Native execution (zoals 9A). Spec: `docs/superpowers/specs/2026-12-17-fase9b-schema-sparren-fotos-design.md`.

**Goal:** schema/voedingsbouwer, privé Youri AI-sparren, foto's sturen + beoordelen, websitestijl in het eigenaar-menu.
**Architecture:** uitbreiding van coach_v1 (store.cjs mutaties + service ops + Python foto-tabel) en owner_v1 (nieuwe dossiertabs); ledenkaart in coach_v1/ui.js.

## Global Constraints
- Lokaal only; geen echte AI; geen echte ledendata; CSP `img-src 'self' blob: data:`; POST-body ≤128 KB voor leden.
- Privé = nooit in MEMBER_OPS-antwoorden. Klantgegevens alleen bij actieve PT + toestemming.

## Review Focus
1. Lid vraagt coach_plan_read/coach_photo_list: krijgt nooit concept, gesprek of privé notities.
2. Toestemming ingetrokken: foto sturen faalt (no_consent); eigenaar kan foto niet openen.
3. Foto groter dan 120 KB, verkeerd type, of kapotte base64: nette fout, niets opgeslagen.
4. Ongeldig schema (lege naam, 50 dagen, negatieve sets): `plan_invalid`, concept blijft onveranderd.
5. Tijdreizen (sim_shift) verschuift ook plan-/gesprek-/fototijden niet kapot (foto's: tijden in DB blijven, sortering klopt).

### Task 1: coach store — plan + gesprek
- `rules.cjs`: `planOk(plan)` (training {days[≤7]{name≤40, exercises[≤12]{name≤60,sets 1–10,reps≤12 tekens,rest 0–600,load≤30,note≤200}}}, nutrition {kcal 0–6000|null, protein 0–400|null, meals[≤8]{name≤40,time HH:MM|'' ,items[≤12]{food≤60,amount≤30,kcal 0–3000|null,protein 0–300|null}}}, note≤500).
- `store.cjs` mutaties: `plan_draft {member,plan,at}`, `plan_publish {member,at}` (concept → gepubliceerd, versie+1, oude in history ≤10), `spar_add {member,msg:{id,at,role:'trainer'|'youri',text≤2000,draft:plan|null}}` (≤100, oudste eruit), sim_shift schuift tijden.
- Tests in store.test.cjs.

### Task 2: service ops
- Owner: `coach_plan_read`, `coach_plan_save {member,plan}`, `coach_plan_publish {member}`, `coach_spar_read`, `coach_spar_send {member,text}`, `coach_photo_list {member}`, `coach_photo_get {member,id}`, `coach_photo_review {member,id,comment}`.
- Member: `coach_plan_mine` (alleen gepubliceerd), `coach_photo_put {mime,data,note}`, `coach_photo_mine`.
- Youri AI = `coach_v1/spar.cjs` `reply(text, ctx)` → {text, draft|null}: vaste regels op dossierdata (slaap, herstel, trainingen, voeding, aandacht) en trefwoorden (schema/voeding/slaap/motivatie/blessure/pijn → veiligheidsregel).
- Tests in service.test.cjs (incl. Review Focus 1–4).

### Task 3: foto-opslag (Python + migratie)
- `coach_v1/migrations/20261218_coach_photos.sql`: `fmz_coach_local.photos(id text pk, trainer uuid, member uuid, at timestamptz, mime, bytes bytea ≤160000, sha256, note, status 'nieuw'|'bekeken', comment, reviewed_at)`.
- Pipe ops `photo_put/photo_list/photo_get/photo_review`, gecontroleerd tegen relatie+toestemming in Python. Memory-variant in store.cjs voor tests. Test in test_coach_store.py.

### Task 4: UI eigenaar + lid + stijl
- owner_v1: tabs Schema, Youri AI, Foto's; websitestijl (al gestart).
- coach_v1/ui.js: `FMZCoach.member` kaart "Van je coach" op tab Training/Instellingen.
- Browsercheck 1440/768/375, foto's naar Youri.
