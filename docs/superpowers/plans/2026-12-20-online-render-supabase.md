# App online (Render + Supabase) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** De app kan in een expliciete online stand (`FMZ_MODE=hosted`) draaien op Render, met Supabase Auth als login en Supabase Postgres via TLS, open aanmelding en een PT-code, terwijl de lokale stand ongewijzigd blijft.

**Architecture:** Alleen de Node-front staat op internet (`0.0.0.0:$PORT`); de Python-backend blijft intern op 127.0.0.1 achter de front, dus de Host/Origin-controles van `server.py` blijven. De backend krijgt een verwisselbare auth (`SupabaseAuth` naast `LocalTestAuth`), persistente versleutelde sessies, een werkruimte-lijst per actor uit de database (in plaats van een vaste lijst bij opstart) en een `provision_member`-databasefunctie voor nieuwe leden. Configuratie komt uit één gevalideerde plek per taal (`hosted_config.py`, `hosted_config.cjs`).

**Tech Stack:** Node 22 (`node:test`), Python 3.13 (`unittest`, psycopg 3, `cryptography` AESGCM), PostgreSQL 17 (lokaal 5433, Supabase staging PG 17.6), Docker op Render.

**Spec:** `docs/superpowers/specs/2026-12-20-online-render-supabase-design.md`

Alle paden hieronder zijn relatief aan `_offline/phase6e_server_v1/` tenzij ze met `docs/` of `deploy/` beginnen (die zijn relatief aan de repo-root `staging-werk/samen`).

## Global Constraints

- Lokale stand (geen `FMZ_MODE` of `FMZ_MODE=local`) gedraagt zich exact als nu: loopback-PG zonder TLS, `LocalTestAuth`, testaccounts met `fixture-only`, cookie `fmz_local` (`HttpOnly; SameSite=Strict; Path=/; Max-Age=900`). Alle bestaande tests blijven groen.
- Online stand: geen testaccounts, geen `fixture-only`, `FMZ_LOCAL_ACCOUNTS` gezet → weigeren te starten (`hosted_local_accounts_refused`).
- Online cookie: `__Host-fmz=<sid>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000` (30 dagen).
- Tokens (access/refresh) nooit in de browser, logs of git; in de database alleen AES-GCM-versleuteld met `FMZ_SESSION_KEY` (64 hex).
- Supabase Auth alleen via `FMZ_SUPABASE_URL` (`https://<ref>.supabase.co`, zonder pad) + `/auth/v1`, met `FMZ_SUPABASE_ANON_KEY`, zonder redirects, antwoorden max 65536 bytes, timeout 5 s.
- Database online: `sslmode=verify-full`, CA uit `FMZ_PG_CA_PEM` (PEM-tekst; wordt bij start naar een tijdelijk bestand met rechten 0600 geschreven).
- Stripe online: alleen de sandbox-driver (`sk_test_`); sim-routes `/billing/sim/*`, `/billing/checkout/*`, `/billing/portal/*`, `/billing/webhook` en `owner_sim_*` bestaan online niet. Zonder `FMZ_STRIPE_KEY` start online niet (`hosted_stripe_key_required`).
- Claude online: `FMZ_AI_PROVIDER=claude` + `FMZ_CLAUDE_KEY`; begrensd door bestaand AI-tegoed.
- Geen netwerkverkeer in tests; Supabase en Stripe worden nagebootst.
- Schermteksten NL/EN/DE zoals de rest; NL is leidend.
- Niets naar GitHub, Render, staging of productie zonder Youri's ja. Commits lokaal, eindigend op `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Bestanden met LF-regeleinden.

## Review Focus

1. Een lid dat een bevestigingslink twee keer opent of een verlopen link gebruikt → nette melding "Deze link is verlopen of al gebruikt", geen 500 en geen half-aangemaakte werkruimte.
2. Twee gelijktijdige eerste logins van hetzelfde nieuwe lid (twee tabbladen) → precies één werkruimte (provisioning is idempotent onder gelijktijdigheid).
3. Refresh-token is door Supabase ingetrokken (wachtwoord elders gewijzigd) → sessie wordt verwijderd, lid ziet het inlogscherm, geen herhaalde mislukte refresh per request.
4. Een PT-code met spaties/kleine letters ingetypt (`fmz 7k2q 9xpa`) → wordt herkend; een gebruikte of ingetrokken code geeft een duidelijke melding en telt mee voor de pogingenlimiet.
5. Render herstart de container → ingelogde leden blijven ingelogd (sessies in de database), het tijdelijke CA-bestand wordt opnieuw geschreven.

---

### Task 1: Online-configuratie (Python + Node)

**Files:**
- Create: `hosted_config.py`, `hosted_config.cjs`
- Test: `test_hosted_config.py`, `hosted_config.test.cjs`

**Interfaces:**
- Produces (Python): `load(environ: Mapping[str,str]) -> HostedConfig | None` — `None` als `FMZ_MODE` ontbreekt of `local`; anders een frozen dataclass met velden `public_origin, supabase_url, supabase_anon_key, pg_host, pg_port:int, pg_user, pg_password, pg_database, pg_ca_file, session_key:bytes(32), owner_actor, proef:bool`. Fouten: `ValueError('<code>')` met codes `hosted_mode_invalid`, `hosted_<var>_missing`, `hosted_origin_not_https`, `hosted_supabase_url_invalid`, `hosted_session_key_invalid`, `hosted_owner_actor_invalid`, `hosted_local_accounts_refused`, `hosted_proef_on_render`.
- Produces (Node): `load(env) -> null | {publicOrigin, host, port, proef, stripeKey, claudeKey, fotoKey}`; zelfde foutcodes als `Error(code)` plus `hosted_stripe_key_required`.

- [ ] **Step 1: Tests schrijven**

`test_hosted_config.py`, `HostedConfigTests`:
- `test_local_when_mode_absent`: `load({})` is `None`; `load({'FMZ_MODE':'local'})` is `None`.
- `test_full_hosted_env`: met een volledige env (`FMZ_MODE=hosted`, `FMZ_PUBLIC_ORIGIN=https://app.example.test`, `FMZ_SUPABASE_URL=https://abcdefghijklmnopqrst.supabase.co`, anon key, `FMZ_PG_HOST=aws-0-eu-central-1.pooler.supabase.com`, `FMZ_PG_PORT=5432`, `FMZ_PG_USER=fmz_app.abcdefghijklmnopqrst`, `FMZ_PG_PASSWORD=x`, `FMZ_PG_DATABASE=postgres`, `FMZ_PG_CA_PEM='-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n'`, `FMZ_SESSION_KEY='ab'*32`, `FMZ_OWNER_ACTOR=<uuid>`) → velden kloppen, `pg_ca_file` bestaat, bevat de PEM, `stat` mode `0o600` (alleen controleren op POSIX).
- `test_each_missing_var_is_named`: voor elke verplichte var: weglaten → `ValueError('hosted_<var_lower_zonder_fmz_>_missing')`, bv. `hosted_public_origin_missing`.
- `test_http_origin_refused` → `hosted_origin_not_https`; `test_supabase_url_with_path_refused` (`https://x.supabase.co/auth/v1`) → `hosted_supabase_url_invalid`; `test_bad_session_key` (63 hex) → `hosted_session_key_invalid`; `test_local_accounts_refused`.
- `test_proef_only_off_render`: `FMZ_HOSTED_PROEF=1` laat `http://127.0.0.1:<poort>` toe voor origin en Supabase-URL en zet `proef=True`; met daarnaast `RENDER=true` → `hosted_proef_on_render`.

`hosted_config.test.cjs`: `local by default`, `hosted full env` (host `app.example.test`, `port` uit `PORT`, default 10000), `stripe key required` → `hosted_stripe_key_required`, `stripe live key refused` (`sk_live_…` → `stripe_live_key_refused`), `proef refused on render`.

- [ ] **Step 2: Draaien, moet falen**
Run: `py -3.13 -m unittest test_hosted_config -v` en `node --test hosted_config.test.cjs`
Expected: FAIL (module bestaat niet).

- [ ] **Step 3: Implementeren** volgens Interfaces. `pg_ca_file`: `tempfile.mkstemp(prefix='fmz-ca-',suffix='.crt')`, schrijven, `os.chmod(path,0o600)`. Node leest `FMZ_STRIPE_KEY`, `FMZ_CLAUDE_KEY`, `FMZ_FOTO_KEY` als waarde (geen bestand).

- [ ] **Step 4: Draaien, moet slagen** (zelfde commando's). Expected: PASS.

- [ ] **Step 5: Commit** `git add hosted_config.* test_hosted_config.py && git commit -m "Online stand: configuratie uit instellingen"`

---

### Task 2: Migratie voor echte leden + `provision_member`

**Files:**
- Create: `supabase/migrations/20261220120000_real_members.sql`
- Modify: `durable_local.py` (`ensure_schema`: alleen `HERE/'supabase/migrations'` blijft de bron; niets anders nodig behalve dat nieuwe file vanzelf meegaat)
- Test: `test_real_members.py`

**Interfaces:**
- Produces (SQL): `fmz6e_integration_private.provision_member(p_user uuid, p_state_text text, p_state_sha text) returns uuid` — `security definer`, `set search_path = pg_catalog, fmz6e_integration_private`; vereist `current_setting('fmz6e.verified_session',true)` niet leeg én `(current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid = p_user`, anders `raise exception 'provision_denied'`. Idempotent: `pg_advisory_xact_lock(hashtext(p_user::text))`; bestaat er een werkruimte met `member_id=p_user` en `route='B'`, dan die id teruggeven. Anders: `subjects(p_user, false, true, 'infinity')` (`on conflict do nothing`), werkruimte `(gen_random_uuid(), REAL_RUN, p_user, null, p_user, 'B', 'infinity', p_state_text, p_state_sha)`, revisie 0. `grant execute … to fmz6e_integration_server`.
- Produces (Python const): `REAL_RUN='16000000-0000-4000-8000-0000000009ee'` in `durable_local.py`.
- Schemawijzigingen: `subjects.synthetic` check weg (kolom blijft `not null`); `actor()` vereist niet langer `p.synthetic`; `workspaces.version` en `revisions.version` check wordt `version >= 0`; outbox `history`-check wordt `cardinality(history) >= 1`. `expires_at` blijft verplicht (echte leden krijgen `'infinity'`).

- [ ] **Step 1: Tests schrijven** (`test_real_members.py`, database `fmz_staging_lokaal_test_real`, zelfde opzet als `test_durable_local.DurableChain`: `bootstrap(env,db,recreate=True)`):
- `test_provision_creates_once`: met `_bind_admin`-achtige claims voor een nieuwe `auth.users`-rij: `provision_member` twee keer → zelfde uuid; precies 1 rij in `workspaces` en 1 in `revisions` voor die gebruiker; `subjects.synthetic` is `false`, `expires_at='infinity'`.
- `test_provision_denied_for_other_user`: claims `sub=A`, `p_user=B` → exception met `provision_denied`.
- `test_provision_concurrent`: twee threads, elk eigen verbinding, tegelijk → beide dezelfde uuid, 1 werkruimte. (Review Focus 2)
- `test_version_beyond_250`: `update workspaces set version=251` slaagt (als admin) — vroeger check-fout.
- `test_fixture_accounts_still_synthetic`: na bootstrap hebben de testaccounts `synthetic=true`.

- [ ] **Step 2: Falen** — Run: `py -3.13 -m unittest test_real_members -v` → FAIL (`provision_member` bestaat niet).
- [ ] **Step 3: Migratie schrijven** volgens Interfaces.
- [ ] **Step 4: Slagen** + regressie: `py -3.13 -m unittest test_real_members test_durable_local test_durable_onboarding -v` → PASS.
- [ ] **Step 5: Commit** `"Database: echte leden en provision_member"`

---

### Task 3: `SupabaseAuth`

**Files:**
- Create: `supabase_auth.py`
- Test: `test_supabase_auth.py`

**Interfaces:**
- Produces: `class SupabaseAuth(url:str, anon_key:str, request=None, clock=time.time)`; `request(method, path, token, data) -> (status:int, body:dict)` is injecteerbaar (default: https via `urllib`, `NoRedirect`, `ssl.create_default_context()`; in proef mag `http://127.0.0.1`).
  - `call(path, token=None, data=None, method=None) -> dict` — zelfde oppervlak als `LocalTestAuth.call`; ondersteunt `'/token?grant_type=password'`, `'/token?grant_type=refresh_token'`, `'/logout?scope=local'`. Niet-2xx → `Denied('auth_denied')`.
  - `verify(token) -> {'sub':uuid,'session_id':uuid,'exp':int}` — `/user` bij Supabase + claims: `sub==user.id`, `role=='authenticated'`, `aud=='authenticated'`, `iss==url+'/auth/v1'`, `exp>clock()`, token ≤16384 tekens. Anders `Denied('auth_binding')`.
  - `signup(email, password, name) -> None` (`POST /signup`, `data:{'name':name}`); 422 "already registered" en 2xx geven allebei `None` terug (geen e-mail-enumeratie).
  - `recover(email) -> None` (`POST /recover`), altijd `None`.
  - `verify_link(token_hash, kind) -> {'access_token','refresh_token'}` (`POST /verify` met `{'token_hash','type'}`, `kind in ('signup','recovery','invite','email')`, anders `Denied('link_type')`; 4xx → `Denied('link_invalid')`).
  - `set_password(token, password) -> None` (`PUT /user`).
- Wachtwoordregel (hier én in de UI): 8–128 tekens.

- [ ] **Step 1: Tests** (`test_supabase_auth.py`, nep-`request` die calls opneemt):
  - `test_password_login_and_verify` (claims goed → dict met `sub`,`session_id`,`exp`).
  - `test_verify_rejects`: verkeerde `iss`, `aud`, `role`, verlopen `exp`, `sub≠user.id`, te lang token → `auth_binding`.
  - `test_signup_existing_email_is_silent`; `test_recover_unknown_email_is_silent`.
  - `test_verify_link_expired` → `link_invalid` (Review Focus 1); `test_verify_link_bad_type` → `link_type`.
  - `test_redirect_refused`: echte default-request tegen een lokale http-server die 302 geeft, met `proef` → `Denied`.
  - `test_headers`: elke call heeft `apikey: <anon>`; `Authorization: Bearer` alleen met token.
- [ ] **Step 2: Falen** — `py -3.13 -m unittest test_supabase_auth -v` → FAIL.
- [ ] **Step 3: Implementeren.**
- [ ] **Step 4: Slagen.**
- [ ] **Step 5: Commit** `"Inloggen via Supabase Auth (backend)"`

---

### Task 4: Persistente sessies

**Files:**
- Create: `hosted_sessions.py`, `supabase/migrations/20261220120100_app_sessions.sql`
- Test: `test_hosted_sessions.py`
- Modify: `requirements.txt` (nieuw in deze map: `psycopg[binary]==3.*`, `cryptography>=43`)

**Interfaces:**
- SQL: schema `fmz_app_private`, tabel `sessions(id_hash text primary key, user_id uuid not null, access_enc bytea not null, refresh_enc bytea not null, csrf text not null, expires_at timestamptz not null, created_at timestamptz not null default now())`; index op `user_id`; alleen rechten voor `fmz_app` (online) / eigenaar (lokaal).
- `class SessionStore(connect, key:bytes, clock=time.time, ttl=2592000)`:
  - `create(user_id, access, refresh) -> (sid:str, csrf:str)` — `sid=secrets.token_urlsafe(32)`, opgeslagen als `sha256(sid).hexdigest()`.
  - `get(sid) -> dict|None` — `{'user_id','access','refresh','csrf'}`; verlopen → `None` en rij weg.
  - `update_tokens(sid, access, refresh) -> None`; `delete(sid) -> None`; `purge() -> int`.
  - AES-GCM (`cryptography.hazmat.primitives.ciphers.aead.AESGCM`), nonce 12 bytes vooraan, AAD = `id_hash`.

- [ ] **Step 1: Tests**: `test_roundtrip`, `test_sid_not_stored_plain` (geen rij bevat `sid` of de tokens als tekst), `test_wrong_key_returns_none`, `test_expired_is_removed`, `test_ciphertext_bound_to_row` (enc-kolommen van rij A naar rij B kopiëren → `get(B)` is `None`). Database `fmz_staging_lokaal_test_sessions`.
- [ ] **Step 2: Falen.** `py -3.13 -m unittest test_hosted_sessions -v`
- [ ] **Step 3: Implementeren.** Eerst `py -3.13 -c "import cryptography"`; ontbreekt het: `py -3.13 -m pip install "cryptography>=43"`.
- [ ] **Step 4: Slagen.**
- [ ] **Step 5: Commit** `"Online sessies: versleuteld in de database"`

---

### Task 5: Backend online stand (`server.py`, `durable_local.py`, opslagen)

**Files:**
- Modify: `server.py`, `durable_local.py`, `store.py` (alleen nieuwe subklasse-ondersteuning, lokale controles ongewijzigd), `composed_store.py`, en de `ensure()` van de 9 sidecar-stores (`billing_v1/billing_store.py`, `member_v1/member_store.py`, `coach_v1/coach_store.py`, `cijfers_v1/cijfers_store.py`, `fotocheck_v1/fotocheck_store.py`, `geld_v1/geld_store.py`, `growth_v1/growth_store.py`, `achieve_v1/achieve_store.py`, `youri_ai_v1/notify_store.py`)
- Create: `hosted_backend.py`
- Test: `test_hosted_backend.py`

**Interfaces:**
- Consumes: Task 1 `load`, Task 2 `provision_member`/`REAL_RUN`, Task 3 `SupabaseAuth`, Task 4 `SessionStore`.
- Produces:
  - `hosted_backend.hosted_dsn(cfg) -> str` — `make_conninfo(host=cfg.pg_host, port=cfg.pg_port, user=cfg.pg_user, password=cfg.pg_password, dbname=cfg.pg_database, sslmode='verify-full', sslrootcert=cfg.pg_ca_file)`; in proef: loopback + `sslmode='disable'`.
  - `class HostedStore(Store)` / `class HostedRegistrationStore`: alleen nodig voor de primary store; `__init__(dsn, auth, cfg, *, reminders_enabled=True)` controleert `host==cfg.pg_host` en `sslmode=='verify-full'` (behalve proef); `connect()` zonder vaste `hostaddr`.
  - `class WorkspaceDirectory(connect)`: `for_actor(user_id) -> list[str]` (`select id from fmz6e_integration_private.workspaces where member_id=%s or trainer_id=%s` via de admin-loze app-verbinding met `bind`); `provision(store, claims) -> str` roept `provision_member` aan met `domain('initial',route='B')`.
  - `Application(store, workspaces, enabled=False, release_slice=None, *, sessions=None, directory=None, hosted=False)`: `workspaces` mag een lijst (lokaal, zoals nu) of `None` zijn als `directory` gezet is. Online: `/api/today` en `/api/action` gebruiken `directory.for_actor(sub)`; bij lege lijst eerst `directory.provision`.
  - `ComposedStore(primary, workspaces, registration=None)` — `registration=None` toegestaan; `workspaces=None` betekent: elke werkruimte die `primary.read` toelaat.
  - Nieuwe backend-routes (alleen online, achter CSRF behalve waar genoemd): `POST /api/signup {email,password,name}` (geen sessie nodig) → `{'ok':True}`; `POST /api/recover {email}` → `{'ok':True}`; `POST /api/verify {token_hash,type}` → maakt sessie, Set-Cookie, antwoord `{'ok':True,'next':'/' | '/#nieuw-wachtwoord'}`; `POST /api/password {password}` (CSRF) → `{'ok':True}`.
  - Sessie online: cookie `__Host-fmz` (Global Constraints); bij `get`: als `exp` van access binnen 60 s → `call('/token?grant_type=refresh_token', data={'refresh_token':…})` → `update_tokens`; mislukt de refresh → `sessions.delete` + `403 session_expired` (Review Focus 3).
  - `durable_local.py serve` online: geen `read_env`, geen `bootstrap`, geen `seed`, geen `LocalTestAuth`; sidecar-stores krijgen `hosted_dsn(cfg)`; elke sidecar `ensure()` maakt online niets aan maar controleert dat de migratie bestaat, anders `RuntimeError('hosted_migration_missing:<schema>')` (gemeenschappelijke helper `hosted_backend.ensure_mode()` → `'apply'|'check'`).
- Lokale paden (`LoopbackStore`, `LocalTestAuth`, `check_plain_loopback`, `read_env`) worden niet gewijzigd.

- [ ] **Step 1: Tests** (`test_hosted_backend.py`; DB `fmz_staging_lokaal_test_hosted`, proef-config, nep-`SupabaseAuth` met dezelfde methodes die tokens uitgeeft voor zelf ingevoegde `auth.users`/`auth.sessions`-rijen):
  - `test_first_login_provisions_and_today_shows_only_own`: twee nieuwe leden A en B loggen in → elk ziet alleen eigen werkruimte in `/api/today`.
  - `test_action_on_foreign_workspace_denied` → 403 `workspace_denied`.
  - `test_cookie_attributes_hosted`: Set-Cookie bevat `__Host-fmz=`, `Secure`, `HttpOnly`, `SameSite=Lax`, `Max-Age=2592000`.
  - `test_session_survives_restart`: nieuwe `Application` met dezelfde DB → zelfde cookie werkt (Review Focus 5).
  - `test_refresh_and_revoked_refresh` (Review Focus 3).
  - `test_verify_twice` → tweede keer 403 `link_invalid`, geen extra werkruimte (Review Focus 1).
  - `test_signup_recover_never_reveal`.
  - `test_hosted_sidecar_missing_migration` → `hosted_migration_missing:fmz_billing_local` (voorbeeld).
  - `test_local_unchanged`: `test_durable_local` blijft slagen (in Step 4 meedraaien).
- [ ] **Step 2: Falen.** `py -3.13 -m unittest test_hosted_backend -v`
- [ ] **Step 3: Implementeren.**
- [ ] **Step 4: Slagen + regressie:** `py -3.13 -m unittest test_hosted_backend test_durable_local test_durable_onboarding test_durable_speed test_youri_day_durable -v` en alle `*/test_*store*.py` → PASS.
- [ ] **Step 5: Commit** `"Backend: online stand met Supabase-login, sessies en eigen werkruimtes"`

---

### Task 6: Ledenlijst online (`directory`-opslag)

**Files:**
- Create: `directory_v1/directory_store.py`, `directory_v1/migrations/20261220_directory.sql`, `directory_v1/store.cjs`
- Modify: `durable_local.py` (store meestarten, tag `directory`), `durable_local_front.cjs` (`STORE_TAGS` + `directoryStore`; `nameFor`/`emailFor`/`knownMembers` online uit directory)
- Test: `directory_v1/test_directory_store.py`, `directory_v1/store.test.cjs`

**Interfaces:**
- Tabel `fmz_directory_local.members(user_id uuid primary key, email text not null, name text not null, created_at timestamptz default now())`.
- Pipe-ops: `{op:'member_put', user_id, email, name}` (idempotent, `name` 1–80 tekens), `{op:'member_list'}` → `{ok:true, members:[{user_id,email,name}]}`.
- Backend roept `member_put` aan na geslaagde `provision` (naam uit Supabase `user_metadata.name`, anders deel vóór `@`).
- Front: `knownMembers()` online = directory-lijst (cache 30 s); lokaal ongewijzigd.

- [ ] **Step 1: Tests**: put/list roundtrip, idempotent put met nieuwe naam werkt bij, lege of 81-teken naam → `{ok:false,code:'name'}`; front-test: online `nameFor` geeft directory-naam.
- [ ] **Step 2: Falen.** `py -3.13 -m unittest directory_v1.test_directory_store -v`, `node --test directory_v1/store.test.cjs`
- [ ] **Step 3: Implementeren** (zelfde patroon als `cijfers_v1/cijfers_store.py`).
- [ ] **Step 4: Slagen.**
- [ ] **Step 5: Commit** `"Online ledenlijst voor Beheer"`

---

### Task 7: Front online stand

**Files:**
- Modify: `durable_local_front.cjs`, `billing_v1/front.cjs`, `youri_ai_v1/claude.cjs`, `billing_v1/stripe_test.cjs`, `fotocheck_v1/crypto.cjs`, `login`-UI (bestaand inlogscherm in de leden-UI; de bouwer zoekt het element dat nu `/api/login` post)
- Test: `durable_local_front.test.cjs` (nieuwe cases), `hosted_front.test.cjs`

**Interfaces:**
- Consumes: Task 1 (`hosted_config.cjs`), Task 5 backend-routes.
- Produces:
  - Online luistert de front op `0.0.0.0:cfg.port`; Host moet `cfg.host` zijn; POST-Origin moet `cfg.publicOrigin` zijn; `publicOrigin` naar billing = `cfg.publicOrigin`.
  - `GET /healthz` → `200 text/plain "ok"` (ook lokaal), zonder Host-controle.
  - Extra geproxiede routes: `/api/signup`, `/api/recover`, `/api/verify`, `/api/password`.
  - `GET /auth/bevestig?token_hash=…&type=…` → front post naar backend `/api/verify`, zet de cookie door en antwoordt `303 Location: <next>`; bij fout `303 Location: /#link-verlopen`.
  - Limiet per client-IP (eerste waarde van `X-Forwarded-For` alleen online, anders socket-adres): max 10 verzoeken per 10 min per route voor `/api/login`, `/api/signup`, `/api/recover`, `/api/verify`, `/auth/bevestig` → `429 {code:'rate_limited'}`.
  - Online headers: `Strict-Transport-Security: max-age=31536000`; de "lokale testlogin"-banner verdwijnt online.
  - Sleutels: `claude.cjs` `clientFromKey(key,{timeout})`/`fromKey(key,{model})` naast de bestaande `*FromKeyFile`; `stripe_test.cjs` `checkKey` gebruikt voor `FMZ_STRIPE_KEY`; `crypto.cjs` `parseKey(text)` (zelfde regels als `loadKey`). Online zijn alleen de env-waarden toegestaan.
  - Online geen sim-routes en geen `owner_sim_*` ops (→ `404` resp. `request_invalid`).
  - Inlogscherm: knoppen **Account maken** (naam, e-mail, wachtwoord 8–128) en **Wachtwoord vergeten** (e-mail); meldingen: "Kijk in je mail om je e-mailadres te bevestigen.", "Als dit adres bij ons bekend is, krijg je een mail met een link.", "Deze link is verlopen of al gebruikt. Vraag een nieuwe aan.", scherm `#nieuw-wachtwoord` met één veld + **Opslaan** → "Je wachtwoord is gewijzigd." Lokaal blijven deze knoppen verborgen (er is geen Supabase).
- [ ] **Step 1: Tests** (`hosted_front.test.cjs` met nep-backend zoals `durable_local_front.test.cjs`): `healthz`, `wrong host 421/403`, `wrong origin refused`, `bevestig redirects and passes cookie`, `bevestig failure goes to link-verlopen`, `rate limit 11th request 429`, `sim routes absent hosted`, `hsts hosted only`, `banner absent hosted`. Plus in `durable_local_front.test.cjs`: `local mode unchanged` (bestaande cases ongewijzigd groen).
- [ ] **Step 2: Falen.** `node --test hosted_front.test.cjs`
- [ ] **Step 3: Implementeren.**
- [ ] **Step 4: Slagen + regressie:** `node --test *.test.cjs */*.test.cjs` → 0 fail.
- [ ] **Step 5: Commit** `"Front: online stand, aanmelden en wachtwoord vergeten"`

---

### Task 8: PT-code

**Files:**
- Modify: `billing_v1/service.cjs`, `billing_v1/rules.cjs` (of `store.cjs`, waar records gevalideerd worden), `billing_v1/ui.js`, `billing_v1/owner_ui.js`, `billing_v1/copy.cjs`, `coach_v1/service.cjs` (taak alleen voor nog open oude aanvragen), front-koppeling naar `geld` in `durable_local_front.cjs`/`billing_v1/front.cjs`
- Test: `billing_v1/pt_code.test.cjs`

**Interfaces:**
- Owner-ops: `owner_pt_code_create({label, package})` → `{ok:true, code:'FMZ-XXXX-XXXX', id}` (code alleen in dit antwoord); `package` is `null` of `{text, price(cents, 1–100000000), cycle:'4w'|'month'}`; `owner_pt_code_revoke({id})`; `owner_pt_codes()` → lijst `{id,label,package,created,expires,usedBy,usedAt,revoked}` (zonder code).
- Member-op: `billing_pt_code_redeem({code})` → `{ok:true}`; fouten `pt_code_invalid` (onbekend/ingetrokken/verlopen/gebruikt — één code naar buiten), `pt_code_locked` (≥5 foute pogingen in 60 min per lid), `already_pt`.
- Code: 8 tekens uit Crockford-base32 (`0123456789ABCDEFGHJKMNPQRSTVWXYZ`), getoond als `FMZ-XXXX-XXXX`; normaliseren: hoofdletters, spaties/streepjes weg, `FMZ`-voorvoegsel optioneel, `O→0`, `I/L→1`. Opgeslagen als `sha256(genormaliseerd)`. 30 dagen geldig.
- Inwisselen doet in deze volgorde: record `used` zetten (atomair in de billing-`change`) → zelfde grant als `owner_pt_add` (`kind:'personal_coaching', tier:'ai', end:null`) → als `package`: `geld_client_save` met dat pakket voor dit lid → `coach.tick()` → eigenaar-melding `pt_code_used` ("<naam> heeft PT-code '<label>' gebruikt").
- `billing_pt_request` verdwijnt uit `MEMBER_OPS`; `coaching()` in `ui.js` toont nu een codeveld + **Code gebruiken** en de tekst "Personal training bij Youri? Vul hier de code in die je van hem hebt gekregen."; `owner_pt_decide` blijft voor bestaande open aanvragen.
- Owner-UI (Beheer → Personal Coaching): formulier "Nieuwe PT-code" (naam/label, pakket aan/uit, omschrijving standaard "Personal training", prijs, elke 4 weken/maand) → toont de code één keer met **Kopieer**; lijst met status (open/gebruikt door X/ingetrokken/verlopen) en **Intrekken**.

- [ ] **Step 1: Tests** (`billing_v1/pt_code.test.cjs`, zelfde opzet als `service.test.cjs`): `create returns code once and list hides it`, `redeem grants coaching and saves package`, `redeem normalises 'fmz 7k2q 9xpa'` (Review Focus 4), `used code invalid`, `revoked invalid`, `expired after 30 days invalid`, `5 wrong attempts lock`, `member cannot call owner ops`, `pt_request op removed` (`billing_pt_request` → `request_invalid`), `already_pt`.
- [ ] **Step 2: Falen.** `node --test billing_v1/pt_code.test.cjs`
- [ ] **Step 3: Implementeren** (NL/EN/DE teksten in `copy.cjs`/UI).
- [ ] **Step 4: Slagen + regressie** `node --test billing_v1/*.test.cjs coach_v1/*.test.cjs geld_v1/*.test.cjs` → 0 fail (bestaande tests die `billing_pt_request` gebruiken aanpassen naar de code-route; elk zo'n aangepaste test noemen in de commit).
- [ ] **Step 5: Commit** `"PT alleen nog via een code van Youri"`

---

### Task 9: `hosted-migrate` en databasegebruiker

**Files:**
- Create: `hosted_migrate.py`
- Test: `test_hosted_migrate.py`

**Interfaces:**
- CLI: `py -3.13 hosted_migrate.py --env-file <pad> [--apply]`. Het env-bestand (door Youri gemaakt, in `_lokaal`) bevat `ADMIN_DSN_PASSWORD`, `PG_HOST`, `PG_PORT`, `PG_ADMIN_USER`, `PG_DATABASE`, `PG_CA_FILE`, `APP_PASSWORD`. Zonder `--apply`: alleen tonen wat er zou gebeuren (lijst migraties en grants), niets schrijven. Nooit waarden uit het bestand printen.
- Doet met `--apply`, in volgorde: `supabase/migrations/*.sql` (zelfde `fmz_local.migrations`-boekhouding, maar zonder `auth`-schema en rollen aan te maken) → elke sidecar-migratie (via de bestaande `ensure()` in `apply`-modus) → rol `fmz_app` (`login`, wachtwoord `APP_PASSWORD`, `noinherit`) → `grant fmz6e_integration_server to fmz_app with inherit false, set true` → `usage` op alle app-schema's + `select, insert, update, delete` op hun tabellen + `usage` op hun sequences → `execute` op `provision_member`.
- Weigert als `PG_HOST` geen `.supabase.com`/`.supabase.co` is of `sslmode` niet `verify-full` kan (behalve een test-vlag `--local-test` die alleen loopback toestaat).

- [ ] **Step 1: Tests** (lokaal met `--local-test` op `fmz_staging_lokaal_test_migrate`): `dry_run_writes_nothing`, `apply_is_idempotent` (2× → geen fout, zelfde staat), `app_role_cannot_create_tables` (verbinden als `fmz_app` → `create table` faalt), `app_role_can_provision` (met claims → `provision_member` werkt), `env_values_never_printed` (stdout bevat het wachtwoord niet).
- [ ] **Step 2: Falen.** `py -3.13 -m unittest test_hosted_migrate -v`
- [ ] **Step 3: Implementeren.**
- [ ] **Step 4: Slagen.**
- [ ] **Step 5: Commit** `"Commando om de tabellen veilig op Supabase te zetten"`

---

### Task 10: Docker, Render en de lokale online-proef

**Files:**
- Create: `deploy/Dockerfile`, `deploy/render.yaml`, `deploy/.dockerignore` (repo-root `staging-werk/samen/deploy/`), `deploy/start.sh`, `docs/online-zetten.md` (Nederlandse stap-voor-stap voor Youri), `proef-online.ps1` (repo-root)
- Test: `deploy_files.test.cjs` (in `_offline/phase6e_server_v1/`)

**Interfaces:**
- Dockerfile: `FROM node:22-bookworm-slim`, Python 3.13 via `python3.13` uit Debian-backports of `uv python install 3.13` (bouwer kiest wat werkt), `pip install -r requirements.txt`, `npm ci --omit=dev`, kopieert alleen `_offline/phase6e_server_v1` en de assets die `assets()` van `../../` leest, `USER node`, `ENV FMZ_MODE=hosted FMZ_PYTHON=python3.13 NODE_ENV=production`, `HEALTHCHECK` op `/healthz`, `CMD ["sh","deploy/start.sh"]` → `node durable_local_front.cjs --hosted`.
- `durable_local_front.cjs`: met `FMZ_MODE=hosted` is `--port` niet nodig (komt uit `PORT`).
- `render.yaml`: één `web`-service, `runtime: docker`, `region: frankfurt`, `plan: starter`, `healthCheckPath: /healthz`, `autoDeploy: false`, alle geheime instellingen `sync: false` (`FMZ_PUBLIC_ORIGIN, FMZ_SUPABASE_URL, FMZ_SUPABASE_ANON_KEY, FMZ_PG_HOST, FMZ_PG_PORT, FMZ_PG_USER, FMZ_PG_PASSWORD, FMZ_PG_DATABASE, FMZ_PG_CA_PEM, FMZ_SESSION_KEY, FMZ_OWNER_ACTOR, FMZ_STRIPE_KEY, FMZ_CLAUDE_KEY, FMZ_FOTO_KEY`), plus vaste `FMZ_MODE=hosted`, `FMZ_AI_PROVIDER=claude`, `FMZ_DB_LIMIT_MB=500`.
- `.dockerignore` sluit uit: `_lokaal`, `shots*`, `**/__pycache__`, `**/*.test.cjs`, `**/test_*.py`, `node_modules`, `.git`, `*.env`.
- `proef-online.ps1`: start de app in online stand met `FMZ_HOSTED_PROEF=1` tegen de lokale PG (database `fmz_staging_lokaal_proef`, `hosted_migrate.py --local-test --apply` eerst) en een nagebootste Supabase Auth (`proef_auth.cjs`, alleen 127.0.0.1, schrijft "mails" als links naar de console) op http://127.0.0.1:18795.
- `docs/online-zetten.md`: Youri's stappen: Supabase (Site URL + redirect-URL, mailtemplates naar `/auth/bevestig?token_hash={{ .TokenHash }}&type=…`, CA-certificaat kopiëren, database-wachtwoord in `_lokaal\supabase-staging-migratie.env`), Render (Blueprint uit `render.yaml`, instellingen invullen, eerste deploy), testen, daarna de maildienst (zie geheugen: eigen SMTP vóór echte leden).

- [ ] **Step 1: Test** `deploy_files.test.cjs`: `render.yaml has no secret values` (elke geheime key heeft `sync: false` en geen `value`), `dockerignore excludes _lokaal and env files`, `dockerfile runs as non-root and has healthcheck`.
- [ ] **Step 2: Falen.** `node --test deploy_files.test.cjs`
- [ ] **Step 3: Implementeren** (inclusief `proef_auth.cjs`).
- [ ] **Step 4: Slagen** + **browserproef** met Playwright op `http://127.0.0.1:18795`: account maken → bevestigingslink uit de console openen → intake zichtbaar → uitloggen → wachtwoord vergeten → link → nieuw wachtwoord → inloggen → als Youri (owner via `FMZ_OWNER_ACTOR`) een PT-code maken → als lid inwisselen → PT actief. Screenshots in `shots2/online-*.png`.
- [ ] **Step 5: Commit** `"Render-bestanden, uitleg en lokale online-proef"`

---

## Na de laatste taak
- Volledige suite: `node --test *.test.cjs */*.test.cjs` → 0 fail; alle Python-tests: `py -3.13 -m unittest discover -p "test_*.py"` vanuit deze map → OK.
- Lokale app (`start-lokaal.ps1`) start nog en werkt met de testaccounts (rookproef met Playwright: inloggen als member3 en youri).
