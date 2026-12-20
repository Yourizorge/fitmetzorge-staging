# De app online zetten (Render + Supabase) — stap voor stap voor Youri

Eerst **staging** (testversie), pas daarna de echte app. Claude doet niets online zonder jouw ja.
Geheime waarden (wachtwoorden, sleutels) vul je **zelf** in, in Supabase, Render of `_lokaal`.
Je plakt ze nooit in de chat.

## 0. Vooraf: de proef op je laptop

```powershell
.\proef-online.ps1
```

Open daarna http://127.0.0.1:18795 . Dit is de online stand, maar alles is nep: de database staat op je
laptop, de "mails" verschijnen als link in het PowerShell-venster, en Youri's proefaccount is
`youri@example.invalid` / `proef-youri-123`. Stoppen doe je met Ctrl+C.

## 1. Supabase (staging-project)

1. **Authentication → URL Configuration**
   - Site URL: het adres dat Render je geeft, bijvoorbeeld `https://fitmetzorge-app.onrender.com`.
   - Redirect URLs: hetzelfde adres met `/auth/bevestig` erachter.
2. **Authentication → Email Templates**: zet in beide mails de link naar de app:
   - *Confirm signup*: `{{ .SiteURL }}/auth/bevestig?token_hash={{ .TokenHash }}&type=signup`
   - *Reset password*: `{{ .SiteURL }}/auth/bevestig?token_hash={{ .TokenHash }}&type=recovery`
3. **Authentication → Users → Add user**: maak je eigen account aan en kopieer het **User UID**.
   Dat wordt `FMZ_OWNER_ACTOR`: daarmee herkent de app jou als eigenaar.
4. **Project Settings → Database**:
   - Download het **SSL-certificaat** (CA). Bewaar het in `_lokaal` (bijv. `_lokaal\supabase-ca.crt`).
   - Noteer bij *Connection pooling → Session pooler*: host (eindigt op `.pooler.supabase.com`),
     poort `5432`, en de gebruikersnaam `postgres.<projectcode>`.
5. **Mail**: voor testen is de ingebouwde Supabase-mail goed genoeg. **Vóór echte leden** heb je een
   eigen maildienst (SMTP) nodig: Supabase verstuurt anders maar een paar mails per uur.

## 2. Tabellen en app-gebruiker op Supabase zetten

Maak zelf het bestand `_lokaal\supabase-staging-migratie.env` met (één per regel, `NAAM=waarde`):

```
PG_HOST=<host van de session pooler>
PG_PORT=5432
PG_ADMIN_USER=postgres.<projectcode>
ADMIN_DSN_PASSWORD=<database-wachtwoord van Supabase>
PG_DATABASE=postgres
PG_CA_FILE=C:\Users\Fitme\Documents\FitMetZorge\_lokaal\supabase-ca.crt
APP_PASSWORD=<nieuw, lang wachtwoord voor de app-gebruiker; minstens 16 tekens>
```

Eerst kijken wat er zou gebeuren (verandert niets):

```powershell
py -3.13 _offline\phase6e_server_v1\hosted_migrate.py --env-file ..\..\_lokaal\supabase-staging-migratie.env
```

Dan pas echt (vraag Claude eerst om mee te kijken):

```powershell
py -3.13 _offline\phase6e_server_v1\hosted_migrate.py --env-file ..\..\_lokaal\supabase-staging-migratie.env --apply
```

Dit zet de tabellen klaar en maakt de gebruiker `fmz_app`. Die mag alleen lezen en schrijven in de
eigen tabellen van de app: geen tabellen maken of weggooien, en niet bij de wachtwoorden van Supabase.
Het commando print nooit een wachtwoord. Twee keer draaien kan geen kwaad.

## 3. Render

1. **New → Blueprint**, kies de GitHub-repository van de app en het bestand `deploy/render.yaml`.
2. Render vraagt om de geheime instellingen. Vul ze zelf in:

| Instelling | Wat |
|---|---|
| `FMZ_PUBLIC_ORIGIN` | het Render-adres, bijv. `https://fitmetzorge-app.onrender.com` (zonder `/` aan het eind) |
| `FMZ_SUPABASE_URL` | Project Settings → API → Project URL |
| `FMZ_SUPABASE_ANON_KEY` | Project Settings → API → *anon / publishable key* |
| `FMZ_PG_HOST` | host van de session pooler |
| `FMZ_PG_PORT` | `5432` |
| `FMZ_PG_USER` | `fmz_app.<projectcode>` |
| `FMZ_PG_PASSWORD` | het `APP_PASSWORD` uit stap 2 |
| `FMZ_PG_DATABASE` | `postgres` |
| `FMZ_PG_CA_PEM` | de hele inhoud van het CA-certificaat (van `-----BEGIN` t/m `END-----`) |
| `FMZ_SESSION_KEY` | 64 tekens 0-9/a-f. Maak er een met: `py -3.13 -c "import secrets;print(secrets.token_hex(32))"` |
| `FMZ_OWNER_ACTOR` | je User UID uit stap 1.3 |
| `FMZ_STRIPE_KEY` | je Stripe **test**sleutel (`sk_test_…`). Een live-sleutel weigert de app. |
| `FMZ_CLAUDE_KEY` | Claude-sleutel voor Youri AI (mag leeg; dan blijft Youri AI op vaste regels) |
| `FMZ_FOTO_KEY` | sleutel voor de fotocheck (zelfde als in `_lokaal`) |

3. Deploy. Render bouwt de app (een paar minuten) en controleert `/healthz`.
   "Auto-deploy" staat uit: een nieuwe versie zet je zelf live met **Manual Deploy**.

## 4. Testen op staging

- Maak een testaccount aan met een tweede e-mailadres van jezelf, bevestig het en log in.
- Wachtwoord vergeten → mail → nieuw wachtwoord → inloggen.
- Log in als jezelf → Beheer → Abonnementen → PT-code maken → wissel hem in met het testaccount.
- Kijk in Supabase → Table editor of er niets geks staat, en in Render → Logs of er geen fouten zijn.

## 5. Daarna

- Eigen maildienst (SMTP) instellen vóór echte leden.
- De echte (productie)versie komt pas na een geslaagde staging-proef en jouw ja, met een eigen
  Supabase-project en eigen sleutels.
