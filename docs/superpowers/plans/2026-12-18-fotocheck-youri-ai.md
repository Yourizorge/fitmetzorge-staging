# Fotocheck door Youri AI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Youri AI-leden (geen PT) kunnen met toestemming fotosets (voor/zij/achter) maken; Youri AI vergelijkt ze om de 14 dagen en geeft gegroeid / loopt achter / tips, versleuteld bewaard en alleen voor het lid zelf.

**Architecture:** Nieuwe module `fotocheck_v1` naar het voorbeeld van `cijfers_v1`: pure regels (`rules.cjs`), versleuteling (`crypto.cjs`), service met ops (`service.cjs`), Python-store over de stdin-pipe (`fotocheck_store.py`, tag `fotocheck`), front-koppeling, leden-UI. De beoordeling loopt via een provider-aansluiting; nu alleen een deterministische nep-provider.

**Tech Stack:** Node (node:test, node:crypto), Python 3.13 + psycopg op lokale PG17 (5433), vanilla JS UI.

**Spec:** `docs/superpowers/specs/2026-12-18-fotocheck-youri-ai-design.md`

## Global Constraints
- Alleen lokaal; geen netwerk, geen echte AI-aanroep, geen sleutels in git. Synthetische testdata.
- Niet wijzigen: `store.py`, `worker.cjs`, `protocol.py`.
- Toestemmingsversie: `fotocheck-1`. Houdingen: `front`, `side`, `back`. Max 90 kB per foto (90*1024), 3 per set, 12 sets per lid, 1 beoordeling per 14 dagen, wissen 30 dagen na einde Youri AI.
- Teksten nl/en/de. Uitkomst heeft `composition` ∈ `drier|same|more_fat|unclear` (vaste tekst in de UI). Vrije tekst ongeldig bij: een getal met %, kg, kilo of lbs; of de woorden dik, dun, mooi, lelijk, aantrekkelijk, vetpercentage, ugly, beautiful, skinny, hässlich (hoofdletterongevoelig, heel woord).
- Commits eindigen met `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus
1. Een PT-klant die óók Youri AI heeft: moet `not_eligible` krijgen, ook als de PT-grant later start of eindigt (grens `start<=now<end`).
2. Intrekken van toestemming terwijl een beoordeling loopt: na intrekken mag niets van die beoordeling of set blijven staan.
3. Ontbrekend of kapot sleutelbestand: functie uit, nooit onversleuteld opslaan, geen crash van de server.
4. Eigenaar-account of ander lid probeert `fotocheck_get` met een bekend set-id: `not_found`, geen bytes.
5. Klok terug of twee beoordelingen tegelijk: hooguit één beoordeling per 14 dagen (serialisatie + store-conflict).

---

### Task 1: Regels en versleuteling

**Files:**
- Create: `_offline/phase6e_server_v1/fotocheck_v1/rules.cjs`, `crypto.cjs`, `rules.test.cjs`, `crypto.test.cjs`

**Interfaces:**
- Produces (rules.cjs): `CONSENT='fotocheck-1'`, `POSES=['front','side','back']`, `LIMITS={bytes:92160,sets:12,cadenceDays:14,graceDays:30}`, `eligible(state,now)->{ok:true}|{ok:false,code:'not_eligible'|'not_ai'}` (ai-tier via `billing_v1/rules.cjs` grants én geen PT via `cijfers_v1/rules.cjs` `isPt`), `nextReviewAt(lastAt)->ms|null`, `checkReview(r,library)->{ok:true,review}|{ok:false,code:'review_invalid'}` (vorm `{grown:[{muscle,text}],behind:[{muscle,text}],composition,tips:[{exercise,text}],note}`; 0–3 / 0–3 / 2–3; tekst ≤ 200, note ≤ 240; oefening moet in `youri_ai_v1/exercise_library.cjs` `EXERCISES` staan; verboden woorden → ongeldig), `deterministicReview(prev,cur,lang)` (vaste, geldige uitkomst; eerste set → alleen tips + startnote).
- Produces (crypto.cjs): `loadKey(path)->Buffer(32)|null`, `seal(key,member,bytes)->Buffer` (HKDF-SHA256 per lid, AES-256-GCM, 12-byte iv, tag), `open(key,member,blob)->Buffer` (gooit bij verkeerd lid of geknoei).

- [ ] Step 1: tests — `eligible` voor ai-lid / pt+ai-lid / pro-lid; `checkReview` wijst "vetpercentage", "3 kg", onbekende composition en onbekende oefening af, accepteert "wat droger rond je buik", accepteert `deterministicReview`-uitkomst; `nextReviewAt(t)` = t+14 dagen; `open(seal(x))` = x, `open` met ander lid gooit, `seal` bevat de originele bytes niet; `loadKey` op ontbrekend of te kort bestand → null.
- [ ] Step 2: `node --test fotocheck_v1/` → FAIL (module ontbreekt).
- [ ] Step 3: implementeren.
- [ ] Step 4: `node --test fotocheck_v1/` → PASS.
- [ ] Step 5: commit "Fotocheck: regels en versleuteling".

### Task 2: Opslag (Python, schema `fmz_fotocheck_local`)

**Files:**
- Create: `fotocheck_v1/fotocheck_store.py`, `fotocheck_v1/migrations/20261219_fotocheck.sql`, `fotocheck_v1/test_fotocheck_store.py`, `fotocheck_v1/store.cjs` (`memory()` voor tests en `remote(pipe)`)
- Modify: `durable_local.py` (FotocheckStore in `stores`)

**Interfaces:**
- Produces store-ops (allemaal met `member`): `consent_get`, `consent_set{version|null}` (null = intrekken → wist sets, foto's en beoordelingen in één transactie), `set_put{set,at,photos:[{pose,mime,blob(b64)}]}` (3 houdingen, `store_capacity` bij 12 → oudste eerst gewist), `set_list` (zonder bytes), `photo_get{set,pose}`, `review_put{set,prev,at,review}` (weigert `too_soon` als vorige < 14 dagen), `review_list`, `wipe`, `sweep{before}` (wist leden zonder AI sinds `before`; krijgt lijst `members`).
- Tabellen: `consents(member pk, version, at)`, `sets(id pk, member, at)`, `photos(set, pose, mime, blob bytea, pk(set,pose))`, `reviews(set pk, member, prev, at, review jsonb)`. Elke query filtert op `member`.

- [ ] Step 1: tests (zelfde stijl als `cijfers_v1/test_cijfers_store.py`): ander lid ziet set niet; intrekken wist alles; 13e set wist oudste; `too_soon`.
- [ ] Step 2: `py -3.13 -m unittest fotocheck_v1.test_fotocheck_store` → FAIL.
- [ ] Step 3: implementeren (kopie-opbouw van cijfers_store).
- [ ] Step 4: zelfde commando → OK; `py -3.13 -m unittest test_durable_local` → OK.
- [ ] Step 5: commit "Fotocheck: versleutelde opslag per lid".

### Task 3: Service en front

**Files:**
- Create: `fotocheck_v1/service.cjs`, `front.cjs`, `service.test.cjs`, `provider.cjs` (`deterministic` met `review({prev,cur,lang})`; geen netwerk)
- Modify: `durable_local_front.cjs` (front maken met `FMZ_FOTO_KEY_FILE`, `pipe('fotocheck')`, STORE_TAGS, OPS-dispatch na cijfers, `counted(...)` met feature `fotocheck`, uurtimer `sweep`), `durable_local_front.test.cjs` (tag), `cijfers_v1/rules.cjs` (feature `fotocheck` "Fotocheck" + `featureOf`), `.gitignore` indien nodig.

**Interfaces:**
- Produces: `create({store,billing,key,now,ownerActor,provider})->{OPS,handle,sweep}`; OPS = `fotocheck_read` (status: eligible, consent, sets, reviews, nextReviewAt), `fotocheck_consent{give:boolean}`, `fotocheck_put{photos}`, `fotocheck_photo{set,pose}` → `{mime,data}`, `fotocheck_review` (nieuwste set vs vorige), `fotocheck_wipe`.
- Codes: `member_only` (eigenaar), `not_eligible`, `no_consent`, `fotocheck_unavailable` (geen sleutel), `photo_invalid`, `too_soon{next}`, `not_found`.

- [ ] Step 1: tests — eigenaar `member_only`; zonder toestemming `no_consent`; PT+AI-lid `not_eligible`; put → read toont set zonder bytes; photo geeft originele bytes terug en de store-blob is niet gelijk aan het origineel; review twee keer → `too_soon`; intrekken → read leeg; geen sleutel → `fotocheck_unavailable`; sweep wist lid wiens AI > 30 dagen geleden eindigde.
- [ ] Step 2: `node --test fotocheck_v1/` → FAIL.
- [ ] Step 3: implementeren; schrijfacties per lid serieel (zoals cijfers `serial`).
- [ ] Step 4: `node --test` (hele suite) → alles PASS.
- [ ] Step 5: commit "Fotocheck: service en koppeling".

### Task 4: Leden-scherm

**Files:**
- Modify: `member_v1/screens.js`, `member_v1/kit.js` (teksten nl/en/de), `member_v1/ui.css` of bestaande stijl, `member_v1/screens.test.cjs` / kit-test.

**Interfaces:**
- Consumes: ops uit Task 3. Hergebruik de bestaande foto-verkleining van de PT-foto's (canvas → webp/jpeg ≤ 90 kB).

- [ ] Step 1: tests — teksten bestaan in 3 talen (toestemming 4 punten, 3 houdingen, verboden woorden komen niet voor in de vaste teksten); PT-klant krijgt de kaart niet.
- [ ] Step 2: test → FAIL.
- [ ] Step 3: kaart "Fotocheck door Youri AI" in het voortgangsscherm: toestemming → 3 vakjes met uitleg → "Laat Youri AI vergelijken" (of datum volgende) → vergelijking naast elkaar + uitkomst; "Alles wissen" en "Toestemming intrekken" met bevestiging. Gratis/Pro: korte uitleg.
- [ ] Step 4: tests PASS; app herstarten; Playwright-foto's op 390 px en desktop (toestemming, sets, uitkomst) in `shots/`.
- [ ] Step 5: commit "Fotocheck: leden-scherm".

### Afsluiting
- Hele suite + Python-tests groen; frisse reviewer op de hele reeks met de Review Focus; geheugen bijwerken; foto's naar Youri.
- Echte AI (Claude met beeldherkenning, keuze model en budget) is een **apart besluit van Youri**; niet in dit plan.
