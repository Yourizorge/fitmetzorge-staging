# Aanmeldplan: FitMetZorge in de App Store en Play Store

Wat jij zelf moet regelen, op volgorde. Claude heeft de app, de betalingen en de schermafbeeldingen al gebouwd en klaargezet. Dingen met geld, wachtwoorden of je IBAN doe je altijd zelf.

**Lancering:** zo snel mogelijk, ook als dat na 1 februari wordt. Hoe lang het duurt, hangt vooral af van hoe snel Google en Apple je goedkeuren.

## Week 1: aanmelden (na de feestdagen)

### Apple (1 tot 2 dagen)
- [ ] **Apple Developer Program**: meld je aan als particulier ("Individual"). Kosten: € 99 per jaar. Je hebt een Apple ID met tweestapsverificatie nodig. Een D-U-N-S-nummer is niet nodig. Je naam komt als verkoper in de App Store te staan.
- [ ] **Small Business Program**: aanmelden na je goedkeuring. Dan betaal je 15% commissie in plaats van 30%. Link: https://developer.apple.com/app-store/small-business-program/
- [ ] **Overeenkomst voor betaalde apps**: zet je bankrekening (IBAN) en belastinggegevens in App Store Connect bij "Business". Zonder deze stap kun je niets verkopen.

### Google (1 dag tot een paar weken)
- [ ] **D-U-N-S-nummer**: vraag het zelf aan via dnb.com (gratis, duurt 5 tot 30 dagen). Alleen nodig voor een organisatie-account.
- [ ] **Play Console-account** ($ 25, eenmalig). Kies één van twee:
  - **Organisatie** (met D-U-N-S): je kunt direct publiceren.
  - **Particulier** (sneller aan te maken): eerst 14 dagen testen met minstens 12 testers voordat je mag publiceren. Daar kunnen klanten en vrienden voor zorgen.
- [ ] **Betalingsprofiel** (Google Payments-verkopersaccount): je IBAN en bedrijfsgegevens.

### Overig
- [ ] **Boekhouder**: laat dit btw-overzicht nakijken.
  - **Winkels:** Apple en Google verkopen in eigen naam aan het lid (als "commissionair"). Zij rekenen de btw van het land van het lid (in NL 21%) en dragen die zelf af. Jij krijgt het bedrag zonder btw en zonder commissie. Voorbeeld: € 9,99 wordt € 8,26 zonder btw, en na 15% commissie hou je ongeveer **€ 7,02** over.
  - **Jouw kant:** je "levert" aan Apple (Ierland) of Google (Ierland). Dat is waarschijnlijk btw verlegd: in je aangifte bij "leveringen naar landen binnen de EU", plus mogelijk een ICP-opgaaf. Dit moet de boekhouder bevestigen.
  - **Stripe (website):** jij verkoopt zelf aan het lid en rekent dus zelf 21% btw. Kopen er samen meer dan € 10.000 per jaar mensen uit andere EU-landen, dan reken je hun btw via het OSS-loket. Voorbeeld: € 9,99 wordt € 8,26 zonder btw, en na de Stripe-kosten hou je ongeveer **€ 7,95** over.
  - **Kleineondernemersregeling (KOR)**: vraag of je die gebruikt. Die verandert het plaatje.
- [ ] **Bouwen voor iPhone**: de iPhone-app moet op een Mac gebouwd worden. Kies één van twee: een account bij een bouwdienst in de cloud zoals Codemagic (gratis basis), of één middag een Mac lenen. Claude zet het daarna voor je klaar.

## Week 1 tot 2: winkels invullen (Claude helpt per stap)

### App Store Connect
- [ ] Nieuwe app aanmaken met bundle-ID `nl.fitmetzorge.app` en naam "FitMetZorge: AI fitness coach". De teksten staan in `_winkel/winkelteksten.md`.
- [ ] Abonnementsgroep "FitMetZorge" aanmaken met 4 producten: `fmz_pro_maand` € 9,99, `fmz_pro_jaar` € 99,99, `fmz_ai_maand` € 19,99 en `fmz_ai_jaar` € 199,99. Youri AI komt boven Pro.
- [ ] Server Notifications V2 instellen op `https://appfmz.nl/api/winkel/apple` (bij Production én Sandbox).
- [ ] Schermafbeeldingen uploaden: `_winkel-uploads/beelden/apple-1..5`.
- [ ] Privacy-label, leeftijd en links naar je privacyverklaring en voorwaarden invullen.
- [ ] Sandbox-tester aanmaken, zodat je zelf gratis kunt proefkopen.

### Play Console
- [ ] App aanmaken en de AAB uploaden naar "Interne test": `_winkel-uploads/FitMetZorge-1.0.0.aab`. Daar zit Google Play Billing nu in.
- [ ] Dezelfde 4 abonnementen aanmaken.
- [ ] Een serviceaccount aanmaken in Google Cloud, plus een Pub/Sub-melding naar `https://appfmz.nl/api/winkel/google?k=…`. Hoe dat gaat, staat in `_winkel/README.md`.
- [ ] Schermafbeeldingen en banner uploaden: `_winkel-uploads/beelden/play-*`.
- [ ] Gegevensveiligheid, contentrating en doelgroep invullen. De antwoorden staan in `winkelteksten.md`.
- [ ] Licentietesters toevoegen (jij zelf, plus eventueel de 12 testers).
- [ ] Na de eerste upload: geef Claude de "App signing"-vingerafdruk. Die zet hij erbij op appfmz.nl, anders toont de app een adresbalk.

### Render (jij zet dit zelf, nooit via de chat)
- [ ] `FMZ_GOOGLE_SERVICEACCOUNT`: inhoud van de JSON-sleutel.
- [ ] `FMZ_GOOGLE_MELDING_SLEUTEL`: je zelfgekozen geheime sleutel.

### Wat Claude dan doet (alleen na jouw ja)
- [ ] De nieuwe code online zetten. Voor leden verandert er niets zolang `FMZ_BETALEN` niet aanstaat.
- [ ] Een testaccount voor de keurders van Apple en Google aanmaken op de live app.
- [ ] Voorwaarden en privacyverklaring bijwerken: betalen via Apple of Google.
- [ ] De iPhone-app bouwen en uploaden naar TestFlight.

## Week 2 tot 4: testen en keuring
- [ ] Zelf proefkopen in de sandbox (iPhone) en de interne test (Android). Controleer of je toegang direct werkt, en of opzeggen en herstellen werken.
- [ ] Indienen voor keuring. Apple duurt meestal 1 tot 3 dagen, Google 1 tot 7 dagen. Een afwijzing met een paar aanpassingen is normaal.

## Lanceerdag
- [ ] Apps live zetten in beide winkels.
- [ ] Op Render `FMZ_BETALEN=winkels` aanzetten. Stripe verkoopt dan niets meer en de website laat "download de app" zien.
- [ ] Filmpjes opnieuw inplannen vanaf de nieuwe lanceerdatum.

## Nog te beslissen
- **Proefperiode van 30 dagen**: Apple wil een gratis proef liefst als "introductieaanbod" in de App Store zelf. Onze eigen proef in de app kan bij de keuring vragen opleveren. Er zijn twee opties: zo laten en afwachten, of de proef als introductieaanbod in beide winkels zetten. Advies: eerst zo laten.
- **Extra AI-pakket**: gaat nu nog via Stripe en is daarom in de app en in winkelmodus verborgen. Later kan het als losse aankoop in de winkels.
