# Geld (eenvoudige administratie + PT-facturen) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eén eigenaar-scherm "Geld" in Beheer met App / PT / Alles, zelf in te voeren inkomsten en kosten, automatisch app-geld, PT-facturen, btw-hulp per kwartaal, kilometers en downloads — lokaal in de duurzame staging-app.

**Architecture:** Nieuwe map `_offline/phase6e_server_v1/geld_v1/`, opgebouwd als `billing_v1`: pure rekenregels (`tax.cjs`, `invoices.cjs`), een mutatiecontract met pure `apply()` (`store.cjs`), een PostgreSQL-driver over de private stdin-pipe (`geld_store.py`, tag `{"geld":1}`), operaties voor de eigenaar (`service.cjs`), koppeling in `durable_local_front.cjs`, en een browserscherm (`model.js` + `ui.js` + `ui.css`). billing_v1 meldt geldgebeurtenissen via een callback; geld_v1 boekt ze idempotent.

**Tech Stack:** Node (CommonJS, `node:test`), Python 3.13 + psycopg (lokale PG17 op 127.0.0.1:5433, database `fmz_staging_lokaal`), vanilla browser-JS.

**Spec:** `docs/superpowers/specs/2026-12-17-geld-administratie-design.md`

## Global Constraints

- Alleen staging, lokaal. Nooit de actieve appfmz, de live Supabase of `fmz_accounting` aanraken of lezen tijdens het bouwen.
- Geen echt geld, geen echte e-mail (lokale outbox), geen echte bedrijfsgegevens: nepgegevens in fixtures.
- Alle geld-operaties alleen voor de eigenaar (`OWNER_ACTOR`, youri@example.invalid); anderen krijgen `owner_only`.
- Bedragen in hele centen (`Number.isSafeInteger`). Datums als tekst `'YYYY-MM-DD'` (Europe/Amsterdam-kalenderdag), nooit als ms, zodat kwartaal- en jaargrenzen niet van tijdzone afhangen.
- Ingevoerde bedragen zijn inclusief btw, behalve bij verlegde btw (dan is het factuurbedrag het netto bedrag).
- Factuurnummer `FMZ-JJJJ-n`, oplopend zonder gaten per jaar; concepten hebben geen nummer; een verstuurde factuur wordt nooit gewijzigd of verwijderd, alleen gecrediteerd.
- Teksten in het Nederlands, gewone taal, geen boekhoudwoorden (geen "debet", "grootboek", "voorbelasting" in knoppen; in de btw-hulp mag de vakjesnaam van de aangifte staan met uitleg).
- Huisstijl fjord: `#30566A`, `#23414F`, `#C9DAE1`, `#F7F8F6`; zelfde stijl als Beheer (`billing_v1/ui.css`).
- Bestanden nooit bewerken met PowerShell `Get-Content`/`Set-Content` (mojibake/BOM). Edit-tool of `[IO.File]::WriteAllText` met `New-Object Text.UTF8Encoding($false)`.
- Elke PowerShell-aanroep begint met: `$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')`.
- Node-tests: vanuit `_offline/phase6e_server_v1`: `node --test --test-reporter=tap geld_v1/<file>.test.cjs 2>&1 | Select-String '^# (pass|fail)|^not ok'`. Python: `py -3.13 -m unittest geld_v1.test_geld_store`.
- Commits eindigen met `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Niets pushen.

## Review Focus

1. **Gedeelde kosten met oneven centen** (bv. €0,01 of €9,99 50/50): App + PT moet exact Alles zijn, ook voor de btw — test in Task 1.
2. **Factuurnummers bij gelijktijdig of mislukt versturen, of na verwijderen van een concept**: geen gaten, geen dubbele nummers — tests in Task 2 en Task 4.
3. **Datum op een grens** (31-12 vs 01-01, 30-09 vs 01-10) en **bewerken in een afgesloten kwartaal**: juiste periode, wijziging geweigerd met `period_closed` — tests in Task 1 en Task 4.
4. **Terugbetaling in een ander kwartaal dan de betaling**: telt als minder omzet in het kwartaal van de terugbetaling — test in Task 5.
5. **Bedrag invoeren zoals een Nederlander typt** (`12,50`, `1.234,56`, `€ 5`, `-3`, `0`, `abc`): juist bedrag of duidelijke weigering — test in Task 7.

---

### Task 1: Rekenregels (btw, delen, perioden, btw-hulp, kilometers)

**Files:**
- Create: `_offline/phase6e_server_v1/geld_v1/tax.cjs`
- Test: `_offline/phase6e_server_v1/geld_v1/tax.test.cjs`

**Interfaces:**
- Produces:
  - `MODES = ['nl21','nl9','none','eu_reverse','noneu_reverse']`
  - `CATEGORIES`: frozen object `{key:{dir:'in'|'out', mode, label}}` with exactly these keys/defaults:
    in: `app_abonnement` nl21 "App-abonnementen", `pt` nl21 "Personal training", `overig_in` nl21 "Overige inkomsten";
    out: `huur` nl21 "Zaal of huur", `materiaal` nl21 "Materiaal en apparatuur", `telefoon` nl21 "Telefoon en internet", `software` nl21 "Software en apps", `ai` noneu_reverse "AI-kosten", `reclame` nl21 "Reclame", `opleiding` nl21 "Opleiding", `reis_ov` nl9 "Openbaar vervoer", `verzekering` none "Verzekering", `bank` none "Bankkosten", `stripe` none "Stripe-kosten", `overig_uit` nl21 "Overige kosten".
  - `vatOf(amount:int, mode) -> {gross, net, vat, reverse:boolean}`: nl21 `vat=round(amount*21/121)`, nl9 `round(amount*9/109)`, `gross=amount`, `net=gross-vat`; none `vat=0`; reverse modes: `net=amount`, `vat=round(amount*21/100)`, `gross=amount` (paid amount), `reverse=true`.
  - `parts(entry) -> {app:{gross,vat}, pt:{gross,vat}}`: part `'app'`/`'pt'` all to that side; `'shared'`: `app.gross=round(gross*share_app/100)`, `app.vat=round(vat*share_app/100)`, pt gets the remainder of both.
  - `periodRange({kind:'month'|'quarter'|'year', year, n}) -> {from:'YYYY-MM-DD', to:'YYYY-MM-DD'}` (inclusive), `inPeriod(date, period) -> boolean`, `periodOf(date, kind) -> period`.
  - `summary(entries, side:'app'|'pt'|'all', period) -> {in, out, vat, left, count}`: per entry in the period, take `parts` (all = sum of both). `in` = sum gross of dir `in`; `out` = sum gross of dir `out`; `vat` = vat of `in` − vat of non-reverse `out` (reverse entries add their vat to both sides → net 0); `left = in − out − vat`. Entries with `dir:'in'` and negative amount (refunds) reduce `in`.
  - `vatReturn(entries, period) -> {r1a:{base,vat}, r1b:{base,vat}, r1e:{base}, r4a:{base,vat}, r4b:{base,vat}, r5b, total}` in cents over side all: in nl21 → 1a (base=net), in nl9 → 1b, in none → 1e; out noneu_reverse → 4a, out eu_reverse → 4b; `r5b` = vat of all out entries (non-reverse + reverse); `total = r1a.vat+r1b.vat+r4a.vat+r4b.vat − r5b`.
  - `deadline(period) -> 'YYYY-MM-DD'`: last day of the month after the period end.
  - `trips(tripList, period, rateCents) -> {km, amount}` (`amount = km*rateCents`).

- [ ] **Step 1: Write the failing tests** (`tax.test.cjs`, `node:test` + `assert/strict`):

```js
test('vat 21 and 9 incl., none, reverse',()=>{
 assert.deepEqual(T.vatOf(12100,'nl21'),{gross:12100,net:10000,vat:2100,reverse:false});
 assert.deepEqual(T.vatOf(1090,'nl9'),{gross:1090,net:1000,vat:90,reverse:false});
 assert.equal(T.vatOf(500,'none').vat,0);
 assert.deepEqual(T.vatOf(2000,'noneu_reverse'),{gross:2000,net:2000,vat:420,reverse:true});
});
test('shared odd cents: app + pt equals the whole, also vat',()=>{
 for(const amount of [1,999,12345]){const e={dir:'out',amount,mode:'nl21',part:'shared',share_app:50,date:'2026-10-01'};
  const p=T.parts(e),v=T.vatOf(amount,'nl21');assert.equal(p.app.gross+p.pt.gross,amount);assert.equal(p.app.vat+p.pt.vat,v.vat);}
});
test('summary per side and all; app+pt = all',()=>{
 const q={kind:'quarter',year:2026,n:4};
 const E=[{dir:'in',amount:12100,mode:'nl21',part:'pt',share_app:0,date:'2026-10-02'},
  {dir:'in',amount:1999,mode:'nl21',part:'app',share_app:100,date:'2026-12-31'},
  {dir:'out',amount:3001,mode:'nl21',part:'shared',share_app:50,date:'2026-11-05'},
  {dir:'out',amount:2000,mode:'noneu_reverse',part:'app',share_app:100,date:'2026-11-30'},
  {dir:'in',amount:5000,mode:'nl21',part:'pt',share_app:0,date:'2027-01-01'}]; // other quarter
 const a=T.summary(E,'app',q),p=T.summary(E,'pt',q),all=T.summary(E,'all',q);
 for(const k of ['in','out','vat','left'])assert.equal(a[k]+p[k],all[k]);
 assert.equal(all.in,14099);assert.equal(all.out,5001);assert.equal(all.count,4);
});
test('periods and borders',()=>{
 assert.deepEqual(T.periodRange({kind:'quarter',year:2026,n:3}),{from:'2026-07-01',to:'2026-09-30'});
 assert.equal(T.inPeriod('2026-09-30',{kind:'quarter',year:2026,n:3}),true);
 assert.equal(T.inPeriod('2026-10-01',{kind:'quarter',year:2026,n:3}),false);
 assert.deepEqual(T.periodOf('2026-12-31','quarter'),{kind:'quarter',year:2026,n:4});
 assert.equal(T.deadline({kind:'quarter',year:2026,n:4}),'2027-01-31');
 assert.equal(T.deadline({kind:'quarter',year:2026,n:1}),'2026-04-30');
});
test('vat return boxes',()=>{
 const r=T.vatReturn([{dir:'in',amount:12100,mode:'nl21',part:'pt',share_app:0,date:'2026-10-02'},
  {dir:'out',amount:2000,mode:'noneu_reverse',part:'app',share_app:100,date:'2026-11-30'},
  {dir:'out',amount:6050,mode:'nl21',part:'pt',share_app:0,date:'2026-11-01'}],{kind:'quarter',year:2026,n:4});
 assert.deepEqual(r.r1a,{base:10000,vat:2100});assert.deepEqual(r.r4a,{base:2000,vat:420});
 assert.equal(r.r5b,420+1050);assert.equal(r.total,2100+420-1470);
});
test('trips',()=>assert.deepEqual(T.trips([{date:'2026-10-03',km:12},{date:'2026-09-30',km:99}],{kind:'quarter',year:2026,n:4},23),{km:12,amount:276}));
```

- [ ] **Step 2: Run** `node --test --test-reporter=tap geld_v1/tax.test.cjs` — Expected: FAIL (`Cannot find module './tax.cjs'`).
- [ ] **Step 3: Implement `geld_v1/tax.cjs`** with the exports above (`module.exports=Object.freeze({...})`, `CATEGORIES` deep-frozen).
- [ ] **Step 4: Run** the same command — Expected: `# pass 6`, `# fail 0`.
- [ ] **Step 5: Commit** `git add _offline/phase6e_server_v1/geld_v1/tax.*` — message `geld: tax rules (vat, shared split, periods, vat return, trips)`.

---

### Task 2: Facturen-regels

**Files:**
- Create: `_offline/phase6e_server_v1/geld_v1/invoices.cjs`
- Test: `_offline/phase6e_server_v1/geld_v1/invoices.test.cjs`

**Interfaces:**
- Consumes: none.
- Produces:
  - `totals(lines:[{text,qty,price}], vatRate:int) -> {gross, net, vat}`: `price` in cents incl. btw, `gross=Σ qty*price`, `vat=round(gross*vatRate/(100+vatRate))`.
  - `nextNumber(prefix, year, startN, issuedNumbers:string[]) -> string`: `${prefix}-${year}-${n}` with `n = max(startN-1, highest n among issued numbers of that year/prefix) + 1`.
  - `status(inv, today) -> 'concept'|'open'|'te_laat'|'betaald'|'gecrediteerd'`: draft → concept; `credited_by` set → gecrediteerd; status paid → betaald; sent and `due < today` → te_laat; else open.
  - `creditOf(inv, id, today) -> draft invoice` with the same client snapshot, lines with negated `price`, `credit_of: inv.id`, text prefix "Creditering van <number>: ".
  - `nextDate(date, cycle:'4w'|'month', anchorDay:int) -> 'YYYY-MM-DD'`: 4w = +28 days; month = next month on `anchorDay`, clamped to that month's last day.
  - `dueRecurring(clients, today) -> [{clientId, date}]` for every client with `package` whose `package.next <= today`.
  - Invoice record shape (used by Task 3/4): `{id, number:null|string, client:id, client_snapshot:{name,address,email}, date, due, lines, vat_rate, status:'draft'|'sent'|'paid', paid_on:null|date, credit_of:null|id, credited_by:null|id, sent_at:null|date}`.

- [ ] **Step 1: Write the failing tests:**

```js
test('totals incl. vat',()=>assert.deepEqual(I.totals([{text:'PT 4 lessen',qty:4,price:6050}],21),{gross:24200,net:20000,vat:4200}));
test('numbers: no gaps, continue from start, per year',()=>{
 assert.equal(I.nextNumber('FMZ',2026,41,[]),'FMZ-2026-41');
 assert.equal(I.nextNumber('FMZ',2026,41,['FMZ-2026-41','FMZ-2026-42','FMZ-2025-90']),'FMZ-2026-43');
 assert.equal(I.nextNumber('FMZ',2027,1,['FMZ-2026-43']),'FMZ-2027-1');
});
test('status',()=>{
 const base={status:'sent',due:'2026-12-10',credited_by:null};
 assert.equal(I.status({...base,status:'draft'},'2026-12-17'),'concept');
 assert.equal(I.status(base,'2026-12-10'),'open');
 assert.equal(I.status(base,'2026-12-11'),'te_laat');
 assert.equal(I.status({...base,status:'paid'},'2027-01-01'),'betaald');
 assert.equal(I.status({...base,credited_by:'i2'},'2027-01-01'),'gecrediteerd');
});
test('credit invoice negates lines',()=>{
 const c=I.creditOf({id:'i1',number:'FMZ-2026-41',client:'c1',client_snapshot:{name:'A',address:'B',email:'a@example.invalid'},lines:[{text:'PT',qty:2,price:6050}],vat_rate:21},'i2','2026-12-17');
 assert.equal(c.credit_of,'i1');assert.equal(c.status,'draft');assert.equal(c.number,null);
 assert.equal(I.totals(c.lines,21).gross,-12100);
});
test('recurring dates',()=>{
 assert.equal(I.nextDate('2026-12-03','4w',3),'2026-12-31');
 assert.equal(I.nextDate('2026-01-31','month',31),'2026-02-28');
 assert.equal(I.nextDate('2026-02-28','month',31),'2026-03-31');
 assert.deepEqual(I.dueRecurring([{id:'c1',package:{next:'2026-12-17'}},{id:'c2',package:{next:'2026-12-18'}},{id:'c3',package:null}],'2026-12-17'),[{clientId:'c1',date:'2026-12-17'}]);
});
```

- [ ] **Step 2: Run** `node --test --test-reporter=tap geld_v1/invoices.test.cjs` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement `geld_v1/invoices.cjs`** (date math on UTC `Date` built from the string parts only).
- [ ] **Step 4: Run** — Expected: `# pass 5`, `# fail 0`.
- [ ] **Step 5: Commit** — `geld: invoice rules (totals, numbering, status, credit, recurring)`.

---

### Task 3: Opslag (contract + PostgreSQL over de pipe)

**Files:**
- Create: `geld_v1/store.cjs`, `geld_v1/store.test.cjs`, `geld_v1/geld_store.py`, `geld_v1/migrations/20261217_geld.sql`, `geld_v1/test_geld_store.py` (all under `_offline/phase6e_server_v1/`)
- Modify: `durable_local.py` (serve_main pipe dispatch, next to billing at ~line 303–314), `durable_local_front.cjs` (pipe tags ~line 211–221)

**Interfaces:**
- Consumes: Task 1 `MODES`, `CATEGORIES`; Task 2 invoice record shape.
- Produces (`store.cjs`):
  - Documents by key: `'settings'` and `'y<YYYY>'` (e.g. `'y2026'`). `emptySettings()` → `{revision:0, settings:{company:'',address:'',kvk:'',vat_number:'',iban:'',email:'',prefix:'FMZ',start_number:1,vat_period:'quarter',km_rate:23,pt_vat_rate:21,payment_days:14,share_app:50}, clients:[], drafts:[], closed:[], outbox:[], notices:[]}`; `emptyYear()` → `{revision:0, entries:[], trips:[], invoices:[]}`.
  - Records: entry `{id,date,dir,amount,mode,category,part,share_app,text,file,source,source_key,at}` (`amount` non-zero safe int, negative only with `source:'app'` refunds or credit payments; `text` ≤120; `source` null|'app'|'invoice'; `source_key` null|id, unique per doc); trip `{id,date,from,to,km,part,share_app,at}` (km 1..2000); client `{id,actor:null|string,name,address,email,package:null|{text,price,cycle,anchor,next}}`.
  - Settings-doc ops: `settings_put{record}`, `client_put{record}`, `draft_put{record}`, `draft_delete{id}`, `closed_put{key}` / `closed_delete{key}` (key `'2026-Q4'`), `outbox_put{record:{id,to,subject,body,at}}`, `notice_put{key}`.
  - Year-doc ops: `entry_put{record}`, `entry_delete{id}`, `trip_put{record}`, `trip_delete{id}`, `invoice_issue{record}` (status sent, number set; fails `store_conflict` when the number or id already exists), `invoice_paid{id,paid_on}`, `invoice_credited{id,by}`.
  - `apply(doc, key, mutations) -> doc` pure, revision+1; any rule break throws `mutation_invalid`; a duplicate `source_key` throws `duplicate`. Caps: entries 5000, trips 2000, invoices 1000, clients 500, drafts 200, outbox 500.
  - `memory()` and `remote(call)` returning `{load(key), apply(key, revision, mutations), years(), filePut({name,mime,data}), fileGet(id)}` — same style as `billing_v1/store.cjs`.
- Produces (`geld_store.py`, class `GeldStore(dsn)`): schema `fmz_geld_local`, tables `docs(key text primary key, revision int not null, doc jsonb not null, updated_at timestamptz)` and `files(id text primary key, name text, mime text, bytes bytea, sha256 text, created_at timestamptz)`, migration bookkeeping like billing. `handle_line(line)` answers only `{"geld":1,...}` with ops `load{key}`, `put{key,revision,doc}` (optimistic, `store_conflict`), `years`, `file_put{name,mime,data(base64)}` (mime in `image/jpeg,image/png,image/webp,application/pdf`, ≤5 MiB decoded, else `file_invalid`) → `{id}`, `file_get{id}` → `{name,mime,data}`. Key pattern `^(settings|y\d{4})$`, `MAX_DOC = 4 MiB`.

- [ ] **Step 1: Write failing tests** in `store.test.cjs`:
  - `entry_put` then `entry_delete` round-trip on `'y2026'`; revision goes 0→1→2.
  - second `entry_put` with the same `source_key` throws `duplicate`.
  - `invoice_issue` with an existing number throws `store_conflict`; with a fresh one succeeds; a later `entry_put` cannot change it and no op deletes a sent invoice (`invoice_issue` on same id throws).
  - invalid inputs throw `mutation_invalid`: `amount:0`, `amount:1.5`, `date:'2026-13-01'`, `mode:'x'`, `part:'both'`, `share_app:101`, text of 121 chars.
  - `memory().apply` with a stale revision throws `store_conflict`.
  And in `test_geld_store.py` (`unittest`, skip when the PG env file is missing, same as `billing_v1/test_store.py`): put/load round-trip, stale revision → `store_conflict`, file_put/file_get round-trip, file of 6 MiB → `file_invalid`, non-geld line → `None`.
- [ ] **Step 2: Run** node and python tests — Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** `store.cjs`, the migration and `geld_store.py`; in `durable_local.py` import `geld_store` like billing and dispatch `youri.handle_line(line) or billing.handle_line(line) or geld.handle_line(line)`; in `durable_local_front.cjs` add tag `'geld'` and return `geldStore=pipe('geld')` from `startBackend`.
- [ ] **Step 4: Run** `node --test --test-reporter=tap geld_v1/store.test.cjs`, `py -3.13 -m unittest geld_v1.test_geld_store`, and `py -3.13 -m unittest test_durable_local` — Expected: all pass.
- [ ] **Step 5: Commit** — `geld: durable store over the private pipe`.

---

### Task 4: Operaties voor de eigenaar

**Files:**
- Create: `geld_v1/service.cjs`, `geld_v1/service.test.cjs`, `geld_v1/csv.cjs`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: `create({store, now:()=>ms, today:()=>'YYYY-MM-DD', ownerActor, nameFor, ptClients:()=>[{actor,name,email}]}) -> {OPS, handle(actor, body), tick(), recordApp(event)}`. Every op returns `{ok:true,...}` or `{ok:false, code}` with codes from: `owner_only, request_invalid, not_found, period_closed, invoice_sent, store_conflict, store_unavailable, file_invalid, settings_missing`. Store conflicts retry 3× internally.
  - `geld_read{period, side}` → `{period, side, summary, vat:{...vatReturn, deadline}, trips, rows:[{kind:'entry'|'invoice'|'trip', id, date, text, amount (side share), part, category, status?, file?}], invoices:[...with status()], drafts, clients, settings, closed:boolean, notice:null|{text}}` (rows newest first; `amount` signed: in +, out −).
  - `geld_entry_save{record without at/source}` (new when id missing; `id` from `rid('e')`), `geld_entry_delete{id}`; only entries with `source:null` can be changed or deleted by hand (others `request_invalid`).
  - `geld_trip_save`, `geld_trip_delete`.
  - `geld_client_save{record}` (PT client; `actor` optional, then name/email from `nameFor`).
  - `geld_invoice_save{draft}` (draft only), `geld_invoice_delete{id}` (draft only), `geld_invoice_send{id}` → number via `nextNumber(settings.prefix, year of today, settings.start_number, issued numbers of that year)`, `date=today`, `due=today+payment_days`, client snapshot frozen, outbox mail "Factuur <number> van FitMetZorge" (local), draft removed after issue; needs company, iban and kvk in settings else `settings_missing`.
  - `geld_invoice_paid{id, paid_on}` → also `entry_put` in year doc of `paid_on`: `{dir:'in', amount:gross, mode:'nl21' (pt_vat_rate 9 → 'nl9'), category:'pt', part:'pt', source:'invoice', source_key:'inv-'+id}`. For a credit invoice the entry amount is negative.
  - `geld_invoice_credit{id}` → issues the credit draft via `creditOf` and sends it at once, marks original `credited_by`.
  - `geld_settings_save{record}`, `geld_close{key}`, `geld_reopen{key}`.
  - `geld_file_put{name,mime,data}` → `{id}`; `geld_file_get{id}` → `{name,mime,data}`.
  - `geld_export{period, side}` → `{filename:'fitmetzorge-<side>-<period label>.csv', text}` built by `csv.cjs`: UTF-8 BOM, `;` separator, decimal comma, columns `Datum;Soort;Omschrijving;Deel;Bedrag incl. btw;Btw;Bedrag excl. btw;Btw-soort;Bon`, values with `;`, `"` or newline quoted with doubled quotes, a final totals row.
  - Closed periods: any save/delete of an entry, trip, or `invoice_paid` with a date in a closed quarter → `period_closed`.
  - `tick()`: (a) for each `dueRecurring` client create a draft (lines from `package`) and advance `package.next` with `nextDate`; (b) from 7 days before `deadline` of the current return period until it, put a notice once per period (`notice_put{key:'vat-2026-Q4'}`) and an outbox mail "Btw-aangifte <kwartaal> uiterlijk <datum>".
  - `recordApp(event)` → see Task 5.

- [ ] **Step 1: Write failing tests** (memory store; `today` fixed at `'2026-12-17'`):
  - non-owner → `owner_only` for every op in `OPS`.
  - add PT income €121 and a shared cost €30,01; `geld_read` with side app, pt, all: `summary` matches Task 1 and app+pt=all.
  - send flow: settings missing → `settings_missing`; after settings (`start_number:41`) send two drafts → `FMZ-2026-41`, `FMZ-2026-42`; deleting a third draft then sending a fourth gives `FMZ-2026-43` (no gap); a sent invoice cannot be saved or deleted (`invoice_sent`).
  - two `geld_invoice_send` calls racing on different drafts (run with `Promise.all`) give two different consecutive numbers.
  - paid → one PT entry with `source_key 'inv-<id>'`; paying twice gives still one entry.
  - credit of a paid invoice → new number, original status `gecrediteerd`, PT `in` for the quarter back to 0 after paying the credit.
  - close `2026-Q4`, then saving an entry dated `2026-11-01` → `period_closed`; dated `2027-01-02` → ok; reopen → ok.
  - export: text starts with `﻿Datum;`, amount `121,00`, a description `a;"b"` appears as `"a;""b"""`.
  - tick: client package `{price:6050, cycle:'4w', next:'2026-12-17'}` → one draft and `next:'2027-01-14'`; second tick same day → still one draft. With today `'2027-01-24'` a vat notice for 2026-Q4 appears once; on `'2027-01-23'` none.
- [ ] **Step 2: Run** `node --test --test-reporter=tap geld_v1/service.test.cjs` — Expected: FAIL.
- [ ] **Step 3: Implement** `service.cjs` and `csv.cjs`.
- [ ] **Step 4: Run** — Expected: all pass.
- [ ] **Step 5: Commit** — `geld: owner operations (entries, invoices, close, export, tick)`.

---

### Task 5: App-geld uit de abonnementen

**Files:**
- Modify: `billing_v1/stripe.cjs` (fee on paid invoices and refunds), `billing_v1/webhooks.cjs`, `billing_v1/service.cjs` (withdraw), `billing_v1/front.cjs` (new option `onMoney`)
- Modify: `geld_v1/service.cjs` (`recordApp`)
- Test: `geld_v1/app_money.test.cjs`

**Interfaces:**
- Produces: billing `create({..., onMoney=async()=>{}})` calls `onMoney({key, date:'YYYY-MM-DD', kind:'payment'|'refund'|'fee', amount, actor, plan})` after the store write succeeded:
  - `invoice.paid` → `payment` with `key:'pay-'+invoice.id`, amount `amount_paid`; plus `fee` with `key:'fee-'+invoice.id`, amount = simulator fee `round(amount_paid*0.015)+25` (sim value, the real Stripe fee comes from the balance transaction later).
  - withdraw refund → `refund` with `key:'ref-'+refund.id`, negative amount.
  - Date = the Amsterdam calendar day of the event time.
- Produces: geld `recordApp(event)` → `entry_put` in the year doc of `date`: payment/refund `{dir:'in', mode:'nl21', category:'app_abonnement', part:'app', source:'app', source_key:key}`; fee `{dir:'out', mode:'none', category:'stripe', part:'app'}`. `duplicate` → treated as done. Failures are logged and retried on the next `tick()` from a small in-memory queue (no money event is lost while the process runs).
- Ruling to ledger: AI-kosten worden **niet** automatisch geboekt (er zijn nog geen echte AI-kosten; de echte rekening van de AI-leverancier voert Youri in als kost "AI-kosten"). `geld_read` toont wel `aiEstimate` (som van billing `aiCostFor` over leden) als hint, niet in de getallen.

- [ ] **Step 1: Write failing tests:** with one shared memory billing store and geld store wired via `onMoney`:
  - pay AI month (€19,99) on `2026-12-17` → geld app summary Q4: `in 1999`, `out 55` (fee `round(29.985)+25=55`), counted once even when the webhook event is delivered twice.
  - withdraw on `2027-01-02` of a payment made `2026-12-30` → Q4 2026 `in` unchanged, Q1 2027 `in` negative refund amount (Review Focus 4).
- [ ] **Step 2: Run** `node --test --test-reporter=tap geld_v1/app_money.test.cjs` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the geld and billing tests: `node --test --test-reporter=tap geld_v1/*.test.cjs billing_v1/*.test.cjs` — Expected: all pass.
- [ ] **Step 5: Commit** — `geld: book app payments, refunds and Stripe fees automatically`.

---

### Task 6: Koppeling in de app

**Files:**
- Modify: `durable_local_front.cjs`
- Create: `geld_v1/front.cjs`, `geld_v1/front.test.cjs`

**Interfaces:**
- Produces: `geld_v1/front.cjs` `create({geldStore, billing, now}) -> {ready, OPS, handle(actor, raw), tick}`; flattens `{operation,input}` like `billing_v1/front.cjs`; `today()` = Amsterdam date of `now()` (`Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam'})`).
- In `durable_local_front.cjs`: create geld before billing; pass `onMoney: geld.recordApp` to billing; route `/api/extensions` ops in `geld.OPS` to `geld.handle(actor, body)`; hourly `geld.tick()` next to the billing tick; add `geld_v1/ui.css`, `geld_v1/model.js`, `geld_v1/ui.js` to the asset list (after `billing_v1/owner_ui.js`). Check the request-body size limit of `/api/extensions`; if below 7 000 000 bytes, allow up to that for `geld_file_put` only.
- Test (`front.test.cjs`): owner `geld_read` through `handle` works with `{operation,input}`; member gets `owner_only`; an app payment through the billing simulator shows up in `geld_read` app rows; `geld_file_put` of a 4 MiB image succeeds through the front.

- [ ] **Step 1: Write the failing test.**  - [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**  - [ ] **Step 4: Run** the full suite: from `_offline/phase6e_server_v1`, all `*.test.cjs` (excluding node_modules) plus `py -3.13 -m unittest billing_v1.test_store geld_v1.test_geld_store test_durable_local` — Expected: 0 fail.
- [ ] **Step 5: Commit** — `geld: wire into the durable front`.

---

### Task 7: Het scherm "Geld"

**Files:**
- Create: `geld_v1/model.js` (pure, `module.exports` when present else `window.FMZGeldModel`), `geld_v1/model.test.cjs`, `geld_v1/ui.js` (`window.FMZGeld`), `geld_v1/ui.css`
- Modify: `product_extensions_ui.js` (mount `FMZGeld.mount` under the owner panel when `isOwner`)

**Interfaces:**
- `model.js`: `parseEuro(text) -> {ok:true, cents} | {ok:false}`: accepts `12,50` `12.50` `1.234,56` `€ 5` `5` (→ 1250, 1250, 123456, 500, 500); rejects `''`, `abc`, `0`, `-3`, `1,234` (ambiguous three decimals), more than 9 999 999,99. `euro(cents) -> '€ 1.234,56'` (negatives `−€ 3,00`). `periodLabel(period) -> '4e kwartaal 2026' | 'december 2026' | '2026'`. `shiftPeriod(period, ±1)`.
- `ui.js` `FMZGeld.mount({root, request, language})` — `request(operation, input)` is the existing extensions call. Layout and texts (exact):
  - Switch "App · PT · Alles" (default Alles), period bar with ◀ ▶ and "Kwartaal / Maand / Jaar".
  - Four numbers: "Binnen", "Uit", "Btw betalen" (negative → label "Btw terug"), "Over voor jou". Below: "Kilometers: <km> km · <bedrag> aftrek" and, when `aiEstimate`, "Geschatte AI-kosten: <bedrag> (voer de echte rekening in als kost)".
  - Buttons "Geld binnen", "Geld uit", "Factuur maken", "Kilometers".
  - Form "Geld uit/binnen": Bedrag, Datum (today), Waarvoor (category select; mode follows category, "Btw aanpassen" link reveals mode select), Bon (file input, photo/PDF), Deel: App / PT / Gedeeld (shared reveals "Deel app: 50%"). Save button "Opslaan".
  - List rows: date, text, amount, part label, bon icon; tap → edit (auto rows read-only with "Automatisch uit de app").
  - Facturen block: tabs "Open", "Betaald", "Concepten"; actions "Versturen", "Betaald", "Bekijken / PDF" (opens a printable invoice page in a new window and calls `print()`), "Corrigeren". Client picker: PT-klanten (members with Personal Coaching) + "Nieuwe klant" (naam, adres, e-mail, optional pakket: omschrijving, bedrag, elke 4 weken / elke maand, startdatum).
  - "Btw-hulp" panel (only for a quarter): per box a line in plain words, e.g. "Vakje 1a – omzet 21%: <base in hele euro's, naar beneden> · btw <vat in hele euro's, naar beneden>", 4a, 4b, 5b ("btw die je terugkrijgt over je kosten"), total "Te betalen" / "Terug te krijgen", deadline "Uiterlijk <datum> indienen". Button "Kwartaal afsluiten" / "Weer openen". Footer note: "Controleer de eerste keer met een adviseur."
  - "Download Excel" (CSV via `geld_export`, Blob download) and "Download PDF" (printable overview page + `print()`).
  - "Instellingen" (collapsed): bedrijfsnaam, adres, KvK, btw-nummer, IBAN, e-mail, eerste factuurnummer, km-tarief (cent), btw PT (21/9), betaaltermijn, standaard deel app %.
  - Errors map: `period_closed` "Dit kwartaal is afgesloten. Open het eerst weer.", `settings_missing` "Vul eerst je bedrijfsgegevens in bij Instellingen.", `invoice_sent` "Een verstuurde factuur kun je niet wijzigen. Gebruik Corrigeren.", `file_invalid` "Alleen foto of PDF tot 5 MB.", other "Dat lukte niet. Er is niets gewijzigd."; after an error re-read `geld_read` and repaint (as in billing UI).
  - Mobile first (≥ 360 px), tap targets ≥ 44 px, visible focus, fjord palette, no all-caps labels.
- [ ] **Step 1: Write failing `model.test.cjs`** for `parseEuro` (all cases above), `euro(123456)==='€ 1.234,56'`, `euro(-300)==='−€ 3,00'`, `periodLabel({kind:'quarter',year:2026,n:4})==='4e kwartaal 2026'`, `shiftPeriod({kind:'quarter',year:2026,n:4},1)` → `{kind:'quarter',year:2027,n:1}`.
- [ ] **Step 2: Run** — Expected: FAIL.  - [ ] **Step 3: Implement** `model.js`, `ui.js`, `ui.css`, mount in `product_extensions_ui.js`.
- [ ] **Step 4: Run** `node --test --test-reporter=tap geld_v1/model.test.cjs` — Expected: pass; full suite still 0 fail.
- [ ] **Step 5: Commit** — `geld: owner screen (App/PT/Alles, invoices, vat help, downloads)`.

---

### Task 8: Handleiding en controle in de echte app

**Files:**
- Create: `docs/GELD_LOCAL_20261217.md` (Dutch, short: where the screen is, the four numbers, adding a cost, invoices, btw-hulp, downloads, "geen echte e-mail of betaling", "controleer met een adviseur")
- Modify: `start-lokaal.ps1` (one line: "Geld: Beheer → Geld (alleen youri@example.invalid)")

- [ ] **Step 1:** Restart the durable app (stop its background task, start `start-lokaal.ps1` in the background), log in as `youri@example.invalid` / `fixture-only` in the built-in browser at `http://127.0.0.1:18780/`, tab Instellingen → Geld.
- [ ] **Step 2: Walk-through (all with fake data), each compared with what the screen should show:**
  settings with fake company data; a PT client with a 4-week package; a cost "Zaal" €150 PT with a photo; a shared phone €30,01; switch App/PT/Alles (App+PT = Alles); make and send an invoice (number `FMZ-2026-<start>`), print view shows company, KvK, btw-nr, IBAN, client, number, excl./btw/total; mark paid → PT Binnen rises; credit it; a member pays Youri AI in the simulator → App Binnen + Stripe-kosten appear; Btw-hulp Q4 shows boxes and deadline 31 januari 2027; download CSV opens in Excel with correct columns; close Q4 → editing a Q4 cost shows the closed message; reopen.
- [ ] **Step 3:** Full suite once more — Expected: 0 fail.
- [ ] **Step 4: Commit** — `geld: local guide and start line`.
