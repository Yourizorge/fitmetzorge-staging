# Invulbladen: wat je per scherm invult

Bij elke stap uit `stappenplan-simpel.md` staat hier precies wat je invult. Wachtwoorden, betalen, je ID en je IBAN doe je altijd zelf.

## Vaste gegevens (overal hetzelfde)

| Veld | Invullen |
|---|---|
| Bedrijfsnaam (zoals bij D&B) | **FitmetZorge** |
| D-U-N-S-nummer | **473991780** |
| Adres | Stompe Torenlaan 1 a, 4634 VS Woensdrecht, Nederland |
| KvK | 42111099 |
| Btw-nummer | NL005501576B24 |
| Website | https://www.fitmetzorge.com |
| Privacybeleid | https://www.fitmetzorge.com/privacy |
| Contact-e-mail (openbaar) | info@fitmetzorge.com |
| Telefoon | +31 6 30 42 21 17 |
| App-naam | FitMetZorge |
| Pakketnaam / Bundle ID | nl.fitmetzorge.app |

---

## Stap 1: Apple Developer (Individual)
1. developer.apple.com/programs/enroll → **Start your enrollment**.
2. Inloggen met je Apple ID (met tweestapsverificatie).
3. **Entity type:** *Individual / Sole Proprietor*.
4. Naam en adres: **zoals op je paspoort of ID**. Dat is je eigen naam, niet die van de zaak.
5. Betalen: € 99 per jaar. Dat doe je zelf.
6. Wachten op de mail "Welcome to the Apple Developer Program" (1 tot 2 dagen).

In de App Store staat dan "Youri Zorge" als verkoper. Dat is normaal bij Individual.

## Stap 2: Google Play Console (organisatie)
1. play.google.com/console/signup, inloggen met het Google-account voor de zaak.
2. **Account type:** *An organization or business*.
3. **Organization name:** FitmetZorge · **D-U-N-S:** 473991780 · adres zoals hierboven.
4. **Organization size:** 1–10 · **Organization phone:** +31 6 30 42 21 17 · **Website:** https://www.fitmetzorge.com
5. **Developer name** (openbaar in de winkel): FitMetZorge
6. **Contact email** (openbaar): info@fitmetzorge.com
7. Vraag over ervaring en hoeveel apps: eerlijk invullen (1 app, eerste keer).
8. $ 25 betalen en je ID laten controleren. Dat doe je zelf.

## Stap 3: Bank en belasting
**Apple:** App Store Connect → Business → *Paid Apps Agreement* accepteren → bank (IBAN, zelf) → belasting:
- *W-8BEN* (jij bent geen Amerikaan, je woont in Nederland).
- Naam: je eigen naam · land: Netherlands · kies het belastingverdrag met Nederland (dan houdt Amerika 0% in). Bij "Foreign TIN" vraagt Apple een Nederlands belastingnummer. Twijfel je welk nummer, vraag het je boekhouder.
- *Belastingcategorie EU:* Apple vraagt je btw-nummer: NL005501576B24.

**Google:** Play Console → Setup → Payments profile → *Create payments profile*:
- Type: *Business* · naam: FitmetZorge · adres zoals hierboven · btw-nummer: NL005501576B24.
- Bankrekening (zelf). Google doet daarna een kleine proefstorting.

## Stap 4: Apple Small Business Program
developer.apple.com/app-store/small-business-program → *Enroll*.
- Vraag "associated developer accounts": **Nee**.
- Gevolg: Apple houdt 15% in in plaats van 30%.

---

## Stap 6a: Abonnementen in App Store Connect
App aanmaken: **My Apps → +** → platform iOS · naam *FitMetZorge: AI fitness coach* · taal Dutch · Bundle ID nl.fitmetzorge.app · SKU `fmz-ios-1`.

**Subscriptions → Subscription Group** aanmaken: naam `FitMetZorge`. Alle vier de abonnementen komen in dezelfde groep. Dan kan een lid upgraden of downgraden en betaalt nooit twee keer.

| Product ID | Reference name | Duur | Prijs | Niveau in groep |
|---|---|---|---|---|
| fmz_ai_jaar | Youri AI jaar | 1 year | € 199,99 | 1 (hoogste) |
| fmz_ai_maand | Youri AI maand | 1 month | € 19,99 | 2 |
| fmz_pro_jaar | Pro jaar | 1 year | € 99,99 | 3 |
| fmz_pro_maand | Pro maand | 1 month | € 9,99 | 4 |

Weergave per abonnement (Dutch):
- **Youri AI:** naam "Youri AI" · beschrijving "Alles van Pro + Youri AI, 300 acties p/m" (max 55 tekens).
- **Pro:** naam "Pro" · beschrijving "Alle trainingsfuncties, zonder Youri AI".

Bij elk abonnement ook een schermafbeelding voor de keurder (het abonnementsscherm uit de app) en "Review notes": *Kopen kan op Profiel → Abonnement.*

**App Store Server Notifications** (App Information): versie **2**, URL voor productie én sandbox: `https://appfmz.nl/api/winkel/apple`

## Stap 6b: Abonnementen in Google Play Console
App aanmaken: **Create app** → naam *FitMetZorge: AI fitness coach* · Dutch · App · Free · verklaringen aanvinken.
Pas na de eerste upload van `FitMetZorge-1.0.0.aab` (in `C:\Users\Fitme\Documents\FitMetZorge\_winkel-uploads`) kun je abonnementen maken: **Monetize → Subscriptions → Create subscription**.

| Product ID | Naam | Basisabonnement (base plan) ID | Periode | Prijs | Verlengen |
|---|---|---|---|---|---|
| fmz_pro_maand | Pro | maand | 1 month | € 9,99 | auto-renewing |
| fmz_pro_jaar | Pro jaar | jaar | 1 year | € 99,99 | auto-renewing |
| fmz_ai_maand | Youri AI | maand | 1 month | € 19,99 | auto-renewing |
| fmz_ai_jaar | Youri AI jaar | jaar | 1 year | € 199,99 | auto-renewing |

Geen proefperiode bij de winkelabonnementen: de gratis proef van 30 dagen zit al in de app zelf.

**Prijzen (besloten 26-12):** € 9,99 / € 99,99 (Pro) en € 19,99 / € 199,99 (Youri AI), in de app, op de website en in de winkels gelijk.

## Stap 7: Google laten praten met onze server
1. **Google Cloud Console** (console.cloud.google.com) → nieuw project `fitmetzorge-play`.
2. Zet de API **Google Play Android Developer API** aan.
3. **IAM → Service accounts → Create:** naam `fmz-server`. Geen rollen nodig in Cloud.
4. Bij het serviceaccount: **Keys → Add key → JSON**. Het bestand komt in je Downloads. **Niet openen, niet in de chat zetten.**
5. **Play Console → Users and permissions → Invite new users:** het e-mailadres van het serviceaccount (eindigt op `iam.gserviceaccount.com`), met rechten *View financial data* en *Manage orders and subscriptions*.
6. **Pub/Sub** (realtime meldingen): maak een topic `play-meldingen`. Geef `google-play-developer-notifications@system.gserviceaccount.com` de rol *Pub/Sub Publisher*. Maak een *push*-abonnement naar `https://appfmz.nl/api/winkel/google?k=<geheim>`. Het geheim staat al klaar in `C:\Users\Fitme\Documents\FitMetZorge\_lokaal\winkel-geheimen.txt` (regel FMZ_GOOGLE_MELDING_SLEUTEL), zodat het niet in de chat komt.
7. **Play Console → Monetization setup:** vul bij *Real-time developer notifications* het topic `projects/fitmetzorge-play/topics/play-meldingen` in → *Send test notification*.
8. In **Render**, bij de app-server, zet je zelf deze instellingen:

| Naam | Waarde |
|---|---|
| FMZ_GOOGLE_SERVICEACCOUNT | de hele inhoud van het JSON-bestand uit punt 4 |
| FMZ_GOOGLE_MELDING_SLEUTEL | het geheim uit punt 6 |
| FMZ_WINKEL_GEHEIM | de regel FMZ_WINKEL_GEHEIM uit `_lokaal\winkel-geheimen.txt` |
| FMZ_BETALEN | `winkels`, **op de lanceerdag**. In de apps koop je ook zonder deze instelling al via Apple of Google; hij zorgt dat de website "download de app" laat zien. |
| FMZ_WINKEL_ALLEEN_PRODUCTIE | **pas na de keuring** `1` |

## Stap 8: Codemagic (iPhone-app bouwen)
1. codemagic.io → *Sign up* met GitHub (account Yourizorge). Gratis: 250 bouwminuten per maand.
2. **App Store Connect → Users and Access → Integrations → App Store Connect API → Team keys → +:** naam `Codemagic`, rol *App Manager*. Het .p8-bestand komt in je Downloads (eenmalig te downloaden). Noteer **Issuer ID** en **Key ID**.
3. **Codemagic → Teams → Integrations → Developer Portal → Connect:** naam **FMZ App Store Connect** (precies zo), Issuer ID, Key ID en het .p8-bestand uploaden.
4. **Add application** → repository `fitmetzorge-staging` → *codemagic.yaml* → workflow **FitMetZorge iPhone** → *Start new build*.
5. Na ± 20 minuten staat de app in TestFlight op je iPhone.

## Stap 9: Pushmeldingen in de iPhone-app
1. **developer.apple.com → Identifiers → nl.fitmetzorge.app:** vink *Push Notifications* aan → *Save*.
2. **Profiles → FitMetZorge App Store → Edit → Save** (opnieuw maken, anders mist het profiel de meldingen). Daarna in Codemagic het profiel `fmz_appstore` opnieuw ophalen.
3. **Keys → +:** naam `FitMetZorge push`, vink *Apple Push Notifications service (APNs)* aan, omgeving *Production*. Download het .p8-bestand (kan maar één keer). **Niet in de chat zetten.**
4. In **Render**, bij de app-server, zet je zelf:

| Naam | Waarde |
|---|---|
| FMZ_APNS_KEY | de hele inhoud van het .p8-bestand uit punt 3 |
| FMZ_APNS_KEY_ID | het Key ID (10 tekens) dat bij punt 3 staat |
| FMZ_APNS_TEAM_ID | 6XMS44L8SJ |

5. App op de server bijwerken, een nieuwe iPhone-bouw maken in Codemagic, bijwerken in TestFlight en in de app **Stuur testmelding** gebruiken.
De Render-log zegt bij het starten: `iPhone-meldingen: echt (Apple)`.

## Privacylabels en "Data safety"
De antwoorden staan al in `winkelteksten.md` (tabel *Gegevensveiligheid*). Aanvulling voor de winkelversie:
- **Aankopen:** verzameld · voor app-functies (abonnement) · gedeeld met Apple of Google als verwerker van de betaling.
- **Apple "Data Linked to You":** contactgegevens, gezondheid en fitness, foto's, gebruikersinhoud (berichten aan Youri AI), aankopen, identificatoren (gebruikers-ID en apparaat-ID voor meldingen). **Niet** voor tracking.
- **Apple "Data Not Linked to You" / Google "App interactions":** gebruik van de app (welke onderdelen, opgeteld per week, zonder naam), voor analyse.
- **Google "Account deletion URL":** https://www.fitmetzorge.com/account-verwijderen.html (pagina staat klaar in `_winkel/website/`, gaat online bij stap 5).

## Leeftijd, gezondheid en AI
Alles staat in `winkelteksten.md` bij *Leeftijd* en *Verklaring gezondheidsapps*. Kort: **18+** in beide winkels, chatten met de coach: ja, medisch hulpmiddel: nee, AI-tekst: ja.
