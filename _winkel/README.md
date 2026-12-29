# FitMetZorge in de App Store en Play Store

Beide apps openen de echte app op https://appfmz.nl. Een wijziging aan de site staat dus meteen ook in de apps, zonder dat de winkels opnieuw hoeven te keuren.

Pakketnaam (beide winkels): `nl.fitmetzorge.app`

## Android (Play Store): `android/`

Het project is gemaakt met Google's Bubblewrap en is een Trusted Web Activity. Pushmeldingen gaan via Android zelf.

**Al klaar**
- Project en iconen (`twa-manifest.json`, opent `/?bron=android`).
- Uploadsleutel: `_lokaal/fmz-android-upload.keystore`, met een reservekopie ernaast. Het wachtwoord staat in `_lokaal/android-upload.env`. Alles is geheim en komt nooit in git. **Raak je de sleutel kwijt, dan moet je bij Google een nieuwe aanvragen.** Zet daarom een kopie op een USB-stick of in een wachtwoordkluis.
- Vingerafdruk uploadsleutel: SHA-256 `0C:C4:1A:31:F7:A9:DB:56:45:93:E0:35:D5:1F:5B:0A:E8:6F:A3:5C:D4:88:DF:F1:5A:45:F5:62:82:05:17:7B`. Die staat in `assetlinks.json`, net als die van Google (Play App Signing): `1E:85:9E:A3:D7:2C:4A:7B:21:E1:C1:38:61:90:FB:1D:37:EE:A8:97:65:75:86:D5:B3:B6:B5:AD:47:05:8B:05`.
- Bouwen: `powershell -File _winkel\bouw-android.ps1`. Dat maakt `app-release.aab` (voor de Play Store) en een `.apk` (om zelf te testen).
- Winkelteksten en privacy-antwoorden: `winkelteksten.md`.

**Wat nog moet**
1. Youri: D-U-N-S-nummer en een Google Play Console-account ($25 eenmalig).
2. In de Play Console: een app maken, de `.aab` uploaden onder interne test, en de teksten uit `winkelteksten.md` plakken.
3. Na de eerste upload: kopieer de SHA-256 bij "App-integriteit → App signing" en zet die erbij in `assetlinks.json`. Daarna live zetten, anders zie je een adresbalk in de app.
4. Testaccount voor de keurder aanmaken.

**Afbeeldingen:** `py -3.13 _winkel\beelden\maak.py` maakt 5 schermafbeeldingen per winkel (Play 1080×1920, Apple 1320×2868) en de Play-banner (1024×500) in `Documents\FitMetZorge\_winkel-uploads\beelden`. Ze gebruiken echte app-schermen van synthetische testaccounts.

## iPhone (App Store): `ios/`

Het project is gemaakt met Capacitor en opent `https://appfmz.nl/?bron=ios`. Camera, microfoon en foto's hebben al een uitleg in `Info.plist`.

**Bouwen kan alleen op een Mac** of via een Mac-bouwdienst in de cloud (bijvoorbeeld Codemagic). Daar eerst `npm install`, dan `npx cap sync ios`, daarna bouwen en ondertekenen.

**Wat Apple extra vraagt, nog te bouwen**
- **Echte app-functies (richtlijn 4.2).** Alleen een website in een schil wordt afgekeurd. Plan:
  - pushmeldingen via Apple (APNs, plugin `@capacitor/push-notifications`);
  - de camera-scanner als echte app-functie.
- **Kopen in de app (3.1.1).** Wie in de iPhone-app Youri AI of Pro wil afsluiten, moet dat via Apple kunnen doen (StoreKit). De server controleert dan de aankoop. Wie via de website met Stripe betaalt, blijft daarbuiten.
- **Privacy:**
  - Al aanwezig: privacylabels in App Store Connect, account verwijderen in de app (Profiel → Mijn gegevens) en toestemming voor Claude (Youri AI en Eten uitlezen).
- **Testaccount** voor de keurder.

Youri regelt:
- Apple Developer-account ($99 per jaar, als persoon).
- Een zakelijk adres en telefoonnummer. Die worden zichtbaar in de winkel.

## Betalen in de app (Apple en Google)

Abonnementen kopen gaat in de iPhone-app via de App Store en in de Android-app via Google Play. De server controleert elke aankoop zelf, in `winkel_v1` in de app-map. Daarna geeft hij toegang, net als bij een Stripe-abonnement. Stripe blijft in de code staan, maar slaapt.

### Producten

Maak dezelfde vier producten aan in beide winkels. In App Store Connect zet je ze samen in één abonnementsgroep, "FitMetZorge". In de Play Console maak je per product één basisabonnement aan.

| Product-ID | Wat | Prijs |
|---|---|---|
| `fmz_pro_maand` | Pro, per maand | € 9,99 |
| `fmz_pro_jaar` | Pro, per jaar | € 99,99 |
| `fmz_ai_maand` | Youri AI, per maand | € 19,99 |
| `fmz_ai_jaar` | Youri AI, per jaar | € 199,99 |

In de Apple-groep staat Youri AI boven Pro. Zo werkt overstappen als een upgrade.

### Wat Youri instelt bij Apple (App Store Connect)

1. Meld je aan voor het Small Business Program. Dan betaal je 15% commissie in plaats van 30%.
2. Maak de abonnementsgroep met de vier producten aan. Vul bij elk product een naam en een omschrijving in.
3. Ga naar App-informatie → App Store Server Notifications. Kies versie 2 en vul bij zowel Production als Sandbox deze URL in: `https://appfmz.nl/api/winkel/apple`.
4. Maak testers aan (Gebruikers → Sandbox-testers) om gratis te proefkopen.

De bundle-ID is `nl.fitmetzorge.app`. Apple heeft voor de controle geen sleutel nodig: de server controleert de handtekening van Apple met Apple's eigen rootcertificaat, dat vastligt in `winkel_v1/AppleRootCA-G3.cer`.

### Wat Youri instelt bij Google (Play Console + Google Cloud)

1. Maak de vier abonnementen aan, met dezelfde ID's.
2. Maak in Google Cloud een serviceaccount aan en download de JSON-sleutel. Geef het serviceaccount in de Play Console (Gebruikers en rechten) toestemming om financiële gegevens te bekijken en bestellingen en abonnementen te beheren.
3. Ga naar Monetization setup → Real-time developer notifications. Maak een Pub/Sub-onderwerp aan met een push-abonnement naar `https://appfmz.nl/api/winkel/google?k=<geheime sleutel>`. Kies zelf een lange willekeurige sleutel.
4. Voeg licentietesters toe om gratis te proefkopen.

### Instellingen op Render (zet Youri zelf, nooit via chat)

| Naam | Waarde |
|---|---|
| `FMZ_GOOGLE_SERVICEACCOUNT` | De inhoud van de JSON-sleutel van het serviceaccount (mag ook base64). |
| `FMZ_GOOGLE_MELDING_SLEUTEL` | Dezelfde geheime sleutel als in de push-URL van stap 3. |
| `FMZ_BETALEN` | `winkels` op de lanceerdag. Dan verkoopt Stripe niets meer en staat op de website "download de app". Zonder deze instelling blijft alles zoals nu. |
| `FMZ_WINKEL_ALLEEN_PRODUCTIE` | Optioneel `1`: dan tellen proefkopen van testers niet meer. Laat dit uit tijdens de keuring door Apple, want die koopt in de sandbox. |

### Wat nog niet getest is

- **iPhone-plugin:** de plugin `FmzWinkel` staat in `ios/ios/App/App/CapacitorView.swift`. Hij is geschreven voor StoreKit 2, maar nog niet gebouwd, omdat daar een Mac of een bouwdienst in de cloud voor nodig is.
- **Android-app:** Play Billing staat aan in de Android-app. Een echte proefkoop kan pas als de producten in de Play Console bestaan en de app daar als test is geüpload.
- **Server:** alles op de server is getest, met nagebootste certificaten van Apple en nagebootste antwoorden van Google.
