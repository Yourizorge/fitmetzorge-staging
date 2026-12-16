# Lokale duurzame database — 16 december 2026

Branch `claude/database-koppeling` (vanaf `product-parallel-next` 4b840d8).
Alleen lokaal op deze laptop, alleen synthetische accounts. Geen hosted Supabase,
geen productie, geen push. READY blijft false.

## Wat nu echt in PostgreSQL blijft staan

De bestaande kandidaat-UI (dezelfde als de geheugenpreview op 18779) praat nu met
de bestaande Python-server (`server.py` Application) en de bestaande `Store`,
`RegistrationStore` en `ComposedStore`. Die schrijven naar de echte lokale
PostgreSQL 17 (service `fmz-postgres17`, 127.0.0.1:5433), database
`fmz_staging_lokaal`, met de bestaande kandidaatmigraties
(`supabase/migrations/*.sql`: workspaces, revisions, requests, audit, outbox, RLS).

Getest dat het een herstart van de app overleeft (stoppen + opnieuw starten +
opnieuw inloggen geeft exact dezelfde stand):

- **Registratie12 / workout:** starten, sets opslaan (kg, reps, RIR, RPE),
  expliciet afronden. `null` en `0` blijven verschillend; RIR en RPE worden niet
  omgerekend. Ook met de hand in de browser doorlopen en na herstart teruggelezen.
- **Route B intake/plan:** intake, opbouwen, bevestigen, apart toepassen.
- **Herstel/check-in:** een waarde opslaan als nieuwe rijversie.
- **Voedingsvoorstel:** portie wijzigen blijft een voorstel tot apart toepassen.
- **Vandaag:** planning, herinneringen en meldingen (outbox) komen uit de database.

Elke schrijfactie geeft één transactie met nieuwe head, revisie, ontvangstbewijs
(idempotent bij dezelfde aanvraag) en audit. Versieconflicten worden geweigerd.
De browser kiest geen actor, rol of werkruimte: die volgen uit de serversessie.
Package 21 / volledige dagregistratie blijft uit (`full_day21_disabled`).

## Starten

```powershell
cd C:\Users\Fitme\Documents\FitMetZorge\staging-werk\database
powershell -ExecutionPolicy Bypass -File .\start-lokaal.ps1
```

Open `http://127.0.0.1:18780/`. Login: `member@example.invalid` / `fixture-only`
(tweede, gescheiden account: `member2@example.invalid`). Stoppen met Ctrl+C;
de Python-backend stopt automatisch mee. Het script maakt de database aan als die
ontbreekt en past alleen ontbrekende migraties toe; bestaande gegevens blijven staan.
Het databasewachtwoord wordt bij het starten gelezen uit
`_lokaal\postgres-lokaal.env` en staat niet in de repo.

## Nieuwe bestanden

- `_offline/phase6e_server_v1/durable_local.py` — bootstrap (database, migraties,
  synthetische accounts), lokale testlogin, en de backend. Origineel ongewijzigd;
  alleen de constructor accepteert een onversleutelde verbinding, en dan uitsluitend
  naar 127.0.0.1 (de lokale service draait met `ssl=off`; de originele Store eist TLS).
- `_offline/phase6e_server_v1/durable_local_front.cjs` — serveert dezelfde UI als
  de preview en stuurt `/api/login|logout|today|action` door naar de backend.
- `_offline/phase6e_server_v1/test_durable_local.py` — 10 tests tegen de echte PG17
  in een eigen wegwerpdatabase `fmz_staging_lokaal_test`.
- `start-lokaal.ps1` — startscript.

Tests: `cd _offline\phase6e_server_v1; py -3.13 -m unittest test_durable_local -v`.

## Wat nog geheugen of testdubbel is

- **Inloggen is een lokale testlogin, geen Supabase Auth (GoTrue).** Wachtwoorden
  staan als scrypt-hash in een lokale `auth.users`; sessies zijn echte rijen in
  `auth.sessions` (verlopen/uitloggen wordt door de Store gecontroleerd), maar de
  token zelf leeft alleen in het serverproces. Na een herstart opnieuw inloggen.
- **Beloningen (badges/reeks/kast)** blijven een sidecar in procesgeheugen.
- **Extensies** (voedingszoeken, accountoverzicht, lichaamsvoortgang) blijven
  read-only projecties op de gelezen stand; trainerdetail werkt niet (geen trainer
  geseed). Route A / trainerrelatie is niet in deze lokale database gezet.
- Geen TLS op de lokale verbinding (alleen loopback). Max. 250 versies per
  werkruimte (bestaande migratiegrens). Werkruimtes verlopen pas in 2099.
- Rollen `fmz6e_integration_server`, `anon`, `authenticated`, `service_role` zijn
  clusterbreed aangemaakt op de lokale service (NOLOGIN).

## Bestaande tests

Python-suite in `_offline/phase6e_server_v1`: 549 tests, 2 failures + 22 errors.
Exact dezelfde 24 falen ook op de ongewijzigde basis 4b840d8 (vastgepinde
hashes/receipts); geen nieuwe fouten. Node-suite (`node --test *.test.cjs`):
2570 tests, 1 fail (`training_edit_review.test.cjs`, verouderde hashpin van
`training-rules-demo/model.js`), ook op de basis.

## Volgende stap

1. Route A met trainer seeden (lid + trainer, goedkeuren/blokkeren) op dezelfde database.
2. Beloningen duurzaam maken (eigen tabel met ontdubbeling) in plaats van geheugen.
3. Daarna pas echte Supabase Auth (GoTrue) lokaal of op de staging-omgeving in
   plaats van de lokale testlogin.
