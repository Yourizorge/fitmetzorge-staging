# Oefeninganimaties Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Elke oefening uit de bibliotheek (898) krijgt in de lokale app een eigen mini-Youri-animatie met het juiste materiaal, een Engelse naam en eigen makkelijke uitleg in nl/en/de.

**Architecture:** Eén skelet-rig (`FMZRig`, uit de proef) tekent per frame een SVG uit een bewegingsbeschrijving per oefening (sleutelstanden + materiaal + blik). Materiaal komt uit een tekenset (`FMZGear`). Bewegingen en teksten staan per spiergroep in data-bestanden; tests bewaken dekking, uniekheid en of elke stand fysiek kan. De ledenkaart en de schema-kiezer van de eigenaar lezen de bibliotheek.

**Tech Stack:** vanilla JS (UMD op globalThis), Node `node --test`, Playwright + Pillow voor de controleplaten. Lokaal in `_offline/phase6e_server_v1`.

**Spec:** `docs/superpowers/specs/2026-12-18-oefeninganimaties-design.md`. Proef: `mock/oefeningen.src.html` in de sessiemap (rig, ogen, spieren, drie oefeningen).

## Global Constraints
- Namen in alle schermen = `name_en` uit de bibliotheek, ook bij taal nl of de. Alleen de namen.
- Elke oefening een eigen bewegingsbeschrijving; geen twee gelijke.
- Uitleg zelf geschreven: 3–5 stappen, max. 25 woorden per stap, één "Let op"-tip, nl/en/de; geen gewichtscijfers, geen medische beloftes.
- Ogen half dicht, kijken naar het werk (`gaze`), de lach blijft. Gespierd lichaam zoals in de proef.
- Pauzeknop 44×44px; bij `prefers-reduced-motion` start de animatie niet vanzelf.
- Staging alleen lezen (supabase-staging); niets in productie of appfmz; niets pushen.
- Commits eindigen met `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Een spiergroep is pas klaar na Youri's akkoord op zijn controleplaat.

## Review Focus
- Oefening met materiaal dat de tekenset niet kent → test in Task 3 faalt met de naam van het materiaal, nooit een lege tekening.
- Bestaande schema's met vrij getypte namen (spar.cjs, fixtures, exercise_library) → elke naam vindt een oefening (Task 7-test); onbekend toont de eigen tekst zonder animatie, geen crash.
- Taal de/en/nl gewisseld → naam blijft Engels, uitleg wisselt (Task 6-test).
- Stand met ledemaat die niet kan reiken (hand te ver van schouder) → `check()` meldt het (Task 2-test), de groepstest faalt.
- Donkere modus → kaart en podium leesbaar (Task 6: kleuren uit `.lm`-variabelen, screenshot in dark).

---

### Task 1: Bibliotheek binnenhalen

**Files:**
- Create: `oefeningen_v1/catalog.json`, `oefeningen_v1/catalog.cjs`, `oefeningen_v1/catalog.test.cjs`, `oefeningen_v1/BRON.md`

**Interfaces:**
- Produces: `catalog.cjs` → `{all(): Entry[], bySlug(slug): Entry|null, groups(): string[]}` met `Entry={slug,name_en,primary,secondary:string[],equipment,group,pattern}`; `group` = `primary_muscle` uit staging.

- [ ] Stap 1: Licentie van `kinetic-place/exercises-json` nagaan (repo en de bron daarvan). Vrij te gebruiken → vastleggen in `BRON.md`. Anders stoppen en Youri vragen.
- [ ] Stap 2: Test `catalog: 898 unieke oefeningen met Engelse naam`: `all().length===898`, slugs uniek, elke `name_en` niet leeg, `groups()` bevat de 16 spiergroepen.
- [ ] Stap 3: Draaien: `node --test oefeningen_v1/catalog.test.cjs` → FAIL (bestand ontbreekt).
- [ ] Stap 4: Export via supabase-staging `execute_sql` (alleen `select`), opslaan als `catalog.json` (geen uitleg-teksten overnemen); `catalog.cjs` schrijven.
- [ ] Stap 5: Test → PASS. Commit "Oefeningen: bibliotheek".

### Task 2: Rig

**Files:** Create `oefeningen_v1/rig.js`, `oefeningen_v1/rig.test.cjs`

**Interfaces:**
- Consumes: hoofd-tekening uit `member_v1/kit.js` (exporteer daar `headSvg()` met `__EYES__`-plek; badges blijven gelijk).
- Produces: `FMZRig.frame(def, p:number 0..1) -> string` (SVG-inhoud, viewBox `20 10 200 172`), `FMZRig.phase(t:number, timing?) -> number`, `FMZRig.check(def) -> string[]` (lege lijst = goed).
- `def = {view:'side', gear:[{id,...opts}], keys:[{hip,sh,hand,handF?,foot,footF?,bar?}] (2–4), poles:{knee,elbow}, gaze:[x,y], timing?:{down,hold,up,rest}}`.

- [ ] Stap 1: Tests: `rig: proef-oefeningen tekenen` (frame geeft string met `<path` en geen `NaN`); `rig: check vindt onbereikbare hand` (hand 80 van schouder → melding met 'hand'); `rig: ogen volgen gaze` (twee gaze-waarden geven andere iris-positie); `rig: badges ongewijzigd` (`kit.js mini('lift')` gelijk aan opgeslagen snapshot).
- [ ] Stap 2: Draaien → FAIL.
- [ ] Stap 3: Rig uit de proef overzetten (ik, spieren, ogen, schoenen, torso), meerdere sleutelstanden (lineair tussen opeenvolgende keys), `check()` (afstand ≤ ledemaat+1, voeten op y≥166 of op materiaal-oppervlak dat gear opgeeft).
- [ ] Stap 4: → PASS. Commit "Oefeningen: rig".

### Task 3: Materiaal

**Files:** Create `oefeningen_v1/gear.js`, `oefeningen_v1/gear.test.cjs`

**Interfaces:**
- Produces: `FMZGear.draw(item, ctx) -> {back:string, front:string}`; `FMZGear.surface(item) -> {y:number,x0:number,x1:number}|null`; `FMZGear.ids()`; `FMZGear.forEquipment(equipment:string) -> string[]` (standaard-materiaal per staging-`equipment`).
- Ids minimaal: `bench_flat, bench_incline, bench_decline, rack, barbell, ez_bar, trap_bar, dumbbell, kettlebell, cable_stack, handle, rope, lat_bar, ankle_strap, machine_press, machine_leg_press, machine_leg_ext, machine_leg_curl, machine_pec_deck, smith, pullup_bar, dip_bars, band, swiss_ball, medicine_ball, box, mat, foam_roller`.

- [ ] Stap 1: Test `gear: elk materiaal uit de bibliotheek heeft een tekening`: voor elke unieke `equipment` uit `catalog` geeft `forEquipment` ≥1 id dat in `ids()` staat; `draw` geeft niet-lege strings zonder `NaN`.
- [ ] Stap 2: → FAIL. Stap 3: tekenen in de proefstijl (contour `#3B2A21`, fjord-kleuren). Stap 4: → PASS. Commit "Oefeningen: materiaal".

### Task 4: Bewegingen- en tekstregister + regels

**Files:** Create `oefeningen_v1/poses/index.cjs`, `oefeningen_v1/text/index.cjs`, `oefeningen_v1/register.test.cjs`

**Interfaces:**
- Produces: `poses/<group>.js` → `module.exports={[slug]: def}`; `text/<group>.js` → `{[slug]:{nl:{short,steps:string[],tip},en:{…},de:{…}}}`; `index.cjs` → `{pose(slug), text(slug,lang), done(group):boolean}`.

- [ ] Stap 1: Tests: `register: elke beschreven oefening bestaat in de bibliotheek`; `register: geen twee gelijke bewegingen` (JSON van keys+gear vergeleken); `register: elke beweging haalt check()`; `register: uitleg-regels` (3–5 stappen, ≤25 woorden, tip aanwezig, nl/en/de, geen `/\d+\s*(kg|kilo|%)/i`, geen `geneest|genezen|cure|heilt`); `register: klare groepen zijn compleet` (voor elke groep in `DONE` hebben alle slugs pose+text).
- [ ] Stap 2: → FAIL. Stap 3: register + `DONE=[]` schrijven; de drie proef-oefeningen als eerste data. Stap 4: → PASS. Commit.

### Task 5: Controleplaat voor Youri

**Files:** Create `oefeningen_v1/tools/plaat.cjs` (Playwright), `oefeningen_v1/tools/plaat.html`

- [ ] `node oefeningen_v1/tools/plaat.cjs <group>` maakt in `shots/oefeningen/<group>/`: één overzicht-PNG (raster met per oefening begin- en eindstand en Engelse naam) en een GIF per oefening (34 frames, Pillow). Controle: draaien op de proef-oefeningen geeft 1 PNG + 3 GIF's. Commit.

### Task 6: Oefeningkaart in de leden-app

**Files:** Create `member_v1/oefening.js`, `member_v1/oefening.test.cjs`; Modify `member_v1/screens.js`, `member_v1/ui.css`, `durable_local_front.cjs` (scripts serveren: rig.js, gear.js, poses, text)

**Interfaces:**
- Produces: `FMZMemberOefening.card(c, slug)`, `FMZMemberOefening.name(slug|label) -> string` (altijd `name_en`, anders de eigen tekst).

- [ ] Stap 1: Tests: `oefening: naam blijft Engels in nl/en/de`; `oefening: onbekende naam toont eigen tekst zonder animatie`; `oefening: reduced motion start stil`.
- [ ] Stap 2: → FAIL. Stap 3: kaart zoals de proef; in het trainingsscherm wordt de oefeningnaam een knop naar de kaart; namen via `name()`; dark-mode kleuren uit `.lm`. Stap 4: → PASS, volle suite groen, screenshots licht+donker naar Youri. Commit.

### Task 7: Schema-kiezer en bijnamen

**Files:** Create `oefeningen_v1/aliases.cjs`, `oefeningen_v1/aliases.test.cjs`; Modify `owner_v1/work.js` (oefening kiezen uit lijst met zoeken), `coach_v1/parse.cjs` (namen → slug)

- [ ] Stap 1: Tests: `aliases: alle bestaande namen vinden een oefening` (elke naam uit `coach_v1/spar.cjs`, `youri_ai_v1/exercise_library.cjs` labels nl/en/de, `youri_ai_v1/fixtures.cjs`); `aliases: zoeken op nl en en` ("zijwaarts heffen" en "side raise" → zelfde slug).
- [ ] Stap 2: → FAIL. Stap 3: bijnamenlijst + zoekfunctie `find(q) -> slug[]`; schema's slaan `slug` op naast de oude tekst. Stap 4: → PASS, suite groen. Commit.

### Task 8–22: Per spiergroep bewegingen en uitleg

Eén task per groep, in deze volgorde (aantal): chest (88), back (76), shoulders (131), triceps (74), biceps (54), forearms (25), quadriceps (150), hamstrings (80), glutes (24), calves (28), adductors + abductors (21), lower-back (28), trapezius (15), core (96), neck (8).

Per groep:
- [ ] Stap 1: Groep toevoegen aan `DONE` → `register: klare groepen zijn compleet` FAIL met de ontbrekende slugs.
- [ ] Stap 2: Per oefening `poses/<group>.js` en `text/<group>.js` vullen (eigen beweging, juist materiaal, gaze naar het werk; uitleg zelf geschreven). Grote groepen in delen van ±40 met tussentijds `node --test oefeningen_v1/`.
- [ ] Stap 3: Alle register-tests PASS.
- [ ] Stap 4: Controleplaat maken (Task 5) en zelf elke GIF bekijken; foute bewegingen herstellen.
- [ ] Stap 5: Plaat + een paar GIF's naar Youri sturen. **Stoppunt:** wachten op zijn akkoord; zijn opmerkingen verwerken.
- [ ] Stap 6: Commit "Oefeningen: <groep> (n)".

### Task 23: Eindcontrole
- [ ] Volle suite groen; register meldt 898/898; frisse reviewer op de hele reeks; screenshots van de app naar Youri.
