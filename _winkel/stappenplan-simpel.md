# Stappenplan: FitMetZorge in de App Store en Play Store

**Het doel:** de app staat in de App Store en de Play Store en leden betalen via Apple of Google. Stripe en de website-app zijn dan niet meer nodig. De website blijft alleen voor uitleg.

Goed om te weten: Stripe staat nu nog niet live. Er betaalt dus nog niemand via Stripe, en er hoeft later ook niemand over te stappen.

---

## Wat is al af? (in gewone taal)

1. **De app zelf werkt.** Dat is de app die je nu op appfmz.nl gebruikt.
2. **De Android-app is ingepakt.** Zie het als een cadeautje dat klaarligt om naar Google te sturen. Betalen via Google zit er al in.
3. **Het recept voor de iPhone-app is klaar.** Hij moet nog "gebakken" worden in een Apple-oven, een Mac of een bouwdienst op internet. Dat kan niet op jouw Windows-computer.
4. **De kassa op onze server is klaar.** Koopt iemand in de app, dan vraagt onze server aan Apple of Google of de betaling echt is. Pas dan krijgt die persoon toegang. Stopt iemand of krijgt hij zijn geld terug, dan gaat de toegang weer dicht. Ik heb dit getest met nepbetalingen: 4285 tests, allemaal goed.
5. **Dubbel betalen kan niet.**
6. **De plaatjes en teksten voor de winkels zijn klaar.**

**Wat nog níet is gebeurd:**
- De nieuwe code staat alleen op mijn computer, nog niet online.
- Er is nog geen echte proefaankoop gedaan, want daarvoor zijn eerst jouw winkelaccounts nodig.

---

## De stappen

Er staat steeds bij wie wat doet. Doe één stap tegelijk, dan helpen we elkaar per stap.

### Stap 1: Apple-account aanmaken (jij, ± 1 uur, daarna 1 tot 2 dagen wachten)
- Ga naar developer.apple.com/programs/enroll en kies **Individual** (particulier).
- Je hebt een Apple ID met tweestapsverificatie nodig.
- Kosten: **€ 99 per jaar**.
- Ik vertel je per scherm wat je kiest.

### Stap 2: Google-account aanmaken (jij)
Kies één van twee:
- **Met een D-U-N-S-nummer (organisatie):** daarna mag je meteen publiceren. Google kan voor gezondheidsapps een organisatie-account eisen, dus dit is de veiligste keuze.
- **Zonder D-U-N-S (particulier):** eerst moeten 12 mensen 14 dagen lang testen.

Kosten: **$ 25 (± € 24), één keer**.

### Stap 3: Bank en belasting invullen (jij)
- Bij Apple: App Store Connect, dan "Business". Bij Google: het betalingsprofiel.
- Je vult je IBAN en bedrijfsgegevens in. Dat doe je zelf, ik typ nooit bankgegevens.

### Stap 4: Small Business Program van Apple (jij, 10 minuten)
- Aanvragen via developer.apple.com/app-store/small-business-program.
- Dan houdt Apple **15%** in in plaats van 30%. Bij Google is het al vanzelf 15%.

### Stap 5: De nieuwe code online zetten (ik, alleen na jouw ja)
- Leden merken hier niets van.

### Stap 6: De 4 abonnementen in beide winkels zetten (samen)
- Pro maand € 9,99, Pro jaar € 99,99, Youri AI maand € 19,99, Youri AI jaar € 199,99.
- Ik geef je precies wat je moet invullen.

### Stap 7: Google laten praten met onze server (samen)
- In Google Cloud maak je een "serviceaccount" aan. Ik leg het stap voor stap uit.
- De sleutel plak je **zelf** in Render. Die gaat nooit via de chat.

### Stap 8: De iPhone-app bakken (jij maakt een account, ik doe de rest)
- Maak een gratis account bij Codemagic, of leen een middag een Mac.
- Daarna bouw ik de iPhone-app en zet hem klaar in TestFlight. Dat is Apple's testplek.

### Stap 9: Klaarmaken voor de keuring (ik, alleen na jouw ja)
- Een testaccount maken voor de keurders van Apple en Google.
- De voorwaarden en privacyverklaring aanpassen: je betaalt via Apple of Google.
- Controleren dat je in de app je account kunt verwijderen, en dat de app toestemming vraagt voor de AI. Apple let daar streng op.

### Stap 10: Zelf proefkopen (jij, gratis)
- Met een testaccount koop je "nep" op je iPhone en op een Android-telefoon.
- Daarna kijken we samen of alles werkt: kopen, opzeggen en herstellen.

### Stap 11: Indienen voor keuring (jij drukt op de knop, ik schrijf de teksten)
- Apple keurt meestal in 1 tot 3 dagen, Google in 1 tot 7 dagen.
- Een afwijzing met een paar opmerkingen is normaal. Die lossen we op.

### Stap 12: Lanceerdag
- De apps gaan live in beide winkels.
- Jij zet op Render één instelling: `FMZ_BETALEN=winkels`. Ik zeg welke.
- De website laat dan alleen "download de app" zien.
- De filmpjes krijgen een nieuwe datum.

### Stap 13: Opruimen (ik, na jouw ja)
- Stripe en het installeren via de website gaan eruit. Er betaalt toch niemand via Stripe.

---

## Wat moet je betalen?

| Wat | Kosten |
|---|---|
| Apple Developer | € 99 per jaar |
| Google Play | $ 25, één keer |
| D-U-N-S-nummer | gratis |
| Codemagic (iPhone bouwen) | gratis om te beginnen |
| Commissie Apple en Google | 15% van elke verkoop (zonder btw) |
| Server (Render) | blijft zoals nu |

## Hoe zit het met de btw?

- **Apple en Google regelen de btw voor je klanten.** Zij verkopen de app in hun eigen naam aan het lid, rekenen de btw (in Nederland 21%) en dragen die zelf af.
- **Jij krijgt uitbetaald zonder btw en zonder commissie.** Per verkoop hou je ongeveer dit over:

| Prijs voor het lid | Zonder btw | Na 15% commissie, voor jou |
|---|---|---|
| € 9,99 (Pro maand) | € 8,26 | **± € 7,02** |
| € 19,99 (Youri AI maand) | € 16,52 | **± € 14,04** |
| € 99,99 (Pro jaar) | € 82,64 | **± € 70,24** |
| € 199,99 (Youri AI jaar) | € 165,28 | **± € 140,49** |

- **In je eigen btw-aangifte:** jij levert aan Apple en Google, en dat zijn Ierse bedrijven. Waarschijnlijk is de btw dan "verlegd": je zet het bedrag bij "leveringen naar landen binnen de EU" en doet misschien een ICP-opgaaf. **Laat je boekhouder dit bevestigen**, net als of je de kleineondernemersregeling (KOR) gebruikt.
- Over je winst betaal je gewoon inkomstenbelasting, zoals nu.

## Hoe lang duurt het? (schatting)
- **Week 1:** accounts, bank en belasting (stap 1 t/m 5).
- **Week 2:** abonnementen, Google-koppeling en de iPhone-app (stap 6 t/m 9).
- **Week 3:** proefkopen en keuring (stap 10 en 11).
- **Lancering:** rond eind januari of februari. Dat hangt af van de D-U-N-S en de keuring.
