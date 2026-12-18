# Fase 11 Cijfers: bouwplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bouw een eigenaar-pagina Cijfers met vijf blokken: omzet, leden, gebruik, AI-kosten en opzegredenen. Gebruik wordt per week anoniem geteld, met een minimale groep van 5.

**Architecture:** Een nieuwe module `cijfers_v1`, opgebouwd zoals `achieve_v1`.
- Er is één document `owner` in het schema `fmz_cijfers_local`, bereikt via de pipe-tag `"cijfers":1`.
- Pure rekenregels staan in `rules.cjs`.
- `service.cjs` leest billing en geld alleen uit.
- De front telt geslaagde ledenoperaties. Een billing-hook telt de opzegredenen.
- De eigenaar-UI staat in `owner_v1/cijfers.js`.

**Tech Stack:** Node .cjs, vanilla JS, Python 3.13 met psycopg en PostgreSQL 17 (lokaal, poort 5433).

**Spec:** `docs/superpowers/specs/2026-12-18-fase11-cijfers-design.md`

## Global Constraints
- Synthetische data in tests. Geen echte namen.
- `store.py`, `worker.cjs` en `protocol.py` niet wijzigen.
- **Nooit een aantal van 1 tot en met 4 naar de browser sturen.** Stuur in plaats daarvan `{few:true}`.
- Bij minder dan 20 leden geen percentages.
- Opzegredenen alleen uit een vaste lijst. Opzeggen werkt altijd, ook zonder reden en ook bij een ongeldige reden.
- Codes van leden zijn HMAC-SHA256 met een weekgeheim. Bij de wissel van week verdwijnen het geheim en de codes.
- De eigenaar telt niet mee als lid.

## Review Focus
1. **Een ongeldige of te lange reden bij `billing_cancel`.** Verwachting: het opzeggen lukt en er wordt niets geteld.
2. **Een weekwissel tijdens gebruik**, of twee meldingen tegelijk (store_conflict). Verwachting: er gaat geen telling verloren, één keer opnieuw proberen.
3. **Een lid dat in één week vaak dezelfde functie gebruikt.** Verwachting: het lid telt één keer mee.
4. **Een week met 1 tot en met 4 actieve leden.** Verwachting: de server stuurt geen enkel getal van die week door.
5. **Een niet-eigenaar die `cijfers_read` aanroept.** Verwachting: hij krijgt `owner_only` terug.

---

### Task 1: Rekenregels (`cijfers_v1/rules.cjs`)
- Create: `cijfers_v1/rules.cjs`, `cijfers_v1/rules.test.cjs`
- Produces:
  - Constanten:
    - `MIN_GROUP=5` en `PCT_FROM=20`;
    - `FEATURES`: een lijst van `{key,label}`;
    - `FEATURE_OF`: operatie → key;
    - `REASONS`: een lijst van `{key,label}`.
  - Functies:
    - `featureOf(op)` geeft een key of null terug.
    - `weekOf(day)` geeft de maandag van die week als `YYYY-MM-DD`.
    - `masked(n)` geeft `{n}` terug, of `{few:true}` als 0<n<5.
    - `revenue(entries, months)` geeft per maand `[{month,app,pt,total}]`. Het telt alleen `dir==='in'` en splitst op `part`.
    - `fixedMonthly(subs, clients)` geeft `{app,pt,total}` in centen per maand.
      - Een jaarabonnement telt als het jaarbedrag gedeeld door 12.
      - Een PT-pakket met `4w` telt als de prijs × 13 gedeeld door 12.
      - Abonnementen met `cancel_at_period_end` tellen niet mee.
    - `memberStats(list, now, months)` geeft `{counts:{free,pro,ai,trial,pt,gift}, months:[{month,new,stopped}], trials:{done,paid}}`. Het gebruikt `billing rules.summary` en `grantsFor`.
- Tests:
  - `masked(0)` geeft `{n:0}`.
  - `masked(3)` geeft `{few:true}`.
  - `masked(5)` geeft `{n:5}`.
  - Omzet splitst app en PT, en een terugbetaling verlaagt het bedrag.
  - Vaste maandomzet: jaar ÷ 12, 4w ×13 ÷ 12, en de opzegger telt niet mee.
  - Nieuw en gestopt per maand. Proef naar betaald.

### Task 2: Store en Python-driver
- Create: `cijfers_v1/store.cjs`, `store.test.cjs`, `cijfers_store.py`, `migrations/20261218_cijfers.sql`, `test_cijfers_store.py`
- Modify: `durable_local.py` (store toevoegen), `durable_local_front.cjs` (pipe-tag `cijfers`)
- Produces:
  - `OWNER_KEY`.
  - `empty()`, dat `{revision,week:null,weeks:[],reasons:{}}` teruggeeft.
  - Mutaties:
    - `use_mark{week,secret,feature,code}`. Een nieuwe week sluit de oude af in `weeks` met `{week,active,f}`, met maximaal 160 weken.
    - `reason_add{month,reason}`.
  - `memory()` en `remote(call)`, zoals in achieve.
- Tests:
  - Dezelfde code twee keer telt één keer.
  - Bij een weekwissel worden alleen de aantallen bewaard en verdwijnen het geheim en de codes.
  - Een ongeldige reden of feature geeft `mutation_invalid`.
  - Python: de migratie wordt één keer uitgevoerd. Load, put en list werken, en een conflict wordt gemeld.

### Task 3: Service en koppeling
- Create: `cijfers_v1/service.cjs`, `front.cjs`, `service.test.cjs`
- Modify: `durable_local_front.cjs`, `billing_v1/service.cjs` en `front.cjs` (`onCancelReason`)
- Produces:
  - `create({store,billing,geld,now,ownerActor,isMember})` geeft `{OPS:['cijfers_read'],handle,track(actor,op),reason(key)}`.
  - `cijfers_read` geeft `{ok,revenue,fixed,members,usage:{current,previous,total,quiet},ai:{measured:false},reasons:{total,rows|null}}` terug.
  - `usage` stuurt alleen gemaskeerde aantallen. Als een week minder dan 5 actieve leden heeft, wordt `rows` leeg en staat `few` op true.
  - `quiet` is het aantal leden zonder app-open in de laatste 2 weken, gemaskeerd.
- Tests:
  - `track` van dezelfde actor twee keer geeft 1.
  - De eigenaar telt niet mee.
  - `cijfers_read` door een lid geeft `owner_only`.
  - Bij 3 leden is er geen getal van 1 tot en met 4 in de JSON.
  - `billing_cancel` met de reden `te_duur` telt 1. Met de reden `xx` lukt het opzeggen wel, maar telt er niets.

### Task 4: Opzegreden en privacyteksten
- Modify:
  - `billing_v1/ui.js`: een keuzelijst met het label "Waarom stop je? (mag je overslaan)".
  - `coach_v1/ui.js`: de toestemmingstekst.
  - `member_v1/kit.js` en `screens.js`: de privacyzin.
- Create: `docs/privacy-alinea-cijfers.md`
- Test: de bestaande billing-UI-tests blijven groen, plus één test dat de reden wordt meegestuurd.

### Task 5: Eigenaar-pagina Cijfers
- Create: `owner_v1/cijfers.js` (FMZOwnerCijfers)
- Modify:
  - `owner_v1/ui.js`: het menu-item `cijfers` na `geld`;
  - `owner_v1/ui.css`;
  - de lijst met geserveerde bestanden en de script-tags.
- Blokken: Omzet (staafjes, 12 maanden), Leden, Gebruik, AI-kosten en Opzegredenen. Alle tekst gaat via textContent.
- Controle: in de browser met synthetische data, met screenshots voor Youri.

### Afronding
Draai de volledige Node-suite en de Python-tests, laat een frisse reviewer het geheel bekijken, en commit.
