# Betalen via App Store en Play Store: ontwerp

**Besluit Youri (24-12-2026, na expertpanel):** vanaf de lancering (doel: 1 februari 2027) verkoopt FitMetZorge Pro en Youri AI alleen nog in de apps, via Apple en Google. De prijzen blijven gelijk: Pro €9,99 per maand, Youri AI €19,99 per maand. De jaarprijs wordt het dichtstbijzijnde prijspunt van de winkel (€99,99 en €199,99). Stripe blijft slapend in de code als noodroute. De website geeft dan alleen info. Youri meldt zich na de feestdagen aan bij Apple (persoonlijk account, Small Business Program) en Google.

## Doelen
- In de iPhone-app afsluiten via Apple (StoreKit 2), in de Android-app via Google Play Billing (Digital Goods API in de Trusted Web Activity).
- De server alleen bepaalt toegang. Elke aankoop wordt op de server gecontroleerd, nooit op het woord van de telefoon.
- Verlengen, opzeggen, terugbetalen en betaalproblemen komen binnen via de meldingen van Apple en Google en passen de toegang aan.
- "Aankopen herstellen" werkt op een nieuwe telefoon.
- PT-klanten en gratis toegang van Youri werken zoals nu (grants).
- Een schakelaar `FMZ_BETALEN`:
  - `stripe` (standaard): live verandert niets.
  - `winkels`: Stripe verkoopt niets meer. Op de website staat "Download de app", in de app staan de winkelknoppen.

## Niet-doelen (nu)
- Echte Apple-pushmeldingen (APNs): die komen apart.
- Stripe-code verwijderen: die blijft slapend staan.
- appfmz.nl afschermen voor gewone browsers: dat gebeurt bij de lancering.
- Kortingscodes in de winkels.

## Anti-doelen
- Toegang geven op basis van iets wat de telefoon zegt zonder controle.
- Dubbel betalen: wie een actief abonnement heeft (Stripe of winkel), krijgt geen tweede koopknop.

## Aanpak

**Gekozen: een eigen kleine module `winkel_v1`.** Die controleert aankopen en schrijft een nieuw soort record, `store_sub`, in het bestaande abonnementsdocument (billing_v1). `rules.grantsFor` maakt van een actief `store_sub` een gewone abonnementsgrant. Zo werken toegang, Youri AI-tegoed en de rest zoals nu.

Overwogen:
- **RevenueCat** (externe dienst): minder code, maar een extra account, extra kosten en klantgegevens bij een derde partij. Afgevallen.
- **Winkelabonnementen als Stripe-records opslaan:** dan zou Stripe-logica (portal, opzeggen, herroepen) op winkelabonnementen gaan werken. Afgevallen.

## Product-ID's

Dezelfde in beide winkels:
- `fmz_pro_maand`, `fmz_pro_jaar`
- `fmz_ai_maand`, `fmz_ai_jaar`

Elk product heeft één basisabonnement. Bundle en pakket: `nl.fitmetzorge.app`.

## Koppeling aan het lid

De server geeft per lid een vast koppel-ID, een UUID afgeleid van HMAC(geheim, actor). Dat gaat mee bij de aankoop:
- **Apple:** als `appAccountToken`.
- **Google:** als `obfuscatedExternalAccountId`.

Een melding zonder ingelogd lid vindt het lid zo terug.

## Controle

**Apple**
- De JWS (signedTransaction, signedPayload) wordt gecontroleerd tot en met de vastgepinde Apple Root CA G3: certificaatketen, ES256-handtekening en Apple-OID's.
- Daarnaast worden gecontroleerd: bundleId, omgeving (Production; Sandbox alleen als dat aan staat), product, verloopdatum, intrekdatum en appAccountToken.
- Het lid hoeft geen Apple-sleutel te hebben.

**Google**
- Purchases.subscriptionsv2.get via een service-account van Youri. Een OAuth JWT (RS256) wordt omgezet naar een access token.
- Daarna wordt de aankoop bevestigd (acknowledge). Zonder bevestiging betaalt Google de klant na 3 dagen terug.
- Een melding (Pub/Sub push met een geheime sleutel in het adres) is alleen een seintje om opnieuw te controleren. Ze geeft zelf nooit toegang.

## Opslag (billing_v1)

Nieuwe mutatie `store_sub_put` met record:

```
{id, store, product, plan, interval, status, period_end, auto_renew, first_at, environment}
```

- `status`: active, grace, expired of revoked.
- active en grace geven toegang tot `period_end`. Grace geldt bij een betaalprobleem, gedurende de door de winkel opgegeven periode.
- `billing_read` toont het winkelabonnement met `store` ("Beheer je abonnement in de App Store / Play Store").

## Wat nog niet getest kan worden zonder Youri's accounts
- Een echte aankoop in de sandbox.
- De Swift-plugin bouwen (Mac of Mac-bouwdienst nodig).
- De Google-API met een echt service-account.

Alles daaromheen wordt met tests gedekt: een eigen test-certificaatketen en nagebootste Google-antwoorden.
