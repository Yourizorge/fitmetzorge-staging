# Nieuwe leden-app Implementation Plan

> Uitvoering: Native (zelf, in deze sessie), eind-review door een frisse reviewer.

**Goal:** Schermvullende nieuwe leden-app volgens `docs/screens/ledenapp-voorstel/ontwerp/app.html`, met nieuwe trackers, barcode, Youri AI-chat en chat met Youri.
**Architecture:** `member_v1` (store.cjs + member_store.py + service.cjs + front.cjs) zoals `achieve_v1`; browserlaag `member_v1/ui.js` (FMZMember) + `ui.css`, gemount in `product_extensions_ui.js` voor role member; eigenaar-pagina "Berichten" in `owner_v1`.
**Tech Stack:** vanilla JS (CommonJS/IIFE), node:test, Python + psycopg, PostgreSQL 17 lokaal.
**Spec:** `docs/superpowers/specs/2026-12-18-nieuwe-ledenapp-design.md`

## Global Constraints
- Geen LLM, geen externe diensten, geen push. Alleen synthetische testdata.
- Regeleindes per bestand behouden (ui.js/agenda.js LF, de meeste andere CRLF).
- Volledige node-suite en Python-tests groen.
- Elke `/api/extensions`-body: precies `workspace,version,operation,input`.

## Review Focus
- Lid zonder coach-relatie stuurt chat → `no_relation`, niets opgeslagen.
- Ander lid kan nooit berichten/trackers van een ander lezen (sleutel = eigen actor).
- Ongeldige getallen (negatief, tekst, te groot, dag in verkeerd formaat) → `request_invalid`.
- Uitloggen terwijl het nieuwe scherm open is → laag weg, geen gegevens zichtbaar.
- Taal NL/EN/DE en donker thema volgen de voorkeuren.

### Task 1: member_v1 opslag + service + koppeling
Files: `member_v1/{rules.cjs,store.cjs,member_store.py,migrations/20261218_member.sql,service.cjs,front.cjs}` + tests; `durable_local.py`, `durable_local_front.cjs` (tag 'member', OPS-routing, assets), `coach_v1/service.cjs` (export `isClient`).
Tests: store apply/limits/validatie, service per op incl. no_relation en owner-only, Python store round-trip.

### Task 2: Leden-laag (opbouw)
Files: `member_v1/ui.js`, `member_v1/ui.css`, `product_extensions_ui.js`, assets (`youri-ai.jpg`, fonts).
Kop met piste, onderbalk met Youri AI-knop, Profiel, hash-routes `#lid/<scherm>`, uitgebreide weergave, uitloggen.

### Task 3: Schermen Vandaag, Training (+ bezig), Voeding (+ barcode), Herstel, Voortgang
Lezen uit `current.state` + `member_read` + `achieve_read`; schrijven via `act('record'|'recovery'|'complete')` en member-ops.

### Task 4: Youri AI-chat + chat met Youri + eigenaar "Berichten"
`member_v1/ai.js` (intentie uit tekst, vaste regels) + tests; owner_v1 pagina Berichten + dashboard-taak.

### Task 5: Verificatie
Volledige suites, Playwright 390/768/1440, foto's, frisse reviewer, fixes RED→GREEN, commit.
