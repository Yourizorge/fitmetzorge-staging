# Youri AI kennisbank en vraaggesprek Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Youri AI vraagt eerst voorkeuren voor een nieuw schema, bewaart die, past veilige standaarden toe bij "weet ik niet", weert niet-lekkere voeding hard, en gebruikt een vaste onderzochte kennisbank.
**Architecture:** Voorkeuren in `doc.ai.prefs` (store-mutatie `ai_prefs`), een nieuwe tool `voorkeuren_opslaan`, een code-poort in `propose()` voor nieuwe schema's, en `kennis.txt` als tweede gecachet systeemblok.
**Tech Stack:** Node (CommonJS), node:test, @anthropic-ai/sdk.
**Spec:** docs/superpowers/specs/2026-12-20-youri-ai-kennis-en-vraaggesprek-design.md

## Global Constraints
- Geen gezondheidsgegevens (blessures, medicatie) opslaan in voorkeuren; bij pijn/blessure blijft: geen schema, verwijzen.
- Voorkeurvelden: tekst max 200 tekens, `days` geheel getal 1..7 of null, `meals` 1..8 of null.
- Opslaan van voorkeuren kost geen extra AI-tegoed.
- Poort geldt niet voor aanpassingen (`*_aanpassen`) en niet in het trainersgesprek (`audience:'trainer'`).
- `ai_clear` en intrekken van toestemming wissen ook `prefs`.

## Review Focus
- Lid zegt "weet ik niet" op alles → voorkeuren met nulls worden toch opgeslagen en het schema mag daarna (test in Task 2).
- Opslaan en schema maken in dezelfde beurt → poort ziet de net opgeslagen voorkeuren (Task 2).
- Niet-lekker product komt toch in een voedingsschema → geweigerd (Task 2).
- Oude ledendocumenten zonder `prefs` laden zonder fout (Task 1).
- Kennisbestand ontbreekt → app start gewoon, zonder kennisblok (Task 3).

---

### Task 1: Opslag `ai_prefs`
**Files:** Modify `member_v1/store.cjs`; Test `member_v1/store.test.cjs` (of bestaande store-test).
**Interfaces:** Produces mutatie `{op:'ai_prefs',kind:'training'|'nutrition',prefs}`; training-prefs exact `{goal,level,days,place,likes,dislikes}`, nutrition-prefs exact `{goal,likes,dislikes,meals}`; teksten string ≤200 of null. Resultaat in `doc.ai.prefs[kind]`.
- [ ] Test: geldige mutatie zet `ai.prefs.training`; ongeldige (extra veld, tekst 201, days 8) faalt `mutation_invalid`; `ai_clear` en `ai_consent null` maken `prefs` leeg; document zonder `prefs` laadt.
- [ ] Faal zien, bouwen, groen, commit.

### Task 2: Tool, poort en harde uitsluiting
**Files:** Modify `youri_coach_v1/claude_chat.cjs`, `youri_coach_v1/service.cjs`, `youri_coach_v1/sim.cjs` (indien nodig); Tests in `claude_chat.test.cjs`, `service.test.cjs`.
**Interfaces:** `talk({...,prefs})` geeft `{ok,text,proposals,usage,prefs:[{kind,prefs}]}`; service past `ai_prefs` toe vóór de voorstellen en zet `prefs` in de samenvatting (`member_prefs`).
- [ ] Tests: `schema_voorstel` zonder training-prefs → tool-fout met "ask first" en geen voorstel, telt niet als fout; in één beurt eerst `voorkeuren_opslaan` dan `schema_voorstel` → voorstel ok; `voeding_voorstel` met een item dat een `dislikes`-woord bevat → geweigerd; trainersgesprek zonder prefs → voorstel ok; service bewaart prefs ook als het antwoord geen schema bevat.
- [ ] Faal zien, bouwen, groen, commit.

### Task 3: Kennisbank en instructies
**Files:** `youri_coach_v1/kennis.txt` (uit onderzoek), Modify `claude_chat.cjs` (SYSTEM-regels voor vraaggesprek en veilige standaard; kennisblok); Test `claude_chat.test.cjs`.
- [ ] Tests: system bevat kennisblok met `cache_control` op het laatste vaste blok; zonder kennisbestand geen fout.
- [ ] Faal zien, bouwen, groen, volledige suite, commit.

### Task 4: Echte test
- [ ] App herstarten; als testlid: "Maak een trainingsschema" → vragen; antwoorden incl. "weet ik niet" → schema; voeding met "geen champignons" → schema zonder champignons. Screenshots naar Youri.
