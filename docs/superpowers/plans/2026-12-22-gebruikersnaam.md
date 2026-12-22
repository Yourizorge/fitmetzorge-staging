# Gebruikersnaam Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Account maken vraagt een unieke gebruikersnaam; inloggen kan met e-mail of gebruikersnaam.

**Architecture:** Een tabel `fmz_directory_local.usernames(username, email)` in het bestaande ledenlijst-schema. De Python-backend zoekt bij inloggen zonder @ het e-mailadres op en logt daarna via Supabase in zoals nu. Supabase blijft de enige plek met wachtwoorden.

**Tech Stack:** Python 3.13 + psycopg (backend), vanilla JS (account_v1), lokale PG17 voor tests.

**Spec:** goedgekeurd ontwerp in het gesprek met Youri van 2026-12-22 (zie Global Constraints).

## Global Constraints

- Gebruikersnaam: 3 tot 20 tekens, alleen `a-z 0-9 . _`, opgeslagen in kleine letters; hoofdletters maken niet uit.
- Uniek; bezet → foutcode `username_taken`, tekst "Deze gebruikersnaam is al in gebruik."
- Ongeldig → foutcode `username_invalid`.
- Inloggen: veld "E-mail of gebruikersnaam". Met @ = e-mail, anders gebruikersnaam. Onbekende gebruikersnaam geeft dezelfde fout als een fout wachtwoord (`auth_denied`).
- E-mail blijft verplicht; wachtwoord vergeten blijft via e-mail.
- Bestaand e-mailadres bij aanmelden: nog steeds nooit verraden (200 ok), en de bestaande koppeling blijft staan.
- Youri's account krijgt `fmz` via een los commando op productie, alleen met zijn ja.
- Geen wijzigen van gebruikersnaam; niet tonen in het ledenoverzicht (later).

## Review Focus

- Hoofdletters/spaties ("  Yannick ") → genormaliseerd naar "yannick", inloggen met "YANNICK" werkt.
- Supabase-aanmelden mislukt na het vastleggen van de naam → naam weer vrij.
- Twee keer aanmelden met hetzelfde e-mailadres en een andere naam → geen tweede koppeling, geen foutmelding die het e-mailadres verraadt.
- Inloggen met gebruikersnaam als de ledenlijst-opslag ontbreekt → `auth_denied`, geen crash.
- Taalwissel overschrijft het label "E-mail of gebruikersnaam" niet met "E-mail".

---

### Task 1: Opslag van gebruikersnamen

**Files:**
- Create: `_offline/phase6e_server_v1/directory_v1/migrations/20261222_usernames.sql`
- Modify: `_offline/phase6e_server_v1/directory_v1/directory_store.py`
- Test: `_offline/phase6e_server_v1/directory_v1/test_directory_store.py`

**Interfaces:**
- Produces: `normalize_username(s) -> str` (raises `Invalid('username_invalid')`), `DirectoryStore.claim_username(username, email) -> bool` (True = nieuw vastgelegd, False = e-mail had al een naam; raises `Invalid('username_taken')`), `DirectoryStore.release_username(username, email) -> None`, `DirectoryStore.email_for(username) -> str|None`.

- [ ] Tests: normaliseren (`'  Yannick '`→`'yannick'`; `'ab'`, `'a@b'`, 21 tekens → Invalid), claim + email_for, bezet → username_taken, zelfde e-mail tweede naam → False en oude naam blijft, release.
- [ ] Zien falen, bouwen (ensure past nu een lijst migraties toe; hosted check_applied met beide), zien slagen, commit.

### Task 2: Backend aanmelden en inloggen

**Files:**
- Modify: `_offline/phase6e_server_v1/hosted_backend.py` (login, public_post signup, serve_hosted koppelt `app.usernames`)
- Test: `_offline/phase6e_server_v1/test_hosted_backend.py`

- [ ] Tests: signup zonder username → payload; met bezette naam → 403 username_taken en Supabase niet aangeroepen; signup-fout → naam vrijgegeven; login met naam (hoofdletters) → 200; onbekende naam → auth_denied; login met e-mail werkt nog.
- [ ] Zien falen, bouwen, zien slagen, commit.

### Task 3: Scherm

**Files:**
- Modify: `_offline/phase6e_server_v1/account_v1/ui.js`

- [ ] Veld "Gebruikersnaam" bij Account maken (pattern, 3-20), foutteksten voor username_taken/username_invalid in nl/en/de; inlogveld wordt type text, label "E-mail of gebruikersnaam" via data-account-word.
- [ ] Lokaal controleren in de online-proefversie (proef_online) en screenshot.

### Task 4: Youri's naam en uitrol (alleen na Youri's ja)

- [ ] `py -3.13 directory_v1/directory_store.py set-username --env-file <migratie-env> fmz <e-mail>` (leest het wachtwoord uit het bestand, print niets geheims).
- [ ] Push, `hosted_migrate.py --apply`, deploy, controle op appfmz.nl.
