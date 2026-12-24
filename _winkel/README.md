# FitMetZorge in de App Store en Play Store

Beide apps openen de echte app op https://appfmz.nl. Een wijziging aan de site staat dus meteen ook in de apps, zonder dat de winkels opnieuw hoeven te keuren.

Pakketnaam (beide winkels): `nl.fitmetzorge.app`

## Android (Play Store): `android/`

Het project is gemaakt met Google's Bubblewrap en is een Trusted Web Activity. Pushmeldingen gaan via Android zelf.

**Al klaar**
- Project en iconen (`twa-manifest.json`, opent `/?bron=android`).
- Uploadsleutel: `_lokaal/fmz-android-upload.keystore`, met een reservekopie ernaast. Het wachtwoord staat in `_lokaal/android-upload.env`. Alles is geheim en komt nooit in git. **Raak je de sleutel kwijt, dan moet je bij Google een nieuwe aanvragen.** Zet daarom een kopie op een USB-stick of in een wachtwoordkluis.
- Vingerafdruk uploadsleutel: SHA-256 `0C:C4:1A:31:F7:A9:DB:56:45:93:E0:35:D5:1F:5B:0A:E8:6F:A3:5C:D4:88:DF:F1:5A:45:F5:62:82:05:17:7B`. Die staat in `assetlinks.json`.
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
