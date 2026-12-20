# App online: Render + Supabase (staging eerst)

Goedgekeurd door Youri op 2026-12-20 ("Ja, zo bouwen", na keuze "Via Supabase").

## Waarom
De nieuwe app draait nu alleen op Youri's computer. Hij moet online, zodat leden hem kunnen gebruiken en Youri appfmz kan vervangen. De server komt op Render (één Web Service, Starter $7/mnd). De database blijft Supabase. Inloggen gaat via Supabase Auth, zodat wachtwoorden, e-mailbevestiging en "wachtwoord vergeten" niet zelf gebouwd hoeven te worden.

## Besluiten van Youri
- Hosting: Render, Web Service. Account is aangemaakt (GitHub-login), er draait nog niets.
- Database: Supabase blijft. Eerst het **staging-project**, productie pas later en apart.
- Inloggen: **via Supabase Auth**.
- Volgorde, elke stap pas na Youri's ja: lokaal bouwen en testen → tabellen op staging → testadres op Render → pas daarna productie en appfmz.nl.
- **Aanmelden staat open voor iedereen** (ook mensen die Youri niet kent), ook op het testadres. E-mailbevestiging is verplicht. Personal training (PT) gaat via een code die Youri stuurt (zie "PT-code").
- Er gaan nooit wachtwoorden mee (zie 2026-12-18-overzetten-appfmz-design.md). De 4 klanten krijgen later een uitnodiging per mail, pas op Youri's ja.

## Wat het lid ziet
- Hetzelfde inlogscherm: e-mail + wachtwoord.
- Nieuw: **Account maken** (e-mail, wachtwoord, naam) en **Wachtwoord vergeten**.
- Na account maken: "Kijk in je mail om je e-mailadres te bevestigen." De link in de mail komt terug op de app en logt het lid in. Daarna start de bestaande intake (zoals nu bij member3/member4).
- Wachtwoord vergeten: mail met link → scherm "Nieuw wachtwoord kiezen" → ingelogd.
- Ingelogd blijven: tot 30 dagen zonder opnieuw inloggen (mijn keuze; zoals de meeste apps). Uitloggen werkt meteen.

## Aanpakken
- **A. De server logt in bij Supabase en geeft het lid een eigen veilige cookie (gekozen).** Past op wat er al is: de backend heeft al een auth-laag met `call('/token?grant_type=password')` en `verify(token)` (`store.LocalAuth`, `durable_local.LocalTestAuth`), en `registration_transport.VerifiedAuth` controleert al echte Supabase-tokens via `/auth/v1/user`. Het inlogscherm blijft hetzelfde, tokens komen nooit in de browser.
- **B. De browser praat zelf met Supabase (supabase-js) en stuurt het token mee.** Afgevallen: veel meer aan de schermen veranderen, tokens in de browser (minder veilig bij XSS).
- **C. Eigen inlogsysteem met eigen maildienst.** Afgevallen door Youri's keuze.

## Ontwerp

### Twee standen
De app krijgt een stand **lokaal** (zoals nu, ongewijzigd: loopback-PG, testaccounts, `fixture-only`) en een stand **online** (`FMZ_MODE=hosted`). Alle bestaande grenzen blijven in de lokale stand precies zoals ze zijn; de online stand is een aparte, expliciete code-route met eigen controles. In de online stand bestaan **geen** testaccounts en geen `fixture-only`-wachtwoord, en wordt `FMZ_LOCAL_ACCOUNTS` geweigerd.

### Inloggen (Supabase Auth)
- Nieuwe `SupabaseAuth` met hetzelfde oppervlak als `LocalTestAuth` (`call`, `verify`), plus aanmelden, bevestigen, wachtwoord-herstel en token verversen. Gaat alleen naar `https://<project>.supabase.co/auth/v1` uit de instellingen, met de publishable (anon) key, zonder redirects (zoals `VerifiedAuth`).
- `verify` controleert het token bij Supabase (`/user`) en de claims (`sub`, `session_id`, `role=authenticated`, `aud`, `iss`, `exp`), zoals `VerifiedAuth`. `Store.bind()` leest daarna `auth.sessions` uit de echte Supabase-tabel.
- De server bewaart per inlogsessie het access- en refreshtoken **alleen op de server** (in de database, versleuteld met een sleutel uit de instellingen, zodat een herstart van Render niemand uitlogt). De browser krijgt alleen een willekeurige sessie-id in een cookie: `HttpOnly; Secure; SameSite=Lax; Path=/` (Lax zodat de mail-link werkt), max. 30 dagen. Verlopen access-tokens worden met het refreshtoken vernieuwd.
- Mail-links: de Supabase-mailtemplates verwijzen naar `https://<app>/auth/bevestig?token_hash=…&type=…`. De server ruilt dat in via `/auth/v1/verify`. (Templates en de "Site URL"/redirect-lijst stelt Youri in het Supabase-dashboard in, met stap-voor-stap-uitleg van Claude.)
- Bestaande inlog-limieten van Supabase gelden; de server voegt per IP een eenvoudige limiet toe op inloggen, aanmelden en herstel.

### Nieuwe leden
- Bij de eerste geldige login van een Supabase-gebruiker zonder werkruimte maakt de server, in één transactie, wat `seed()` nu per testaccount doet: `subjects`-rij + hoofdwerkruimte (route B, `domain('initial')`). Daarna start de intake.
- De lijst toegestane werkruimtes van `Application` wordt daardoor dynamisch (uit de database) in plaats van vast bij het opstarten.
- Rechten van nieuwe leden komen uit `billing_v1` (gratis/proefperiode zoals nu voor een nieuw lid); de vaste `YOURI_FIXTURE_NAMES`-koppeling geldt online niet.
- Eigenaar: `FMZ_OWNER_ACTOR` = Youri's echte Supabase-gebruikers-id (bestaat al als instelling in `billing_v1/front.cjs`; online verplicht en voor alle eigenaar-controles dezelfde bron).

### PT-code (besluit Youri 2026-12-20: "alleen code")
- Het PT-aanvraagformulier voor leden verdwijnt (`billing_pt_request` en de knop/het formulier in de leden-UI; de eigenaar-taak "PT-aanvraag beoordelen" vervalt mee). Bestaande open aanvragen blijven leesbaar voor de eigenaar.
- Youri maakt in Beheer → Personal Coaching een **PT-code** voor één klant: hij kiest het PT-pakket (bijv. "Personal training Progressie") en krijgt een code die hij zelf naar de klant stuurt (de app verstuurt niets).
- Het lid vult de code in (bij Abonnement). Is de code geldig, niet verlopen en nog niet gebruikt, dan wordt het lid meteen PT-klant met dat pakket, via dezelfde eigenaar-route als nu bij het goedkeuren van een aanvraag. Eén code = één lid, eenmalig, 30 dagen geldig; Youri kan een code intrekken.
- Codes zijn willekeurig en lang genoeg om niet te raden; er is een limiet op foute pogingen per lid.
- Werkt lokaal en online hetzelfde.

### Wie wat mag
- Iedereen kan een account maken. Wat een lid zonder abonnement kan, blijft zoals het nu in `billing_v1` staat (gratis account met de gratis tip en de AI-proefperiode); voor de volledige app is een abonnement nodig. PT alleen via een code.

### Database
- Verbinding naar Supabase via de pooler (session mode), `sslmode=verify-full` met het Supabase-CA-certificaat dat in de repo meegaat. Host, poort, gebruiker en database komen uit instellingen; het wachtwoord alleen uit een Render-instelling.
- Online wordt geen `auth`-schema of rollen aangemaakt (die heeft Supabase al). De app-tabellen (de twee migraties + de tabellen die de `*_store.py`'s nu zelf aanmaken) worden met één apart commando (`durable_local.py hosted-migrate`) op staging gezet, alleen na Youri's ja. De server zelf maakt online geen tabellen aan.
- RLS blijft zoals ontworpen (`request.jwt.claims`, rol `authenticated`).
- Nieuwe migratie voor echte leden (lokaal en online gelijk): `subjects.synthetic` mag `false` zijn (echte leden: `false`, testaccounts blijven `true`), geen einddatum voor echte werkruimtes, en het plafond van 250 versies verdwijnt (oude revisies worden opgeruimd zodat de tabel niet onbeperkt groeit). (Gevonden door de ontwerpcontrole; mijn keuze.)
- Online krijgt de app een eigen database-gebruiker met alleen rechten op de app-schema's, niet de volledige `postgres`-gebruiker. De extensie-opslagen (billing, member, coach, …) vertrouwen de actor die de server uit de geverifieerde sessie haalt; dat blijft zo. (Mijn keuze.)
- Staging bevat al appfmz-tabellen (public) en 15 testgebruikers (PG 17.6, gecontroleerd 2026-12-20 met alleen-lezen-toegang). De nieuwe app krijgt eigen schema's ernaast en raakt de appfmz-tabellen niet aan. Een bestaande gebruiker krijgt pas een werkruimte als hij in de nieuwe app inlogt.
- `hosted-migrate` draait vanaf Youri's computer; het databasewachtwoord zet Youri zelf in een bestand in `_lokaal` (Claude leest of toont het nooit). Alleen na Youri's ja.

### Betalen en AI online
- Stripe: de bestaande sandbox-driver (`billing_v1/stripe_test.cjs`, testmodus, events via polling) op het testadres; de simulator en de `/billing/sim/*`-pagina's staan online uit. Live Stripe pas later, alleen na Youri's ja.
- Youri AI: echte Claude, begrensd door het bestaande AI-tegoed per lid.

### Server en Render
- Front luistert online op `0.0.0.0:$PORT` (Render), `publicOrigin` = `FMZ_PUBLIC_ORIGIN` (https). Render zit ervoor met https; de server vertrouwt alleen dat ene adres als Origin.
- Backend blijft intern (127.0.0.1, eigen poort, privé-pipe) zoals nu.
- Sleutels als instellingen in plaats van bestanden: `FMZ_CLAUDE_KEY`, `FMZ_STRIPE_KEY`, `FMZ_FOTO_KEY`, `FMZ_SESSION_KEY`, `FMZ_PG_PASSWORD`, `FMZ_SUPABASE_URL`, `FMZ_SUPABASE_ANON_KEY`. De bestaande `*_FILE`-instellingen blijven voor lokaal werken. Geen sleutel komt ooit in logs of in git.
- `GET /healthz` voor Render (geeft alleen "ok", geen gegevens).
- `Dockerfile` (Node 22 + Python 3.13 + psycopg, `npm ci`) en `render.yaml` (één Web Service, regio Frankfurt, Starter, alle instellingen als `sync: false` zodat Youri ze zelf invult).
- `FMZ_DB_LIMIT_MB` blijft (500 gratis, 8000 na upgrade).

## Grenzen (anti-doelen)
- Niets op productie, niets naar GitHub, Render of staging zonder Youri's ja.
- De lokale stand mag niet minder streng worden; bestaande tests blijven groen.
- Geen tokens of wachtwoorden in de browser-opslag, logs of git.
- Geen e-mails versturen buiten Supabase's eigen auth-mails. Echte maildienst (SMTP) is een latere, losse keuze (Supabase's eigen mail haalt maar een paar mails per uur).

## Testen
- Unit-tests voor `SupabaseAuth` met een nagebootste Supabase (geen netwerk), voor de online-stand-controles (weigert testaccounts, `FMZ_LOCAL_ACCOUNTS`, http-origin, ontbrekende sleutels) en voor het aanmaken van een werkruimte bij de eerste login.
- Een lokale "online-proef": de server in online stand tegen de lokale PG met TLS en een nagebootste Supabase Auth, met de browser door aanmelden → bevestigen → intake → uitloggen → wachtwoord vergeten.
- Volledige suite blijft groen.
- Echte staging/Render-test pas in de stappen na Youri's ja.

## Wat aan de bouwer is
Naamgeving, bestandsindeling, hoe de sessietabel en de nagebootste Supabase eruitzien, en de precieze schermteksten (Nederlands/Engels/Duits zoals de rest).
