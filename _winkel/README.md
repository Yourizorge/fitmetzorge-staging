# FitMetZorge in de App Store en Play Store

Beide apps openen de echte app op https://appfmz.nl. Een wijziging aan de site staat dus meteen ook in de apps, zonder dat de winkels opnieuw hoeven te keuren.

Pakketnaam (beide winkels): `nl.fitmetzorge.app`

## Android (Play Store): `android/`

Het project is gemaakt met Google's Bubblewrap en is een Trusted Web Activity. Pushmeldingen gaan via Android zelf.

**Al klaar**
- Project en iconen (`twa-manifest.json`, opent `/?bron=android`).
- De site biedt `/.well-known/assetlinks.json` aan, uit `_offline/phase6e_server_v1/pwa_v1/assetlinks.json`.

**Wat nog moet**

Youri:
1. D-U-N-S-nummer, nodig voor een organisatie-account bij Google.
2. Google Play Console-account, $25 eenmalig.

Claude:
3. Uploadsleutel maken in `_lokaal/fmz-android-upload.keystore`. Die is geheim en komt nooit in git.
4. De app bouwen: `gradlew bundleRelease` geeft `app-release.aab`. Daarvoor zijn de Java 17 JDK en de Android SDK nodig.

Youri en Claude samen:
5. De vingerafdrukken in `assetlinks.json` zetten: die van de uploadsleutel én die van "App signing" in de Play Console.
6. In de Play Console invullen:
   - de winkeltekst en schermafbeeldingen
   - het privacybeleid (https://www.fitmetzorge.com/privacy)
   - de gegevensveiligheid
   - de gezondheidsverklaring
   - een testaccount voor de keurder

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
